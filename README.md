# Study Hub

Next.js 14 + TypeScript + Tailwind. Subjects → folders → files that open Google Drive links.

## Local setup
1. Copy your wallpapers to `public/bg/phone.png`, `tablet.png`, `desktop.png`.
2. `cp .env.example .env.local`, set `SESSION_SECRET` (32+ random chars), `ADMIN_USERNAME`, `ADMIN_PASSWORD`.
3. `npm install && npm run build && npm start` (or `npm run dev`; run `npm run assets` once first to generate WebP, logo and favicon).
4. Sign in at `/admin/login`. The owner is created from the env vars on first login when `data/users.json` is empty.

## GitHub storage (Vercel)
1. Create a branch named `data` in your repo (`git branch data && git push origin data`). In Vercel → Settings → Git, set the production branch to `main` and disable deploys for `data` (Ignored Build Step: `[ "$VERCEL_GIT_COMMIT_REF" = "data" ] && exit 0 || exit 1`).
2. GitHub → Settings → Developer settings → Fine-grained tokens → new token, repository access: only this repo, permission **Contents: Read and write**.
3. In Vercel → Settings → Environment Variables add: `STORAGE_MODE=github`, `GITHUB_TOKEN`, `GITHUB_REPO=owner/repo`, `GITHUB_BRANCH=data`, `GITHUB_DATA_PATH=data`, `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`.
4. Commit the files in `/data` to the `data` branch. Reads are cached 30s; writes retry on SHA conflicts (409).
5. Visit logs are buffered (20 entries or 60s) and rotated monthly: `visit-log-YYYY-MM.json`. On serverless, a buffer can be lost when an instance sleeps; this is acceptable for basic analytics.

## Backup
Clone the `data` branch (`git clone -b data <repo>`) or download the JSON files from `/data`.
