import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, swapGroupRestriction } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import { readBody, restrictionsSchema } from "#lib/server/group-validation.js";

export async function PUT({ request, locals, params }) {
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

    if (group.ownerId !== userId) {
      return error(403, "Unauthorized");
    }

    if (group.closed) {
      return error(403, "Matches have already been generated");
    }

    const body = await readBody(request, restrictionsSchema);

    const restrictions = body.restrictions
      .filter((item) => {
        return item.split("->")[0] === body.senderId;
      })
      .map((item) => {
        return {
          groupId: group.groupId,
          senderId: body.senderId,
          recipientId: item.split("->")[1],
        };
      });

    const members = new Set(
      (
        await tx
          .select({ userId: swapGroupMember.userId })
          .from(swapGroupMember)
          .where(eq(swapGroupMember.groupId, group.groupId))
      ).map((member) => member.userId),
    );
    if (
      !members.has(body.senderId) ||
      restrictions.some(
        (item) => !members.has(item.recipientId) || item.recipientId === body.senderId,
      )
    ) {
      error(400, "Restrictions must refer to current members of this group");
    }

    try {
      await tx
        .delete(swapGroupRestriction)
        .where(
          and(
            eq(swapGroupRestriction.groupId, group.groupId),
            eq(swapGroupRestriction.senderId, body.senderId),
          ),
        );

      if (restrictions.length > 0) {
        await tx.insert(swapGroupRestriction).values(restrictions).onConflictDoNothing();
      }
    } catch {
      return error(500);
    }
  });

  return Response.json({}, { status: 201 });
}
