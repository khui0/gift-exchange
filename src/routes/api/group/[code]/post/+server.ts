import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, swapGroupPost } from "#lib/server/db/schema.js";
import { getGroupPosts } from "#lib/server/group-posts.js";
import { error } from "@sveltejs/kit";
import { and, eq, or } from "drizzle-orm";
import * as z from "zod";

const message = z.string().trim().min(1).max(250);
const postId = z.int32().positive();

const createPostSchema = z.object({ message });
const updatePostSchema = z.object({ id: postId, message });
const deletePostSchema = z.object({ id: postId });
const postFields = {
  id: swapGroupPost.id,
  userId: swapGroupPost.userId,
  message: swapGroupPost.message,
  createdAt: swapGroupPost.createdAt,
  updatedAt: swapGroupPost.updatedAt,
};

// Read posts
export async function GET({ url, locals, params }) {
  if (!locals.session || !locals.user) {
    error(401, "Unauthorized");
  }

  const [group] = await db
    .select({ id: swapGroup.id })
    .from(swapGroup)
    .leftJoin(swapGroupMember, eq(swapGroupMember.groupId, swapGroup.id))
    .where(
      and(
        eq(swapGroup.code, params.code),
        or(eq(swapGroup.ownerId, locals.user.id), eq(swapGroupMember.userId, locals.user.id)),
      ),
    )
    .limit(1);

  if (!group) {
    error(403, "You don't have access to this group");
  }

  const page = await getGroupPosts(group.id, url.searchParams.get("cursor"));
  return Response.json(page, { headers: { "Cache-Control": "private, no-store" } });
}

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

  const post = await db.transaction(async (tx) => {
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
      return error(403, "Group is read only");
    }

    const total = await tx.$count(swapGroupPost, eq(swapGroupPost.groupId, group.groupId));

    if (total >= 500) {
      error(409, "Group has reached its post limit");
    }

    const [createdPost] = await tx
      .insert(swapGroupPost)
      .values({
        groupId: group.groupId,
        userId,
        message: message,
      })
      .returning(postFields);

    return createdPost;
  });

  return Response.json({ ...post, name: locals.user.name }, { status: 201 });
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
    .returning(postFields);

  if (!updatedPost) {
    error(404, "Post not found or not editable");
  }

  return Response.json({ ...updatedPost, name: locals.user.name }, { status: 200 });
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
