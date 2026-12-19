# ActionTrack — Meeting Action Tracker

A minimalist, light-mode SaaS application that converts raw meeting notes into structured, trackable tasks with clear ownership, deadlines, overdue alerts, and an activity history.

## Key Features
- **Meeting Notes Extraction**: Paste unstructured or structured notes (`@owner`, `Owner: Name`, `Name to ...`, `[Team]`, `#high`, ISO or relative deadlines like `by Friday` or `tomorrow`) to extract tasks, owners, teams, deadlines, and priority. Uses a zero-dependency deterministic pattern engine by default, with optional `GEMINI_API_KEY` enhancement.
- **Structured Task Management**: Displays **Title**, **Details**, **Owner**, **Assigned By**, **Team**, **Deadline**, **Priority**, and **Status** in both **Board** and **List** views, with inline status switching and full modal editing.
- **Progress & Overdue Tracking**: Distinguishes **To Do**, **In Progress**, and **Completed** tasks with a live completion progress bar and highlights **Overdue** items.
- **Activity History**: Tracks task creation, edits, and status updates in `task_history`.
- **Indexed SQLite Storage**: Uses Node's built-in `node:sqlite` (`DatabaseSync`) in WAL mode with B-Tree indexes on `status`, `assigned_to`, `deadline`, `team`, `meeting_id`, `(status, deadline)`, and `(task_id, created_at DESC)`.
- **Security**: Parameterized SQL queries, strict `zod` schema validation on all API inputs, and HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

## Project Structure
```text
src/
├── app/
│   ├── api/
│   │   ├── health/route.ts             # Health check endpoint
│   │   ├── notes/process/route.ts      # Meeting note extraction endpoint
│   │   └── tasks/
│   │       ├── route.ts                # List (indexed filters) & create/batch-save tasks
│   │       └── [id]/
│   │           ├── route.ts            # Update & delete task
│   │           └── history/route.ts    # Per-task activity history
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                        # Main SaaS workspace (Board & List views)
├── components/
│   ├── HistoryModal.tsx                # Task activity timeline modal
│   └── TaskModal.tsx                   # Create/edit task modal
└── lib/
    ├── actor.ts                        # Request user helper
    ├── db.ts                           # SQLite schema, indexes & queries
    ├── extractor.ts                    # Hybrid note extraction engine
    ├── types.ts                        # Shared TypeScript interfaces
    └── validation.ts                   # Zod validation schemas
```

## Run Locally
Requires **Node.js 22+** (for built-in `node:sqlite`).

```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## Production Build
```bash
npm run build
npm start
```
