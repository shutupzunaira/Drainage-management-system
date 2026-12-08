# Complaint state machine

Matches report Table 12 and the transition table in `backend/app/services/complaint_fsm.py`. Any other transition is rejected by the API with HTTP 409, and every transition is written to `complaint_history`.

```mermaid
stateDiagram-v2
  [*] --> Open: Site marked Poor (System)
  Open --> Assigned: Admin assigns staff
  Assigned --> InProgress: Staff starts work
  Open --> Escalated: Not resolved in 48 h, unassigned (Scheduler)
  Assigned --> Escalated: Not resolved in 48 h (Scheduler)
  InProgress --> Escalated: Not resolved in 48 h (Scheduler)
  Escalated --> Assigned: In-charge reassigns (due time reset +48 h)
  InProgress --> Resolved: Work done + after-photo (Staff)
  Resolved --> Closed: Admin verifies
  Resolved --> Reopened: Admin rejects (reason required)
  Reopened --> InProgress: Staff restarts
  Closed --> [*]

  state "In Progress" as InProgress
```
