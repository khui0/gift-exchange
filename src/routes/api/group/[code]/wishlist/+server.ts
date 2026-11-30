import { db } from "#lib/server/db/index.js";
import { swapGroup, swapGroupMember, swapGroupWishlistItem } from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";
import * as z from "zod";

const name = z.string().trim().min(1).max(100);
const url = z.httpUrl().nullish();
const notes = z.string().trim().max(250).nullish();
const itemId = z.int32().positive();

const createItemSchema = z.object({ name, url, notes });
const updateItemSchema = z.object({ id: itemId, name, url, notes });
const deleteItemSchema = z.object({ id: itemId });

export async function GET({ locals, params, url }) {
  if (!locals.session || !locals.user) {
    return error(401, "Unauthorized");
  }

  const code = params.code;
  const userId = url.searchParams.get("userId");

  if (!userId) {
    return error(400, "Missing userId");
  }

  const group = (
    await db
      .select({ id: swapGroup.id })
      .from(swapGroup)
      .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
      .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, locals.user.id)))
      .limit(1)
  ).at(0);

  if (!group) {
    error(403, "You don't have access to this group");
  }

  const wishlist = await db
    .select({
      id: swapGroupWishlistItem.id,
      name: swapGroupWishlistItem.name,
      url: swapGroupWishlistItem.url,
      notes: swapGroupWishlistItem.notes,
      updatedAt: swapGroupWishlistItem.updatedAt,
    })
    .from(swapGroupWishlistItem)
    .innerJoin(swapGroupMember, eq(swapGroupWishlistItem.memberId, swapGroupMember.id))
    .where(and(eq(swapGroupMember.groupId, group.id), eq(swapGroupMember.userId, userId)))
    .orderBy(desc(swapGroupWishlistItem.updatedAt));

  return Response.json(wishlist, { status: 200 });
}

// Create wishlist item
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
  const userId = locals.user.id;

  await db.transaction(async (tx) => {
    const group = (
      await tx
        .select({
          groupId: swapGroup.id,
          ownerId: swapGroup.ownerId,
          memberId: swapGroupMember.id,
        })
        .from(swapGroup)
        .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
        .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, userId)))
        .for("update", { of: swapGroupMember })
    )[0];

    if (!group) {
      return error(403, "You don't have access to this group");
    }

    if (group.ownerId === null) {
      return error(403, "Group is read only");
    }

    const total = await tx.$count(
      swapGroupWishlistItem,
      eq(swapGroupWishlistItem.memberId, group.memberId),
    );

    if (total >= 100) {
      error(409, "You cannot have more than 100 wishlist items");
    }

    await tx.insert(swapGroupWishlistItem).values({
      memberId: group.memberId,
      name,
      url,
      notes,
    });
  });

  return Response.json({}, { status: 201 });
}

// Update wishlist item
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

  const { id, name, url, notes } = result.data;

  const code = params.code;

  const group = (
    await db
      .select({
        groupId: swapGroup.id,
        ownerId: swapGroup.ownerId,
        memberId: swapGroupMember.id,
      })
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
    .update(swapGroupWishlistItem)
    .set({ name, url, notes })
    .where(
      and(eq(swapGroupWishlistItem.id, id), eq(swapGroupWishlistItem.memberId, group.memberId)),
    )
    .returning({ id: swapGroupWishlistItem.id });

  if (!updatedPost) {
    error(404, "Post not found or not editable");
  }

  return Response.json({}, { status: 200 });
}

// Delete wishlist item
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
      .select({
        groupId: swapGroup.id,
        memberId: swapGroupMember.id,
      })
      .from(swapGroup)
      .innerJoin(swapGroupMember, eq(swapGroup.id, swapGroupMember.groupId))
      .where(and(eq(swapGroup.code, code), eq(swapGroupMember.userId, locals.user.id)))
  )[0];

  if (!group) {
    return error(403, "You don't have access to this group");
  }

  const [deletedItem] = await db
    .delete(swapGroupWishlistItem)
    .where(
      and(eq(swapGroupWishlistItem.id, id), eq(swapGroupWishlistItem.memberId, group.memberId)),
    )
    .returning({ id: swapGroupWishlistItem.id });

  if (!deletedItem) {
    error(404, "Wishlist item not found");
  }

  return Response.json({}, { status: 200 });
}
