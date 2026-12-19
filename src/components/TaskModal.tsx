"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types";

interface TaskModalProps {
  task: Task | null;
  actorName: string;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    details: string;
    assigned_to: string;
    assigned_by: string;
    team: string;
    deadline: string | null;
    status: TaskStatus;
    priority: TaskPriority;
  }) => Promise<void>;
}

export function TaskModal({ task, actorName, onClose, onSave }: TaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [details, setDetails] = useState(task?.details ?? "");
  const [assignedTo, setAssignedTo] = useState(task?.assigned_to ?? "");
  const [assignedBy, setAssignedBy] = useState(task?.assigned_by ?? actorName);
  const [team, setTeam] = useState(task?.team ?? "General");
  const [deadline, setDeadline] = useState(task?.deadline ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? "medium");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError("Please enter a task title (at least 2 characters).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: task?.id,
        title: title.trim(),
        details: details.trim(),
        assigned_to: assignedTo.trim() || "Unassigned",
        assigned_by: assignedBy.trim() || actorName,
        team: team.trim() || "General",
        deadline: deadline.trim() || null,
        status,
        priority,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18221D]/25 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-2xl border border-[#E7E5DE] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFECE6] px-5 py-4">
          <h2 className="text-sm font-semibold text-[#18221D]">
            {task ? "Edit Action Item" : "New Action Item"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8B958F] transition hover:bg-[#F3F2EC] hover:text-[#18221D]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-[#F5D0D0] bg-[#FDF2F2] px-3 py-2 text-xs text-[#A8383B]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
              Task Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Finalize API schema"
              className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
              Details
            </label>
            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Context, deliverables, or acceptance criteria..."
              className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Owner
              </label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="e.g., Priya"
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Assigned By
              </label>
              <input
                type="text"
                value={assignedBy}
                onChange={(e) => setAssignedBy(e.target.value)}
                placeholder="e.g., Roshan"
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Team
              </label>
              <input
                type="text"
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                placeholder="e.g., Backend"
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Deadline
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3C4842]">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-[#E7E5DE] bg-white px-3 py-2 text-sm text-[#18221D] outline-none transition focus:border-[#1E3A2F] focus:ring-2 focus:ring-[#1E3A2F]/10"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFECE6] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E7E5DE] bg-white px-3.5 py-2 text-xs font-medium text-[#3C4842] transition hover:bg-[#F7F6F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1E3A2F] px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-[#162C23] disabled:opacity-50"
            >
              {saving ? "Saving..." : task ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
