# Sequence: submitting a health log

Main scenario from report section 5.5 — a student logs drain DR-07, which turns out to be Poor — as implemented in `backend/app/services/log_service.py`.

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant B as Browser (React PWA)
  participant F as Flask API
  participant H as Health score module
  participant DB as Database
  participant ST as Photo storage
  participant E as Email queue / SMTP

  S->>B: Scan QR on DR-07
  B->>F: GET /api/v1/sites/DR-07
  F->>DB: Find active site
  DB-->>F: Site details
  F-->>B: Site header + status
  S->>B: Fill checklist, add photo, submit
  B->>B: Compress photo (< 1 MB), live score preview
  B->>F: POST /api/v1/logs (multipart)
  F->>F: Validate fields and photo (≤ 5 MB, real image)
  F->>ST: Save compressed photo
  F->>H: compute_health_score(checklist)
  H-->>F: score 3, Poor
  F->>DB: BEGIN · insert log · update site status
  alt No open complaint for the site
    F->>DB: Insert complaint (Open, due +48 h) + history
    F->>DB: Queue emails + in-app notifications for admins
  else Open complaint exists
    F->>DB: Link log to the existing complaint
  end
  F->>DB: COMMIT
  F->>E: Try to send queued emails
  F-->>B: 201 — log, score, complaint
  B-->>S: "Log saved · Complaint #N raised"
```

**Alternative and error flows** (report section 5.5):

| Case | What happens |
|---|---|
| Invalid or deactivated site | API returns 404 `invalid_site`; the page shows "Invalid site"; nothing is saved |
| Missing value or photo above 5 MB | API returns 422 with field errors; the form shows them and nothing is saved |
| Open complaint already exists | No new complaint; the log is linked to the existing one |
| Email fails | The complaint is still saved; the retry job tries again every 10 minutes (up to 5 attempts) |
| Database error | The transaction is rolled back, the uploaded photo is deleted, and the user is asked to retry |
| No network | The log and photo are saved on the phone and uploaded automatically when back online |
