import { NextRequest, NextResponse } from "next/server";
import { getActorFromRequest } from "@/lib/actor";
import { createMeeting, createTask, listTasks } from "@/lib/db";
import { checkRateLimit } from "@/lib/security";
import type { TaskStatus } from "@/lib/types";
import { BatchSaveTasksSchema, CreateTaskSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, 90);
  if (limited) return limited;

  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") || "all";
    const validStatuses = new Set(["all", "overdue", "todo", "in_progress", "completed"]);
    const status = validStatuses.has(statusParam)
      ? (statusParam as TaskStatus | "all" | "overdue")
      : "all";

    const result = listTasks({
      status,
      search: searchParams.get("search")?.slice(0, 100) || undefined,
      owner: searchParams.get("owner")?.slice(0, 80) || undefined,
      team: searchParams.get("team")?.slice(0, 60) || undefined,
      meeting_id: searchParams.get("meeting_id")?.slice(0, 64) || undefined,
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, 30);
  if (limited) return limited;

  try {
    const body = await req.json();
    const actor = getActorFromRequest(req);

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

      return NextResponse.json(
        { meeting, created },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
    }

    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid task payload" },
        { status: 400 }
      );
    }

    const task = createTask(parsed.data, actor);
    return NextResponse.json(
      { task },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
