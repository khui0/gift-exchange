import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, user } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

// Create new group
export async function POST({ request, locals }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const body = await request.json();

  if (!body.name || !body.description) {
    return error(400, "Missing parameters");
  }

  if (body.name.length > 100) {
    return error(400, "Group name cannot exceed 100 characters");
  }

  if (body.description.length > 250) {
    return error(400, "Group description cannot exceed 250 characters");
  }

  if (body.pattern < 1 || body.pattern > 6) {
    return error(400, "Banner index is out of range");
  }

  const code = generateCode(7);
  const userId = locals.user.id;

  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");
    if (!owner) error(401, "Unauthorized");

    if ((await tx.$count(swapGroup, eq(swapGroup.ownerId, userId))) >= 5) {
      error(403, "Maximum number of groups exceeded (5)");
    }

    const [group] = await tx
      .insert(swapGroup)
      .values({
        ownerId: userId,
        name: body.name,
        description: body.description,
        pattern: body.pattern,
        code,
        closed: false,
      })
      .returning({ id: swapGroup.id });

    await tx.insert(swapGroupMember).values({
      groupId: group.id,
      userId,
      message: "",
    });
  });

  return Response.json({ code }, { status: 201 });
}

function generateCode(length: number): string {
  // https://stackoverflow.com/a/1349426
  let result = "";
  const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const charactersLength = characters.length;
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }
  return result;
}
