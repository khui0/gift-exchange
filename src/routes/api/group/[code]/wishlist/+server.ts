import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, swapGroupPost, swapGroupWishlistItem } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import * as z from "zod";

const name = z.string().trim().min(1).max(100);
const url = z.httpUrl().nullish();
const notes = z.string().trim().max(250).nullish();
const itemId = z.int32().positive();

const createItemSchema = z.object({ name, url, notes });
const updateItemSchema = z.object({ id: itemId, name, url, notes });
const deleteItemSchema = z.object({ id: itemId });

// Create post
export async function POST({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  // Validate request body
  const body = await request.json().catch(() => {
    error(400, "Invalid JSON");
  });

  const result = createItemSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { name, url, notes } = result.data;

  const code = params.code;

  const group = (
    await db
      .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId })
      .from(swapGroup)
      .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
      .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, locals.user.id)))
  )[0];

  if (!group) {
    return error(403, "You don't have access to this group");
  }

  if (group.ownerId === null) {
    return error(403, "Group is read only");
  }

  const total = await db.$count(swapGroupWishlistItem, and(eq(swapGroupWishlistItem, group.groupId)));

  if (total >= 500) {
    error(409, "Group has reached its post limit");
  }

  await db
    .insert(swapGroupPost)
    .values({
      groupId: group.groupId,
      userId: locals.user.id,
      message: message,
    })
    .onConflictDoNothing();

  return Response.json({}, { status: 201 });
}

// Update post
export async function PATCH({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  // Validate request body
  const body = await request.json().catch(() => {
    error(400, "Invalid JSON");
  });

  const result = updateItemSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { id, message } = result.data;

  const code = params.code;

  const group = (
    await db
      .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId })
      .from(swapGroup)
      .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
      .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, locals.user.id)))
  )[0];

  if (!group) {
    return error(403, "You don't have access to this group");
  }

  if (group.ownerId === null) {
    return error(403, "This group is read only");
  }

  const [updatedPost] = await db
    .update(swapGroupPost)
    .set({ message })
    .where(
      and(
        eq(swapGroupPost.id, id),
        eq(swapGroupPost.groupId, group.groupId),
        eq(swapGroupPost.userId, locals.user.id),
      ),
    )
    .returning({ id: swapGroupPost.id });

  if (!updatedPost) {
    error(404, "Post not found or not editable");
  }

  return Response.json({}, { status: 200 });
}

// Delete post
export async function DELETE({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  // Validate request body
  const body = await request.json().catch(() => {
    error(400, "Invalid JSON");
  });

  const result = deleteItemSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { id } = result.data;

  const code = params.code;

  const group = (
    await db
      .select({ groupId: swapGroup.id })
      .from(swapGroup)
      .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
      .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, locals.user.id)))
  )[0];

  if (!group) {
    return error(403, "You don't have access to this group");
  }

  const post = (
    await db
      .select({
        id: swapGroupPost.id,
        groupId: swapGroupPost.groupId,
        userId: swapGroupPost.userId,
      })
      .from(swapGroupPost)
      .innerJoin(swapGroup, eq(swapGroupPost.groupId, swapGroup.id))
      .where(and(eq(swapGroup.code, code), eq(swapGroupPost.id, id)))
  )[0];

  if (!post) {
    return error(404, "Unable to find post");
  }

  // Prevent users from deleting other users' posts
  if (post.userId !== locals.user.id) {
    return error(403, "Unauthorized");
  }

  try {
    await db.delete(swapGroupPost).where(eq(swapGroupPost.id, post.id));
    return Response.json({}, { status: 200 });
  } catch {
    return error(500);
  }
}
