# Database review, 1 January 2027 (T-1175)

Read-only review of the database behind launchpilot.dizid.com. Nothing was changed in the
database, the Neon project or the app code. The full task report is kept outside this repo.

## Provider

Neon Postgres 17, project `launchpilot` (`plain-surf-89827388`, AWS us-east-2, Free plan), branch
`main`, database `neondb`.

| Path to the database | Used by | Evidence |
|---|---|---|
| Neon Data API through `/api/data/*` with the user's own login token (role `authenticated`, row level security) | browser | `src/utils/supabase.js`, `netlify.toml` |
| `DATABASE_URL` as table owner (row level security does not apply) | Netlify functions | `netlify/functions/utils/db.cjs` |
| Neon Auth (managed Better Auth) through `/api/auth/*` | browser; functions check the token with `NEON_AUTH_URL` | `src/utils/supabase.js`, `netlify/functions/utils/auth.cjs` |

The names say `supabase` for historical reasons; no Supabase project is used.

## Access rules

Live policies, grants and constraints match `sql/001-neon-schema.sql`. Row level security is on for
all 8 public tables.

Checked live, read-only:

- No token: the Data API answers 401 (tried on 5 tables).
- Anonymous token: 403, permission denied (same 5 tables).
- As a signed-in user who owns a project: only that user's project and its data are visible.
- As an unknown user id: 0 rows in every table that role may read.

### Browser queries (all limited by row level security)

| Location | Query | Access control |
|---|---|---|
| `src/services/projectService.js:41` getProjects | select own projects, newest first | enforced |
| `src/services/projectService.js:61` getProject | select by id | enforced |
| `src/services/projectService.js:86` createProject | insert | enforced (`with check`) |
| `src/services/projectService.js:111` updateProject | update by id | enforced (`using` + `with check`) |
| `src/services/projectService.js:133` deleteProject | delete by id, cascades to child tables | enforced |
| `src/services/projectService.js:155` getProjectData | select by project + key | enforced (through the project) |
| `src/services/projectService.js:177` saveProjectDataKey | upsert on project + key | enforced (through the project) |
| `src/services/projectService.js:198` getAllProjectData | select by project | enforced (through the project) |
| `src/services/taskDataService.js:40`, `:97` save form fields | upsert on project + task + field | enforced (through the project) |
| `src/services/taskDataService.js:131`, `:168` read form fields | select by project (+ task) | enforced (through the project) |
| `src/services/taskDataService.js:203` deleteFormField | delete by project + task + field | enforced (through the project) |
| `src/services/taskDataService.js:239`, `:339`, `:371` read saved items | select by project (+ task), ordered | enforced (through the project) |
| `src/services/taskDataService.js:250`, `:308` insert saved items | insert | enforced (through the project) |
| `src/services/taskDataService.js:290`, `:428` delete saved items | delete by project + task | enforced (through the project) |
| `src/services/taskDataService.js:405` deleteItem | delete by id | enforced (through the project) |
| `src/stores/subscriptionStore.js:73` | select own subscription | enforced (read only) |
| `src/stores/subscriptionStore.js:110` | count own AI usage | enforced (read only) |

### Function queries (`netlify/functions/utils/db.cjs`, table owner)

All are parameterized. The function itself must check who is asking.

| Location | Called from | Access control |
|---|---|---|
| `:49` countAiUsage | `claude-proxy` via `aiQuota` | enforced: user id from the verified token |
| `:64` insertAiUsage | `claude-proxy` | enforced: user id from the verified token |
| `:79` getSubscription | `claude-proxy`, `stripe-checkout`, `stripe-portal` | enforced: user id from the verified token |
| `:99` upsertSubscription | `stripe-webhook` | enforced: Stripe signature |
| `:117` paymentExists, `:124` insertPayment, `:135` hasCompletedOneTimePayment | `stripe-webhook` | enforced: Stripe signature |
| `:150` insertWaitlist | `buttondown-subscribe` | public on purpose (landing page form) |

There are no custom database functions or triggers in `public`.

## Indexes

Checked with live query plans (`enable_seqscan=off`, because the tables are nearly empty) where
marked "plan"; the others follow from the index definition.

| Query pattern | Supporting index | Checked |
|---|---|---|
| projects by user, newest first | `projects_user_id_idx` | plan |
| projects by id, and the policy lookup on child tables | `projects_pkey`, `projects_user_id_idx` | definition |
| project_data by project (+ key), upsert | `project_data_project_id_key_key` | plan |
| task_form_data by project (+ task, field), upsert | `task_form_data_project_id_task_id_field_name_key` | plan |
| task_saved_items by project + task, ordered | `task_saved_items_project_task_idx` | plan |
| task_saved_items by project, ordered | same index, plus a small sort | plan |
| task_saved_items by id | `task_saved_items_pkey` | definition |
| subscriptions by user + app, upsert | `subscriptions_user_id_app_key` | plan |
| ai_usage by user + app since a date | `ai_usage_user_app_created_idx` | definition; on the empty table the planner chose `ai_usage_app_created_idx` |
| ai_usage by app since a date | `ai_usage_app_created_idx` | plan |
| payments by Stripe id | `payments_provider_payment_id_key` | plan |
| payments by user | `payments_user_id_idx` | plan |
| waitlist by e-mail | `waitlist_email_key` | definition |

No index is missing. `payments_user_id_idx` has never been used only because there are no payments
yet; keep it. No migration is recommended now, so this review adds no SQL file.

## Backups and branches

| Item | Status |
|---|---|
| Restore to an earlier moment | confirmed: the last 6 hours only (project setting; also the Free plan maximum) |
| Snapshots | confirmed: none |
| Automatic backup schedule | confirmed: none (paid plans only, per the Neon docs) |
| Extra branch | confirmed: `sqlcheck-t0951`, a leftover test branch from 18 December 2026; not a backup |
| A test restore | unverified: not tried |
| Copy outside Neon | unverified: none found in the laptop's cron jobs or `~/bin` |

## Findings

| Severity | Finding |
|---|---|
| medium | After 6 hours a mistake or data loss cannot be undone. Options: one manual snapshot (Free plan maximum), a regular export, or a paid plan. |
| medium | `saveSavedItems` (`src/services/taskDataService.js:290`) deletes all saved items, ignores an error from that delete, and then inserts the new list. If the insert fails, the saved items are gone. |
| low | `updated_at` in `task_form_data` stays at the creation time: the upsert does not send it and there is no trigger. Nothing shows it today. |
| low | `waitlist.email` is case-sensitive, so `A@x.com` and `a@x.com` are two rows. |
