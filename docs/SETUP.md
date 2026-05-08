# RustBuddy — Self-Host Setup

This guide assumes a fresh Linux VPS (Debian/Ubuntu).

## 1. Provision

- 1 vCPU, 1 GB RAM is enough for a tribe (~20 servers, 100 devices).
- 2 vCPU, 2 GB RAM for clans / multi-tenant.
- Open ports 80 and 443.

## 2. Install Docker

```sh
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
newgrp docker
```

## 3. Clone & configure

```sh
git clone https://github.com/your-org/rustbuddy.git
cd rustbuddy
cp server/.env.example server/.env
nano server/.env
```

Set at least:
- `JWT_SECRET` — long random string (`openssl rand -hex 32`).
- `PUBLIC_URL` — your https URL.
- `SMTP_*` — mailgun, postmark, ses, resend... anything that speaks SMTP.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` — generate with `make vapid`.
- `STRIPE_*` — only if you want paid plans. Leave blank for free-only.

## 4. Configure your domain

Point an A record at your VPS public IP. Update the `Caddyfile`:

```
rustbuddy.yourdomain.com {
  reverse_proxy rustbuddy:3000
}
```

## 5. Launch

```sh
docker compose up -d
docker compose logs -f rustbuddy
```

Caddy will fetch a Let's Encrypt cert automatically on the first request. Within a minute you should have HTTPS.

## 6. Create your first user

Go to `https://your-domain.com/app/` → Create an account.

## 7. Pair your Rust server

Two options:

### A. FCM listener (recommended)

```sh
npx @liamcottle/rustplus.js fcm-register
```

Authenticate with Steam in the popped Chrome window, you'll get a JSON file. Paste its contents into Settings → FCM credentials. Now any time you press "Pair Server" in-game, the server lands in your dashboard automatically.

### B. Manual

Press Esc → Rust+ → Pair Server inside Rust. Copy IP, port, player ID and player token into the dashboard's "+ Pair server" form.

## 8. Backups

The DB is a single SQLite file at `/var/lib/docker/volumes/rustbuddy_rb-data/_data/rustbuddy.db`.

```sh
0 4 * * * docker exec rustbuddy sqlite3 /app/server/data/rustbuddy.db ".backup /app/server/data/backup-$(date +\%F).db"
```

Sync `/var/lib/docker/volumes/rustbuddy_rb-data/_data/` to S3 / B2 / rsync.net for offsite safety.

## 9. Updates

```sh
git pull
docker compose build
docker compose up -d
```

The app is forward-compatible: new tables/columns are added on startup; existing rows are preserved.

## 10. Optional: Postgres

For multi-tenant SaaS deployments you'll outgrow SQLite. The data layer is centralized in `server/src/db/index.js`; swap `better-sqlite3` for `pg` and adapt the prepared-statement style. The schema in `db/schema.sql` is portable (no SQLite-specific functions other than `strftime` which translates to `extract(epoch from now())`).
