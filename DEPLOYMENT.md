# Deployment guide

This takes AquaTrace from this repository to a public HTTPS URL on free tiers. Work through the steps **in order**; each one produces a value the next one needs. Keep a private note of every value marked 📋.

| Part | Service (free tier, checked Dec 2026) |
|---|---|
| Database | **TiDB Cloud Starter** — MySQL-compatible. *(Aiven stopped creating free MySQL services on 6 Nov 2026 and powers off existing ones on 21 Dec 2026; its paid Developer plan, about $5/month, also works with no code changes.)* |
| Photos and QR images | **Cloudinary** Free (25 credits per rolling 30 days) |
| Email | **Brevo** Free (300 emails per day) |
| API | **Render** free web service (sleeps after 15 minutes idle; about 1 minute to wake; 750 free hours a month) |
| Frontend | **Vercel** Hobby (free, non-commercial; proxied requests time out after 30 seconds) |
| Scheduled jobs and backups | **GitHub Actions** |

Allow about 45 minutes the first time.

---

## 0. Put the code on GitHub

```bash
cd campus-water-drainage-log-portal
git add -A && git commit -m "AquaTrace portal"
# Create an EMPTY private repo on github.com (no README), then:
git remote add origin https://github.com/<you>/campus-water-drainage-log-portal.git
git push -u origin main
```

**Protect `main`** (as in the report): GitHub → repo → **Settings → Branches → Add branch ruleset**. Target `main`, tick **Require a pull request before merging** and **Require status checks to pass**, add the checks `Backend · ruff + pytest (MySQL 8)` and `Frontend · lint + typecheck + vitest + build` (they appear after the first CI run), then **Create**. From then on, work on branches such as `feature/log-form` and open pull requests.

## 1. Database: TiDB Cloud Starter

1. Sign up at **tidbcloud.com**. Choose **Create Cluster → Starter**, cloud **AWS**, and the region closest to Bengaluru that's offered (Mumbai or Singapore). Name it `aquatrace`.
2. Open the cluster → **Connect**. Set **Connect With: General**, click **Generate Password**, and copy:
   - 📋 **Host**, e.g. `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`
   - 📋 **Port** `4000`
   - 📋 **User**, e.g. `3xAbCdEf.root`
   - 📋 **Password**
3. Open **SQL Editor** and run `CREATE DATABASE aquatrace;`
4. Build your 📋 **DATABASE_URL**:
   ```
   mysql://<USER>:<PASSWORD>@<HOST>:4000/aquatrace
   ```
   If the password contains `@ : / ? # %`, URL-encode it, e.g. `python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1],safe=''))" 'p@ss'`.

TiDB uses a public certificate authority, so `DB_SSL=1` is all the API needs for TLS. *(With Aiven instead: download its CA certificate and paste the contents into `DB_SSL_CA_PEM`.)*

## 2. Photos: Cloudinary

1. Sign up at **cloudinary.com** (Free plan).
2. Dashboard → **API Keys** (or *Product Environment*) → copy the 📋 **API environment variable**, which looks like `cloudinary://123456789012345:AbCdEf...@dxxxxxx`. This is your `CLOUDINARY_URL`.

## 3. Email: Brevo

1. Sign up at **brevo.com** (Free).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**, using the address emails should come from (e.g. your team Gmail), then verify it from your inbox.
3. **SMTP & API → SMTP** tab → **Generate a new SMTP key**. Copy:
   - 📋 **Login** (e.g. `8a1b2c001@smtp-brevo.com`) → `MAIL_USERNAME`
   - 📋 **SMTP key** → `MAIL_PASSWORD`
   - 📋 Sender → `MAIL_DEFAULT_SENDER` = `AquaTrace <the-verified@address>`

## 4. API: Render

1. Sign up at **render.com** with GitHub.
2. **New → Blueprint** → choose your repository. Render reads `render.yaml` and proposes the **aquatrace-api** web service (Docker, free, health check `/api/v1/health`).
3. Fill in the values marked *sync: false*. For `FRONTEND_URL` and `CORS_ORIGINS`, use a placeholder for now (`https://example.vercel.app`); you'll update them in step 6.

