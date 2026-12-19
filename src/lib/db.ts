import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  Meeting,
  Task,
  TaskHistoryEntry,
  TaskPriority,
  TaskStats,
  TaskStatus,
} from "./types";

let dbInstance: DatabaseSync | null = null;

function resolveDbPath(): string {
  if (process.env.DATABASE_PATH) {
    return process.env.DATABASE_PATH;
  }
  const localDir = path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return path.join(localDir, "tracker.db");
  } catch {
    return "/tmp/meeting-action-tracker.db";
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = resolveDbPath();
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -16000;
    PRAGMA temp_store = MEMORY;
    PRAGMA mmap_size = 67108864;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      raw_notes TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      meeting_id TEXT REFERENCES meetings(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      assigned_to TEXT NOT NULL DEFAULT 'Unassigned',
      assigned_by TEXT NOT NULL DEFAULT 'Team',
      team TEXT NOT NULL DEFAULT 'General',
      deadline TEXT,
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'completed')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS task_history (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline);
    CREATE INDEX IF NOT EXISTS idx_tasks_team ON tasks(team);
    CREATE INDEX IF NOT EXISTS idx_tasks_meeting_id ON tasks(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status_deadline ON tasks(status, deadline);
    CREATE INDEX IF NOT EXISTS idx_history_task_id ON task_history(task_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_meetings_created_at ON meetings(created_at DESC);
  `);

  seedInitialData(db);
  dbInstance = db;
  return db;
}

function daysFromToday(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function seedInitialData(db: DatabaseSync) {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM tasks").get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const meetingId = crypto.randomUUID();

  db.prepare(
    `INSERT INTO meetings (id, title, raw_notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    meetingId,
    "Weekly Product & Engineering Sync",
    [
      "Agenda: Q4 Release Readiness & Action Items",
      "- @Roshan to finalize API rate-limiting and DB indexes by " + daysFromToday(-1) + " [Backend] #high",
      "- @Priya will design the minimalist light-mode task board by " + daysFromToday(2) + " [Design]",
      "- @Alex to set up automated deployment pipeline by " + daysFromToday(5) + " [DevOps]",
      "- @Roshan completed initial schema design and validation rules [Backend]",
    ].join("\n"),
    "Roshan",
    now
  );

  const seedTasks: Array<{
    title: string;
    details: string;
    assigned_to: string;
    assigned_by: string;
    team: string;
    deadline: string | null;
    status: TaskStatus;
    priority: TaskPriority;
  }> = [
    {
      title: "Finalize API rate-limiting and DB indexes",
      details: "Add B-Tree indexes on status, deadline, and owner columns for fast filtering.",
      assigned_to: "Roshan",
      assigned_by: "Product Sync",
      team: "Backend",
      deadline: daysFromToday(-1),
      status: "in_progress",
      priority: "high",
    },
    {
      title: "Design minimalist light-mode task board",
      details: "Ensure clean status columns (To Do, In Progress, Completed) with inline editing.",
      assigned_to: "Priya",
      assigned_by: "Roshan",
      team: "Design",
      deadline: daysFromToday(2),
      status: "todo",
      priority: "medium",
    },
    {
      title: "Set up automated deployment pipeline",
      details: "Configure production build and public URL for stakeholder review.",
      assigned_to: "Alex",
      assigned_by: "Roshan",
      team: "DevOps",
      deadline: daysFromToday(5),
      status: "todo",
      priority: "medium",
    },
    {
      title: "Initial schema design and validation rules",
      details: "Defined meetings, tasks, and task_history audit tables with Zod validation.",
      assigned_to: "Roshan",
      assigned_by: "Product Sync",
      team: "Backend",
      deadline: daysFromToday(-2),
      status: "completed",
      priority: "low",
    },
  ];

  const insertTask = db.prepare(
    `INSERT INTO tasks (id, meeting_id, title, details, assigned_to, assigned_by, team, deadline, status, priority, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertHistory = db.prepare(
    `INSERT INTO task_history (id, task_id, actor_name, action, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const t of seedTasks) {
    const taskId = crypto.randomUUID();
    insertTask.run(
      taskId,
      meetingId,
      t.title,
      t.details,
      t.assigned_to,
      t.assigned_by,
      t.team,
      t.deadline,
      t.status,
      t.priority,
      now,
      now
    );
    insertHistory.run(
      crypto.randomUUID(),
      taskId,
      t.assigned_by,
      "created",
      `Assigned to ${t.assigned_to} (${t.team})`,
      now
    );
  }
}

export interface TaskFilter {
  status?: TaskStatus | "all" | "overdue";
  search?: string;
  owner?: string;
  team?: string;
  meeting_id?: string;
}

export function listTasks(filter: TaskFilter = {}): { tasks: Task[]; stats: TaskStats } {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const conditions: string[] = [];
  const params: Array<string> = [];

  if (filter.status === "overdue") {
    conditions.push("t.status != 'completed' AND t.deadline IS NOT NULL AND t.deadline < ?");
    params.push(today);
  } else if (filter.status && filter.status !== "all") {
    conditions.push("t.status = ?");
    params.push(filter.status);
  }

  if (filter.owner && filter.owner !== "all") {
    conditions.push("LOWER(t.assigned_to) = LOWER(?)");
    params.push(filter.owner);
  }

  if (filter.team && filter.team !== "all") {
    conditions.push("LOWER(t.team) = LOWER(?)");
    params.push(filter.team);
  }

  if (filter.meeting_id && filter.meeting_id !== "all") {
    conditions.push("t.meeting_id = ?");
    params.push(filter.meeting_id);
  }

  if (filter.search && filter.search.trim()) {
    const q = `%${filter.search.trim().toLowerCase()}%`;
    conditions.push(
      "(LOWER(t.title) LIKE ? OR LOWER(t.details) LIKE ? OR LOWER(t.assigned_to) LIKE ? OR LOWER(t.team) LIKE ?)"
    );
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sql = `
    SELECT
      t.*,
      m.title AS meeting_title
    FROM tasks t
    LEFT JOIN meetings m ON t.meeting_id = m.id
    ${whereClause}
    ORDER BY
      CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END ASC,
      CASE WHEN t.deadline IS NULL THEN 1 ELSE 0 END ASC,
      t.deadline ASC,
      t.created_at DESC
  `;

  const tasks = db.prepare(sql).all(...params) as unknown as Task[];

  const statsRow = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END) AS todo,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status != 'completed' AND deadline IS NOT NULL AND deadline < ? THEN 1 ELSE 0 END) AS overdue
      FROM tasks`
    )
    .get(today) as Record<string, number | null>;

  const stats: TaskStats = {
    total: Number(statsRow.total ?? 0),
    todo: Number(statsRow.todo ?? 0),
    in_progress: Number(statsRow.in_progress ?? 0),
    completed: Number(statsRow.completed ?? 0),
    overdue: Number(statsRow.overdue ?? 0),
  };

  return { tasks, stats };
}

export function createMeeting(input: {
  title: string;
  raw_notes: string;
  created_by: string;
}): Meeting {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO meetings (id, title, raw_notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, input.title, input.raw_notes, input.created_by, now);

  return {
    id,
    title: input.title,
    raw_notes: input.raw_notes,
    created_by: input.created_by,
    created_at: now,
  };
}

export function listMeetings(): Meeting[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM meetings ORDER BY created_at DESC LIMIT 25")
    .all() as unknown as Meeting[];
}

export function createTask(
  input: {
    meeting_id?: string | null;
    title: string;
    details?: string;
    assigned_to?: string;
    assigned_by?: string;
    team?: string;
    deadline?: string | null;
    status?: TaskStatus;
    priority?: TaskPriority;
  },
  actor: { name: string }
): Task {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cleanDeadline = input.deadline && input.deadline.trim() !== "" ? input.deadline.trim() : null;

  const task: Task = {
    id,
    meeting_id: input.meeting_id ?? null,
    title: input.title,
    details: input.details ?? "",
    assigned_to: input.assigned_to || "Unassigned",
    assigned_by: input.assigned_by || actor.name,
    team: input.team || "General",
    deadline: cleanDeadline,
    status: input.status ?? "todo",
    priority: input.priority ?? "medium",
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO tasks (id, meeting_id, title, details, assigned_to, assigned_by, team, deadline, status, priority, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    task.id,
    task.meeting_id,
    task.title,
    task.details,
    task.assigned_to,
    task.assigned_by,
    task.team,
    task.deadline,
    task.status,
    task.priority,
    task.created_at,
    task.updated_at
  );

  db.prepare(
    `INSERT INTO task_history (id, task_id, actor_name, action, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    task.id,
    actor.name,
    "created",
    `Created task assigned to ${task.assigned_to}${task.deadline ? ` (due ${task.deadline})` : ""}`,
    now
  );

  return task;
}

export function updateTask(
  id: string,
  updates: Partial<{
    title: string;
    details: string;
    assigned_to: string;
    assigned_by: string;
    team: string;
    deadline: string | null;
    status: TaskStatus;
    priority: TaskPriority;
  }>,
  actor: { name: string }
): Task | null {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id) as unknown as
    | Task
    | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextDeadline =
    updates.deadline !== undefined
      ? updates.deadline && updates.deadline.trim() !== ""
        ? updates.deadline.trim()
        : null
      : existing.deadline;

  const next: Task = {
    ...existing,
    title: updates.title ?? existing.title,
    details: updates.details ?? existing.details,
    assigned_to: updates.assigned_to ?? existing.assigned_to,
    assigned_by: updates.assigned_by ?? existing.assigned_by,
    team: updates.team ?? existing.team,
    deadline: nextDeadline,
    status: updates.status ?? existing.status,
    priority: updates.priority ?? existing.priority,
    updated_at: now,
  };

  db.prepare(
    `UPDATE tasks
     SET title = ?, details = ?, assigned_to = ?, assigned_by = ?, team = ?, deadline = ?, status = ?, priority = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    next.title,
    next.details,
    next.assigned_to,
    next.assigned_by,
    next.team,
    next.deadline,
    next.status,
    next.priority,
    next.updated_at,
    id
  );

  const changes: string[] = [];
  if (existing.status !== next.status) {
    changes.push(`status: ${existing.status} → ${next.status}`);
  }
  if (existing.assigned_to !== next.assigned_to) {
    changes.push(`owner: ${existing.assigned_to} → ${next.assigned_to}`);
  }
  if (existing.deadline !== next.deadline) {
    changes.push(`deadline: ${existing.deadline ?? "none"} → ${next.deadline ?? "none"}`);
  }
  if (existing.title !== next.title || existing.details !== next.details) {
    changes.push("updated details");
  }
  if (existing.team !== next.team) {
    changes.push(`team: ${existing.team} → ${next.team}`);
  }

  if (changes.length > 0) {
    db.prepare(
      `INSERT INTO task_history (id, task_id, actor_name, action, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      id,
      actor.name,
      existing.status !== next.status ? "status_changed" : "edited",
      changes.join("; "),
      now
    );
  }

  return next;
}

export function deleteTask(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  return result.changes > 0;
}

export function getTaskHistory(taskId: string): TaskHistoryEntry[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM task_history WHERE task_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(taskId) as unknown as TaskHistoryEntry[];
}
