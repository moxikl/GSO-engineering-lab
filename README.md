# GSO Engineering Lab

A small public site for Events, Ideas and a Blog. Visitors can browse Events, suggest Ideas, vote for Ideas and read Blog posts without signing in. The admin opens directly at `/admin` and uses a password. The public navigation does not link to it. Admins can create and edit Events, set a classroom such as `C001` or `B102`, select one of six covers or upload a JPG/PNG/WebP image, and edit or remove Ideas, Events and Blog posts. Blog posts are written only in the admin: a title, a cover and a text where blank lines separate paragraphs and a line starting with `## ` becomes a subheading.

## Local setup

Use Node 24 and Docker Compose. Copy `.env.example` to `.env.local` and set a unique `ADMIN_PASSWORD` (at least 16 characters) and `ADMIN_SESSION_SECRET` (at least 32 characters). Keep the file private. Then run:

```sh
docker compose -f compose.yaml up --build -d --remove-orphans
```

Open `http://localhost:5173` for the site and `http://localhost:5173/admin` for the admin. Events, Ideas, votes and uploaded covers live in `data/lab.sqlite`; the API creates an empty database automatically when the file does not exist. The admin password never appears in frontend code. The admin route being absent from navigation is only discoverability, while the password and session protect writes.

For local development outside Compose, run `npm ci`, `npm run dev:api`, and `npm run dev:web`. The API defaults to port 3001 and Vite to port 5173. `SQLITE_PATH` selects another database file if needed. Set `AUTH_BASE_URL` to the exact browser origin if different. To add another trusted origin, use `AUTH_ADDITIONAL_ORIGINS` as a comma-separated list.

Direct Event and Idea links include server-rendered Open Graph and Twitter metadata with a JPEG card showing the cover, title and date; Event cards also show the time and classroom. The image URL changes when the content is edited, avoiding a stale image cache. The web server uses the incoming host and protocol for absolute URLs; set `PUBLIC_SITE_URL` on the web process to pin a permanent public origin. With Compose, set it in your shell or a project `.env` file (Compose does not pass `.env.local` to the web service). A messenger must be able to reach the site over a public URL—`localhost` links cannot be previewed by WhatsApp or Telegram. Keep the Vite web server (development or preview mode) in front of the API; a static-only copy of `dist` cannot generate per-Event or per-Idea metadata.

