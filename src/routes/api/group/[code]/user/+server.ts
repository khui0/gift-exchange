import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import { memberMessageSchema, removeMemberSchema, readBody } from "#lib/server/group-validation.js";

// Join user to group
export async function POST({ locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;
  const userId = locals.user.id;

  await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId, closed: swapGroup.closed })
        .from(swapGroup)
        .where(eq(swapGroup.code, code))
        .for("update")
    )[0];

    if (!group) {
      return error(400, "Group does not exist");
    }

    if (group.closed) {
      return error(403, "Group is closed");
    }

    if (group.ownerId === null) {
      return error(403, "Group is archived");
    }

    await tx
      .insert(swapGroupMember)
      .values({
        groupId: group.groupId,
        userId,
        message: "",
      })
      .onConflictDoNothing();
  });

  return Response.json({}, { status: 201 });
}

// Update message
export async function PATCH({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;

  const group = (
    await db
      .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId })
      .from(swapGroup)
      .where(eq(swapGroup.code, code))
  )[0];

  if (!group) {
    return error(400, "Group does not exist");
  }

  if (group.ownerId === null) {
    return error(403, "Group is read only");
  }

  const body = await readBody(request, memberMessageSchema);

  let updatedMember: { id: number } | undefined;

  try {
    [updatedMember] = await db
      .update(swapGroupMember)
      .set({
        message: body.message || "",
      })
      .where(
        and(eq(swapGroupMember.groupId, group.groupId), eq(swapGroupMember.userId, locals.user.id)),
      )
      .returning({ id: swapGroupMember.id });
  } catch {
    return error(500);
  }

  // Fix: reject stale saves after leaving instead of reporting a successful update.
  if (!updatedMember) {
    return error(403, "You are no longer a member of this group");
  }

  return Response.json({}, { status: 201 });
}

// Delete user
export async function DELETE({ request, locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;
  const userId = locals.user.id;
  const body = await readBody(request, removeMemberSchema);

  await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId, closed: swapGroup.closed })
        .from(swapGroup)
        .where(eq(swapGroup.code, code))
        .for("update")
    )[0];

    if (!group) {
      return error(400, "Group does not exist");
    }

    // Prevent non owner from deleting other users
    if (group.ownerId !== userId && body.userId !== userId) {
      return error(403, "Unauthorized");
    }

    if (group.ownerId === userId && body.userId === userId) {
      return error(400, "Cannot delete yourself");
    }

    if (group.closed && body.userId === userId) {
      return error(403, "Cannot leave after matches have been picked");
    }

    try {
      await tx
        .delete(swapGroupMember)
        .where(
          and(eq(swapGroupMember.groupId, group.groupId), eq(swapGroupMember.userId, body.userId)),
        );
    } catch {
      return error(500);
    }
  });

  return Response.json({}, { status: 201 });
}
