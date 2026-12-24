# Deployment guide — KAI (Korea AI Intelligence)

## Hosting architecture

KAI is deployed on the existing Vultr server. Vercel is not part of the required production architecture.

- **Vultr:** Next.js application runtime, public web app, and admin UI.
- **Supabase:** dedicated PostgreSQL database, Auth, and Edge Functions.
- **GitHub:** source of truth, version history, and CI checks.
- **OFFSCALE:** separate project and infrastructure; never reuse its database or credentials.

## Application runtime

This repository is a Next.js App Router application.

Recommended production setup on a Linux Vultr instance:
- Node.js 20 LTS or a currently supported newer LTS.
- Install dependencies from the committed lockfile with `npm ci`.
- Build with `npm run build`.
- Run the production server with `npm run start` bound to localhost on a dedicated port (for example, 3000).
- Keep the process alive with systemd or PM2.
- Put Nginx (or the server's existing reverse proxy) in front of the app.
- Terminate HTTPS at the reverse proxy using the site's TLS certificate.
- Do not expose the Next.js process port directly to the public internet.

Exact commands and service configuration must be adapted to the existing Vultr operating system, domain, Nginx layout, Node installation, and current deployment conventions. Do not overwrite existing server configuration blindly.

## Required environment variables

Configure these in the Vultr app runtime environment, not in source control:

- `NEXT_PUBLIC_SUPABASE_URL`: URL of the dedicated KAI Supabase project.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: publishable/anon key for that same project.

Never put a Supabase `service_role` or secret key in a `NEXT_PUBLIC_*` variable or browser bundle. Any privileged server-side key, if later required, must be stored only as a server-side secret and used behind authorization checks. Do not commit credentials to Git.

## Deployment procedure

1. Confirm the Vultr instance OS, Node.js version, app directory, domain, reverse proxy, and process manager.
2. Back up the current KAI deployment directory and relevant server configuration before changing anything.
3. Pull the reviewed `main` branch from `James-Jee/thfind` into the dedicated KAI application directory.
4. Configure the two public Supabase environment variables for the KAI project.
5. Run `npm ci`, then `npm run build`.
6. Restart only the KAI application service using its dedicated process manager configuration.
7. Verify the home page and `/search`, `/products`, `/companies`, and `/agents`.
8. Verify that public queries expose only records approved for publication.
9. Add the production domain to the Supabase Auth redirect allowlist before testing administrator login.
10. Check application logs and reverse-proxy logs after deployment.

## Safety and separation

- Never modify the OFFSCALE service, its database, environment variables, reverse proxy routes, or process definitions while deploying KAI.
- Use a dedicated KAI directory, process/service name, environment file, and domain or subdomain.
- Do not publish discovered candidates automatically. Candidate discovery approval is not the same as product verification or public publication.
- Back up before deployment and retain a known-good rollback revision.

## Current release status

- GitHub Actions workflow: **Build and typecheck**.
- Latest checked commit: `aba3bf082f895d119ca05b89c71a1dd1ea832444`; CI completed successfully.
- Supabase project: `admqkkuicciwkgiuhoad`, Seoul region, healthy.
- No live KAI deployment has been verified on Vultr yet.
- Vultr host details and deployment access have not been verified in this repository.