## Verification

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run test:e2e
```

The API tests use an in-memory SQLite database. Browser tests use `test-results/public-site.sqlite`, separate from the live database.

## Data and scope

Events, Ideas, Blog posts, votes and covers persist in SQLite. Each Idea accepts one vote per browser cookie and one per keyed hash of the Idea ID, client IP and User-Agent. The cookie authorizes withdrawal. The independent random HMAC key lives in SQLite, so restarts and admin key rotations preserve duplicate detection. Existing votes retain their cookie ownership and have no retroactive hash. A shared IP and identical browser can prevent a second person voting, and changing both browser identity and network can still circumvent this check. Totals are not verified people counts.

Idea titles require 5 characters and descriptions require 20 after trimming. The server checks origins and allows 5 creation attempts and 10 vote changes (POST and DELETE combined) per IP in a rolling hour. Limits are process-local. HTTP 429 includes Retry-After. Admin login blocks after 5 failed attempts per IP within 15 minutes. The admin cookie is HttpOnly, SameSite=Strict, scoped to /api/admin and Secure in production or with an HTTPS origin. Sessions expire after 8 hours, logout or API restart.

## Production

The site runs on a Hetzner server behind a Cloudflare Tunnel (`gsoelab.dev`, with `www.gsoelab.dev` redirecting to the apex). The project lives at `/opt/gso-engineering-lab`; Compose runs the private API and the web preview on `127.0.0.1:5173`. The tunnel is a systemd service, `cloudflared-gso.service`, configured by `/etc/cloudflared/config-gso.yml`; it forwards both hostnames to that loopback listener and starts at boot with Docker. Keep the web listener on loopback and the API private. With `CLOUDFLARE_TUNNEL=1` the web proxy replaces X-Forwarded-For with the tunnel's CF-Connecting-IP. Only the private API may enable `TRUST_WEB_PROXY=1`. Production preview sets HSTS, CSP, DENY and nosniff on responses. PUBLIC_SITE_URL pins crawler URLs and social previews. Vite serves robots.txt and generates sitemap.xml from public routes and visible content.

To deploy an update on the server:

```sh
cd /opt/gso-engineering-lab
git pull
docker compose up -d --build
```

The live database is `data/lab.sqlite` and secrets are in `.env.local` (mode 600). Both are untracked and survive rebuilds. Check the stack with `docker compose ps` and the tunnel with `systemctl status cloudflared-gso`.

The [Cloudflare response header rule](docs/operations/cloudflare-response-headers.json) is scoped to gsoelab.dev. It sets the same values as the origin. Use it as a single rule in the [http_response_headers_transform phase](https://developers.cloudflare.com/rules/transform/response-header-modification/create-api/). Preserve other rules in the zone. When changing CSP, keep the rule and the preview server in sync.

To revoke all sessions and rotate the signing secret, run `node scripts/rotate-admin-secret.mjs` on the host (Node 22 or 24), then `docker compose up -d --no-deps --force-recreate --wait api`. Keep .env.local private. Updating the file alone leaves running containers unchanged.

### Storage

Admin removal hides content instead of destroying records. Uploaded event covers are limited to 2 MB and stored in the database. To back up the site, stop the API, copy `data/lab.sqlite`, then start the API again. The former PostgreSQL volume is not needed by this version and is not removed by Compose; older member and Ops records remain there, outside the new database. See [ADR 0003](docs/adr/0003-open-ideas-and-direct-event-publishing.md) and [ADR 0004](docs/adr/0004-sqlite-for-public-launch.md).

### Optional visitor interests questionnaire

The home page offers a voluntary DE/EN questionnaire at `/onboarding`. Events and
Ideas stay accessible. Only explicit Start creates survey access and an independent
attempt metric. Four core questions, optional contact and Review precede Submit.
At least one core answer is required. Answers are private; the existing admin login
protects `/admin/interests`. Contacts require explicit permission and an email or
Discord value. A new reply revision replaces the previous answers/contact.

Ownership uses an independent 32-byte bearer secret, stored only as a domain/version
separated SHA-256 hash in SQLite. Its HttpOnly, SameSite=Strict cookie has
Path=/api/onboarding and Secure in production. Unsubmitted access expires after
7 days; a confirmed create/edit expires 180 days later. Reads and submission
replays do not renew expiry. Deletion revokes access and cascades answers/contact
and replay metadata. A copied private link grants full control; its fragment is
removed before React mounts, and its credential stays in memory. It cannot recover
access by name/email. Managing another reply does not replace this browser's cookie
or ordinary draft. Refresh without reopening the original private link loses that
management access; this route never falls back to a survey cookie.

Drafts and immutable pending submissions stay in sessionStorage for at most 7 days,
never in localStorage. Closing the tab removes them. When storage/cookies are blocked,
the flow uses tab memory and explains the reload limitation. Local storage holds only
language and a stable dismissed/completed invitation flag shared across versions.
A timed-out submission must be retried with its original ID/payload before editing.

The feature parses at most 16 KiB of raw JSON before the application's general
128 KiB parser; cover uploads retain their 3 MiB limit. Writes require the configured
trusted origin. Ephemeral, process-local rate limits allow 120 Start requests per
minute per IP, 3000 metric batches per minute per IP, and 60 answer/link/delete
mutations per minute per owner hash. They return Retry-After; no IP is stored in the
survey tables. These limits accommodate shared school networks.

Metrics count attempts, not people: 16 fixed event/step pairs at most, deduplicated
per run (core question show/continue/skip, contact/review show, start/server finish).
They contain no owner, response, contact, vote or Going identity. New Start metrics
include their original start time; a missing run accepts Start only within 60 seconds
of that time, so an exact expired retry cannot restart a physically compacted run.
After 24 hours an unfinished attempt counts as abandoned; a finish within 7 days
corrects this. At 7 days, atomic daily UTC-cohort rollup removes raw run hashes/events.
Late events do not change compacted totals. Missing metrics never prevent saving an
answer. Cleanup runs at startup/on feature requests in chunks of 200, yielding
between transactions; every private query checks expiry independently.

### Survey backup recovery

Routine code rollback keeps the current SQLite database, including the additive
survey tables. Never restore an older database merely to roll back code: restoring
an old snapshot can resurrect replies that visitors deleted after that snapshot.

For disaster recovery, stop API writers and restore the backup to an **isolated
copy**, never the serving path. With foreign keys enabled, purge **all restored
survey replies and access**, across every version, in one transaction:

```sql
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
DELETE FROM onboarding_submissions;
DELETE FROM onboarding_responses;
DELETE FROM onboarding_owners;
COMMIT;
PRAGMA foreign_key_check;
SELECT count(*) FROM onboarding_owners;
SELECT count(*) FROM onboarding_responses;
SELECT count(*) FROM onboarding_submissions;
```

Before reopening the API, verify foreign_key_check is empty and all three counts
are zero, that both a previously deleted and a previously active synthetic key/link
and their submission replays return OWNER_REQUIRED, and that a fresh explicit Start
works. Compare Events, Ideas, votes, Going and covers to the isolated backup: these
must be preserved. Independent metrics retain their normal expiry/rollup rules and
must never reconstruct private replies. This deliberately discards legitimate
backed-up survey replies too. If any check fails, keep the API closed and retain the
isolated copy for investigation. `onboarding-recovery.test.ts` exercises the
snapshot → delete → isolated restore → purge → denial/public-preservation sequence.
