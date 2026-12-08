# Testing

## Automated tests

| Suite | Command | Count | Covers |
|---|---|---|---|
| Backend (pytest) | `cd backend && pytest` | 105 | every score deduction, combinations, clamp and the 4/5 and 7/8 boundaries; every valid FSM transition and 13 invalid ones (409); role and assignee permissions (403); duplicate-complaint prevention; escalation with a frozen clock (47:59 vs 48:01, no double escalation); an email failure that doesn't block the complaint, then a successful retry; the 5-attempt cap; photo validation (> 5 MB, non-image, output < 1 MB and ≤ 1600 px); invalid or deactivated site (nothing saved); transaction rollback deletes the uploaded photo; cron secret missing, wrong or unconfigured; CSRF; login rate limit; registration rules; site IDs and QR codes; reports (repeat spots, invalid logs excluded, CSV); dashboard; demo seed and reset |
| Backend on MySQL | `TEST_DATABASE_URL=mysql://user:pw@host:3306/db pytest` | 105 | the same suite on MySQL 8 (CI runs both) |
| Frontend unit (Vitest) | `cd frontend && npm test` | 41 | TypeScript score mirror (same cases as the backend), Zod schemas (register, login, log form, site), QR text parsing |
| End-to-end (Playwright) | `cd frontend && npm run e2e` | 1 flow | student logs a Poor site → admin assigns → staff starts and resolves with an after-photo → admin verifies and closes (mobile viewport) |
| Lighthouse (mobile) | GitHub → Actions → **Lighthouse** | landing + log page | Performance, Accessibility, Best Practices, SEO |

To run the end-to-end test locally: start the API (`gunicorn -c gunicorn.conf.py wsgi:app` with `ALLOW_DEMO_RESET=1`) and `npm run build && npm run preview`, then run `PW_CHANNEL=chrome npm run e2e` to use your installed Chrome, or `npx playwright install chromium` first. The test resets the demo data.

CI (`.github/workflows/ci.yml`) runs ruff, both pytest variants, a migration upgrade/downgrade/upgrade on MySQL, ESLint, `tsc`, Vitest, the production build and the Playwright flow against a full stack.

## Manual test cases (review demo)

Use the seeded data (password `Demo@123`) and a phone for the camera cases. Run **Reset demo data** (admin account menu) before the demo.

