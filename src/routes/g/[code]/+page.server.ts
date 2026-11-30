import { db } from "#lib/server/db/index.js";
import {
  swapGroup,
  swapGroupMatch,
  swapGroupMember,
  swapGroupPost,
  swapGroupRestriction,
  swapGroupWishlistItem,
  user,
} from "#lib/server/db/schema.js";
import { error } from "@sveltejs/kit";
import { and, asc, desc, eq, or } from "drizzle-orm";

export async function load({ locals, params }) {
  const basic = (
    await db
      .select({
        ownerId: swapGroup.ownerId,
        name: swapGroup.name,
        description: swapGroup.description,
        pattern: swapGroup.pattern,
        code: swapGroup.code,
        closed: swapGroup.closed,
      })
      .from(swapGroup)
      .where(eq(swapGroup.code, params.code))
  )[0];

  if (!basic) {
    throw error(404, "Group not found");
  }

  const publicData = {
    name: basic.name,
    description: basic.description,
    code: basic.code,
    closed: basic.closed ?? false,
    pattern: basic.pattern ?? 1,
    archived: basic.ownerId === null,
  };

  // Return public data if request is unauthenticated
  if (!locals.user || !locals.session) {
    return publicData;
  }

  const group = (
    await db
      .select({
        id: swapGroup.id,
        ownerId: swapGroup.ownerId,
        createdAt: swapGroup.createdAt,
        updatedAt: swapGroup.updatedAt,
        name: swapGroup.name,
        description: swapGroup.description,
        pattern: swapGroup.pattern,
        code: swapGroup.code,
        closed: swapGroup.closed,
        owner: {
          name: user.name,
          id: user.id,
        },
      })
      .from(swapGroup)
      .leftJoin(swapGroupMember, eq(swapGroupMember.groupId, swapGroup.id))
      .leftJoin(user, eq(swapGroup.ownerId, user.id))
      .where(
        and(
          eq(swapGroup.code, params.code),
          or(eq(swapGroup.ownerId, locals.user.id), eq(swapGroupMember.userId, locals.user.id)),
        ),
      )
  )[0];

  if (!group) {
    return publicData;
  }

  const members = await db
    .select({
      id: user.id,
      name: user.name,
    })
    .from(swapGroupMember)
    .innerJoin(user, eq(swapGroupMember.userId, user.id))
    .where(eq(swapGroupMember.groupId, group.id))
    .orderBy(asc(user.name));

  const posts = await db
    .select({
      id: swapGroupPost.id,
      name: user.name,
      userId: swapGroupPost.userId,
      message: swapGroupPost.message,
      createdAt: swapGroupPost.createdAt,
      updatedAt: swapGroupPost.updatedAt,
      editedAt: swapGroupPost.editedAt,
      pinned: swapGroupPost.pinned,
    })
    .from(swapGroupPost)
    .leftJoin(user, eq(swapGroupPost.userId, user.id))
    .where(eq(swapGroupPost.groupId, group.id))
    .orderBy(desc(swapGroupPost.pinned), desc(swapGroupPost.createdAt));

  const self = (
    await db
      .select({
        id: user.id,
        name: user.name,
        message: swapGroupMember.message,
      })
      .from(swapGroupMember)
      .innerJoin(user, eq(swapGroupMember.userId, user.id))
      .where(and(eq(swapGroupMember.groupId, group.id), eq(swapGroupMember.userId, locals.user.id)))
  )[0];

  const isOwner = group.owner?.id === locals.user.id;

  const restrictions = isOwner
    ? new Set(
        (
          await db
            .select()
            .from(swapGroupRestriction)
            .where(eq(swapGroupRestriction.groupId, group.id))
        ).map((item) => `${item.senderId}->${item.recipientId}`),
      )
    : null;

  const match =
    (
      await db
        .select({
          id: swapGroupMatch.recipientId,
          name: user.name,
          message: swapGroupMember.message,
          updatedAt: swapGroupMatch.updatedAt,
        })
        .from(swapGroupMatch)
        .innerJoin(user, eq(swapGroupMatch.recipientId, user.id))
        // Fix: prevent recipient messages from being read from another group.
        .innerJoin(
          swapGroupMember,
          and(
            eq(swapGroupMatch.recipientId, swapGroupMember.userId),
            eq(swapGroupMatch.groupId, swapGroupMember.groupId),
          ),
        )
        .where(
          and(eq(swapGroupMatch.groupId, group.id), eq(swapGroupMatch.senderId, locals.user.id)),
        )
        .limit(1)
    ).at(0) ?? null;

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
    .where(and(eq(swapGroupMember.groupId, group.id), eq(swapGroupMember.userId, locals.user.id)))
    .orderBy(desc(swapGroupWishlistItem.updatedAt));

  return {
    joined: {
      group,
      self: {
        ...self,
        wishlist,
      },
      members,
      posts,
      restrictions,
      isOwner,
      match,
      archived: group.ownerId === null,
    },
  };
}
