import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }), // Delete account on user deletion
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const swapGroup = pgTable("swap_group", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  pattern: integer("banner").default(1),
  code: text("code").notNull().unique(),
  closed: boolean("closed"),
});

export const swapGroupMember = pgTable(
  "swap_group_member",
  {
    id: serial("id").primaryKey(),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
    groupId: integer("group_id")
      .notNull()
      .references(() => swapGroup.id, { onDelete: "cascade" }), // Delete membership on group deletion
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // Delete membership on user deletion
    message: text("message").notNull(),
  },
  (table) => [uniqueIndex("unique_member_per_group").on(table.groupId, table.userId)],
);

export const swapGroupMatch = pgTable(
  "swap_group_match",
  {
    id: serial("id").primaryKey(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    notifiedAt: timestamp("notified_at"),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    groupId: integer("group_id")
      .notNull()
      .references(() => swapGroup.id, { onDelete: "cascade" }), // Delete match on group deletion
    senderId: text("sender_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // Delete match on sender deletion
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // Delete match on recipient deletion
  },
  (table) => [
    uniqueIndex("unique_sender_per_group").on(table.groupId, table.senderId),
    uniqueIndex("unique_recipient_per_group").on(table.groupId, table.recipientId),
    uniqueIndex("unique_pair_per_group").on(table.groupId, table.senderId, table.recipientId),
  ],
);

export const swapGroupRestriction = pgTable(
  "swap_group_restriction",
  {
    id: serial("id").primaryKey(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    groupId: integer("group_id")
      .notNull()
      .references(() => swapGroup.id, { onDelete: "cascade" }), // Delete restriction on group deletion
    senderId: text("sender_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // Delete restriction on sender deletion
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }), // Delete restriction on recipient deletion
  },
  (table) => [
    uniqueIndex("unique_restriction_per_group").on(
      table.groupId,
      table.senderId,
      table.recipientId,
    ),
  ],
);

export const swapGroupPost = pgTable("swap_group_post", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  editedAt: timestamp("edited_at"),
  groupId: integer("group_id")
    .notNull()
    .references(() => swapGroup.id, { onDelete: "cascade" }), // Delete post on group deletion
  userId: text("user_id").notNull(),
  message: text("message").notNull(),
  pinned: boolean().default(false),
});

export const swapGroupWishlistItem = pgTable(
  "swap_group_wishlist_item",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => swapGroupMember.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("wishlist_item_member_idx").on(table.memberId)],
);