| ID | Area | Steps | Expected |
|---|---|---|---|
| TC-01 | Registration | `/register` with `someone@gmail.com` | Inline error "Use your college email (@bmsit.in)"; field shakes |
| TC-02 | Registration | Register with `newstudent@bmsit.in`, password `abc12345`, tick the privacy notice | Account created as **Student**, lands on Home |
| TC-03 | Login | Wrong password 11 times within a minute | "Incorrect email or password", then 429 "Too many attempts" |
| TC-04 | Roles | As `student1`, open `/dashboard` | Redirected to Home; the API returns 403 for `/api/v1/dashboard/summary` |
| TC-05 | Sites | Admin → Sites & QR → Add site, type *Manhole*, click the map, save | Next ID shown in advance (e.g. `MH-04`); site and QR created |
| TC-06 | QR | Site card → QR → PNG / SVG; then **Print QR sheet** → Print | Files download; A4 preview shows 6 cards per page with ID, name and "Scan to report" |
| TC-07 | Scan | Phone → Scan QR → point at a printed QR | Corners pulse, line sweeps; on success the phone vibrates and a ripple expands into the log form for that site |
| TC-08 | Scan fallback | Deny camera permission | "Camera permission was blocked" with a **Pick site from list** button |
| TC-09 | Invalid site | Open `/log/XX-99` | Animated "Invalid site" state; nothing is saved |
| TC-10 | Validation | Submit the form without pH, turbidity or photo | Page scrolls to the first error; fields shake with inline messages; nothing is sent |
| TC-11 | Photo limit | Choose a photo larger than 5 MB | "The original photo must be at most 5 MB." |
| TC-12 | Live score | Toggle blockage, larvae and standing water | Gauge drains 10 → 2, turns rose, and the deductions list animates in; button reads "Submit — site is Poor" |
| TC-13 | Poor → complaint | Submit TC-12 with a photo | Success splash; "Complaint #N raised" with an *Open* pill; admins get an email and a bell notification |
| TC-14 | No duplicates | Log the same site as Poor again | "Added to complaint #N"; no new complaint and no second email |
| TC-15 | Good log | Log a site with nothing ticked, pH 7.2, Clear | Score 10/10 Good; no complaint; site status updates on the map and dashboard |
| TC-16 | Kanban rules | Admin → Complaints → drag an *Open* card onto *Closed* | Column is dimmed during the drag and the card bounces back; nothing changes |
| TC-17 | Assign | Drag an *Open* card to *Assigned* → pick Ravi Kumar → Confirm | Card animates to *Assigned*; Ravi gets an email and a bell notification; history records Admin |
| TC-18 | Keyboard | Focus a card's grip handle, press Space, arrow keys, Space | Card moves to an allowed column; screen-reader announcements are given |
| TC-19 | Staff flow | `staff1` → My Tasks → **Start work**, then **Mark resolved** without a photo | Start works; resolving asks for the after-photo and remarks |
| TC-20 | Resolve | Add the after-photo and remarks → Submit | Status *Resolved*; admins notified; drawer shows the before/after slider |
| TC-21 | Reject | Admin → drawer → Reject & reopen with a reason | *Reopened*; staff sees the reason on the task card and can **Restart work** |
| TC-22 | Close | Admin → Verify & close | *Closed*; the history timeline lists every transition with who and when |
| TC-23 | Escalation | Run `flask escalate` or the cron workflow on an Assigned complaint past `due_at` (seed MH-01 is already *Escalated*) | Status *Escalated*; admins emailed; history shows "System" |
| TC-24 | Reassign | Escalated card → drag to *Assigned* → pick another staff member | Due time resets to now + 48 h |
| TC-25 | Email failure | Set a wrong `MAIL_PASSWORD` and submit a Poor log | Log and complaint still saved; `email_queue.sent = 0` with `last_error`; fix the password and run `flask retry-emails` → sent |
| TC-26 | Moderation | Admin → site history → Mark invalid (reason) | Log faded and excluded; site status recalculated from the previous valid log; report counts drop |
| TC-27 | Photo removal | Admin → Remove photo | Thumbnail replaced by a "photo removed" icon; file deleted from storage |
| TC-28 | Offline | Airplane mode → submit a log | "Saved on your phone" with a cloud icon; header shows "1 pending"; back online → auto-upload toast |
| TC-29 | Dashboard | Admin → Dashboard | KPIs count up; donut, area, bars and trend charts animate with tooltips; sites not logged in 7 days show a pulsing "Needs a log" |
| TC-30 | Map | Live map → filter Poor only → tap a marker | Only Poor markers (pulsing) remain; on mobile a bottom sheet slides up with Log / History actions |
| TC-31 | Report | Reports → current month → CSV, then Print / PDF | CSV opens in Excel; print view hides navigation; DR-02 is listed as a repeat problem spot |
| TC-32 | Palette | Press ⌘K / Ctrl+K and type `DR-02` | Jumps to the site; complaints and pages are also searchable |
| TC-33 | Theme and motion | Toggle the theme; enable "Reduce motion" in the OS | Smooth theme switch; with reduced motion, no parallax or 3D and only fades remain |
| TC-34 | PWA | Chrome → Install app | Installs with the AquaTrace icon; opens at `/app` |
| TC-35 | Users | Admin → Users → Add user (Staff) → deactivate them | New staff can log in; after deactivation, login returns "account is deactivated" |
| TC-36 | Student home | `student1` → Home | Streak, logs contributed, badge, recent logs, sites needing a log |
