import type { ExtractedTaskDraft, TaskPriority } from "./types";

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const ACTION_VERBS = new Set([
  "add",
  "audit",
  "build",
  "check",
  "clean",
  "complete",
  "configure",
  "confirm",
  "create",
  "debug",
  "deploy",
  "design",
  "document",
  "draft",
  "email",
  "finalize",
  "fix",
  "follow",
  "implement",
  "integrate",
  "investigate",
  "launch",
  "migrate",
  "optimize",
  "prepare",
  "publish",
  "refactor",
  "release",
  "resolve",
  "review",
  "schedule",
  "send",
  "set",
  "setup",
  "share",
  "ship",
  "test",
  "update",
  "verify",
  "write",
]);

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDeadlineFromText(
  text: string,
  referenceDate: Date = new Date()
): { deadline: string | null; matchedText: string | null } {
  // 1. ISO date: 2026-12-25
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return { deadline: isoMatch[1], matchedText: isoMatch[0] };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const slashMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    // Assume DD/MM/YYYY when a > 12, else treat as DD/MM/YYYY (common international format)
    const day = a > 12 ? a : a;
    const month = a > 12 ? b : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      return { deadline: toIsoDate(d), matchedText: slashMatch[0] };
    }
  }

  // 3. Month name + day: "Dec 24", "December 24th"
  const monthDayMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i
  );
  if (monthDayMatch) {
    const m = MONTHS[monthDayMatch[1].toLowerCase()];
    const day = Number(monthDayMatch[2]);
    if (m !== undefined && day >= 1 && day <= 31) {
      const year = referenceDate.getFullYear();
      const candidate = new Date(year, m, day);
      if (candidate.getTime() < referenceDate.getTime() - 86400000 * 30) {
        candidate.setFullYear(year + 1);
      }
      return { deadline: toIsoDate(candidate), matchedText: monthDayMatch[0] };
    }
  }

  // 4. Relative keywords: today, eod, tomorrow, next week, end of week
  const lower = text.toLowerCase();
  if (/\b(today|eod|end of day)\b/.test(lower)) {
    return { deadline: toIsoDate(referenceDate), matchedText: lower.match(/\b(today|eod|end of day)\b/)?.[0] ?? null };
  }
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 1);
    return { deadline: toIsoDate(d), matchedText: "tomorrow" };
  }
  if (/\b(end of week|eow)\b/.test(lower)) {
    const d = new Date(referenceDate);
    const diff = (5 - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + diff);
    return { deadline: toIsoDate(d), matchedText: lower.match(/\b(end of week|eow)\b/)?.[0] ?? null };
  }
  if (/\bnext week\b/.test(lower)) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 7);
    return { deadline: toIsoDate(d), matchedText: "next week" };
  }

  // 5. Weekday names: "by Friday", "next Monday", "on Wednesday"
  const weekdayMatch = lower.match(
    /\b(?:(next|this)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/
  );
  if (weekdayMatch) {
    const targetDay = WEEKDAYS.indexOf(weekdayMatch[2]);
    const d = new Date(referenceDate);
    let diff = (targetDay - d.getDay() + 7) % 7;
    if (diff === 0 || weekdayMatch[1] === "next") {
      diff = diff === 0 ? 7 : diff + (weekdayMatch[1] === "next" && diff < 7 ? 7 : 0);
    }
    d.setDate(d.getDate() + diff);
    return { deadline: toIsoDate(d), matchedText: weekdayMatch[0] };
  }

  return { deadline: null, matchedText: null };
}

