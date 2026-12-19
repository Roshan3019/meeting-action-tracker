import { NextRequest, NextResponse } from "next/server";
import { getActorFromRequest } from "@/lib/actor";
import { createMeeting, createTask, listMeetings } from "@/lib/db";
import { extractTasksHybrid } from "@/lib/extractor";
import { checkRateLimit } from "@/lib/security";
import { ProcessNotesSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, 60);
  if (limited) return limited;

  try {
    const meetings = listMeetings();
    return NextResponse.json(
      { meetings },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to load meetings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, 30);
  if (limited) return limited;

  try {
    const body = await req.json();
    const parsed = ProcessNotesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const actor = getActorFromRequest(req);
    const { agenda, raw_notes, assigned_by, default_team, save_tasks } = parsed.data;
    const result = await extractTasksHybrid(raw_notes, {
      assignedBy: assigned_by || actor.name,
      defaultTeam: default_team,
    });

    const finalAgenda = agenda && agenda !== "Team Sync" ? agenda : result.agenda;

    if (save_tasks && result.drafts.length > 0) {
      const meeting = createMeeting({
        title: finalAgenda,
        raw_notes,
        created_by: actor.name,
      });

      const created = result.drafts.map((draft) =>
        createTask(
          {
            meeting_id: meeting.id,
            title: draft.title,
            details: draft.details,
            assigned_to: draft.assigned_to,
            assigned_by: draft.assigned_by,
            team: draft.team,
            deadline: draft.deadline,
            priority: draft.priority,
            status: "todo",
          },
          actor
        )
      );

      return NextResponse.json(
        {
          agenda: finalAgenda,
          engine: result.engine,
          drafts: result.drafts,
          meeting,
          created,
        },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        agenda: finalAgenda,
        engine: result.engine,
        drafts: result.drafts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to process meeting notes" }, { status: 500 });
  }
}
