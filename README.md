# PULSE / KINETIC — Gym Tracker

[![CI](https://github.com/PhamQThang/GYM/actions/workflows/ci.yml/badge.svg)](https://github.com/PhamQThang/GYM/actions/workflows/ci.yml)

A personal gym, workout, nutrition, and progress tracking dashboard designed for swift, distraction-free logging with a premium dark glassmorphism aesthetic.

## Live Demo

[Open the live demo](https://untitled-gules-theta.vercel.app)

## Key Features

- **Workout Execution**: Optimized live-recording interface with global rest-timer synchronization across views. Rapidly log sets, track reps, and manage weight seamlessly during intense sessions.
- **Workout Programs & Customization**: Create a plan from the exercise library or get an editable suggestion based on training frequency, goals, and available equipment.
- **Nutrition Tracking**: Date-aware logging system with targeted macro monitoring. Track calories, protein, carbs, and fat alongside metabolic energy limits. Unlogged meals are gracefully handled to ensure realistic analytics.
- **Progress Analytics**: Real-time trend visualization using Recharts. Monitor weekly volume shifts, caloric surplus/deficit history, and trajectory of 1-Rep Max (e1RM) and personal records.
- **Biometric Logging**: Input daily fasted weight updates to drive automatic insights and 7-day rolling performance means.

## Tech Stack

- **React** (Component Architecture)
- **TypeScript** (Strict Type Safety)
- **Vite** (Build Tooling & Dev Server)
- **Tailwind CSS** (Utility-first Styling & Theming)
- **Zustand** (in-memory tracker editor)
- **TanStack Query** (Supabase reads, caching, and mutations)
- **React Router** (URL-driven Navigation)
- **Recharts** (Data Visualization)

## Architecture

- `src/app` wires the router, authentication, and query provider. `src/features` groups screens and state by feature. `src/shared` contains reusable UI, route definitions, and the Supabase client. Tests live in `tests/`.
- Supabase stores one row per account in `personal_tracker_states`. The JSONB `payload` contains the profile, workouts, nutrition, weight logs, and catalog customizations. The app combines the payload with the built-in catalog when loading the tracker.
- TanStack Query caches the confirmed snapshot by account. Zustand manages the editable state. Sync debounces edits, preserves unsent drafts in IndexedDB by account, and uses the row's `revision` for optimistic locking.
- **Data Derivation**: PRs, volume analytics, and weekly progress are dynamically derived from raw interaction metrics rather than being stored as redundant, brittle flags (`is_pr`). This ensures historical datasets can safely adapt to future algorithm upgrades.
- **Soft Deletion & Idempotency**: Data structures support soft-deletion (e.g. for routines or food items) to perfectly preserve deeply nested historical timeline records (Workout Sets or Consumed Meals) safely without orphaned references.
- **Routing & Chart Performance**: Incorporating robust code-splitting capabilities via React's `lazy` APIs and `Suspense`; large visualization architectures (Recharts) are isolated on load, vastly improving initially-painted interactive latency.

## Getting Started

Use Node.js 22.13 or newer in the 22.x line (`.nvmrc`), matching CI.
The supported runtime range is declared in `package.json`; npm and
`package-lock.json` are the dependency source of truth.

1. **Install Dependencies**

   ```bash
   npm ci
   ```

2. **Set Up Supabase**

   In the Supabase SQL Editor, run the numbered SQL files under [`supabase/`](supabase/) in ascending order, starting with [001](supabase/001_schema.sql) and ending with the latest migration, currently [012](supabase/012_personal_tracker_compact_catalog.sql). For an existing database, apply its pending migrations in the same order.

   Copy `.env.example` to `.env.local` and set the variables listed under [Supabase tracker](#supabase-tracker).

3. **Run the Development Server**

   ```bash
   npm run dev
   ```

4. **Validation Commands**

   ```bash
   npm run lint  # ESLint
   npm run typecheck
   npm test
   npm run build # Build the production application
   ```

   See the [testing guide](tests/README.md) for test locations and commands.

## Supabase tracker

- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` for development and in Vercel for deployment. A project using legacy keys can set `VITE_SUPABASE_ANON_KEY`.
- The personal tracker uses the existing `personal_tracker_states` table from migration 006. After sign-in, it synchronizes plans, workout history and drafts, custom exercises, nutrition, water, weight, and settings for the verified account.
- To bring over older data on the same browser and site address, open **Cài đặt** and select **Nhập dữ liệu cũ từ trình duyệt**. You can also restore an exported JSON backup. Both actions ask before replacing the account's tracker data.
- The tracker shows **Đã lưu thay đổi.** when a save reaches Supabase. Drafts marked as kept on the device can be recovered after reopening the same browser and signing in to the same account. Use **Thử lại** to retry a failed sync.

### Food macro catalog

Apply migrations 008 through 010 in order. The catalog uses Vietnamese food names and distinguishes the cut and preparation where the source provides them. Energy is in kcal and carbs, fat, and protein are in grams per 100 g of edible food. Signed-in users can read the imported food entries. [Migration 008](supabase/008_food_catalog.sql) · [Migration 009](supabase/009_food_catalog_vietnam_only.sql) · [Migration 010](supabase/010_food_catalog_macros.sql)

Generate the import transaction from the prepared `selected-foods-100g.csv` with Python 3.12 or newer. This file keeps a source link for each food. Run the resulting SQL as a database administrator. Re-imports update rows using their stable source IDs.

```sh
python scripts/prepare-food-catalog.py <dataset-folder> food-catalog-macros.sql
```

Apply [migration 011](supabase/011_personal_tracker_backup_v2.sql) before deploying the meal prep screen. It adds support for v2 nutrition backups while existing accounts can still read and restore v1 backups. In **Dinh dưỡng**, choose **Dùng meal plan 3 bữa** to start with the provided daily portions.

For Google sign-in on hosted Supabase, create a Google OAuth Web client. Add the
hosted Supabase `/auth/v1/callback` URL as a Google authorized redirect URI.
Enable Google in Supabase Auth and enter the OAuth client ID and secret there.
Add the app's origin followed by `/auth/callback` to the Supabase redirect
allowlist. For example, use `http://localhost:3000/auth/callback` for the default
Vite server on localhost and add the equivalent URL for each deployed app.
The **Tiếp tục với Google** button opens Google's account chooser.

## Roadmap

- Full offline workout and nutrition tracking.
