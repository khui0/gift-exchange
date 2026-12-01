import { db } from "#lib/server/db/index.js";
import {
  swapGroup,
  swapGroupMatch,
  swapGroupMember,
  swapGroupRestriction,
  user,
} from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq, inArray, isNull } from "drizzle-orm";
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

  await db.transaction(async (tx) => {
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
  });

  // Matching has committed. Delivery errors must not suggest the draw failed.
  const warning = await notifyMembers(code, userId).catch(() => true);
  return Response.json(warning ? { warning: notificationWarning } : {}, { status: 201 });
}

const notificationWarning =
  "Some notification emails could not be sent. Use Retry Notifications in Manage Group to try again. Your matches have been saved.";

async function notifyMembers(code: string, userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Serialize delivery with other retries and resets so emails refer to the
    // current draw, and a successful delivery is not resent by parallel retries.
    const [group] = await tx
      .select({
        id: swapGroup.id,
        ownerId: swapGroup.ownerId,
        name: swapGroup.name,
        closed: swapGroup.closed,
      })
      .from(swapGroup)
      .where(eq(swapGroup.code, code))
      .for("update");
    if (!group) error(404, "Group does not exist");
    if (group.ownerId !== userId) error(403, "Unauthorized");
    if (!group.closed) return false;

    const pending = await tx
      .select({ id: swapGroupMatch.id, name: user.name, email: user.email })
      .from(swapGroupMatch)
      .innerJoin(user, eq(swapGroupMatch.senderId, user.id))
      .innerJoin(
        swapGroupMember,
        and(
          eq(swapGroupMember.userId, user.id),
          eq(swapGroupMember.groupId, swapGroupMatch.groupId),
        ),
      )
      .where(and(eq(swapGroupMatch.groupId, group.id), isNull(swapGroupMatch.notifiedAt)));
    if (pending.length === 0) return false;

    const delivered = new Set(
      await sendGroupNotification(pending, group.name, `${APP_URL}/g/${code}`),
    );
    const deliveredIds = pending
      .filter((member) => delivered.has(member.email))
      .map((member) => member.id);
    if (deliveredIds.length > 0) {
      await tx
        .update(swapGroupMatch)
        .set({ notifiedAt: new Date(), updatedAt: swapGroupMatch.updatedAt })
        .where(inArray(swapGroupMatch.id, deliveredIds));
    }
    return deliveredIds.length !== pending.length;
  });
}

// Retry notifications without changing any assignments.
export async function PATCH({ locals, params }) {
  if (!locals.session || !locals.user) error(401, "Unauthorized");
  const warning = await notifyMembers(params.code, locals.user.id);
  return Response.json(warning ? { warning: notificationWarning } : {}, { status: 200 });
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
