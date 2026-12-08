# AquaTrace — Campus Water Body & Drainage Health Log Portal

**BMS Institute of Technology and Management, Bengaluru · Dept. of CSE · Software Engineering CCA 2026-27**

Campus drains, manholes, sumps, rainwater pits and ponds get blocked or stagnant (smell, mosquito breeding, water-logging), and today the problems are reported verbally or on WhatsApp with no record. AquaTrace lets students and staff **scan a QR code at the site, tick a short checklist, add a photo** — the system computes a health score, marks the site Good / Moderate / Poor, **raises a complaint automatically for Poor sites**, assigns it to maintenance, **escalates after 48 hours**, and gives the facility in-charge a live dashboard, campus map and monthly reports.

> **Deploying?** Follow [DEPLOYMENT.md](DEPLOYMENT.md). **Testing / demo script?** See [TESTING.md](TESTING.md).

## Course project

Continuous Comprehensive Assessment (CCA) team project · **Software Engineering and Project Management** · Course instructor: Prof. Gururaj P · V Semester, Academic Year 2026-27.

| Member | Role |
|---|---|
| G Lohit Ganesh Naidu | Team Lead, Back End (Flask) and GitHub |
| Anjali Singh | Requirements, DFDs and Documentation |
| Tejas H K | Database Design and Testing |
| Syeda Zunaira | Front End (UI), Trello Board and Presentation |

