import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupRestriction } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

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

    const body = await request.json();

    if (group.closed) {
      return error(403, "Matches have already been generated");
    }

    if (!body.restrictions || !Array.isArray(body.restrictions)) {
      return error(400, "Missing restrictions");
    }

    if (!body.senderId) {
      return error(400, "Missing sender ID");
    }

    const restrictions = (body.restrictions as string[])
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
