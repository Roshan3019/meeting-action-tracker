import { z } from "zod";

export const TaskStatusSchema = z.enum(["todo", "in_progress", "completed"]);
export const TaskPrioritySchema = z.enum(["low", "medium", "high"]);

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const CreateTaskSchema = z.object({
  meeting_id: z.string().max(64).nullable().optional(),
  title: z.string().trim().min(2, "Task title is required").max(200),
  details: z.string().trim().max(1000).optional().default(""),
  assigned_to: z.string().trim().max(80).optional().default("Unassigned"),
  assigned_by: z.string().trim().max(80).optional().default("Team"),
  team: z.string().trim().max(60).optional().default("General"),
  deadline: z
    .string()
    .trim()
    .refine((v) => v === "" || isoDateRegex.test(v), "Deadline must be YYYY-MM-DD")
    .nullable()
    .optional(),
  status: TaskStatusSchema.optional().default("todo"),
  priority: TaskPrioritySchema.optional().default("medium"),
});

export const UpdateTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  details: z.string().trim().max(1000).optional(),
  assigned_to: z.string().trim().min(1).max(80).optional(),
  assigned_by: z.string().trim().min(1).max(80).optional(),
  team: z.string().trim().min(1).max(60).optional(),
  deadline: z
    .string()
    .trim()
    .refine((v) => v === "" || isoDateRegex.test(v), "Deadline must be YYYY-MM-DD")
    .nullable()
    .optional(),
  status: TaskStatusSchema.optional(),
  priority: TaskPrioritySchema.optional(),
});

export const ProcessNotesSchema = z.object({
  agenda: z.string().trim().max(160).optional().default("Team Sync"),
  raw_notes: z.string().trim().min(5, "Please enter meeting notes to process").max(15000),
  assigned_by: z.string().trim().max(80).optional().default("Team"),
  default_team: z.string().trim().max(60).optional().default("General"),
  save_tasks: z.boolean().optional().default(false),
});

export const BatchSaveTasksSchema = z.object({
  agenda: z.string().trim().max(160).optional().default("Team Sync"),
  raw_notes: z.string().trim().min(1).max(15000),
  tasks: z.array(CreateTaskSchema).min(1).max(50),
});
