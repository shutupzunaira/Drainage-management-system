# Requirements

From the CCA report, sections 1 and 2. The traceability table at the end maps each requirement to the code and tests in this repository.

## Problem statement

To design and develop a web based portal that records the health of campus water bodies and drainage points over time, identifies sites in poor condition, and helps the maintenance team fix problems early with proper tracking and reports.

## Objectives

1. Build a portal where users can log the condition of a site using a QR code, a checklist and a photo.
2. Calculate a health score for every log and mark each site as Good, Moderate or Poor.
3. Raise complaints for poor sites, assign them to maintenance staff and escalate them if not handled within 48 hours.
4. Give the admin a dashboard and monthly reports showing site status and repeat problem spots.

## Scope

**In scope**
- Registering all water bodies and drain points of the campus with ID, type, location and QR code.
- Login for three roles: Student/Volunteer, Maintenance Staff and Admin.
- Health log entry with checklist, pH and turbidity values (from test strips) and photo.
- Health score calculation, complaint creation, assignment, escalation and closing.
- Email alerts, dashboard with colour coded site list and map, and monthly reports.

**Out of scope (this version)**
- Automatic sensors for water quality or water level.
- Laboratory testing of water samples.
- Native Android or iOS app (the portal works in the mobile browser).
- Sites outside the college campus.

## Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR1 | The system shall allow users to register and log in with college email ID and password. | High |
| FR2 | The system shall support three roles: Student/Volunteer, Maintenance Staff and Admin. | High |
| FR3 | The admin shall be able to add, edit and deactivate sites with ID, name, type, location and QR code. | High |
| FR4 | The system shall open the log form for the correct site when its QR code is scanned. | High |
| FR5 | The user shall be able to enter checklist values (colour, smell, floating waste, blockage, stagnation, mosquito larvae, pH, turbidity) and upload one photo. | High |
| FR6 | The system shall calculate a health score from 0 to 10 and mark the site as Good (8-10), Moderate (5-7) or Poor (0-4). | High |
| FR7 | The system shall create a complaint automatically when a site is marked Poor, if no open complaint already exists for it. | High |
| FR8 | The admin shall be able to assign a complaint to a maintenance staff member. | High |
| FR9 | The staff member shall be able to update complaint status and add remarks and an after-work photo. | High |
| FR10 | The system shall escalate a complaint to the facility in-charge if it is not resolved within 48 hours. | Medium |
| FR11 | The system shall send email alerts for new, assigned and escalated complaints. | Medium |
| FR12 | The system shall show a dashboard with colour coded site list and campus map. | Medium |
| FR13 | The system shall generate monthly reports and a list of sites with repeat problems. | Medium |
| FR14 | The system shall keep the full log history of every site. | High |

## Non-functional requirements

- **Usability:** a log entry should take less than one minute. Pages must work on a mobile phone screen.
- **Performance:** pages should load within 3 seconds on campus Wi-Fi. The system should handle about 100 users at the same time.
- **Security:** passwords stored as hashes, role based access, HTTPS, and only admin can delete or edit sites.
- **Reliability:** daily backup of the database. A failed email should not stop the complaint from being saved.
- **Storage:** photos are compressed to below 1 MB before saving.
- **Maintainability:** code split into modules with comments, and a README for setup.
- **Accessibility:** readable font size, good colour contrast, and status shown with text along with colour.

## Health score rule

The score starts at 10 and points are reduced for each problem found.

| Checklist item | Condition | Points reduced |
|---|---|---|
| Blockage | Drain blocked or water not flowing | 3 |
| Mosquito larvae | Larvae seen in water | 3 |
| Stagnation | Water standing for more than a day | 2 |
| Smell | Bad smell present | 2 |
| Floating waste | Plastic or garbage in water | 1 |
| Colour | Dark or unusual colour | 1 |
| pH | Outside 6.5 to 8.5 | 1 |
| Turbidity | Very turbid | 1 |

If the total goes below zero it is taken as zero. Score 8–10 is Good, 5–7 is Moderate and 0–4 is Poor.

## Assumptions

- Campus Wi-Fi or mobile data is available near most sites.
- The facility department agrees to assign staff and respond to complaints.
- QR code stickers can be printed and fixed near each site.
- pH strips and a simple turbidity chart are available from the chemistry lab.
- A college server or a virtual machine is available for hosting. For the demo, a free hosting service can be used.

## Traceability: requirement → implementation → tests

| ID | Implemented in | Verified by |
|---|---|---|
| FR1 | `backend/app/auth/routes.py`, `frontend/src/features/auth/` | `backend/tests/test_auth_sites_reports.py` (register, login, domain rule, refresh, logout) |
| FR2 | `backend/app/utils/auth.py` (`roles_required`), `frontend/src/app/guards.tsx` | `test_students_get_403`, `test_staff_cannot_manage_users_or_sites` |
| FR3 | `backend/app/sites/routes.py`, `backend/app/services/qr.py`, `frontend/src/features/sites/SitesAdminPage.tsx` | `test_site_ids_generated_per_type_and_qr`, `test_site_validation_and_deactivation` |
| FR4 | `frontend/src/features/logs/ScanPage.tsx` (`parseScanned`), route `/log/:siteId` | `frontend/src/features/logs/scan.test.ts`, `test_unknown_site_saves_nothing` |
| FR5 | `backend/app/logs/routes.py`, `backend/app/services/images.py`, `frontend/src/features/logs/LogFormPage.tsx` | `backend/tests/test_logs.py` (required fields, 5 MB limit, non-image, compression) |
| FR6 | `backend/app/services/health_score.py`, mirrored in `frontend/src/lib/score.ts` | `backend/tests/test_health_score.py`, `frontend/src/lib/score.test.ts` |
| FR7 | `backend/app/services/log_service.py` | `test_poor_log_raises_complaint_and_emails_admins`, `test_no_duplicate_complaint_while_open` |
| FR8 | `backend/app/services/complaint_fsm.py`, `frontend/src/features/complaints/ComplaintsPage.tsx` | `test_api_lifecycle_and_409`, Playwright `e2e/complaint-lifecycle.spec.ts` |
| FR9 | `backend/app/complaints/routes.py`, `frontend/src/features/complaints/MyTasksPage.tsx` | `test_resolve_needs_photo_and_remarks`, Playwright e2e |
| FR10 | `backend/app/services/escalation.py`, `.github/workflows/cron.yml`, `backend/run_scheduler.py` | `test_escalation_after_48h`, `test_cron_endpoints_require_secret` |
| FR11 | `backend/app/services/notifications.py`, `backend/app/templates/email/` | `test_email_failure_does_not_block_complaint_then_retry`, `test_email_retry_stops_after_five_attempts` |
| FR12 | `backend/app/dashboard/routes.py`, `frontend/src/features/dashboard/`, `frontend/src/features/map/` | `test_dashboard_summary` |
| FR13 | `backend/app/reports/routes.py`, `frontend/src/features/reports/ReportsPage.tsx` | `test_monthly_report_repeat_spot_excludes_invalid_logs` |
| FR14 | `backend/app/sites/routes.py` (`/sites/<id>/logs`), `frontend/src/features/sites/SiteHistoryPage.tsx` | `test_admin_invalidates_log_and_site_status_recomputed` |
