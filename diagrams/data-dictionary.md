# Data dictionary

From the CCA report, section 5.4 (Tables 10 and 11), followed by the database tables as implemented (`backend/app/models.py`, `database/schema.sql`).

## Data flows and data stores

| Name | Type | Composition / description |
|---|---|---|
| login details | Data flow | email_id + password |
| user details | Data flow | name + email_id + role + department |
| site details | Data flow | site_id + site_name + site_type + location + latitude + longitude |
| health log entry | Data flow | site_id + colour + smell + floating_waste + blockage + stagnation + larvae + ph_value + turbidity + photo + remarks |
| checklist values | Data flow | log_id + site_id + all checklist items |
| poor site details | Data flow | site_id + log_id + health_score |
| status update | Data flow | complaint_id + new_status + remarks + after_photo |
| notification message | Data flow | to_email + subject + complaint_id + site_id + message |
| D1 Users | Data store | user_id + name + email_id + password_hash + role + is_active |
| D2 Sites | Data store | site_id + site_name + site_type + location + latitude + longitude + qr_code + current_status |
| D3 Health Logs | Data store | log_id + site_id + user_id + date_time + checklist items + photo_path + health_score + is_valid |
| D4 Complaints | Data store | complaint_id + site_id + log_id + assigned_to + status + created_at + due_at + remarks + after_photo_path |
| D5 Photos | Data store | Compressed images stored in Cloudinary (a local folder in development and self-hosted mode); only the URL is kept in the database |

## Important data elements

| Element | Type | Allowed values |
|---|---|---|
| site_id | Text (6) | Type code + number, e.g. DR-07 (drain), MH-03 (manhole), SP-01 (sump), RW-02 (rainwater pit), PD-01 (pond) |
| site_type | Text | Open drain, Storm water drain, Manhole, Sump, Rainwater pit, Pond |
| role | Text | Student, Staff, Admin |
| ph_value | Decimal | 0.0 to 14.0 |
| turbidity | Text | Clear, Slightly turbid, Very turbid |
| health_score | Integer | 0 to 10 |
| current_status | Text | Good, Moderate, Poor (empty until the first log) |
| complaint status | Text | Open, Assigned, In Progress, Escalated, Resolved, Reopened, Closed |
| due_at | Date-time | created_at + 48 hours (reset to +48 h on reassignment) |

## Database tables (as implemented)

```mermaid
erDiagram
  users ||--o{ health_logs : submits
  users ||--o{ complaints : "assigned_to"
  users ||--o{ complaint_history : changed_by
  users ||--o{ notifications : receives
  sites ||--o{ health_logs : has
  sites ||--o{ complaints : has
  health_logs ||--o| complaints : "raises (log_id)"
  complaints ||--o{ health_logs : "links (complaint_id)"
  complaints ||--o{ complaint_history : records
  complaints ||--o{ email_queue : triggers

  users {
    int user_id PK
    string name
    string email_id UK
    string password_hash
    string role
    string department
    bool is_active
    datetime created_at
  }
  sites {
    string site_id PK
    string site_name
    string site_type
    string location
    decimal latitude
    decimal longitude
    string qr_code
    string current_status
    bool is_active
    datetime created_at
  }
  health_logs {
    int log_id PK
    string site_id FK
    int user_id FK
    datetime date_time
    bool colour_abnormal
    bool smell
    bool floating_waste
    bool blockage
    bool stagnation
    bool larvae
    decimal ph_value
    string turbidity
    string photo_path
    string remarks
    int health_score
    string status
    bool is_valid
    int complaint_id FK
  }
  complaints {
    int complaint_id PK
    string site_id FK
    int log_id FK
    int assigned_to FK
    string status
    datetime created_at
    datetime due_at
    datetime escalated_at
    datetime resolved_at
    datetime closed_at
    string remarks
    string after_photo_path
  }
  complaint_history {
    int id PK
    int complaint_id FK
    string from_status
    string to_status
    int changed_by FK
    string remarks
    datetime changed_at
  }
  email_queue {
    int id PK
    string to_email
    string subject
    text body_html
    int complaint_id FK
    string site_id
    int attempts
    bool sent
    text last_error
    datetime created_at
  }
  notifications {
    int id PK
    int user_id FK
    string title
    string body
    string link
    string kind
    bool is_read
    datetime created_at
  }
```

`notifications` is the one table added beyond the report's data model; it backs the in-app notification bell. Indexes exist on `health_logs(site_id, date_time)` and `complaints(site_id, status)`.