function detectPriority(text: string): TaskPriority {
  const lower = text.toLowerCase();
  if (/(#high|\burgent\b|\basap\b|\bcritical\b|\bp0\b|\bp1\b|!important)/i.test(lower)) {
    return "high";
  }
  if (/(#low|\blow priority\b|\bwhen possible\b|\bnice to have\b)/i.test(lower)) {
    return "low";
  }
  return "medium";
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/^[-*•\s]+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/^\[[ xX]?\]\s*/, "")
    .replace(/^(?:TODO|Action(?: Item)?|Task|Follow-?up|AI)\s*:\s*/i, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/#(high|medium|low)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function extractAgendaFromNotes(rawNotes: string, fallbackAgenda: string): string {
  const lines = rawNotes.split(/\r?\n/).map((l) => l.trim());
  for (const line of lines.slice(0, 5)) {
    const agendaMatch = line.match(/^(?:agenda|meeting|topic|subject)\s*:\s*(.+)$/i);
    if (agendaMatch && agendaMatch[1].trim().length > 2) {
      return agendaMatch[1].trim().slice(0, 140);
    }
    const headingMatch = line.match(/^#\s+(.+)$/);
    if (headingMatch && headingMatch[1].trim().length > 2) {
      return headingMatch[1].trim().slice(0, 140);
    }
  }
  return fallbackAgenda.trim() || "Team Sync";
}

export function extractTasksDeterministic(
  rawNotes: string,
  options: { assignedBy?: string; defaultTeam?: string; referenceDate?: Date } = {}
): { agenda: string; drafts: ExtractedTaskDraft[] } {
  const assignedByDefault = options.assignedBy?.trim() || "Meeting Lead";
  const defaultTeam = options.defaultTeam?.trim() || "General";
  const refDate = options.referenceDate ?? new Date();

  const agenda = extractAgendaFromNotes(rawNotes, "Team Sync");
  const lines = rawNotes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const drafts: ExtractedTaskDraft[] = [];

  for (const line of lines) {
    // Skip metadata headers
    if (
      /^(?:agenda|meeting|topic|subject|date|attendees|participants|notes)\s*:/i.test(line) ||
      /^#\s+/.test(line)
    ) {
      continue;
    }

    const isBullet = /^[-*•]\s+/.test(line) || /^\d+[.)]\s+/.test(line) || /^\[[ xX]?\]\s*/.test(line);
    const hasExplicitTag = /^(?:TODO|Action(?: Item)?|Task|Follow-?up|AI)\s*:/i.test(line);
    const hasMention = /@[A-Za-z][A-Za-z0-9_.-]{1,30}/.test(line);
    const hasAssignmentVerb = /\b([A-Z][a-z]+)\s+(?:to|will|should|needs to|must)\s+[a-z]+/.test(line);
    const startsWithActionVerb = ACTION_VERBS.has(
      cleanTitle(line).split(/\s+/)[0]?.toLowerCase() ?? ""
    );

    if (!isBullet && !hasExplicitTag && !hasMention && !hasAssignmentVerb && !startsWithActionVerb) {
      continue;
    }

    // Team tag: [Backend] or (Team: Backend)
    let team = defaultTeam;
    const bracketTeam = line.match(/\[([A-Za-z0-9 &_-]{2,30})\]/);
    const explicitTeam = line.match(/\bteam\s*:\s*([A-Za-z0-9 &_-]{2,30})/i);
    if (bracketTeam) {
      team = bracketTeam[1].trim();
    } else if (explicitTeam) {
      team = explicitTeam[1].trim();
    }

    // Assigned By: (from Name) or given by Name
    let assignedBy = assignedByDefault;
    const givenByMatch = line.match(/\b(?:from|given by|assigned by)\s+@?([A-Z][a-zA-Z0-9_-]{1,30})/i);
    if (givenByMatch) {
      assignedBy = givenByMatch[1].trim();
    }

    // Owner (assigned_to)
    let assignedTo = "Unassigned";
    let workingText = cleanTitle(line);

    const mentionMatch = workingText.match(/@([A-Za-z][A-Za-z0-9_.-]{1,30})/);
    const ownerTagMatch = workingText.match(/\b(?:owner|assigned to|assignee)\s*:\s*@?([A-Za-z][A-Za-z0-9_.-]{1,30})/i);
    const personVerbMatch = workingText.match(/^([A-Z][a-z]{1,25})\s+(?:to|will|should|needs to|must)\s+(.+)$/);
    const colonOwnerMatch = workingText.match(/^([A-Z][a-z]{1,25})\s*:\s+(.+)$/);

    if (ownerTagMatch) {
      assignedTo = ownerTagMatch[1];
      workingText = workingText.replace(ownerTagMatch[0], "").trim();
    } else if (mentionMatch) {
      assignedTo = mentionMatch[1];
      workingText = workingText
        .replace(new RegExp(`@${mentionMatch[1]}\\s*(?:to|will|should|needs to|must)?\\s*`, "i"), "")
        .trim();
    } else if (personVerbMatch) {
      assignedTo = personVerbMatch[1];
      workingText = personVerbMatch[2].trim();
    } else if (colonOwnerMatch) {
      assignedTo = colonOwnerMatch[1];
      workingText = colonOwnerMatch[2].trim();
    }

    // Deadline
    const { deadline, matchedText } = parseDeadlineFromText(workingText, refDate);
    if (matchedText) {
      const escaped = matchedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      workingText = workingText
        .replace(new RegExp(`\\b(?:by|before|due|on|until)?\\s*${escaped}\\b`, "i"), "")
        .trim();
    }

    // Clean trailing punctuation & connectors
    const title = workingText
      .replace(/\s*\(\s*\)\s*/g, " ")
      .replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (title.length < 3) continue;

    // Capitalize first letter
    const normalizedTitle = title.charAt(0).toUpperCase() + title.slice(1);

    drafts.push({
      title: normalizedTitle.slice(0, 200),
      details: `Extracted from meeting: "${agenda}"`,
      assigned_to: assignedTo,
      assigned_by: assignedBy,
      team,
      deadline,
      priority: detectPriority(line),
      confidence: assignedTo !== "Unassigned" || deadline !== null ? "high" : "medium",
    });
  }

  return { agenda, drafts };
}

export async function extractTasksHybrid(
  rawNotes: string,
  options: { assignedBy?: string; defaultTeam?: string } = {}
): Promise<{ agenda: string; drafts: ExtractedTaskDraft[]; engine: "ai+pattern" | "pattern" }> {
  const deterministic = extractTasksDeterministic(rawNotes, options);

  // Optional AI enhancement if GEMINI_API_KEY is configured in environment
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    return { ...deterministic, engine: "pattern" };
  }

  try {
    const today = toIsoDate(new Date());
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Today is ${today}. Extract actionable tasks from these meeting notes. Return ONLY valid JSON: {"agenda": string, "tasks": [{"title": string, "details": string, "assigned_to": string, "team": string, "deadline": "YYYY-MM-DD" | null, "priority": "low" | "medium" | "high"}]}.\n\nNotes:\n${rawNotes.slice(0, 8000)}`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      return { ...deterministic, engine: "pattern" };
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!jsonText) return { ...deterministic, engine: "pattern" };

    const parsed = JSON.parse(jsonText) as {
      agenda?: string;
      tasks?: Array<{
        title?: string;
        details?: string;
        assigned_to?: string;
        team?: string;
        deadline?: string | null;
        priority?: TaskPriority;
      }>;
    };

    if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0) {
      return { ...deterministic, engine: "pattern" };
    }

    const drafts: ExtractedTaskDraft[] = parsed.tasks
      .filter((t) => typeof t.title === "string" && t.title.trim().length >= 2)
      .map((t) => ({
        title: t.title!.trim().slice(0, 200),
        details: (t.details ?? "").trim().slice(0, 1000),
        assigned_to: (t.assigned_to || "Unassigned").trim().slice(0, 80),
        assigned_by: options.assignedBy?.trim() || "Meeting Lead",
        team: (t.team || options.defaultTeam || "General").trim().slice(0, 60),
        deadline:
          t.deadline && /^\d{4}-\d{2}-\d{2}$/.test(t.deadline) ? t.deadline : null,
        priority: t.priority === "high" || t.priority === "low" ? t.priority : "medium",
        confidence: "high",
      }));

    return {
      agenda: parsed.agenda?.trim() || deterministic.agenda,
      drafts: drafts.length > 0 ? drafts : deterministic.drafts,
      engine: "ai+pattern",
    };
  } catch {
    return { ...deterministic, engine: "pattern" };
  }
}
