import { db } from "#lib/server/db/index.js";
import { swapGroupPost, user } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import * as z from "zod";

const pageSize = 20;
const cursorSchema = z.strictObject({
  groupId: z.int32().positive(),
  id: z.int32().positive(),
  createdAt: z.iso
    .datetime({ local: true, precision: 6 })
    .length(26)
    .refine((value) => !value.startsWith("0000-")),
});

function parseCursor(value: string, groupId: number) {
  if (value.length > 256 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    error(400, "Invalid post cursor");
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    error(400, "Invalid post cursor");
  }

  const result = cursorSchema.safeParse(decoded);
  if (!result.success || result.data.groupId !== groupId) {
    error(400, "Invalid post cursor");
  }

  return result.data;
}

// Call only after checking the viewer's access to this group.
export async function getGroupPosts(groupId: number, cursor: string | null = null) {
  const after = cursor === null ? null : parseCursor(cursor, groupId);
  const rows = await db
    .select({
      id: swapGroupPost.id,
      name: user.name,
      userId: swapGroupPost.userId,
      message: swapGroupPost.message,
      createdAt: swapGroupPost.createdAt,
      updatedAt: swapGroupPost.updatedAt,
      // JavaScript Dates truncate PostgreSQL's microseconds, so keep the cursor exact.
      cursorCreatedAt: sql<string>`to_char(${swapGroupPost.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US')`,
    })
    .from(swapGroupPost)
    .leftJoin(user, eq(swapGroupPost.userId, user.id))
    .where(
      and(
        eq(swapGroupPost.groupId, groupId),
        after
          ? or(
              sql`${swapGroupPost.createdAt} < ${after.createdAt}`,
              and(
                sql`${swapGroupPost.createdAt} = ${after.createdAt}`,
                lt(swapGroupPost.id, after.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(swapGroupPost.createdAt), desc(swapGroupPost.id))
    .limit(pageSize + 1);

  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  const nextCursor =
    rows.length > pageSize && last
      ? Buffer.from(
          JSON.stringify({ groupId, id: last.id, createdAt: last.cursorCreatedAt }),
        ).toString("base64url")
      : null;

  return {
    posts: page.map((post) => ({
      id: post.id,
      name: post.name,
      userId: post.userId,
      message: post.message,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    })),
    nextCursor,
  };
}
