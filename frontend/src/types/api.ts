export type DomainRead = {
  id: number;
  name: string;
  user_id: number;
  exclude_from_neglect: boolean;
};

export type EnergyTier = "low" | "medium" | "high";

export type EnergyLogRead = {
  id: number;
  tier: EnergyTier;
  tags: string[];
  logged_at: string;
};

export type DomainRecentLoad = {
  tasks_completed: number;
  completed_task_minutes: number;
  scheduled_event_minutes: number;
};

export type DomainActivityTelemetry = {
  domain_id: number;
  domain_name: string;
  days_since_last_completed_activity: number | null;
  recent_load: DomainRecentLoad;
  neglected: boolean;
};

export type DomainActivityListRead = {
  items: DomainActivityTelemetry[];
};

export type RecurrenceEditScope = "occurrence" | "future" | "series";

export type TaskOverduePolicy = "keep_overdue" | "skip_expired" | "carry_forward";

export type EventRead = {
  id: number;
  title: string;
  start_at: string;
  end_at: string;
  is_recurring: boolean;
  rrule: string | null;
  timezone: string | null;
  recurrence_until: string | null;
  block_kind?: string | null;
  domain_id: number;
  user_id: number;
  objective_ids: number[];
  series_id: number | null;
  occurrence_start_at: string | null;
};

export type EventCreate = Omit<EventRead, "id" | "user_id" | "series_id" | "occurrence_start_at">;

export type EventUpdate = Partial<EventCreate>;

export type EventDetailRead = EventRead & {
  linked_tasks: TaskRead[];
};

export type TaskStatus = "active" | "completed" | "cancelled";

export type TaskRead = {
  id: number;
  name: string;
  planned_for: string;
  due_at: string;
  status: TaskStatus;
  completed_at: string | null;
  is_recurring: boolean;
  rrule: string | null;
  timezone: string | null;
  recurrence_until: string | null;
  estimated_duration_minutes: number | null;
  overdue_policy: TaskOverduePolicy;
  energy_level: "low" | "medium" | "high" | null;
  user_id: number;
  domain_id: number;
  event_id: number | null;
  objective_id: number | null;
  series_id: number | null;
  occurrence_date: string | null;
};

export type TaskCreate = Omit<
  TaskRead,
  "id" | "user_id" | "completed_at" | "series_id" | "occurrence_date"
>;

export type TaskUpdate = Partial<TaskCreate>;

export type ObjectiveStatus = "active" | "paused" | "completed" | "cancelled";

export type ObjectiveRead = {
  id: number;
  title: string;
  target_date: string | null;
  status: ObjectiveStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  domain_id: number;
  user_id: number;
};

export type ObjectiveCreate = {
  title: string;
  target_date?: string | null;
  status?: ObjectiveStatus;
  domain_id: number;
};

export type ObjectiveUpdate = Partial<ObjectiveCreate>;

export type DomainCoverageItem = {
  domain_id: number;
  domain_name: string;
  scheduled_event_minutes: number;
  planned_task_count: number;
  planned_task_minutes: number;
};

export type ObjectiveActivityItem = {
  objective_id: number;
  objective_title: string;
  domain_id: number;
  planned_task_count: number;
  completed_task_count: number;
  scheduled_event_count: number;
  scheduled_event_minutes: number;
};

export type BundledBlockItem = {
  event_id: number;
  title: string;
  start_at: string;
  end_at: string;
  domain_id: number;
  tasks: TaskRead[];
};

export type DailyWorkspaceRead = {
  date: string;
  today: TaskRead[];
  overdue: TaskRead[];
  completed: TaskRead[];
  bundled_blocks: BundledBlockItem[];
  domain_coverage: DomainCoverageItem[];
  objective_activity: ObjectiveActivityItem[];
};

export type DomainAllocationItem = {
  domain_id: number;
  domain_name: string;
  scheduled_event_minutes: number;
  tasks_planned: number;
  tasks_completed: number;
  planned_task_minutes: number;
};

export type ObjectiveWarningItem = {
  objective_id: number;
  objective_title: string;
  domain_id: number;
  warning_type: string;
  message: string;
};

export type WeeklyReviewRead = {
  week_start: string;
  week_end: string;
  domain_allocation: DomainAllocationItem[];
  carry_forward: TaskRead[];
  objective_warnings: ObjectiveWarningItem[];
};

export type CompletedObjectiveItem = {
  objective_id: number;
  title: string;
  domain_id: number;
  completed_at: string;
};

export type ObjectiveWeeklyActivity = {
  objective_id: number;
  objective_title: string;
  domain_id: number;
  week_start: string;
  planned_task_count: number;
  completed_task_count: number;
};

export type DomainWeeklyCompletions = {
  domain_id: number;
  domain_name: string;
  week_start: string;
  completed_task_count: number;
};

export type PlanningProgressRead = {
  weeks: number;
  recently_completed_objectives: CompletedObjectiveItem[];
  objective_weekly_activity: ObjectiveWeeklyActivity[];
  domain_weekly_completions: DomainWeeklyCompletions[];
};

export type LoginResponse = {
  authenticated: boolean;
  token_type: string;
};

export type RegistrationMode = "disabled" | "open" | "invite";

export type RegistrationInfoRead = {
  mode: RegistrationMode;
};

export type RegisterRequest = {
  username: string;
  email: string;
  password: string;
  invite_token?: string | null;
};

export type UserRead = {
  id: number;
  username: string;
  email: string;
};

export type ImportCandidateRead = {
  client_key: string;
  title: string;
  start_at: string;
  end_at: string;
  weekdays: string[];
  recurrence_until: string;
  timezone: string;
  rrule: string;
  rrule_human: string;
  domain_id: number | null;
  source_snippet: string;
  source_page?: number | null;
  source_filename?: string | null;
  confidence: number;
  warnings: string[];
  duplicate_of_event_id: number | null;
  included: boolean;
  unresolved: boolean;
};

export type ScheduleFormatHint = "auto" | "plain" | "csv";

export type ScheduleParseRequest = {
  text: string;
  default_year: number;
  timezone: string;
  term_start?: string | null;
  term_end?: string | null;
  format_hint?: ScheduleFormatHint;
};

export type FormatIssueRead = {
  line_number: number;
  snippet: string;
  code: string;
  message: string;
  help_section: string;
};

export type ScheduleParseResponse = {
  candidates: ImportCandidateRead[];
  format_issues: FormatIssueRead[];
};

export type ScheduleImportRequest = {
  candidates: Array<{
    client_key: string;
    title: string;
    start_at: string;
    end_at: string;
    weekdays: string[];
    recurrence_until: string;
    timezone: string;
    domain_id: number;
    included: boolean;
  }>;
};

export type ScheduleImportResult = {
  imported: number;
  skipped: number;
  duplicate: number;
  unresolved: number;
};
