"use client";

import { useEffect, useState } from "react";
import { Clock, X } from "lucide-react";
import type { Task, TaskHistoryEntry } from "@/lib/types";

interface HistoryModalProps {
  task: Task;
  onClose: () => void;
}

export function HistoryModal({ task, onClose }: HistoryModalProps) {
  const [entries, setEntries] = useState<TaskHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/tasks/${task.id}/history`)
      .then((res) => res.json())
      .then((data) => {
        if (active) setEntries(data.history ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [task.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Activity History</h2>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{task.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close history"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-5">
          {loading ? (
            <p className="text-xs text-slate-500">Loading activity...</p>
          ) : entries.length === 0 ? (
            <p className="text-xs text-slate-500">No activity recorded yet.</p>
          ) : (
            <ol className="space-y-3.5 border-l border-slate-200 pl-4">
              {entries.map((item) => (
                <li key={item.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900">
                      {item.actor_name}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(item.created_at).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
