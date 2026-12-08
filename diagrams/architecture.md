# Architecture and deployment

A three layer client–server architecture (presentation, application and data), with email and photo storage as external services. This matches the deployed system described in [DEPLOYMENT.md](../DEPLOYMENT.md).

```mermaid
flowchart TB
  subgraph P["Presentation layer — user's phone or laptop"]
    CAM["Phone camera<br/>(QR code scan, html5-qrcode)"]
    PWA["React PWA<br/>log form · dashboard · map · reports<br/>offline log queue (IndexedDB)"]
    CAM -- "site ID" --> PWA
  end

  subgraph V["Vercel"]
    CDN["Static hosting + CDN<br/>rewrites /api/* to the API"]
  end

  subgraph A["Application layer — Render (Docker, Gunicorn)"]
    API["Flask REST API /api/v1"]
    AUTH["Login and user module"]
    SITE["Site and log module"]
    SCORE["Health score module"]
    COMP["Complaint module<br/>(state machine)"]
    REP["Report and dashboard module"]
    API --- AUTH & SITE & SCORE & COMP & REP
  end

  subgraph D["Data layer"]
    DB[("TiDB Cloud<br/>(MySQL-compatible)<br/>users · sites · health_logs ·<br/>complaints · complaint_history ·<br/>email_queue · notifications")]
  end

  subgraph X["External services"]
    CLD["Cloudinary<br/>photos and QR images"]
    MAIL["Brevo SMTP<br/>alert emails"]
    GHA["GitHub Actions<br/>hourly escalation · 10-min email retry ·<br/>daily backup"]
  end

  PWA <-- "HTTPS (same origin)" --> CDN
  CDN <-- "HTTPS /api/*" --> API
  SITE & AUTH & COMP & REP -- "SQL (TLS)" --> DB
  SITE -- "compressed photos" --> CLD
  COMP -- "alerts via email_queue" --> MAIL
  GHA -- "POST /api/v1/cron/* (secret header)" --> API
```

**Self-hosted alternative** (college server, as in the original plan): Nginx serves the React build and reverse-proxies `/api` to Gunicorn; MySQL and the photo folder are on the same machine; a separate scheduler process runs the jobs. See `deploy/docker-compose.prod.yml`.
