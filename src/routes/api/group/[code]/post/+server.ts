import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, swapGroupPost } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import * as z from "zod";

const postId = z.int32().positive();
const message = z.string().trim().min(1).max(500);
const pinned = z.boolean();

const createPostSchema = z.object({ message });
const updatePostSchema = z
  .object({ id: postId, message: message.optional(), pinned: pinned.optional() })
  .refine((data) => data.message !== undefined || data.pinned !== undefined, {
    message: "Message or pinned is required",
  });
const deletePostSchema = z.object({ id: postId });

// Create post
export async function POST({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  // Validate request body
  const body = await request.json().catch(() => {
    error(400, "Invalid JSON");
  });

  const result = createPostSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { message } = result.data;

  const code = params.code;
  const userId = locals.user.id;

  await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId })
        .from(swapGroup)
        .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
        .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, userId)))
        .for("update", { of: swapGroup })
    )[0];

    if (!group) {
      return error(403, "You don't have access to this group");
    }

    if (group.ownerId === null) {
      return error(403, "Group is read-only");
    }

    const total = await tx.$count(swapGroupPost, eq(swapGroupPost.groupId, group.groupId));

    if (total >= 500) {
      error(409, "Group has reached its post limit");
    }

    await tx
      .insert(swapGroupPost)
      .values({
        groupId: group.groupId,
        userId,
        message: message,
      })
      .onConflictDoNothing();
  });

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

  const result = updatePostSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { id, message, pinned } = result.data;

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
    return error(403, "This group is read-only");
  }

  if (pinned !== undefined && group.ownerId !== locals.user.id) {
    return error(403, "You do not have permissions to pin posts");
  }

  const postFilter = and(
    eq(swapGroupPost.id, id),
    eq(swapGroupPost.groupId, group.groupId),
    message !== undefined ? eq(swapGroupPost.userId, locals.user.id) : undefined,
  );

  const [existingPost] = await db
    .select({ message: swapGroupPost.message })
    .from(swapGroupPost)
    .where(postFilter);

  if (!existingPost) {
    error(404, "Post not found or not editable");
  }

  const messageChanged = message !== undefined && message !== existingPost.message;

  const [updatedPost] = await db
    .update(swapGroupPost)
    .set({
      message,
      pinned,
      editedAt: messageChanged ? new Date() : undefined,
    })
    .where(postFilter)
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

  const result = deletePostSchema.safeParse(body);

  if (!result.success) {
    error(400, result.error.issues[0].message);
  }

  const { id } = result.data;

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

  // Only the post's author or this group's owner may delete it.
  if (post.userId !== locals.user.id && group.ownerId !== locals.user.id) {
    return error(403, "Unauthorized");
  }

  try {
    await db.delete(swapGroupPost).where(eq(swapGroupPost.id, post.id));
    return Response.json({}, { status: 200 });
  } catch {
    return error(500);
  }
}
