# LaunchPilot - Project Guide

The guided launch checklist for indie developers. Helps devs go from "I built a thing" to paying customers — 33 tasks across 4 phases.

## Tech Stack
- Vue 3 + Vite + Tailwind CSS v4
- Pinia stores
- Supabase (auth + DB — shared with LaunchPilot, same instance)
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
- **Launcher** ($29 one-time): All 33 tasks + templates + unlimited AI
- **Pro** ($9/month): Launcher + monthly new strategies + priority support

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
- `/auth` - Sign in / Sign up (public)
- `/reset-password` - Password reset (public)
- `/onboarding` - Project setup wizard (auth required)
- `/dashboard` - Task dashboard (auth + project required)
- `/dashboard/task/:taskId` - Task detail workbench (auth + project required)
- `/dashboard/settings` - Project settings (auth + project required)

## Monetization Status
Stripe integration NOT yet implemented. Tier gating defined in task schema only.
AI quota enforcement exists in claude-proxy (free: 40/mo, launcher: 400/mo, pro: 400/mo). Since T-0651 (2026-11-27) it lives in `netlify/functions/utils/aiQuota.cjs`: also a ceiling of 100 calls a UTC day for all users together (~$4.50 worst case), and it fails closed (count error or no Supabase client = 503, no AI call). Test: `npx vitest run netlify/functions/utils/aiQuota.test.js`.
Full implementation plan saved in Claude memory (MONEY.md).

## Deployment
- GitHub repo: https://github.com/dizid/shipkit (repo name != brand name)
- Supabase project: `aajllpghqmeulnvlruaj`
- GA4 Measurement ID: `G-5BC4HZ0HNB`
- Domain: https://launchpilot.dizid.com (canonical since T-0689). Old paid domain launchpilot.marketing no longer resolved on 2026-12-03; netlify.toml 301s it (and launchpilot2.netlify.app) to the dizid host. Netlify's primary domain setting still says launchpilot.marketing (Marc's to change).
- Netlify site: `launchpilot2` (ID: `e154184f-55fc-4fbf-9a5f-a8431bfc4aa8`)
- Stripe account: `acct_1STUbg8gBja0qkMx` ("Dizid", shared with GigPilot + ResetStrategy). Local `.env` has a TEST key only.

## Origin
Cherry-picked proven patterns from the sales project (`/home/marc/DEV/sales`).
Reference it for: Supabase schema, Stripe webhook patterns, auth flow details.
