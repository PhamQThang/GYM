# Tests

- `unit/<feature>/` contains Vitest suites. Use `*.test.ts` or `*.test.tsx` and import app code through `@/src/`.
- `database/` contains PostgreSQL fixture tests, including clean database and migration upgrade checks. Run these on disposable databases using the commands in [CI](../.github/workflows/ci.yml). The [local Supabase script](../scripts/start-local-auth.ps1) runs the API smoke test with `-SmokeTest`.
- `e2e/` contains browser tests. The nutrition suite uses a local Vite server and fixture responses for Supabase Auth and the database.

Run these commands from the repository root.

```sh
npm test
npm run test:watch
npm test -- tests/unit/workout/workout-adherence.test.ts
npx playwright install chromium
npm run test:e2e
```