| Project artefact | Where |
|---|---|
| Requirements (FR1–FR14, NFRs, scoring rule, traceability to code) | [requirements/](requirements/) |
| Process model, WBS, Gantt chart, milestones, risks | [planning/](planning/) |
| DFDs, sequence, state and architecture diagrams, data dictionary | [diagrams/](diagrams/) |
| Final report (PDF) | [report/](report/) |
| Presentation slides | [presentation/](presentation/) |
| Task tracking | [GitHub issues](https://github.com/shutupzunaira/Drainage-management-system/issues?q=label%3Atrello-card) and [milestones M1–M6](https://github.com/shutupzunaira/Drainage-management-system/milestones), mirroring the team Trello board |

---

## Features

| Increment | What you get |
|---|---|
| **1 · Core** | College-email registration (Student) and login, role-based app shell · Admin site register with map picker · auto IDs (`DR-07`) · QR per site (PNG/SVG download, printable A4 sheet) · animated full-screen QR scanner with haptics + site-picker fallback · the < 60-second **log form** (flip-card checklist, pH gradient slider, illustrated turbidity, live liquid gauge, camera capture → crop → in-browser compression → upload progress) · site history timeline with sparkline and photo lightbox |
| **2 · Workflow** | One-transaction log submit (rollback deletes the photo) · success animation with complaint pill · no duplicate complaints · explicit **complaint state machine** (invalid → HTTP 409) with full history · admin **Kanban** (drag only to allowed columns, keyboard accessible) + table + detail drawer with before/after compare slider · staff **My Tasks** (swipe cards, countdown rings, after-photo to resolve) · hourly escalation · HTML emails through a retrying `email_queue` · in-app notification bell · admin can invalidate logs and remove photos |
| **3 · Insight** | Immersive public landing page (WebGL water hero on capable desktops, smooth scroll, live counters, interactive scoring demo, SDG 9) · admin bento **dashboard** with animated charts and a sites table ("Needs a log" flag) · ⌘K command palette · live **campus map** (status markers, Poor pulses, clustering, filters, mobile bottom sheet) · **monthly report** with repeat-problem spots, CSV export and print/PDF view · student home with streak + badge · user management |
| **Platform** | Installable PWA · **offline logging** (IndexedDB queue + auto-upload) · light/dark theme · reduced-motion support · mobile-first down to 360 px |

Health score (from the design report — unchanged): start at **10** and subtract — blockage 3 · larvae 3 · stagnation 2 · smell 2 · floating waste 1 · abnormal colour 1 · pH outside 6.5–8.5 1 · very turbid 1; clamp at 0. **8–10 Good, 5–7 Moderate, 0–4 Poor.** The server is the source of truth; `frontend/src/lib/score.ts` mirrors it for the live preview and both are tested with the same cases.

## Architecture

```
 Phone / browser (React 19 PWA)                         Render (Docker, Gunicorn)          TiDB Cloud (MySQL-compatible)
 ┌──────────────────────────────┐   HTTPS   ┌────────┐  /api/*  ┌────────────────────┐  TLS  ┌───────────────┐
 │ Vite build on Vercel         │──────────▶│ Vercel │─────────▶│ Flask REST /api/v1 │──────▶│ MySQL schema  │
 │ TanStack Query · RHF+Zod     │  same     │  CDN + │ rewrite  │ JWT cookies · RBAC │       └───────────────┘
 │ motion · Leaflet · Recharts  │  origin   │ proxy  │          │ FSM · scoring      │──────▶ Cloudinary (photos, QR)
 │ IndexedDB offline queue      │           └────────┘          │ email_queue        │──────▶ Brevo SMTP (alerts)
 └──────────────────────────────┘                               └────────────────────┘
                                                      GitHub Actions cron ──POST /api/v1/cron/* (X-Cron-Secret)
```

* **Same-origin API:** Vercel rewrites `/api/*` to Render, so auth cookies are first-party (`SameSite=Lax`, `Secure`, `httpOnly`) — no third-party-cookie problems on Safari, no CORS in production. A cross-origin mode is also supported (see DEPLOYMENT.md).
* **Jobs:** free Render instances sleep, so GitHub Actions calls the protected cron endpoints (hourly escalation, 10-minute email retry). Self-hosted mode runs a dedicated APScheduler process instead.
* **Self-hosted option:** `deploy/docker-compose.prod.yml` — MySQL + API + scheduler + Nginx (HTTPS via Let's Encrypt) + nightly `mysqldump`.

## Tech stack

**Frontend** (`frontend/`): React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Radix UI primitives (shadcn-style components in `components/ui`), motion (Framer Motion) 15, Lenis, React Three Fiber + drei (hero only, lazy), React Router 8 (data router, route-level code splitting), TanStack Query 5, React Hook Form + Zod 4, Recharts 3, react-leaflet + supercluster, html5-qrcode, dnd-kit, cmdk, sonner, lucide-react, vite-plugin-pwa, idb, browser-image-compression, self-hosted Space Grotesk + Inter variable fonts. Tests: Vitest, Playwright.

**Backend** (`backend/`): Python 3.12, Flask 3 (app factory + Blueprints), flask-smorest (OpenAPI 3 + Swagger UI at `/api/docs`), Flask-SQLAlchemy 3 / SQLAlchemy 2.1, Flask-Migrate (Alembic), PyMySQL, Flask-JWT-Extended (cookies + CSRF double-submit), argon2 password hashing, marshmallow 4, APScheduler, Flask-Mail, Pillow, Cloudinary, qrcode, Flask-CORS, Flask-Limiter, Flask-Talisman, Gunicorn. Tests: pytest, pytest-cov, freezegun; lint: ruff.

## Quick start (local)

### Option A — Docker (everything, including MySQL and a mail catcher)

```bash
docker compose up --build
# The API seeds demo data automatically on first start (SEED_DEMO_IF_EMPTY=1).
```

| | URL |
|---|---|
| App | http://localhost:5173 |
| API docs (Swagger) | http://localhost:8000/api/docs |
| Emails (Mailpit) | http://localhost:8025 |

### Option B — No Docker (SQLite)

```bash
# API
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
export FLASK_APP=wsgi.py
flask db upgrade
flask seed --yes            # demo data, prints the accounts
flask run --port 8000       # or: gunicorn -c gunicorn.conf.py wsgi:app

# Frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :8000)
```

Camera scanning needs HTTPS or `localhost`. To test the scanner on a real phone on your Wi-Fi, use the deployed site or a tunnel (e.g. `cloudflared tunnel --url http://localhost:5173`).

### Demo accounts (password `Demo@123`)

| Role | Email |
|---|---|
| Admin (facility in-charge) | `admin@bmsit.in` |
| Staff | `staff1@bmsit.in` (Ravi Kumar), `staff2@bmsit.in` (Manjunath S) |
| Students | `student1@bmsit.in` … `student5@bmsit.in` |

The seed creates 12 sites across every type, ~60 logs over two months, complaints in **every** state (Open, Assigned, In Progress, Escalated, Resolved, Reopened, Closed), a repeat-problem site (`DR-02`), and generated placeholder photos. Admins can **Reset demo data** from the account menu.

## Useful commands

| Where | Command | What |
|---|---|---|
| backend | `pytest` | 105 tests (SQLite); `TEST_DATABASE_URL=mysql://… pytest` runs them on MySQL |
| backend | `ruff check . && ruff format --check .` | lint |
| backend | `flask seed --yes` / `flask create-admin` | demo data / first real admin |
| backend | `flask escalate` / `flask retry-emails` | run a job once |
| backend | `python run_scheduler.py` | scheduler process (needs `RUN_SCHEDULER=1`) |
| frontend | `npm run lint && npm run typecheck && npm test` | ESLint, `tsc`, 41 Vitest tests |
| frontend | `npm run build && npm run preview` | production build on :4173 |
| frontend | `npm run e2e` | Playwright lifecycle test (stack must be running; `PW_CHANNEL=chrome` to use installed Chrome) |

## API overview (`/api/v1`, full spec at `/api/docs`)

| Area | Endpoints |
|---|---|
| Public | `GET health` · `GET public/stats` · `GET public/config` · `GET sites/{id}/qr.png|svg` |
| Auth | `POST auth/register|login|refresh|logout` · `GET auth/me|session` |
| Users (Admin) | `GET/POST users` · `GET users/staff` · `PATCH users/{id}` |
| Sites | `GET sites` · `GET sites/{id}` · `GET sites/{id}/logs` · Admin: `POST sites` · `PATCH sites/{id}` · `GET sites/next-id` · `POST sites/{id}/qr/regenerate` |
| Logs | `POST logs` (multipart) · `GET logs/mine` · `GET logs/{id}` · Admin: `GET logs` · `PATCH logs/{id}/validity` · `DELETE logs/{id}/photo` |
| Complaints | `GET complaints` · `GET complaints/{id}` · `GET complaints/meta` · `POST complaints/{id}/transitions` (multipart: `event`, `staff_id`, `remarks`, `after_photo`) |
| Insight (Admin) | `GET dashboard/summary` · `GET reports/monthly` · `GET reports/monthly.csv` |
| Other | `GET notifications` · `POST notifications/read-all` · `POST notifications/{id}/read` · `POST admin/reset-demo` · `POST cron/escalate|retry-emails` (header `X-Cron-Secret`) |

## Project structure

```
campus-water-drainage-log-portal/
├── frontend/                 React PWA
│   ├── src/app/              providers, router, shell, guards, nav
│   ├── src/components/       ui/ (Radix-based), motion/, gauge, countdown, photo viewer, palette, bell…
│   ├── src/features/         auth, landing, logs, sites, complaints, dashboard, map, reports, users, about
│   ├── src/lib/              api client, score mirror, schemas (Zod), offline queue, query client
│   ├── e2e/                  Playwright test + fixtures
│   └── vercel.json           SPA + /api rewrites, security headers
├── backend/
│   ├── app/                  factory, config, models, blueprints (auth, users, sites, logs, complaints,
│   │                         notifications, dashboard, reports, public, cron, admin), services/
│   │                         (health_score, complaint_fsm, log_service, escalation, images, storage,
│   │                         qr, notifications, demo_seed), templates/email/
│   ├── migrations/           Alembic (0001 initial schema)
│   ├── tests/                pytest suite
│   └── Dockerfile, gunicorn.conf.py, run_scheduler.py, seed.py, wsgi.py
├── database/schema.sql       MySQL script generated from the migration
├── deploy/                   docker-compose.prod.yml, nginx.conf, portal.service, backup.sh
├── .github/workflows/        ci.yml, cron.yml, backup.yml, lighthouse.yml
├── requirements/             requirement list, stakeholders, traceability to code and tests
├── planning/                 process model, WBS, Gantt chart, milestones, risk list
├── diagrams/                 DFD Level 0/1/2, sequence, state, architecture, data dictionary
├── report/                   final project report (PDF)
├── presentation/             presentation slides
├── render.yaml               Render Blueprint for the API
└── docker-compose.yml        local stack
```

## Project management

- **Process model:** Incremental — common requirements and planning first, then three increments, each designed, built and tested ([planning/process-model.md](planning/process-model.md)).
- **Milestones:** M1 Requirements finalised → M2 Design complete → M3 Increment 1 → M4 Increment 2 → M5 Increment 3 and pilot run → M6 Final submission, tracked as [GitHub milestones](https://github.com/shutupzunaira/Drainage-management-system/milestones).
- **Board:** a Trello board with Backlog, To Do, In Progress, Review and Done columns. Each WBS task is a card, and each card has a matching GitHub issue labelled `trello-card`.
- **Working method:** `main` only holds reviewed, working code and is protected. Work happens on branches (`feature/…`, `docs/…`), each change goes through a pull request that CI must pass and another member reviews, and the PR closes its issue (`Closes #n`). Passwords, email credentials and real user data are never committed; they live in local `.env` files listed in `.gitignore`.

## Assumptions

Business rules, roles, data fields, scoring and complaint states follow the approved design report exactly. Where the report was silent:

1. **One extra table, `notifications`,** backs the in-app bell (all specified tables and column names are unchanged).
2. **Days, months and streaks use campus time (Asia/Kolkata);** the database stores UTC. Configurable via `APP_TIMEZONE`.
3. **All roles may submit logs** (students, staff, admin).
4. **pH must be set explicitly** on the form (no silent default), matching "everything required except remarks".
5. **Offline logs keep the time they were observed** (`observed_at`), accepted if not in the future and at most 7 days old (`OFFLINE_MAX_AGE_DAYS`).
6. **A Poor log links to any open complaint** for the site — "open" means any status except Resolved or Closed, so Escalated and Reopened complaints also absorb new Poor logs.
7. **Escalation follows the table literally:** Assigned, In Progress, and *unassigned* Open complaints escalate after `due_at`; Reopened complaints do not (not in the table).
8. **Reject requires a reason; Resolve requires an after-photo and remarks.** Reassign resets `due_at` to now + 48 h.
9. **Site IDs** are `TYPECODE-NN`, growing to `NNN` after 99 (still ≤ 6 characters). Both drain types share `DR`. A site's type cannot change after creation because the ID depends on it.
10. **Site history privacy:** students see other people's logs without names; admins see who logged.
11. **Photos and QR images are served from unguessable URLs** (Cloudinary public delivery). EXIF data (including GPS) is stripped on upload; admins can remove any photo.
12. **Admin-created accounts also need the college domain.** Passwords need 8+ characters with a letter and a digit.
13. **Average resolution time** = `resolved_at − created_at`. Reports cover sites and delays only and never rank staff.
14. **Emails:** first attempt right after commit, then the retry job every 10 min, at most 5 attempts. Resolve / reopen / close events notify in-app only (the report lists email for new, assigned and escalated).
15. **Repeat problem spot:** ≥ 2 complaints *or* ≥ 3 Poor logs in the month (both configurable). Complaints whose originating log was invalidated don't count.
16. **Free-tier swap:** Aiven retired its free MySQL plan (no new services since 6 Nov 2026, existing ones powered off 21 Dec 2026), so the free deployment uses **TiDB Cloud Starter** (MySQL-compatible). Aiven's paid Developer plan still works unchanged.
17. **The WebGL hero** runs only on capable desktops (> 4 cores, > 4 GB RAM, fine pointer, no Save-Data, not reduced motion); phones get an animated static water scene.
18. **Marker clustering uses `supercluster`** (Leaflet.markercluster 2.x targets a newer Leaflet class model). GSAP was not needed: scroll storytelling uses motion plus CSS scroll-driven animations.
19. **Brand:** "AquaTrace — Campus Water Health".

## Credits

Flask · React · html5-qrcode · Leaflet · map data © OpenStreetMap contributors (ODbL) · Recharts · Framer Motion · React Three Fiber · Radix UI · TanStack Query · Lenis · lucide.

**Team:** G Lohit Ganesh Naidu (Team Lead, Back End and GitHub) · Anjali Singh (Requirements, DFDs and Documentation) · Tejas H K (Database Design and Testing) · Syeda Zunaira (Front End, Trello Board and Presentation).
