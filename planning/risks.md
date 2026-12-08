# Risks

From the CCA report, section 4.5 (Table 8). The last column shows where each mitigation exists in the built portal.

| Risk | Chance | Impact | How we will handle it | In the built system |
|---|---|---|---|---|
| Members busy during internal exams | High | Medium | Keep buffer days and plan lighter work in exam weeks | Planning only (schedule in [wbs-and-schedule.md](wbs-and-schedule.md)) |
| Staff do not update complaint status | Medium | High | Escalation after 48 hours and simple status buttons | Hourly escalation job; one-tap Start / Mark resolved buttons on My Tasks |
| Wrong or fake logs by users | Medium | Medium | Photo is required, login needed, admin can mark a log invalid | Photo required by the API; login required; admin "Mark invalid" excludes a log from scores and reports |
| College server not available | Medium | Medium | Use a free hosting service for the demo | Free-tier deployment (Vercel, Render, TiDB Cloud) in [DEPLOYMENT.md](../DEPLOYMENT.md); self-hosted option kept |
| Data loss | Low | High | Daily database backup and code on GitHub | Daily backup workflow (`.github/workflows/backup.yml`); `deploy/backup.sh` for self-hosting |
| New feature requests (scope creep) | Medium | Medium | Note them as future work, finish planned increments first | Future work listed in the report |
| Weak network near some sites | Medium | Low | Allow user to fill the form and submit when network is back | Offline log queue: saved on the phone and uploaded automatically when back online |