| Variable | Value |
|---|---|
| `DATABASE_URL` | from step 1 |
| `CLOUDINARY_URL` | from step 2 |
| `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_DEFAULT_SENDER` | from step 3 |
| `FRONTEND_URL`, `CORS_ORIGINS` | placeholder now, real Vercel URL in step 6 |

   Already set by the blueprint: `APP_ENV=production`, `DB_SSL=1`, `STORAGE_BACKEND=cloudinary`, `MAIL_*` server settings, `JWT_COOKIE_SECURE=1`, `JWT_COOKIE_SAMESITE=Lax`, `RUN_SCHEDULER=0`, `ALLOW_DEMO_RESET=1`, `SEED_DEMO_IF_EMPTY=1`, `PROXY_FIX_X_FOR=2`. `SECRET_KEY`, `JWT_SECRET_KEY` and `CRON_SECRET` are generated randomly.
4. Click **Apply**. The first build takes about 5 minutes. On start the container runs `flask db upgrade` (creates the tables) and, because the database is empty and `SEED_DEMO_IF_EMPTY=1`, loads the demo data.
5. Copy your 📋 **API URL**, e.g. `https://aquatrace-api.onrender.com`. Check `https://aquatrace-api.onrender.com/api/v1/health`, which should return `{"status": "ok", "db": "ok"}`, and open `/api/docs` for Swagger.
6. Service → **Environment** → reveal and copy the 📋 **CRON_SECRET**.

> **No Blueprint?** Create **New → Web Service**, choose the repo, set **Language: Docker**, **Root Directory: `backend`**, **Instance type: Free**, **Health Check Path: `/api/v1/health`**, and add the environment variables from the table above plus the "already set" list.

## 5. Frontend: Vercel

1. **Edit `frontend/vercel.json`**: in the first rewrite, replace `https://aquatrace-api.onrender.com` with **your** API URL from step 4. Commit and push (via a pull request once `main` is protected).
2. Sign up at **vercel.com** with GitHub. **Add New → Project** → import the repository.
3. **Root Directory: `frontend`** (click *Edit*). The framework preset is detected as **Vite**. Leave **Environment Variables** empty: `VITE_API_URL` stays unset so the app calls `/api`, which Vercel forwards to Render.
4. **Deploy**, then copy the 📋 **site URL**, e.g. `https://aquatrace-bmsit.vercel.app`.

## 6. Connect the two

1. Render → aquatrace-api → **Environment**: set `FRONTEND_URL` and `CORS_ORIGINS` to the Vercel URL (no trailing slash), then **Save, rebuild and deploy**.
2. QR codes encode `FRONTEND_URL/log/<site_id>`. The demo seed ran with the placeholder, so after the redeploy, log in as `admin@bmsit.in` / `Demo@123` → account menu → **Reset demo data** to re-seed with correct QR codes. *(QR downloads and the print sheet are generated live and are always correct; only the stored `qr_code` image needs refreshing. Use **Sites → QR → Regenerate stored QR** for an individual site.)*

## 7. GitHub secrets: scheduled jobs and backups

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `API_BASE_URL` | the **Render** URL (not Vercel, to avoid its 30 s proxy timeout while Render wakes) |
| `CRON_SECRET` | from step 4.6 |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | TiDB values from step 1 (`DB_NAME` = `aquatrace`) |

Then open **Actions**, enable workflows if GitHub asks, and use **Run workflow** to run **Scheduled jobs** (job `escalate`) and **Database backup** once to check them. Backups appear as artifacts on the run page and are kept for 7 days.

- `cron.yml` runs `escalate` hourly and `retry-emails` every 10 minutes. That also keeps the Render instance mostly awake; one always-on free service fits within Render's 750 free hours a month. GitHub may delay scheduled runs by a few minutes at busy times.
- `ci.yml` runs on every pull request and push. Vercel and Render redeploy automatically when `main` changes.

## 8. Custom domain (optional)

Vercel → Project → **Settings → Domains** → add e.g. `aquatrace.example.in` and create the DNS record Vercel shows. Then update `FRONTEND_URL` and `CORS_ORIGINS` on Render, redeploy, and regenerate the stored QRs (or reset the demo) before printing the sheet.

## 9. Post-deploy checklist

