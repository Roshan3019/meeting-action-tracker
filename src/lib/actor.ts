import { NextRequest } from "next/server";

export function getActorFromRequest(req: NextRequest): { name: string } {
  const rawName = req.headers.get("x-actor-name")?.trim() || "Roshan";
  return {
    name: rawName.slice(0, 60),
  };
}
