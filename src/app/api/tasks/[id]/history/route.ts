import { NextRequest, NextResponse } from "next/server";
import { getTaskHistory } from "@/lib/db";
import { checkRateLimit, isValidUuid } from "@/lib/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const limited = checkRateLimit(req, 60);
  if (limited) return limited;

  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const history = getTaskHistory(id);
    return NextResponse.json(
      { history },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Failed to load task history" }, { status: 500 });
  }
}
