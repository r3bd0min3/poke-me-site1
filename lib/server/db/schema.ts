import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { BadgeRarity, Block, Overlay, SocialLink, Theme } from '../../types'

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea'
  },
})

/** Timestamps are stored as epoch milliseconds so they match the existing app types. */
const ms = (name: string) => bigint(name, { mode: 'number' })

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    salt: text('salt').notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    suspendedAt: ms('suspended_at'),
    suspensionReason: text('suspension_reason'),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [uniqueIndex('users_username_uq').on(t.username)],
)

export const sites = pgTable(
  'sites',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    username: text('username').notNull(),
    displayName: text('display_name').notNull(),
    avatar: text('avatar').notNull().default(''),
    bio: text('bio').notNull().default(''),
    age: integer('age'),
    pronouns: text('pronouns').notNull().default(''),
    sexuality: text('sexuality').notNull().default(''),
    sexualityFlag: text('sexuality_flag').notNull().default('rainbow'),
    customSexualityImage: text('custom_sexuality_image').notNull().default(''),
    showSexualityFlag: boolean('show_sexuality_flag').notNull().default(true),
    showPokeCount: boolean('show_poke_count').notNull().default(true),
    commentsEnabled: boolean('comments_enabled').notNull().default(false),
    languages: jsonb('languages').$type<string[]>().notNull().default([]),
    mbti: text('mbti').notNull().default(''),
    avatarShape: text('avatar_shape').$type<'circle' | 'square'>().notNull().default('circle'),
    fandoms: jsonb('fandoms').$type<string[]>().notNull().default([]),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    socials: jsonb('socials').$type<SocialLink[]>().notNull().default([]),
    otherLinks: jsonb('other_links').$type<SocialLink[]>().notNull().default([]),
    displayBadges: jsonb('display_badges').$type<string[]>().notNull().default([]),
    theme: jsonb('theme').$type<Theme>().notNull(),
    blocks: jsonb('blocks').$type<Block[]>().notNull().default([]),
    overlays: jsonb('overlays').$type<Overlay[]>().notNull().default([]),
    /** Version of the block/layout format, so a future free-form editor can migrate old sites. */
    schemaVersion: integer('schema_version').notNull().default(1),
    searchText: text('search_text').notNull().default(''),
    updatedAt: ms('updated_at').notNull(),
  },
  (t) => [index('sites_updated_at_idx').on(t.updatedAt)],
)

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie token; the raw token is never stored. */
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: ms('expires_at').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
)

export const pokes = pgTable(
  'pokes',
  {
    fromId: text('from_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toId: text('to_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromId, t.toId] }), index('pokes_to_idx').on(t.toId)],
)

export const siteComments = pgTable(
  'site_comments',
  {
    id: text('id').primaryKey(),
    siteOwnerId: text('site_owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [
    index('site_comments_owner_created_idx').on(t.siteOwnerId, t.createdAt),
    index('site_comments_author_idx').on(t.authorId),
  ],
)

export const posts = pgTable(
  'posts',
  {
    id: text('id').primaryKey(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull().default(''),
    mediaUrl: text('media_url'),
    mediaType: text('media_type'),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [index('posts_author_created_idx').on(t.authorId, t.createdAt), index('posts_created_idx').on(t.createdAt)],
)

export const postNuzzles = pgTable(
  'post_nuzzles',
  {
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] }), index('post_nuzzles_user_idx').on(t.userId, t.createdAt)],
)

export const postComments = pgTable(
  'post_comments',
  {
    id: text('id').primaryKey(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): AnyPgColumn => postComments.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [index('post_comments_post_created_idx').on(t.postId, t.createdAt), index('post_comments_parent_idx').on(t.parentId)],
)

export const postCommentNuzzles = pgTable(
  'post_comment_nuzzles',
  {
    commentId: text('comment_id')
      .notNull()
      .references(() => postComments.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.commentId, t.userId] }),
    index('post_comment_nuzzles_user_idx').on(t.userId, t.createdAt),
  ],
)

export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index('user_blocks_blocked_idx').on(t.blockedId)],
)

/** One chat per pair. userA < userB (string order) so the pair is unique regardless of direction. */
export const threads = pgTable(
  'threads',
  {
    id: text('id').primaryKey(),
    userA: text('user_a')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userB: text('user_b')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [uniqueIndex('threads_pair_uq').on(t.userA, t.userB), index('threads_b_idx').on(t.userB)],
)

export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    senderId: text('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [index('messages_thread_idx').on(t.threadId, t.createdAt)],
)

export const chatTyping = pgTable(
  'chat_typing',
  {
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: ms('expires_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.threadId, t.userId] }),
    index('chat_typing_expires_idx').on(t.expiresAt),
  ],
)

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fromUserId: text('from_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<'poke' | 'mutual' | 'badge_earned' | 'custom_badge_awarded' | 'site_comment' | 'post_nuzzle' | 'post_comment'>().notNull(),
    threadId: text('thread_id').references(() => threads.id, { onDelete: 'set null' }),
    badgeTitle: text('badge_title'),
    siteOwnerId: text('site_owner_id').references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: ms('created_at').notNull(),
    read: boolean('read').notNull().default(false),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
)

/** Metadata for uploads. The bytes live in R2 (storage = 'r2') or, as a fallback, in `data` (storage = 'db'). */
export const media = pgTable('media', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  size: integer('size').notNull(),
  storage: text('storage').$type<'r2' | 'db'>().notNull(),
  data: bytea('data'),
  createdAt: ms('created_at').notNull(),
})

/** Fixed-window counters for rate limiting. Old windows are deleted opportunistically. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: ms('window_start').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index('rate_limits_window_idx').on(t.windowStart)],
)

export const userBadges = pgTable(
  'user_badges',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: text('badge_id').notNull(),
    earnedAt: ms('earned_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.badgeId] }),
    index('user_badges_badge_idx').on(t.badgeId),
  ],
)

export const customBadges = pgTable(
  'custom_badges',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    rarity: text('rarity').$type<BadgeRarity>().notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [index('custom_badges_created_idx').on(t.createdAt)],
)

export const adminAuditLog = pgTable(
  'admin_audit_log',
  {
    id: text('id').primaryKey(),
    actorId: text('actor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    action: text('action').notNull(),
    targetUserId: text('target_user_id').notNull(),
    targetUsername: text('target_username').notNull(),
    details: jsonb('details').$type<Record<string, string | number | boolean | null>>().notNull().default({}),
    createdAt: ms('created_at').notNull(),
  },
  (t) => [index('admin_audit_created_idx').on(t.createdAt), index('admin_audit_target_idx').on(t.targetUserId, t.createdAt)],
)
