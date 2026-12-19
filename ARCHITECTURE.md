# ActionTrack — System Design, Functionalities & Scalable Architecture

This document explains how **ActionTrack** is designed, how its features work, and how the architecture scales cleanly.

---

## 1. System Design

### Problem Being Solved
Important decisions from meetings often fail to become completed work because action items, ownership, and deadlines get lost in unstructured notes.

### Design Principles
1. **Simple 3-Step Core Workflow**:
   - **Capture**: Paste raw meeting notes (structured or unstructured).
   - **Review**: Automatically extract tasks, owners, teams, and deadlines, then review or edit before saving.
   - **Track**: Manage tasks across **To Do**, **In Progress**, and **Completed** with clear overdue alerts.
2. **Clear Ownership & Accountability**:
   - Every task tracks **Owner** (who executes it), **Assigned By** (who gave it), **Team**, and **Deadline**.
   - Every change is saved in an **Activity History** log so nothing gets lost silently.
3. **Zero-Dependency Reliability**:
   - Note extraction works locally using a fast deterministic pattern engine (no API key required) and can optionally use Gemini AI when `GEMINI_API_KEY` is provided.

---

## 2. Core Functionalities

### A. Meeting Notes to Structured Tasks (`src/lib/extractor.ts`)
- **Agenda Detection**: Automatically reads `Agenda:`, `Meeting:`, or `# Heading` lines.
- **Smart Extraction**: Detects action items from bullets (`-`, `*`), numbered lists (`1.`), checkboxes (`[ ]`), `@owner` mentions, `Owner: Name`, `Name to/will ...`, `[Team]` tags, `#high`/`urgent` priorities, and dates (`2026-12-25`, `tomorrow`, `by Friday`, `next week`, `EOD`).
- **Draft Review**: Users can edit extracted titles, owners, teams, and deadlines before adding them to the tracker.

### B. Task Management & Progress Tracking (`src/app/page.tsx`, `src/components/TaskModal.tsx`)
- **Progress Overview**: Shows a live completion progress bar (`% completed`) and clickable summary cards for **All Tasks**, **To Do**, **In Progress**, **Completed**, and **Overdue**.
- **Board & List Views**: Switch between a 3-column Kanban board (*To Do*, *In Progress*, *Completed*) and a clean SaaS table view.
- **Full Editing**: Edit task **details, owner, assigned by, team, deadline, status, and priority** from the edit modal or change status inline in one click.
- **Fast Filtering**: Filter tasks by status, overdue state, owner, team, or keyword search.

### C. Activity History (`src/components/HistoryModal.tsx`)
- Records when a task was created, who updated its status, and what fields changed (`status`, `owner`, `deadline`, `details`, `team`).

---

## 3. System Architecture & Scalability

### High-Level Flow
```text
Browser UI (Next.js React, Light SaaS)
   │
   ▼
REST API Routes (Next.js App Router + Zod Validation)
   ├── POST /api/notes/process   ──▶ Hybrid Extractor (Pattern Engine + Optional Gemini AI)
   ├── GET/POST /api/tasks       ──▶ Indexed SQLite Queries & Batch Creation
   ├── PATCH/DELETE /api/tasks/[id] ──▶ Task Updates + Diff Audit Logging
   └── GET /api/tasks/[id]/history  ──▶ Per-Task Activity Timeline
   │
   ▼
SQLite Database (Node built-in node:sqlite in WAL mode)
   ├── meetings
   ├── tasks
   └── task_history
```

### Database Indexing for Fast Queries (`src/lib/db.ts`)
To keep filtering, searching, and overdue checks fast as tasks grow, the database uses **WAL mode** (`PRAGMA journal_mode = WAL`) and **B-Tree indexes**:
- `idx_tasks_status` on `tasks(status)` — fast status counts and column queries.
- `idx_tasks_status_deadline` on `tasks(status, deadline)` — instant **Overdue** lookup (`status != 'completed' AND deadline < today`).
- `idx_tasks_assigned_to` on `tasks(assigned_to)` — fast filtering by owner.
- `idx_tasks_team` on `tasks(team)` — fast filtering by team.
- `idx_tasks_meeting_id` on `tasks(meeting_id)` — fast lookup by meeting.
- `idx_history_task_id` on `task_history(task_id, created_at DESC)` — fast activity timeline loading.

### Security Measures
- **Input Validation (`src/lib/validation.ts`)**: All API payloads are validated with `zod` (string length limits, valid status/priority enums, and `YYYY-MM-DD` date format checks).
- **SQL Injection Protection**: Every database query uses parameterized prepared statements (`StatementSync`).
- **HTTP Security Headers (`next.config.ts`)**: Enforces `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

### How This Scales in Production
1. **Database Upgrade**: All database logic lives in `src/lib/db.ts`. Moving from single-node SQLite to managed **PostgreSQL** (keeping the same schema and indexes, plus `GIN` trigram indexes for search) requires updating only `db.ts`.
2. **Async AI Processing**: Very long meeting transcripts can be processed via a background job queue while keeping the fast deterministic parser as an instant fallback.
3. **Multi-Team Workspaces**: Adding a `workspace_id` column and composite indexes `(workspace_id, status, deadline)` supports multiple isolated organizations with fast query performance.
