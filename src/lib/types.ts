export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";

export interface Meeting {
  id: string;
  title: string;
  raw_notes: string;
  created_by: string;
  created_at: string;
}

export interface Task {
  id: string;
  meeting_id: string | null;
  meeting_title?: string | null;
  title: string;
  details: string;
  assigned_to: string;
  assigned_by: string;
  team: string;
  deadline: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: string;
  updated_at: string;
}

export interface TaskHistoryEntry {
  id: string;
  task_id: string;
  actor_name: string;
  action: string;
  summary: string;
  created_at: string;
}

export interface ExtractedTaskDraft {
  title: string;
  details: string;
  assigned_to: string;
  assigned_by: string;
  team: string;
  deadline: string | null;
  priority: TaskPriority;
  confidence: "high" | "medium";
}

export interface TaskStats {
  total: number;
  todo: number;
  in_progress: number;
  completed: number;
  overdue: number;
}
