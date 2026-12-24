# Deployment guide — Korea AI Intelligence

## Recommended hosting
Deploy this Next.js App Router project on Vercel, connected to the GitHub repository `James-Jee/thfind`.

## Vercel project settings
- Framework preset: Next.js (auto-detected)
- Root directory: `./`
- Production branch: `main`
- Build command: `npm run build` (default)
- Install command: `npm install` (default)
- Output directory: leave blank (Next.js default)

## Required environment variables
Set these for **Production**, **Preview**, and **Development**:

- `NEXT_PUBLIC_SUPABASE_URL`: the project URL for the dedicated Korea AI Intelligence Supabase project.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the Supabase publishable/anon key for that same project.

Never set a Supabase `service_role` key as a `NEXT_PUBLIC_*` variable. Do not commit credentials to Git.

## First deployment checklist
1. Connect the GitHub repository to a new Vercel project.
2. Add the two public Supabase environment variables above.
3. Deploy the `main` branch.
4. Confirm the home page loads.
5. Confirm `/search`, `/products`, `/companies`, and `/agents` load.
6. Confirm the database returns only records with `publication_status = 'published'`.
7. Configure the Supabase Auth redirect allowlist with the Vercel production URL before testing administrator email login.

## Current release notes
- GitHub Actions workflow: **Build and typecheck**.
- Latest checked commit before this deployment guide: `a967a58bfc51c93a9da9cf18c92f1a9b36f320b1`.
- That commit's CI run completed successfully.
- No production deployment URL is configured in this repository yet.
- Candidate records are internal review data; do not publish them automatically.
