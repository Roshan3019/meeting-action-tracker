import { NextRequest } from "next/server";

export function getActorFromRequest(req: NextRequest): { name: string } {
  const rawName = req.headers.get("x-actor-name")?.trim() || "Roshan";
  const sanitized = rawName.replace(/[<>`"'\\]/g, "").replace(/[\u0000-\u001F\u007F]/g, "");
  return {
    name: (sanitized || "Roshan").slice(0, 60),
  };
}