- [ ] `https://<vercel>/` loads on a phone, the live counters show numbers, and the theme toggle works.
- [ ] Chrome menu → **Install app** works (PWA).
- [ ] Log in as `admin@bmsit.in` → **Sites & QR → Print QR sheet** → print one page.
- [ ] Scan a printed QR with the **phone camera**. It opens `/log/<id>`, asks you to log in (as `student1@bmsit.in`), then shows the form.
- [ ] Submit a **Poor** log (tick blocked + larvae + standing water, add a photo). The success screen shows **Complaint #N raised**.
- [ ] The admin inbox (the Brevo sender) receives "New complaint #N", and the bell shows it.
- [ ] Admin → **Complaints** → drag #N from *Open* to *Assigned* and pick **Ravi Kumar**. `staff1` gets the "assigned" email.
- [ ] Log in as `staff1@bmsit.in` on the phone → **My Tasks** → **Start work** → **Mark resolved** with an after-photo.
- [ ] Admin → drawer → **Verify & close**. The history timeline shows every step.
- [ ] Trigger escalation manually: GitHub → Actions → **Scheduled jobs → Run workflow → escalate** (or `curl -X POST -H "X-Cron-Secret: <secret>" https://<render>/api/v1/cron/escalate`). The seeded complaints are inside their 48 h window, so expect `{"count": 0}` unless one is overdue.
- [ ] Turn on airplane mode, submit a log, and see "Saved on your phone"; turn it off and the log uploads with a toast.
- [ ] **Reports** → current month → **CSV** downloads; **Print / PDF** shows a clean page.
- [ ] For real use (not the review demo), set `ALLOW_DEMO_RESET=0` and `SEED_DEMO_IF_EMPTY=0` on Render, wipe the demo data, and create the first admin (see below).

### Starting with real data instead of the demo

Render's free tier has no shell, so run these from your laptop against the hosted database:

```bash
cd backend && source .venv/bin/activate
export DATABASE_URL='mysql://<user>:<pw>@<host>:4000/aquatrace' DB_SSL=1 FLASK_APP=wsgi.py \
       STORAGE_BACKEND=cloudinary CLOUDINARY_URL='cloudinary://…' FRONTEND_URL='https://<vercel>'
flask wipe                    # deletes the demo data and its photos (asks first)
flask create-admin            # prompts for name, email, password
```

---

## Auth across domains: why the /api proxy

The browser only ever talks to the Vercel domain, and Vercel forwards `/api/*` to Render. Cookies are therefore **first-party** (`SameSite=Lax; Secure; HttpOnly`): Safari's third-party-cookie blocking doesn't apply, CORS isn't involved, and CSRF is handled with Flask-JWT-Extended's double-submit token (`X-CSRF-TOKEN`).

**Direct cross-origin mode** (if you ever call Render directly from another domain): set `VITE_API_URL=https://<render>` in Vercel, `JWT_COOKIE_SAMESITE=None`, `JWT_COOKIE_SECURE=1`, `CORS_ORIGINS=https://<vercel>` and `PUBLIC_API_URL=https://<render>` on Render. The frontend already reads CSRF tokens from API responses for this case. Safari may still block the cookies, which is why the proxy is preferred.

## Environment variables (API)

