import { NextRequest, NextResponse } from "next/server";
import { getActorFromRequest } from "@/lib/actor";
import { createMeeting, createTask, listTasks } from "@/lib/db";
import type { TaskStatus } from "@/lib/types";
import { BatchSaveTasksSchema, CreateTaskSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") || "all";
    const validStatuses = new Set(["all", "overdue", "todo", "in_progress", "completed"]);
    const status = validStatuses.has(statusParam)
      ? (statusParam as TaskStatus | "all" | "overdue")
      : "all";

    const result = listTasks({
      status,
      search: searchParams.get("search") || undefined,
      owner: searchParams.get("owner") || undefined,
      team: searchParams.get("team") || undefined,
      meeting_id: searchParams.get("meeting_id") || undefined,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const actor = getActorFromRequest(req);

    // Support batch save from extracted review table
    if (Array.isArray(body?.tasks)) {
      const batchParsed = BatchSaveTasksSchema.safeParse(body);
      if (!batchParsed.success) {
        return NextResponse.json(
          { error: batchParsed.error.issues[0]?.message || "Invalid batch payload" },
          { status: 400 }
        );
      }

      const meeting = createMeeting({
        title: batchParsed.data.agenda,
        raw_notes: batchParsed.data.raw_notes,
        created_by: actor.name,
      });

      const created = batchParsed.data.tasks.map((t) =>
        createTask({ ...t, meeting_id: meeting.id }, actor)
      );

      return NextResponse.json({ meeting, created }, { status: 201 });
    }

    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid task payload" },
        { status: 400 }
      );
    }

    const task = createTask(parsed.data, actor);
    return NextResponse.json({ task }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
