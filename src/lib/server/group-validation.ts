import { error } from "@sveltejs/kit";
import * as z from "zod";

export const groupDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Group name is required")
    .max(100, "Group name cannot exceed 100 characters"),
  description: z
    .string()
    .trim()
    .min(1, "Group description is required")
    .max(250, "Group description cannot exceed 250 characters"),
  pattern: z.int32().min(1).max(6),
});

export const memberMessageSchema = z.object({
  message: z.string().max(250, "Message cannot exceed 250 characters"),
});

export const removeMemberSchema = z.object({ userId: z.string().min(1) });

export const restrictionsSchema = z.object({
  senderId: z.string().min(1),
  restrictions: z.array(z.string().regex(/^[^>\s]+->[^>\s]+$/, "Invalid restriction")),
});

export async function readBody<T>(
  request: Pick<Request, "json">,
  schema: z.ZodType<T>,
): Promise<T> {
  const body = await request.json().catch(() => error(400, "Invalid JSON"));
  const result = schema.safeParse(body);
  if (!result.success) error(400, result.error.issues[0].message);
  return result.data;
}
