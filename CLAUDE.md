# LaunchPilot - Project Guide

The guided launch checklist for indie developers. Helps devs go from "I built a thing" to paying customers — 33 tasks across 4 phases.

## Tech Stack
- Vue 3 + Vite + Tailwind CSS v4
- Pinia stores
- Neon (since 2026-12-18, T-0951): Neon Auth (managed Better Auth, Supabase-compatible client `@neon/neon-js/supabase`) + Neon Data API from the browser (RLS), Neon Postgres via `@neondatabase/serverless` in functions (`netlify/functions/utils/db.cjs`). The old Supabase project is gone.
- Netlify Functions (serverless)
- Claude AI API via claude-proxy.cjs (model: claude-haiku-4-5)
- Stripe (subscriptions + one-time payments)

## Dev Setup
Run `npm run dev` — uses `@netlify/vite-plugin` to emulate Netlify Functions inside Vite.
App runs on port 3000. Do NOT use `netlify dev`.

## Key Directories
- `src/tasks/` - Single task registry (schema + 4 phase files)
- `src/components/` - Vue components by domain (Auth, Dashboard, LandingPage, Onboarding, Pricing, ReadinessScore, Settings, shared)
- `src/components/LandingPage/` - 11 section components (NavBar, Hero, Problem, Solution, Features, MidPageCapture, Pricing, Comparison, FAQ, FinalCta, Footer)
- `src/stores/` - Pinia stores (authStore, projectStore)
- `src/services/` - API services (aiGeneration, taskDataService, projectService)
- `src/composables/` - Vue composables (useTaskFormData, useSaveState, useUnsavedChanges, useSeo, useUtm, useAnalytics, useEmailCapture)
- `netlify/functions/` - Serverless functions (claude-proxy, buttondown-subscribe)
- `docs/` - Marketing copy (landing-page-copy.md, social-content.md)
- `public/` - Brand assets (logo.svg, favicon.svg, og-image.svg, og-twitter.svg)

## Architecture: ONE Task System
All 33 tasks defined in `src/tasks/`:
- `schema.js` - Task type definition + helper functions
- `phase1-prelaunch.js` - Tasks 1-5 (FREE tier)
- `phase2-launch.js` - Tasks 6-12 ($29 Launcher tier)
- `phase3-growth.js` - Tasks 13-22 + Task 33 AI Visibility ($29 Launcher tier)
- `phase4-scaling.js` - Tasks 23-32 ($9/mo Pro tier)
- `index.js` - Single registry, exports everything

## Pricing Tiers
- **Free**: Phase 1 (Tasks 1-5) + limited AI advice
- **Launcher** ($29 one-time): All 33 tasks + templates + 400 AI generations a month
- **Pro** ($9/month): Launcher + Phase 4 scaling tasks

## Code Style
- Variables/functions: camelCase
- Components: PascalCase
- Files: kebab-case (except Vue components)
- Use `<script setup>` in Vue components
- Developer-native language — no marketing jargon

## Design System
- Cyberpunk neon aesthetic (dark mode only)
- Colors: Cyan (#00d9ff), Magenta (#c9004f), Yellow (#ffbe0b)
- Fonts: Unbounded (display), Space Grotesk (body), JetBrains Mono (code)
- Border-radius: 0 everywhere (sharp edges)
- Single CSS file: `src/assets/main.css`

## Preferences
- Act like a senior developer
- Write complete, working code — no mocks, stubs, or TODOs
- Keep functions small and focused
- Simple solutions over clever ones
- Mobile-first responsive design

## Routes
- `/` - Landing page (public, 11 section components)
- `/pricing` - Standalone pricing page (public)
- `/score` - Launch readiness score (public)
- `/launch-post-generator` - Free launch post templates, no AI (public, `src/utils/launchPosts.js`, T-1281)
- `/auth` - Sign in / Sign up (public)
- `/reset-password` - Password reset (public)
- `/onboarding` - Project setup wizard (auth required)
- `/dashboard` - Task dashboard (auth + project required)
- `/dashboard/task/:taskId` - Task detail workbench (auth + project required)
- `/dashboard/page-check` - What is missing on your landing page (T-1304): `netlify/functions/page-check.cjs` fetches the page (public addresses only, `utils/safeFetch.cjs`), free sees 2 findings, Launcher/Pro all; 20 checks a day per user, counted in `ai_usage` under app `launchpilot-pagecheck`
- `/dashboard/settings` - Project settings (auth + project required)

## Monetization Status
Stripe integration NOT yet implemented. Tier gating defined in task schema only.
AI quota enforcement exists in claude-proxy (free: 40/mo, launcher: 400/mo, pro: 400/mo). Since T-0651 (2026-11-27) it lives in `netlify/functions/utils/aiQuota.cjs`: also a ceiling of 100 calls a UTC day for all users together (~$4.50 worst case), and it fails closed (count error or no DATABASE_URL = 503, no AI call). Since T-1196 a call is counted BEFORE it is made (`reserveAiCall`) and uncounted when the AI gives no answer. Test: `npx vitest run netlify/functions/utils/aiQuota.test.js`.
Full implementation plan saved in Claude memory (MONEY.md).

## Deployment
- GitHub repo: https://github.com/dizid/shipkit (repo name != brand name)
- Neon project: `launchpilot` (`plain-surf-89827388`, org-raspy-sound-58493566, free plan, aws-us-east-2), default branch `br-autumn-bar-bd6u1f4r`, database `neondb`. Schema + RLS: `sql/001-neon-schema.sql` (applied 2026-12-18).
  - Neon Auth base URL: https://ep-old-violet-bdzxyuuy.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth (email+password, no e-mail verification, trusted origin https://launchpilot.dizid.com)
  - Data API: https://ep-old-violet-bdzxyuuy.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1
  - The browser uses same-origin proxies `/api/auth/*` and `/api/data/*` (netlify.toml) so the login cookie is first-party (Safari). Passwords: min 8 chars.
  - Netlify env needed by functions: `DATABASE_URL` (pooled owner string; sensitive, but set it NOT marked secret: Netlify hides secret vars from functions), `NEON_AUTH_URL` (the auth base URL above). Old `VITE_SUPABASE_*` / `SUPABASE_SERVICE_ROLE_KEY` are unused.
- Old Supabase project `aajllpghqmeulnvlruaj`: deleted (gone since ~Nov 9 2026).
- GA4 Measurement ID: `G-5BC4HZ0HNB`
- Domain: https://launchpilot.dizid.com (canonical since T-0689). Old paid domain launchpilot.marketing no longer resolved on 2026-12-03; netlify.toml 301s it (and launchpilot2.netlify.app) to the dizid host. Netlify's primary domain setting still says launchpilot.marketing (Marc's to change).
- Netlify site: `launchpilot2` (ID: `e154184f-55fc-4fbf-9a5f-a8431bfc4aa8`)
- Stripe account: `acct_1STUbg8gBja0qkMx` ("Dizid", shared with GigPilot + ResetStrategy). Local `.env` has a TEST key only.

## Origin
Cherry-picked proven patterns from the sales project (`/home/marc/DEV/sales`).
Reference it for: Supabase schema, Stripe webhook patterns, auth flow details.
