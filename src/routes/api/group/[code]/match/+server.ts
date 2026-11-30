import { db } from "#lib/server/db/index.js";
import {
  swapGroup,
  swapGroupMatch,
  swapGroupMember,
  swapGroupRestriction,
  user,
} from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";
import { swap } from "./swap.js";
import { sendGroupNotification } from "#lib/server/email.svelte.js";
import { APP_URL } from "$app/env/private";

// Generate group matches
export async function POST({ locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;
  const userId = locals.user.id;

  const { group, members } = await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({
          groupId: swapGroup.id,
          ownerId: swapGroup.ownerId,
          name: swapGroup.name,
          closed: swapGroup.closed,
        })
        .from(swapGroup)
        .where(eq(swapGroup.code, code))
        .for("update")
    )[0];

    if (!group) {
      return error(400, "Group does not exist");
    }

    if (group.ownerId !== userId) {
      return error(403, "Unauthorized");
    }

    if (group.closed) {
      return error(409, "Matches have already been generated");
    }

    const members = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        message: swapGroupMember.message,
      })
      .from(swapGroupMember)
      .innerJoin(user, eq(swapGroupMember.userId, user.id))
      .where(eq(swapGroupMember.groupId, group.groupId));

    const restrictions = new Set(
      (
        await tx
          .select()
          .from(swapGroupRestriction)
          .where(eq(swapGroupRestriction.groupId, group.groupId))
      ).map((item) => `${item.senderId}->${item.recipientId}`),
    );

    const pairs = swap(
      members.map((user) => user.id),
      restrictions,
    );

    if (pairs === null) {
      return error(400, "Unable to generate, check restrictions");
    }

    const values = Object.entries(pairs).map(([senderId, recipientId]) => ({
      groupId: group.groupId,
      senderId,
      recipientId,
    }));

    try {
      await tx.delete(swapGroupMatch).where(eq(swapGroupMatch.groupId, group.groupId));
      await tx.insert(swapGroupMatch).values(values).onConflictDoNothing();
      await tx
        .update(swapGroup)
        .set({
          closed: true,
        })
        .where(eq(swapGroup.id, group.groupId));
    } catch {
      return error(500);
    }

    return { group, members };
  });

  try {
    await sendGroupNotification(
      members.map((user) => ({
        name: user.name,
        email: user.email,
      })),
      group.name,
      `${APP_URL}/g/${code}`,
    );

    return Response.json({}, { status: 201 });
  } catch {
    return error(500);
  }
}

// Reset group matches
export async function DELETE({ locals, params }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;
  const userId = locals.user.id;

  await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({ groupId: swapGroup.id, ownerId: swapGroup.ownerId })
        .from(swapGroup)
        .where(eq(swapGroup.code, code))
        .for("update")
    )[0];

    if (!group) {
      return error(400, "Group does not exist");
    }

    if (group.ownerId !== userId) {
      return error(403, "Unauthorized");
    }

    try {
      await tx.delete(swapGroupMatch).where(eq(swapGroupMatch.groupId, group.groupId));
      await tx
        .update(swapGroup)
        .set({
          closed: false,
        })
        .where(eq(swapGroup.id, group.groupId));
    } catch {
      return error(500);
    }
  });

  return Response.json({}, { status: 201 });
}
