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
    dot: "bg-[#C49B33]",
    badge: "bg-[#FBF6E8] text-[#8A6A1C] border-[#EFE3C2]",
    columnBg: "bg-[#FBF9F4]",
  },
  in_progress: {
    label: "In Progress",
    dot: "bg-[#5D82A1]",
    badge: "bg-[#EEF3F7] text-[#3B5B75] border-[#D8E3EC]",
    columnBg: "bg-[#F3F6F8]",
  },
  completed: {
    label: "Completed",
    dot: "bg-[#3F7A56]",
    badge: "bg-[#EDF5EC] text-[#2B593F] border-[#CFE3CC]",
    columnBg: "bg-[#F2F7F1]",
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

  const fetchTasks = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingTasks(true);
      try {
        const params = new URLSearchParams();
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        if (ownerFilter !== "all") params.set("owner", ownerFilter);
        if (teamFilter !== "all") params.set("team", teamFilter);

        const res = await fetch(`/api/tasks?${params.toString()}`, { signal });
        const data = await res.json();
        setTasks(data.tasks ?? []);
        if (data.stats) setStats(data.stats);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setFeedback("Failed to load tasks. Please refresh.");
        }
      } finally {
        setLoadingTasks(false);
      }
    },
    [statusFilter, searchQuery, ownerFilter, teamFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchTasks(controller.signal);
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchTasks]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      completed: [],
    };
    for (const task of tasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [tasks]);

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
    <div className="min-h-screen bg-[#F7F6F2] text-[#18221D]">
      {/* SaaS Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5DE] bg-[#FFFFFF]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A2F] text-[#C8DF8A] shadow-xs">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold tracking-tight text-[#18221D]">
                ActionTrack
              </span>
              <span className="hidden rounded-full border border-[#E7E5DE] bg-[#F7F6F2] px-2.5 py-0.5 text-[11px] font-medium text-[#636E68] sm:inline-block">
                Meeting Action Tracker
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#E7E5DE] bg-[#F7F6F2] px-2.5 py-1.5">
              <User className="h-3.5 w-3.5 text-[#636E68]" />
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                aria-label="Your name"
                className="w-24 bg-transparent text-xs font-medium text-[#18221D] outline-none"
                placeholder="Your name"
              />
            </div>

            <button
              type="button"
              onClick={() => setEditingTask(null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A2F] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-[#162C23]"
            >
              <Plus className="h-3.5 w-3.5 text-[#C8DF8A]" />
              New Task
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Progress & KPI Overview */}
        <section className="rounded-2xl border border-[#E7E5DE] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#18221D]">
                Action Items Overview
              </h1>
              <p className="mt-0.5 text-xs text-[#636E68]">
                {stats.completed} of {stats.total} tasks completed ({completionPercent}%)
              </p>
            </div>
            <div className="w-full sm:w-56">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEAE3]">
                <div
                  className="h-full rounded-full bg-[#2B593F] transition-all duration-300"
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
                dot: "bg-[#636E68]",
                tone: "text-[#18221D]",
              },
              {
                key: "todo",
                label: "To Do",
                value: stats.todo,
                dot: "bg-[#C49B33]",
                tone: "text-[#18221D]",
              },
              {
                key: "in_progress",
                label: "In Progress",
                value: stats.in_progress,
                dot: "bg-[#5D82A1]",
                tone: "text-[#3B5B75]",
              },
              {
                key: "completed",
                label: "Completed",
                value: stats.completed,
                dot: "bg-[#3F7A56]",
                tone: "text-[#2B593F]",
              },
              {
                key: "overdue",
                label: "Overdue",
                value: stats.overdue,
                dot: stats.overdue > 0 ? "bg-[#C94A4A]" : "bg-[#B7BEB9]",
                tone: stats.overdue > 0 ? "text-[#A8383B]" : "text-[#8B958F]",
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
                      ? "border-[#1E3A2F] bg-[#EEF4DF]/45 ring-1 ring-[#1E3A2F]"
                      : "border-[#E7E5DE] bg-white hover:border-[#CFCBC0]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                    <span className="text-xs font-medium text-[#636E68]">{item.label}</span>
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
        <section className="rounded-2xl border border-[#E7E5DE] bg-white shadow-xs">
          <div className="flex items-center justify-between px-5 py-3.5">
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF4DF] text-[#1E3A2F]">
                <FileText className="h-3.5 w-3.5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#18221D]">
                  Convert Meeting Notes into Tasks
                </h2>
                <p className="text-[11px] text-[#636E68]">
                  Paste raw notes to extract tasks, owners, and deadlines automatically
                </p>
              </div>
              {notesOpen ? (
                <ChevronUp className="ml-2 h-4 w-4 text-[#8B958F]" />
              ) : (
                <ChevronDown className="ml-2 h-4 w-4 text-[#8B958F]" />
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
                className="rounded-lg border border-[#E7E5DE] bg-[#F7F6F2] px-2.5 py-1 text-xs font-medium text-[#3C4842] transition hover:bg-[#ECEAE3] hover:text-[#18221D]"
              >
                Load sample
              </button>
            )}
          </div>

          {notesOpen && (
            <div className="border-t border-[#EFECE6] p-5">
              <form onSubmit={handleExtractNotes} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    value={agenda}
                    onChange={(e) => setAgenda(e.target.value)}
                    placeholder="Meeting Agenda / Title (optional)"
                    className="sm:col-span-3 rounded-lg border border-[#E7E5DE] bg-[#F7F6F2]/70 px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:bg-white focus:ring-2 focus:ring-[#1E3A2F]/10"
                  />
                  <button
                    type="submit"
                    disabled={extracting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A2F] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#162C23] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C8DF8A]" />
                    {extracting ? "Extracting..." : "Extract Action Items"}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="Paste meeting notes here... e.g.&#10;- @Priya to finalize UI mockups by Friday [Design] #high&#10;- @Alex will deploy staging build by 2026-12-24 [DevOps]"
                  className="w-full rounded-lg border border-[#E7E5DE] bg-[#F7F6F2]/70 px-3 py-2.5 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:bg-white focus:ring-2 focus:ring-[#1E3A2F]/10"
                />
              </form>

              {feedback && (
                <div className="mt-3 rounded-lg border border-[#E7E5DE] bg-[#F7F6F2] px-3 py-2 text-xs text-[#3C4842]">
                  {feedback}
                </div>
              )}

              {drafts.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#DCE6C7] bg-[#EEF4DF]/45 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#18221D]">
                        Review Extracted Tasks ({drafts.length})
                      </span>
                      {extractionEngine && (
                        <span className="rounded-full border border-[#DCE6C7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#2B593F]">
                          {extractionEngine}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrafts([])}
                        className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#636E68] hover:bg-[#E7E5DE]/60"
                      >
                        Discard
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveDrafts}
                        disabled={savingDrafts}
                        className="rounded-lg bg-[#1E3A2F] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-[#162C23] disabled:opacity-50"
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
                        className="grid grid-cols-1 gap-2 rounded-lg border border-[#E7E5DE] bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) => updateDraft(idx, { title: e.target.value })}
                          className="sm:col-span-5 rounded-md border border-[#E7E5DE] px-2.5 py-1.5 text-xs text-[#18221D] outline-none focus:border-[#1E3A2F]"
                          placeholder="Task title"
                        />
                        <input
                          type="text"
                          value={draft.assigned_to}
                          onChange={(e) =>
                            updateDraft(idx, { assigned_to: e.target.value })
                          }
                          className="sm:col-span-2 rounded-md border border-[#E7E5DE] px-2.5 py-1.5 text-xs text-[#18221D] outline-none focus:border-[#1E3A2F]"
                          placeholder="Owner"
                        />
                        <input
                          type="text"
                          value={draft.team}
                          onChange={(e) => updateDraft(idx, { team: e.target.value })}
                          className="sm:col-span-2 rounded-md border border-[#E7E5DE] px-2.5 py-1.5 text-xs text-[#18221D] outline-none focus:border-[#1E3A2F]"
                          placeholder="Team"
                        />
                        <input
                          type="date"
                          value={draft.deadline ?? ""}
                          onChange={(e) =>
                            updateDraft(idx, { deadline: e.target.value || null })
                          }
                          className="sm:col-span-2 rounded-md border border-[#E7E5DE] px-2 py-1.5 text-xs text-[#18221D] outline-none focus:border-[#1E3A2F]"
                        />
                        <button
                          type="button"
                          onClick={() => removeDraft(idx)}
                          className="sm:col-span-1 flex items-center justify-center rounded-md p-1.5 text-[#8B958F] hover:bg-[#FDF2F2] hover:text-[#A8383B]"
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
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8B958F]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, owners, teams..."
                  className="w-60 rounded-lg border border-[#E7E5DE] bg-white py-1.5 pl-8 pr-3 text-xs text-[#18221D] shadow-xs outline-none focus:border-[#1E3A2F]"
                />
              </div>

              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                aria-label="Filter by owner"
                className="rounded-lg border border-[#E7E5DE] bg-white px-2.5 py-1.5 text-xs text-[#3C4842] shadow-xs outline-none focus:border-[#1E3A2F]"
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
                className="rounded-lg border border-[#E7E5DE] bg-white px-2.5 py-1.5 text-xs text-[#3C4842] shadow-xs outline-none focus:border-[#1E3A2F]"
              >
                <option value="all">All Teams</option>
                {uniqueTeams.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex rounded-lg border border-[#E7E5DE] bg-white p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewMode === "board"
                    ? "bg-[#1E3A2F] text-white"
                    : "text-[#636E68] hover:text-[#18221D]"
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
                    ? "bg-[#1E3A2F] text-white"
                    : "text-[#636E68] hover:text-[#18221D]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>

          {loadingTasks ? (
            <div className="rounded-2xl border border-[#E7E5DE] bg-white p-10 text-center text-xs text-[#636E68]">
              Loading tasks...
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6D3C9] bg-white p-12 text-center">
              <p className="text-sm font-medium text-[#3C4842]">No tasks match your filters</p>
              <p className="mt-1 text-xs text-[#636E68]">
                Paste meeting notes above or click New Task to create an action item.
              </p>
            </div>
          ) : viewMode === "board" ? (
            <div className="grid gap-4 lg:grid-cols-3">
              {columns.map((colStatus) => {
                const meta = STATUS_META[colStatus];
                const colTasks = tasksByStatus[colStatus];
                return (
                  <div
                    key={colStatus}
                    className={`flex flex-col rounded-2xl border border-[#E7E5DE] p-3.5 ${meta.columnBg}`}
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
                        <span className="text-xs font-semibold text-[#18221D]">
                          {meta.label}
                        </span>
                      </div>
                      <span className="rounded-full border border-[#E7E5DE] bg-white px-2 py-0.5 text-[11px] font-medium text-[#636E68]">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {colTasks.map((task) => {
                        const overdue = isOverdue(task);
                        return (
                          <article
                            key={task.id}
                            className={`rounded-xl border bg-white p-3.5 shadow-xs transition hover:border-[#CFCBC0] ${
                              overdue ? "border-[#F5D0D0]" : "border-[#E7E5DE]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                className={`text-sm font-medium leading-snug ${
                                  task.status === "completed"
                                    ? "text-[#8B958F] line-through"
                                    : "text-[#18221D]"
                                }`}
                              >
                                {task.title}
                              </h3>
                              {task.priority === "high" && (
                                <span className="shrink-0 rounded-md border border-[#EFE3C2] bg-[#FBF6E8] px-1.5 py-0.5 text-[10px] font-medium text-[#8A6A1C]">
                                  High
                                </span>
                              )}
                            </div>

                            {task.details && (
                              <p className="mt-1.5 line-clamp-2 text-xs text-[#636E68]">
                                {task.details}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F2EC] px-2 py-0.5 font-medium text-[#3C4842]">
                                <User className="h-3 w-3 text-[#636E68]" />
                                {task.assigned_to}
                              </span>
                              <span className="rounded-md border border-[#E7E5DE] bg-white px-2 py-0.5 text-[#636E68]">
                                {task.team}
                              </span>
                              {task.deadline && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                    overdue
                                      ? "border border-[#F5D0D0] bg-[#FDF2F2] text-[#A8383B]"
                                      : "border border-[#E7E5DE] bg-[#F7F6F2] text-[#636E68]"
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

                            <div className="mt-3 flex items-center justify-between border-t border-[#EFECE6] pt-2.5">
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
                                  className="rounded-md p-1.5 text-[#8B958F] transition hover:bg-[#F3F2EC] hover:text-[#18221D]"
                                  aria-label="Edit task"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHistoryTask(task)}
                                  className="rounded-md p-1.5 text-[#8B958F] transition hover:bg-[#F3F2EC] hover:text-[#18221D]"
                                  aria-label="View activity history"
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task)}
                                  className="rounded-md p-1.5 text-[#8B958F] transition hover:bg-[#FDF2F2] hover:text-[#A8383B]"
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
            <div className="overflow-hidden rounded-2xl border border-[#E7E5DE] bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E5DE] bg-[#F7F6F2] text-[#636E68]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Task & Details</th>
                      <th className="px-4 py-3 font-medium">Owner</th>
                      <th className="px-4 py-3 font-medium">Team</th>
                      <th className="px-4 py-3 font-medium">Deadline</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {tasks.map((task) => {
                      const overdue = isOverdue(task);
                      return (
                        <tr key={task.id} className="transition hover:bg-[#F7F6F2]/60">
                          <td className="px-4 py-3.5">
                            <p
                              className={`font-medium ${
                                task.status === "completed"
                                  ? "text-[#8B958F] line-through"
                                  : "text-[#18221D]"
                              }`}
                            >
                              {task.title}
                            </p>
                            {task.details && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-[#636E68]">
                                {task.details}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#3C4842]">
                            {task.assigned_to}
                          </td>
                          <td className="px-4 py-3.5 text-[#636E68]">{task.team}</td>
                          <td className="px-4 py-3.5">
                            {task.deadline ? (
                              <span
                                className={
                                  overdue ? "font-medium text-[#A8383B]" : "text-[#636E68]"
                                }
                              >
                                {overdue ? `${task.deadline} (Overdue)` : task.deadline}
                              </span>
                            ) : (
                              <span className="text-[#8B958F]">—</span>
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
                                className="rounded-md p-1.5 text-[#8B958F] hover:bg-[#F3F2EC] hover:text-[#18221D]"
                                aria-label="Edit task"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryTask(task)}
                                className="rounded-md p-1.5 text-[#8B958F] hover:bg-[#F3F2EC] hover:text-[#18221D]"
                                aria-label="View activity history"
                              >
                                <History className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task)}
                                className="rounded-md p-1.5 text-[#8B958F] hover:bg-[#FDF2F2] hover:text-[#A8383B]"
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
