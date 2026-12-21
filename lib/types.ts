export type FontKey = 'clean' | 'cute' | 'retro' | 'serif' | 'pixel' | 'handwritten'

/** Number of columns (out of 6) a block spans on the canvas. */
export type BlockWidth = 2 | 3 | 4 | 6

interface BaseBlock {
  id: string
  width: BlockWidth
  height?: 'auto' | 'short' | 'tall'
}

export interface TextBlock extends BaseBlock {
  type: 'text'
  content: string
  font: FontKey
  size: 'sm' | 'md' | 'lg' | 'xl'
  align: 'left' | 'center' | 'right'
}

export interface StickerBlock extends BaseBlock {
  type: 'sticker'
  src: string
  alt: string
  rotate: number
}

export type MusicStyle = 'classic' | 'vinyl' | 'cassette' | 'minimal' | 'neon'
export type AvatarShape = 'circle' | 'square'

export interface MusicBlock extends BaseBlock {
  type: 'music'
  style: MusicStyle
  source: 'youtube' | 'spotify' | 'mp3'
  /** Provider-specific track/video id or uploaded audio URL. */
  ref: string
  title: string
}

export interface PlaylistTrack {
  id: string
  source: 'youtube' | 'spotify'
  ref: string
}

export interface PlaylistBlock extends BaseBlock {
  type: 'playlist'
  heading: string
  tracks: PlaylistTrack[]
  backgroundColor: string
  textColor: string
  borderColor: string
}

export interface ShelfItem {
  id: string
  title: string
  year: string
  poster: string
  kind: string
}

export interface ShelfBlock extends BaseBlock {
  type: 'shelf'
  heading: string
  items: ShelfItem[]
}

export type Block = TextBlock | StickerBlock | MusicBlock | PlaylistBlock | ShelfBlock
export type BlockType = Block['type']

export type BadgeRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
export type BadgeMetric = 'comments' | 'pokesGiven' | 'pokesReceived' | 'nuzzlesGiven' | 'nuzzlesReceived'

export interface BadgeDefinition {
  id: string
  title: string
  description: string
  kind: 'creator' | 'beta' | 'custom' | BadgeMetric
  rarity: BadgeRarity
  threshold?: number
  verified?: boolean
}

export interface BadgeCollectionEntry extends BadgeDefinition {
  earned: boolean
  current: number
  earnedAt: number | null
  displayed: boolean
}

export interface AdminUserSummary {
  id: string
  username: string
  displayName: string
  avatar: string
  createdAt: number
  isDemo: boolean
  suspendedAt: number | null
  suspensionReason: string | null
  site: PokeSite
}

export interface AdminComment {
  id: string
  authorId: string
  authorUsername: string
  authorDisplayName: string
  siteOwnerId: string
  siteOwnerUsername: string
  text: string
  createdAt: number
}

export interface AdminAuditEntry {
  id: string
  actorUsername: string
  action: string
  targetUserId: string
  targetUsername: string
  details: Record<string, string | number | boolean | null>
  createdAt: number
}

export interface AdminCustomBadge extends BadgeDefinition {
  createdAt: number
  recipients: number
}

export interface Theme {
  background: string
  card: string
  border: string
  text: string
  font: FontKey
}

export interface SocialLink {
  label: string
  url: string
}

/** A free-floating picture layered over (or behind) the page, positioned anywhere. */
export interface Overlay {
  id: string
  src: string
  alt: string
  /** Center of the image, as a percentage of the page width. */
  x: number
  /** Center of the image, in pixels from the top of the page content. */
  y: number
  /** Width as a percentage of the page width. */
  width: number
  /** Degrees, -180 to 180. */
  rotation: number
  opacity: number
  layer: 'front' | 'back'
  flip: boolean
}

export interface PokeSite {
  userId: string
  username: string
  displayName: string
  avatar: string
  bio: string
  age: number | null
  pronouns: string
  sexuality: string
  sexualityFlag: string
  customSexualityImage: string
  showSexualityFlag: boolean
  showPokeCount: boolean
  commentsEnabled: boolean
  languages: string[]
  mbti: string
  avatarShape: AvatarShape
  fandoms: string[]
  tags: string[]
  socials: SocialLink[]
  otherLinks: SocialLink[]
  displayBadges: string[]
  theme: Theme
  blocks: Block[]
  overlays: Overlay[]
  updatedAt: number
}

/** Fields a user may change on their own site. */
export type EditableSite = Omit<PokeSite, 'userId' | 'username' | 'updatedAt'>

export interface PublicUser {
  id: string
  username: string
  displayName: string
  avatar: string
  isDemo: boolean
}

export interface BlockedUser {
  id: string
  username: string
  displayName: string
  avatar: string
  blockedAt: number
}

export type PokeStatus = 'self' | 'none' | 'sent' | 'received' | 'mutual'

export interface SitePreview {
  userId: string
  username: string
  displayName: string
  avatar: string
  bioSnippet: string
  age: number | null
  sexuality: string
  languages: string[]
  mbti: string
  avatarShape: AvatarShape
  fandoms: string[]
  tags: string[]
  theme: Theme
  searchText: string
  pokeStatus: PokeStatus
}

export interface SiteDetail {
  site: PokeSite
  displayedBadges: BadgeDefinition[]
  pokeStatus: PokeStatus
  threadId: string | null
  receivedPokeCount: number | null
}

export interface SiteComment {
  id: string
  authorId: string
  authorUsername: string
  authorDisplayName: string
  authorAvatar: string
  authorIsOwner: boolean
  text: string
  createdAt: number
}

export interface AppNotification {
  id: string
  type: 'poke' | 'mutual' | 'badge_earned' | 'custom_badge_awarded' | 'site_comment' | 'post_nuzzle' | 'post_comment'
  fromUsername: string
  fromDisplayName: string
  threadId: string | null
  pokedBack: boolean
  badgeTitle: string | null
  siteOwnerUsername: string | null
  postId: string | null
  createdAt: number
  read: boolean
}

export interface PostEntry {
  id: string
  authorId: string
  authorUsername: string
  authorDisplayName: string
  authorAvatar: string
  age: number | null
  sexuality: string
  languages: string[]
  mbti: string
  fandoms: string[]
  text: string
  mediaUrl: string | null
  mediaType: string | null
  createdAt: number
  nuzzled: boolean
  nuzzleCount: number
  commentCount: number
}

export interface PostComment {
  id: string
  postId: string
  authorId: string
  authorUsername: string
  authorDisplayName: string
  authorAvatar: string
  parentId: string | null
  text: string
  createdAt: number
  nuzzled: boolean
  nuzzleCount: number
}

export interface ChatSummary {
  id: string
  other: PublicUser
  lastMessageId: string | null
  lastMessageSenderId: string | null
  lastMessage: string | null
  lastAt: number
}

export interface ChatMessage {
  id: string
  senderId: string
  text: string
  createdAt: number
}

export interface MovieResult {
  imdbID: string
  title: string
  year: string
  poster: string
  kind: string
}
