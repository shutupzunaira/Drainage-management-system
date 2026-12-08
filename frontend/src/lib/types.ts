export type Role = "Student" | "Staff" | "Admin";
export type Status = "Good" | "Moderate" | "Poor";
export type Turbidity = "Clear" | "Slightly turbid" | "Very turbid";
export type SiteType = "Open drain" | "Storm water drain" | "Manhole" | "Sump" | "Rainwater pit" | "Pond";
export type ComplaintStatus =
  | "Open"
  | "Assigned"
  | "In Progress"
  | "Escalated"
  | "Resolved"
  | "Reopened"
  | "Closed";
export type ComplaintEvent = "assign" | "start" | "escalate" | "reassign" | "resolve" | "verify" | "reject" | "restart";

export const SITE_TYPES: SiteType[] = ["Open drain", "Storm water drain", "Manhole", "Sump", "Rainwater pit", "Pond"];
export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  "Open",
  "Assigned",
  "In Progress",
  "Escalated",
  "Resolved",
  "Reopened",
  "Closed",
];

export interface User {
  user_id: number;
  name: string;
  email_id: string;
  role: Role;
  department: string | null;
  is_active: boolean;
  created_at: string;
  log_count?: number;
  open_tasks?: number;
}

export interface UserBrief {
  user_id: number;
  name: string;
  role: Role;
}

export interface Site {
  site_id: string;
  site_name: string;
  site_type: SiteType;
  location: string;
  latitude: number;
  longitude: number;
  qr_code: string | null;
  current_status: Status | null;
  is_active: boolean;
  created_at: string;
  last_log_at: string | null;
  needs_log: boolean;
  open_complaint: { complaint_id: number; status: ComplaintStatus } | null;
  log_url: string;
}

export interface HealthLog {
  log_id: number;
  site_id: string;
  user_id: number;
  date_time: string;
  colour_abnormal: boolean;
  smell: boolean;
  floating_waste: boolean;
  blockage: boolean;
  stagnation: boolean;
  larvae: boolean;
  ph_value: number;
  turbidity: Turbidity;
  photo_path: string | null;
  remarks: string | null;
  health_score: number;
  status: Status;
  is_valid: boolean;
  complaint_id: number | null;
  user?: UserBrief;
  site?: { site_id: string; site_name: string; site_type: SiteType };
}

export interface ComplaintHistory {
  id: number;
  complaint_id: number;
  from_status: ComplaintStatus | null;
  to_status: ComplaintStatus;
  changed_by: number | null;
  changed_by_name: string;
  remarks: string | null;
  changed_at: string;
}

export interface Complaint {
  complaint_id: number;
  site_id: string;
  site: Pick<Site, "site_id" | "site_name" | "site_type" | "location" | "current_status"> | null;
  log_id: number;
  assigned_to: number | null;
  assignee: UserBrief | null;
  status: ComplaintStatus;
  created_at: string;
  due_at: string;
  escalated_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  remarks: string | null;
  after_photo_path: string | null;
  before_photo_path: string | null;
  health_score: number | null;
  allowed_events: ComplaintEvent[];
  history?: ComplaintHistory[];
  logs?: HealthLog[];
}

export interface Transition {
  event: ComplaintEvent;
  from: ComplaintStatus[];
  to: ComplaintStatus;
  actor: "Admin" | "Staff" | "System";
  label: string;
}

export interface AppNotification {
  id: number;
  title: string;
  body: string | null;
  link: string | null;
  kind: string;
  is_read: boolean;
  created_at: string;
}

export interface PublicStats {
  sites_monitored: number;
  logs_this_month: number;
  logs_total: number;
  issues_resolved: number;
  status: Record<Status, number>;
}

export interface PublicConfig {
  college_email_domains: string[];
  map_center: { lat: number; lng: number };
  sla_hours: number;
  needs_log_days: number;
  max_photo_mb: number;
  score_rule: { key: string; label: string; points: number }[];
  demo_reset_enabled: boolean;
}

export interface DashboardSummary {
  kpis: {
    total_sites: number;
    good: number;
    moderate: number;
    poor: number;
    unlogged: number;
    open_complaints: number;
    escalated_complaints: number;
    awaiting_verification: number;
    logs_this_week: number;
    avg_resolution_hours: number | null;
  };
  status_distribution: { status: Status | "Unlogged"; count: number }[];
  logs_per_day: { date: string; total: number; Good: number; Moderate: number; Poor: number }[];
  complaints_by_status: { status: ComplaintStatus; count: number }[];
  score_trend: { week_start: string; avg_score: number | null; logs: number }[];
  needs_log_days: number;
  generated_at: string;
}

export interface ReportSiteRow {
  site_id: string;
  site_name: string;
  site_type: SiteType | null;
  location: string | null;
  current_status: Status | null;
  logs: number;
  avg_score: number | null;
  good: number;
  moderate: number;
  poor: number;
  complaints_raised: number;
  complaints_resolved: number;
  escalations: number;
  resolved_late: number;
  avg_resolution_hours: number | null;
  repeat_problem_spot: boolean;
}

export interface MonthlyReport {
  year: number;
  month: number;
  rules: { repeat_min_complaints: number; repeat_min_poor_logs: number; sla_hours: number };
  summary: {
    logs: number;
    sites_logged: number;
    avg_score: number | null;
    status_distribution: Record<Status, number>;
    complaints_raised: number;
    complaints_resolved: number;
    complaints_closed: number;
    complaints_escalated: number;
    resolved_within_sla: number;
    avg_resolution_hours: number | null;
    repeat_problem_spots: number;
  };
  sites: ReportSiteRow[];
  repeat_problem_spots: ReportSiteRow[];
  daily: { date: string; logs: number; poor: number; avg_score: number | null }[];
}

export interface SubmitLogResponse {
  log: HealthLog;
  deductions: { key: string; label: string; points: number }[];
  complaint: Complaint | null;
  complaint_created: boolean;
}

export interface MyLogs {
  items: HealthLog[];
  stats: { total: number; sites: number; poor_reports: number; streak_days: number; active_days: number };
}

export interface StaffOption extends UserBrief {
  department: string | null;
  open_tasks: number;
}
