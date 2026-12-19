import { NextRequest, NextResponse } from "next/server";
import { getTaskHistory } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const history = getTaskHistory(id);
    return NextResponse.json({ history });
  } catch {
    return NextResponse.json({ error: "Failed to load task history" }, { status: 500 });
  }
}
