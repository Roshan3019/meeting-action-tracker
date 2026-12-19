"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  History,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import type {
  ExtractedTaskDraft,
  Task,
  TaskStats,
  TaskStatus,
} from "@/lib/types";
import { TaskModal } from "@/components/TaskModal";
import { HistoryModal } from "@/components/HistoryModal";

const SAMPLE_NOTES = `Agenda: Q4 Mobile Launch & Customer Onboarding
- @Priya to finalize onboarding screens by Friday [Design] #high
- @Roshan will implement indexed task search and audit logs by 2026-12-24 [Backend]
- @Alex to run end-to-end QA checklist tomorrow [QA]
- Sam should share release notes with marketing next week [Product]`;

const STATUS_META: Record<
  TaskStatus,
  {
    label: string;
    dot: string;
    badge: string;
    columnBg: string;
  }
> = {
  todo: {
    label: "To Do",
    dot: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    columnBg: "bg-slate-50/70",
  },
  in_progress: {
    label: "In Progress",
    dot: "bg-blue-500",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    columnBg: "bg-blue-50/30",
  },
  completed: {
    label: "Completed",
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    columnBg: "bg-emerald-50/30",
  },
};

function isOverdue(task: Task): boolean {
  if (task.status === "completed" || !task.deadline) return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.deadline < today;
}