| Variable | Meaning |
|---|---|
| `APP_ENV` | `production` (refuses to start with dev secrets), `development`, `testing` |
| `SECRET_KEY`, `JWT_SECRET_KEY` | long random strings |
| `DATABASE_URL` | `mysql://user:pass@host:port/db` (SQLite URLs work for local runs) |
| `DB_SSL` / `DB_SSL_CA` / `DB_SSL_CA_PEM` | TLS to MySQL: public CAs / CA file path / CA file contents |
| `FRONTEND_URL` | public app URL, used in QR codes and email links |
| `CORS_ORIGINS` | comma-separated allowed origins (cross-origin mode only) |
| `PUBLIC_API_URL` | absolute API base for locally stored media links (cross-origin mode only) |
| `COLLEGE_EMAIL_DOMAIN` | comma-separated allowed sign-up domains (default `bmsit.in`) |
| `JWT_COOKIE_SECURE`, `JWT_COOKIE_SAMESITE`, `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | cookie / session settings |
| `STORAGE_BACKEND`, `CLOUDINARY_URL`, `CLOUDINARY_FOLDER`, `UPLOAD_DIR` | `cloudinary` on Render (its disk is ephemeral), `local` for dev / self-hosted |
| `MAIL_BACKEND` | `smtp` or `console` (prints instead of sending) |
| `MAIL_SERVER`, `MAIL_PORT`, `MAIL_USE_TLS`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_DEFAULT_SENDER` | SMTP settings |
| `EMAIL_MAX_ATTEMPTS` | retry cap (default 5) |
| `CRON_SECRET` | shared secret for `/api/v1/cron/*` |
| `RUN_SCHEDULER` | `1` only for the self-hosted scheduler process |
| `ALLOW_DEMO_RESET`, `SEED_DEMO_IF_EMPTY` | demo conveniences; set to `0` for real use |
| `COMPLAINT_SLA_HOURS`, `NEEDS_LOG_DAYS`, `REPEAT_MIN_COMPLAINTS`, `REPEAT_MIN_POOR_LOGS`, `OFFLINE_MAX_AGE_DAYS` | business rules (defaults 48, 7, 2, 3, 7) |
| `MAP_CENTER_LAT`, `MAP_CENTER_LNG`, `APP_TIMEZONE` | map centre (BMSIT Yelahanka) and campus time zone |
| `LOGIN_RATE_LIMIT`, `RATELIMIT_STORAGE_URI`, `PROXY_FIX_X_FOR`, `FORCE_HTTPS`, `WEB_CONCURRENCY` | security and infrastructure |

Frontend: `VITE_API_URL` (empty for proxy mode) and `VITE_DEV_API_PROXY` (dev server only).

---

## Self-hosted mode (college server or VM)

Needs a Linux VM with Docker, a DNS name pointing at it, and ports 80 and 443 open.

```bash
sudo git clone https://github.com/<you>/campus-water-drainage-log-portal.git /opt/campus-water-drainage-log-portal
cd /opt/campus-water-drainage-log-portal/deploy
sudo cp .env.prod.example .env.prod && sudo nano .env.prod      # fill every value

# 1) First certificate (standalone, before Nginx is running)
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm -p 80:80 \
  --entrypoint "certbot certonly --standalone -d <your-domain> -m <you@example.com> --agree-tos -n" certbot

# 2) Start everything, and keep it running across reboots
sudo cp portal.service /etc/systemd/system/aquatrace.service
sudo systemctl daemon-reload && sudo systemctl enable --now aquatrace

# 3) First admin (or `flask seed --yes` for the demo)
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend flask create-admin

# 4) Nightly backup at 02:30, keeping 7 days
(crontab -l; echo "30 2 * * * /opt/campus-water-drainage-log-portal/deploy/backup.sh >> /var/log/aquatrace-backup.log 2>&1") | sudo crontab -
```

Nginx serves the React build and proxies `/api` to Gunicorn (same origin). Certbot renews certificates every 12 hours (reload Nginx after a renewal: `docker compose … exec web nginx -s reload`). A separate `scheduler` container runs the hourly escalation and the 10-minute email retry, so Gunicorn workers never run jobs twice. Photos are stored on the `uploads` volume.

## Troubleshooting

| Symptom | Fix |
|---|---|
| First request after a quiet period takes about a minute or returns 504 | The Render instance was asleep. It wakes on that request (the page retries automatically), and the cron workflow keeps it warm. |
| `Security check failed` (403) | Stale CSRF cookie: refresh the page or log in again. |
| Login works but you're immediately logged out | `JWT_COOKIE_SECURE=1` needs HTTPS. Check that the Vercel rewrite points at your Render URL. |
| Camera doesn't open | Needs HTTPS (or localhost) and camera permission. Use **Pick site** as a fallback. |
| Emails don't arrive | Check Brevo → Transactional → Logs. The sender must be verified. Unsent rows stay in `email_queue` and are retried up to 5 times. |
| `Can't connect to MySQL` with TiDB | Use port 4000 and the full `xxxx.root` user, set `DB_SSL=1`, and URL-encode the password. |
| Workflow `backup` fails on `COLUMN_STATISTICS` | Already handled with `--column-statistics=0`. Check the DB secrets. |
