# Dermaskin Rewards

Loyalty app for Dermaskin Clinic: patient stamp card, reception scanning and
manager desk. Next.js (App Router, TypeScript) on Vercel, Supabase (London)
for database and login.

## Layout

| Path | What it is |
| --- | --- |
| `src/app` | Pages and API routes |
| `src/lib/supabase` | Database clients: `server` (as the signed-in user), `browser`, `admin` (server only, secret key) |
| `src/app/fonts.ts` | Fonts. Heading font is a one-line swap (Nunito until Bree is licensed) |
| `src/config/brand.ts`, `src/app/globals.css` | Brand colours |
| `supabase/migrations` | Database schema, security rules and reference data, applied in order |
| `supabase/seed.sql` | Fake sample data for local development only |
| `scripts/db` | Local database tests and the SQL bundler |

## Security model

- Row-level security is on for every table. Browsers can only read, and only
  what they are entitled to: patients see their own rows, active staff can
  look patients up, only the manager can read the audit log.
- All writes (stamps, discounts, redemptions, corrections) happen in server
  code with the secret key, after checking who is asking.
- The manager code is stored only as a bcrypt hash and can only be checked by
  the server.
- No treatments, clinical notes, prescriptions or card details are stored.

## Commands

```bash
npm install
npm run dev        # local app on http://localhost:3000 (needs .env.local, see .env.example)
npm test           # unit tests
npm run test:db    # builds a throwaway local Postgres DB from the migrations and tests RLS
npm run test:e2e   # browser test of join/sign-in (needs local Supabase: npx supabase start)
npm run db:bundle  # one SQL file of all migrations, for the Supabase SQL Editor
npm run build
```