export default function HomePage() {
  const [userName, setUserName] = useState("Roshan");

  // Task & filter state
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<TaskStats>({
    total: 0,
    todo: 0,
    in_progress: 0,
    completed: 0,
    overdue: 0,
  });
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all" | "overdue">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");

  // Meeting notes extraction state
  const [notesOpen, setNotesOpen] = useState(true);
  const [agenda, setAgenda] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractionEngine, setExtractionEngine] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ExtractedTaskDraft[]>([]);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modals
  const [editingTask, setEditingTask] = useState<Task | null | undefined>(undefined);
  const [historyTask, setHistoryTask] = useState<Task | null>(null);

  const actorHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-actor-name": userName.trim() || "Roshan",
    }),
    [userName]
  );

  const fetchTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (ownerFilter !== "all") params.set("owner", ownerFilter);
      if (teamFilter !== "all") params.set("team", teamFilter);

      const res = await fetch(`/api/tasks?${params.toString()}`);
      const data = await res.json();
      setTasks(data.tasks ?? []);
      if (data.stats) setStats(data.stats);
    } finally {
      setLoadingTasks(false);
    }
  }, [statusFilter, searchQuery, ownerFilter, teamFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTasks();
    }, 100);
    return () => clearTimeout(timer);
  }, [fetchTasks]);

  const uniqueOwners = useMemo(() => {
    const set = new Set(tasks.map((t) => t.assigned_to).filter(Boolean));
    return Array.from(set).sort();
  }, [tasks]);

  const uniqueTeams = useMemo(() => {
    const set = new Set(tasks.map((t) => t.team).filter(Boolean));
    return Array.from(set).sort();
  }, [tasks]);

  const completionPercent = useMemo(() => {
    if (stats.total === 0) return 0;
    return Math.round((stats.completed / stats.total) * 100);
  }, [stats.completed, stats.total]);

  async function handleExtractNotes(e: React.FormEvent) {
    e.preventDefault();
    if (rawNotes.trim().length < 5) {
      setFeedback("Please enter or paste meeting notes first.");
      return;
    }
    setExtracting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/notes/process", {
        method: "POST",
        headers: actorHeaders,
        body: JSON.stringify({
          agenda: agenda.trim() || "Team Sync",
          raw_notes: rawNotes,
          assigned_by: userName.trim() || "Team",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to process notes");
      setAgenda(data.agenda || agenda);
      setDrafts(data.drafts ?? []);
      setExtractionEngine(data.engine ?? "pattern");
      if ((data.drafts ?? []).length === 0) {
        setFeedback(
          "No clear action items detected. Try using bullets (- ), @owner, or action verbs."
        );
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error processing notes");
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveDrafts() {
    if (drafts.length === 0) return;
    setSavingDrafts(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: actorHeaders,
        body: JSON.stringify({
          agenda: agenda.trim() || "Team Sync",
          raw_notes: rawNotes,
          tasks: drafts.map((d) => ({
            title: d.title,
            details: d.details,
            assigned_to: d.assigned_to,
            assigned_by: d.assigned_by,
            team: d.team,
            deadline: d.deadline,
            priority: d.priority,
            status: "todo",
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save tasks");
      setDrafts([]);
      setRawNotes("");
      setAgenda("");
      setExtractionEngine(null);
      setFeedback(`Added ${data.created?.length ?? 0} structured tasks to your tracker.`);
      await fetchTasks();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to save tasks");
    } finally {
      setSavingDrafts(false);
    }
  }

  async function handleSaveTask(payload: {
    id?: string;
    title: string;
    details: string;
    assigned_to: string;
    assigned_by: string;
    team: string;
    deadline: string | null;
    status: TaskStatus;
    priority: "low" | "medium" | "high";
  }) {
    if (payload.id) {
      const res = await fetch(`/api/tasks/${payload.id}`, {
        method: "PATCH",
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to update task");
      }
    } else {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to create task");
      }
    }
    await fetchTasks();
  }

  async function handleQuickStatus(task: Task, nextStatus: TaskStatus) {
    await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: actorHeaders,
      body: JSON.stringify({ status: nextStatus }),
    });
    await fetchTasks();
  }

  async function handleDeleteTask(task: Task) {
    await fetch(`/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: actorHeaders,
    });
    await fetchTasks();
  }

  function updateDraft(index: number, patch: Partial<ExtractedTaskDraft>) {
    setDrafts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeDraft(index: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  const columns: TaskStatus[] = ["todo", "in_progress", "completed"];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* SaaS Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold tracking-tight text-slate-900">
                ActionTrack
              </span>
              <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-block">
                Meeting Action Tracker
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5">
              <User className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                aria-label="Your name"
                className="w-24 bg-transparent text-xs font-medium text-slate-700 outline-none"
                placeholder="Your name"
              />
            </div>

            <button
              type="button"
              onClick={() => setEditingTask(null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New Task
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Progress & KPI Overview */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                Action Items Overview
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {stats.completed} of {stats.total} tasks completed ({completionPercent}%)
              </p>
            </div>
            <div className="w-full sm:w-56">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${completionPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              {
                key: "all",
                label: "All Tasks",
                value: stats.total,
                dot: "bg-slate-400",
                tone: "text-slate-900",
              },
              {
                key: "todo",
                label: "To Do",
                value: stats.todo,
                dot: "bg-slate-400",
                tone: "text-slate-800",
              },
              {
                key: "in_progress",
                label: "In Progress",
                value: stats.in_progress,
                dot: "bg-blue-500",
                tone: "text-blue-700",
              },
              {
                key: "completed",
                label: "Completed",
                value: stats.completed,
                dot: "bg-emerald-500",
                tone: "text-emerald-700",
              },
              {
                key: "overdue",
                label: "Overdue",
                value: stats.overdue,
                dot: stats.overdue > 0 ? "bg-rose-500" : "bg-slate-300",
                tone: stats.overdue > 0 ? "text-rose-600" : "text-slate-500",
              },
            ].map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setStatusFilter(item.key as TaskStatus | "all" | "overdue")
                  }
                  className={`rounded-xl border px-3.5 py-3 text-left transition ${
                    active
                      ? "border-indigo-600 bg-indigo-50/30 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                    <span className="text-xs font-medium text-slate-500">{item.label}</span>
                  </div>
                  <p className={`mt-1.5 text-2xl font-semibold tracking-tight ${item.tone}`}>
                    {item.value}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Meeting Notes Capture & Extraction */}
        <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between px-5 py-3.5">
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className="flex items-center gap-2 text-left"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <FileText className="h-3.5 w-3.5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Convert Meeting Notes into Tasks
                </h2>
                <p className="text-[11px] text-slate-500">
                  Paste raw notes to extract tasks, owners, and deadlines automatically
                </p>
              </div>
              {notesOpen ? (
                <ChevronUp className="ml-2 h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="ml-2 h-4 w-4 text-slate-400" />
              )}
            </button>

            {notesOpen && (
              <button
                type="button"
                onClick={() => {
                  setRawNotes(SAMPLE_NOTES);
                  setAgenda("Q4 Mobile Launch & Customer Onboarding");
                  setFeedback(null);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Load sample
              </button>
            )}
          </div>

          {notesOpen && (
            <div className="border-t border-slate-100 p-5">
              <form onSubmit={handleExtractNotes} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    value={agenda}
                    onChange={(e) => setAgenda(e.target.value)}
                    placeholder="Meeting Agenda / Title (optional)"
                    className="sm:col-span-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10"
                  />
                  <button
                    type="submit"
                    disabled={extracting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {extracting ? "Extracting..." : "Extract Action Items"}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="Paste meeting notes here... e.g.&#10;- @Priya to finalize UI mockups by Friday [Design] #high&#10;- @Alex will deploy staging build by 2026-12-24 [DevOps]"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10"
                />
              </form>

              {feedback && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  {feedback}
                </div>
              )}

              {drafts.length > 0 && (
                <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/30 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Review Extracted Tasks ({drafts.length})
                      </span>
                      {extractionEngine && (
                        <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                          {extractionEngine}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrafts([])}
                        className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
                      >
                        Discard
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveDrafts}
                        disabled={savingDrafts}
                        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {savingDrafts
                          ? "Saving..."
                          : `Add ${drafts.length} Task${drafts.length > 1 ? "s" : ""} to Tracker`}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {drafts.map((draft, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) => updateDraft(idx, { title: e.target.value })}
                          className="sm:col-span-5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                          placeholder="Task title"
                        />
                        <input
                          type="text"
                          value={draft.assigned_to}
                          onChange={(e) =>
                            updateDraft(idx, { assigned_to: e.target.value })
                          }
                          className="sm:col-span-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                          placeholder="Owner"
                        />
                        <input
                          type="text"
                          value={draft.team}
                          onChange={(e) => updateDraft(idx, { team: e.target.value })}
                          className="sm:col-span-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                          placeholder="Team"
                        />
                        <input
                          type="date"
                          value={draft.deadline ?? ""}
                          onChange={(e) =>
                            updateDraft(idx, { deadline: e.target.value || null })
                          }
                          className="sm:col-span-2 rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => removeDraft(idx)}
                          className="sm:col-span-1 flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Remove draft"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Task Workspace */}
        <section className="space-y-4">
          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, owners, teams..."
                  className="w-60 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 shadow-xs outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                aria-label="Filter by owner"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-xs outline-none focus:border-indigo-500"
              >
                <option value="all">All Owners</option>
                {uniqueOwners.map((owner) => (
                  <option key={owner} value={owner}>
                    {owner}
                  </option>
                ))}
              </select>

              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                aria-label="Filter by team"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-xs outline-none focus:border-indigo-500"
              >
                <option value="all">All Teams</option>
                {uniqueTeams.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewMode === "board"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Board
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewMode === "list"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>

          {loadingTasks ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Loading tasks...
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-sm font-medium text-slate-700">No tasks match your filters</p>
              <p className="mt-1 text-xs text-slate-500">
                Paste meeting notes above or click New Task to create an action item.
              </p>
            </div>
          ) : viewMode === "board" ? (
            <div className="grid gap-4 lg:grid-cols-3">
              {columns.map((colStatus) => {
                const meta = STATUS_META[colStatus];
                const colTasks = tasks.filter((t) => t.status === colStatus);
                return (
                  <div
                    key={colStatus}
                    className={`flex flex-col rounded-2xl border border-slate-200/90 p-3.5 ${meta.columnBg}`}
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
                        <span className="text-xs font-semibold text-slate-800">
                          {meta.label}
                        </span>
                      </div>
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {colTasks.map((task) => {
                        const overdue = isOverdue(task);
                        return (
                          <article
                            key={task.id}
                            className={`rounded-xl border bg-white p-3.5 shadow-xs transition hover:border-slate-300 ${
                              overdue ? "border-rose-200" : "border-slate-200"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                className={`text-sm font-medium leading-snug ${
                                  task.status === "completed"
                                    ? "text-slate-400 line-through"
                                    : "text-slate-900"
                                }`}
                              >
                                {task.title}
                              </h3>
                              {task.priority === "high" && (
                                <span className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                  High
                                </span>
                              )}
                            </div>

                            {task.details && (
                              <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                                {task.details}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                <User className="h-3 w-3 text-slate-400" />
                                {task.assigned_to}
                              </span>
                              <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-600">
                                {task.team}
                              </span>
                              {task.deadline && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                    overdue
                                      ? "border border-rose-200 bg-rose-50 text-rose-700"
                                      : "border border-slate-200 bg-slate-50 text-slate-600"
                                  }`}
                                >
                                  {overdue ? (
                                    <AlertCircle className="h-3 w-3" />
                                  ) : (
                                    <Calendar className="h-3 w-3" />
                                  )}
                                  {overdue ? `Overdue · ${task.deadline}` : task.deadline}
                                </span>
                              )}
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  handleQuickStatus(task, e.target.value as TaskStatus)
                                }
                                aria-label="Change task status"
                                className={`rounded-md border px-2 py-1 text-[11px] font-medium outline-none ${
                                  STATUS_META[task.status].badge
                                }`}
                              >
                                <option value="todo">To Do</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                              </select>

                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingTask(task)}
                                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                  aria-label="Edit task"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHistoryTask(task)}
                                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                  aria-label="View activity history"
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task)}
                                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                  aria-label="Delete task"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* SaaS Data Table List View */
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Task & Details</th>
                      <th className="px-4 py-3 font-medium">Owner</th>
                      <th className="px-4 py-3 font-medium">Team</th>
                      <th className="px-4 py-3 font-medium">Deadline</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tasks.map((task) => {
                      const overdue = isOverdue(task);
                      return (
                        <tr key={task.id} className="transition hover:bg-slate-50/70">
                          <td className="px-4 py-3.5">
                            <p
                              className={`font-medium ${
                                task.status === "completed"
                                  ? "text-slate-400 line-through"
                                  : "text-slate-900"
                              }`}
                            >
                              {task.title}
                            </p>
                            {task.details && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                                {task.details}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-medium text-slate-700">
                            {task.assigned_to}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">{task.team}</td>
                          <td className="px-4 py-3.5">
                            {task.deadline ? (
                              <span
                                className={
                                  overdue ? "font-medium text-rose-600" : "text-slate-600"
                                }
                              >
                                {overdue ? `${task.deadline} (Overdue)` : task.deadline}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              value={task.status}
                              onChange={(e) =>
                                handleQuickStatus(task, e.target.value as TaskStatus)
                              }
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium outline-none ${
                                STATUS_META[task.status].badge
                              }`}
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setEditingTask(task)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Edit task"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryTask(task)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="View activity history"
                              >
                                <History className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                aria-label="Delete task"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>

      {editingTask !== undefined && (
        <TaskModal
          task={editingTask}
          actorName={userName.trim() || "Roshan"}
          onClose={() => setEditingTask(undefined)}
          onSave={handleSaveTask}
        />
      )}

      {historyTask && (
        <HistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
      )}
    </div>
  );
}
