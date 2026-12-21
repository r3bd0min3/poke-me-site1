'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Heart, ImagePlus, MessageCircle, Plus, RefreshCw, Send, SlidersHorizontal, Trash2, Video, X } from 'lucide-react'
import { useUI } from '@/components/app-providers'
import { TopBar } from '@/components/top-bar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useMe } from '@/hooks/use-data'
import { sendJSON, uploadFile } from '@/lib/api'
import type { PostComment, PostEntry, SitePreview } from '@/lib/types'
import { MBTI_TYPES, SEXUALITY_OPTIONS, COMMON_LANGUAGES } from '@/lib/site-utils'

type Scope = 'feed' | 'mine' | 'nuzzled'
type FeedFilters = {
  sexuality: string
  excludeSexuality: boolean
  fandom: string
  excludeFandom: boolean
  language: string
  excludeLanguage: boolean
  mbti: string
  excludeMbti: boolean
  minAge: string
  maxAge: string
  pokedMe: boolean
  onlyMutual: boolean
}

const EMPTY_FILTERS: FeedFilters = {
  sexuality: '',
  excludeSexuality: false,
  fandom: '',
  excludeFandom: false,
  language: '',
  excludeLanguage: false,
  mbti: '',
  excludeMbti: false,
  minAge: '',
  maxAge: '',
  pokedMe: false,
  onlyMutual: false,
}
const POST_LIMIT = 1000
const VIDEO_LIMIT = 4 * 1024 * 1024
const IMAGE_LIMIT = 4 * 1024 * 1024

type PostsPageProps = {
  initialScope: Scope
  initialFocusPostId: string | null
}

function timeAgo(timestamp: number) {
  const seconds = Math.max(1, Math.floor((Date.now() - timestamp) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

function formatPostDateTime(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
}

export function PostsPage({ initialScope, initialFocusPostId }: PostsPageProps) {
  const { me } = useMe()
  const { openAuth, guestDemo } = useUI()
  const router = useRouter()
  const viewer = guestDemo ? null : me
  const { data: directoryData } = useSWR<{ sites: SitePreview[] }>('/api/sites')
  const directorySites = directoryData?.sites ?? []
  const [scope, setScope] = useState<Scope>(initialScope)
  const [focusPostId, setFocusPostId] = useState<string | null>(initialFocusPostId)
  const [filters, setFilters] = useState<FeedFilters>(EMPTY_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [shuffle, setShuffle] = useState(0)
  const [composerOpen, setComposerOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setScope(initialScope)
    setFocusPostId(initialScope === 'mine' ? initialFocusPostId : null)
  }, [initialScope, initialFocusPostId])

  const query = useMemo(() => {
    const params = new URLSearchParams({ scope, shuffle: String(shuffle) })
    if (scope === 'mine' && focusPostId) params.set('focus', focusPostId)
    for (const [key, value] of Object.entries(filters)) {
      if (typeof value === 'string' && value.trim()) params.set(key, value.trim())
      else if (typeof value === 'boolean' && value) params.set(key, 'true')
    }
    return `/api/posts?${params.toString()}`
  }, [scope, focusPostId, filters, shuffle])
  const { data, error, isLoading, mutate } = useSWR<{ posts: PostEntry[] }>(query)
  const posts = data?.posts ?? []
  useEffect(() => {
    if (focusPostId && posts.some((post) => post.id === focusPostId)) {
      document.getElementById(`post-${focusPostId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [focusPostId, posts])
  const fandomOptions = useMemo(() => {
    const suggestions = new Map<string, { value: string; accountCount: number }>()
    for (const site of directorySites) {
      if (site.userId === 'local-demo') continue
      const seen = new Set<string>()
      for (const fandom of site.fandoms) {
        const value = fandom.trim()
        const key = value.toLowerCase()
        if (!key || seen.has(key)) continue
        seen.add(key)
        const existing = suggestions.get(key)
        if (existing) existing.accountCount += 1
        else suggestions.set(key, { value, accountCount: 1 })
      }
    }
    return [...suggestions.values()].sort(
      (a, b) => b.accountCount - a.accountCount || a.value.localeCompare(b.value),
    )
  }, [directorySites])
  const languageOptions = useMemo(
    () => [...new Set([...COMMON_LANGUAGES, ...directorySites.flatMap((site) => site.languages ?? [])])].sort(),
    [directorySites],
  )

  async function submitPost(event: React.FormEvent) {
    event.preventDefault()
    if (!viewer) {
      openAuth('login')
      return
    }
    const text = draft.trim()
    if (!text && !file) return
    setSending(true)
    try {
      let mediaUrl: string | undefined
      if (file) mediaUrl = await uploadFile(file, file.type.startsWith('video/') ? 'video' : 'image')
      await sendJSON('/api/posts', { text, mediaUrl })
      setDraft('')
      setFile(null)
      setComposerOpen(false)
      await mutate()
      toast.success('Your post is live!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not publish your post.')
    } finally {
      setSending(false)
    }
  }

  function chooseFile(selected: File | undefined) {
    if (!selected) return
    const isVideo = selected.type === 'video/mp4' || selected.type === 'video/webm'
    const isImage = ['image/png', 'image/jpeg', 'image/gif'].includes(selected.type)
    if (!isVideo && !isImage) {
      toast.error('Choose a PNG, JPG, GIF, MP4, or WebM file.')
      return
    }
    if (selected.size > (isVideo ? VIDEO_LIMIT : IMAGE_LIMIT)) {
      toast.error(isVideo ? 'Videos must be 4 MB or smaller.' : 'Images must be 4 MB or smaller.')
      return
    }
    setFile(selected)
  }

  async function nuzzlePost(post: PostEntry) {
    if (!viewer) {
      openAuth('login')
      return
    }
    try {
      const { nuzzled } = await sendJSON<{ nuzzled: boolean }>(`/api/posts/${encodeURIComponent(post.id)}/nuzzle`)
      await mutate((current: { posts: PostEntry[] } | undefined) => current && ({
        posts: current.posts.map((entry) => entry.id === post.id
          ? {
              ...entry,
              nuzzled,
              nuzzleCount: Math.max(0, entry.nuzzleCount + (entry.nuzzled === nuzzled ? 0 : nuzzled ? 1 : -1)),
            }
          : entry),
      }), { revalidate: false })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not Nuzzle this post.')
    }
  }

  return (
    <div className="min-h-dvh polka">
      <TopBar />
      <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-8 pb-24">
        <header className="rounded-2xl border-2 border-border bg-card p-5 ink-shadow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Poke Me community</p>
              <h1 className="font-display text-4xl">Posts</h1>
              <p className="mt-1 text-sm text-muted-foreground">Little updates, photos, GIFs, and videos from everyone.</p>
            </div>
            <Button className="border-2 border-border ink-shadow-sm" onClick={() => setComposerOpen(true)}>
              <Plus data-icon="inline-start" />
              Make a post
            </Button>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t-2 border-border/15 pt-3">
            {([
              ['feed', 'Posts'],
              ['nuzzled', 'Nuzzled Posts'],
              ...(viewer ? [['mine', 'My Posts']] : []),
            ] as [Scope, string][]).map(([value, label]) => (
              <Button
                key={value}
                variant={scope === value ? 'default' : 'outline'}
                size="sm"
                className="border-2"
                onClick={() => {
                  if (value !== 'feed' && !viewer) {
                    openAuth('login')
                    return
                  }
                  setScope(value)
                  setFocusPostId(null)
                  router.replace(value === 'feed' ? '/posts' : `/posts?scope=${value}`)
                }}
              >
                {label}
              </Button>
            ))}
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" className="border-2" onClick={() => setFiltersOpen((open) => !open)}>
                <SlidersHorizontal data-icon="inline-start" />
                Filter
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="border-2"
                aria-label="Shuffle posts"
                onClick={() => setShuffle((value) => value + 1)}
              >
                <RefreshCw />
              </Button>
            </div>
          </div>
          {filtersOpen && (
            <div className="mt-3 grid gap-3 rounded-xl border-2 border-border/20 bg-background/70 p-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold">
                Sexuality
                <select className="h-9 rounded-md border-2 border-border bg-card px-2 text-sm" value={filters.sexuality} onChange={(e) => setFilters({ ...filters, sexuality: e.target.value })}>
                  <option value="">Any</option>
                  {SEXUALITY_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={filters.excludeSexuality} disabled={!filters.sexuality} onChange={(e) => setFilters({ ...filters, excludeSexuality: e.target.checked })} />
                Exclude selected sexuality
              </label>
              <div className="flex flex-col gap-1 text-xs font-semibold">
                <label htmlFor="post-fandom-filter">Fandom</label>
                <Input
                  id="post-fandom-filter"
                  list="post-fandom-options"
                  className="h-9 border-2"
                  value={filters.fandom}
                  placeholder="Type or choose a fandom"
                  onChange={(e) => setFilters({ ...filters, fandom: e.target.value, excludeFandom: e.target.value.trim() ? filters.excludeFandom : false })}
                />
                <datalist id="post-fandom-options">
                  {fandomOptions.map(({ value, accountCount }) => (
                    <option key={value} value={value} label={`${accountCount} ${accountCount === 1 ? 'site' : 'sites'}`} />
                  ))}
                </datalist>
                <label className="mt-1 flex items-center gap-2 text-sm font-normal">
                  <input type="checkbox" className="size-4 accent-primary" checked={filters.excludeFandom} disabled={!filters.fandom.trim()} onChange={(e) => setFilters({ ...filters, excludeFandom: e.target.checked })} />
                  Exclude selected fandom
                </label>
                <p className="text-xs font-normal text-muted-foreground">Matches profile fandoms just like the Poke Site directory.</p>
              </div>
              <div className="flex flex-col gap-1 text-xs font-semibold">
                <label htmlFor="post-language-filter">Language</label>
                <select id="post-language-filter" className="h-9 rounded-md border-2 border-border bg-card px-2 text-sm" value={filters.language} onChange={(e) => setFilters({ ...filters, language: e.target.value })}>
                  <option value="">Any</option>
                  {languageOptions.map((value) => <option key={value}>{value}</option>)}
                </select>
                <label className="mt-1 flex items-center gap-2 text-sm font-normal">
                  <input type="checkbox" className="size-4 accent-primary" checked={filters.excludeLanguage} disabled={!filters.language} onChange={(e) => setFilters({ ...filters, excludeLanguage: e.target.checked })} />
                  Exclude selected language
                </label>
              </div>
              <label className="flex flex-col gap-1 text-xs font-semibold">
                MBTI
                <select className="h-9 rounded-md border-2 border-border bg-card px-2 text-sm" value={filters.mbti} onChange={(e) => setFilters({ ...filters, mbti: e.target.value })}>
                  <option value="">Any</option>
                  {MBTI_TYPES.map((value) => <option key={value}>{value}</option>)}
                </select>
                <span className="flex items-center gap-2 text-sm font-normal">
                  <input type="checkbox" className="size-4 accent-primary" checked={filters.excludeMbti} disabled={!filters.mbti} onChange={(e) => setFilters({ ...filters, excludeMbti: e.target.checked })} />
                  Exclude selected MBTI
                </span>
              </label>
              <div className="flex gap-2">
                <label className="flex flex-1 flex-col gap-1 text-xs font-semibold">
                  Minimum age
                  <Input type="number" min={13} max={120} className="h-9 border-2" value={filters.minAge} onChange={(e) => setFilters({ ...filters, minAge: e.target.value })} />
                </label>
                <label className="flex flex-1 flex-col gap-1 text-xs font-semibold">
                  Maximum age
                  <Input type="number" min={13} max={120} className="h-9 border-2" value={filters.maxAge} onChange={(e) => setFilters({ ...filters, maxAge: e.target.value })} />
                </label>
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={filters.pokedMe} onChange={(e) => setFilters({ ...filters, pokedMe: e.target.checked })} />
                Only people who poked me
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={filters.onlyMutual}
                  onChange={(e) => {
                    if (e.target.checked && !viewer) {
                      openAuth('login')
                      return
                    }
                    setFilters({ ...filters, onlyMutual: e.target.checked })
                  }}
                />
                Only see posts from mutual pokes
              </label>
              <Button variant="ghost" size="sm" className="sm:col-span-2" onClick={() => setFilters(EMPTY_FILTERS)}>
                <X data-icon="inline-start" />
                Clear filters
              </Button>
            </div>
          )}
        </header>

        {isLoading ? (
          <p className="rounded-xl border-2 border-border bg-card p-6 text-center text-sm text-muted-foreground ink-shadow">Loading posts…</p>
        ) : error ? (
          <p role="alert" className="rounded-xl border-2 border-destructive bg-card p-6 text-center text-sm text-destructive ink-shadow">
            Could not load posts: {error.message}
          </p>
        ) : posts.length ? (
          <section aria-label="Posts feed" className="flex flex-col gap-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                viewerId={viewer?.id ?? null}
                onNuzzle={() => void nuzzlePost(post)}
                onLogin={() => openAuth('login')}
                onCommented={() => void mutate((current: { posts: PostEntry[] } | undefined) => current && ({
                  posts: current.posts.map((entry) => entry.id === post.id
                    ? { ...entry, commentCount: entry.commentCount + 1 }
                    : entry),
                }), { revalidate: false })}
                onDeleted={() => mutate((current: { posts: PostEntry[] } | undefined) => current && ({
                  posts: current.posts.filter((entry) => entry.id !== post.id),
                }), { revalidate: false })}
              />
            ))}
          </section>
        ) : (
          <section className="rounded-xl border-2 border-border bg-card px-6 py-12 text-center ink-shadow">
            <Heart className="mx-auto mb-3 size-8 text-primary" />
            <h2 className="font-display text-2xl">
              {scope === 'mine' ? 'Your posts will show up here' : scope === 'nuzzled' ? 'No Nuzzled posts yet' : 'No posts yet'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {scope === 'feed' ? 'Be the first to share something with the community.' : 'Posts will appear here when there is something to show.'}
            </p>
          </section>
        )}
      </main>

      <Button
        aria-label="Create a post"
        className="fixed right-5 bottom-5 z-30 size-14 rounded-full border-2 border-border ink-shadow"
        onClick={() => setComposerOpen(true)}
      >
        <Plus className="size-6" />
      </Button>

      <Dialog open={composerOpen} onOpenChange={(open) => !sending && setComposerOpen(open)}>
        <DialogContent className="border-2 border-border ink-shadow sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal">Make a post</DialogTitle>
            <DialogDescription>Share a thought, photo, GIF, or a short video (up to 4 MB).</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitPost} className="flex flex-col gap-3">
            <Textarea
              aria-label="Post text"
              value={draft}
              maxLength={POST_LIMIT}
              rows={5}
              placeholder="What would you like to share?"
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border-2 border-border px-3 py-2 text-sm hover:bg-muted">
                <ImagePlus className="size-4" />
                <Video className="size-4" />
                Add media
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif,video/mp4,video/webm"
                  className="sr-only"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                />
              </label>
              <span className="text-xs text-muted-foreground">{draft.length}/{POST_LIMIT}</span>
            </div>
            {file && (
              <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
                <span className="truncate">{file.name}</span>
                <Button type="button" variant="ghost" size="icon-xs" aria-label="Remove attachment" onClick={() => setFile(null)}>
                  <X />
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button type="submit" disabled={sending || (!draft.trim() && !file)} className="border-2 border-border">
                <Send data-icon="inline-start" />
                {sending ? 'Sharing…' : 'Post'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PostCard({
  post,
  viewerId,
  onNuzzle,
  onLogin,
  onCommented,
  onDeleted,
}: {
  post: PostEntry
  viewerId: string | null
  onNuzzle: () => void
  onLogin: () => void
  onCommented: () => void
  onDeleted: () => Promise<unknown>
}) {
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [replyTo, setReplyTo] = useState<PostComment | null>(null)
  const [sending, setSending] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const commentKey = commentsOpen ? `/api/posts/${encodeURIComponent(post.id)}/comments` : null
  const { data, error, isLoading: commentsLoading, mutate } = useSWR<{ comments: PostComment[] }>(commentKey)
  const comments = data?.comments ?? []
  const childrenByParent = new Map<string | null, PostComment[]>()
  for (const comment of comments) {
    const children = childrenByParent.get(comment.parentId) ?? []
    children.push(comment)
    childrenByParent.set(comment.parentId, children)
  }

  async function submitComment(event: React.FormEvent) {
    event.preventDefault()
    if (!viewerId) {
      onLogin()
      return
    }
    const text = commentText.trim()
    if (!text) return
    setSending(true)
    try {
      await sendJSON(commentKey!, { text, parentId: replyTo?.id ?? null })
      setCommentText('')
      setReplyTo(null)
      await mutate()
      onCommented()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not add your comment.')
    } finally {
      setSending(false)
    }
  }

  async function nuzzleComment(comment: PostComment) {
    if (!viewerId) {
      onLogin()
      return
    }
    try {
      const { nuzzled } = await sendJSON<{ nuzzled: boolean }>(
        `/api/posts/${encodeURIComponent(post.id)}/comments/${encodeURIComponent(comment.id)}/nuzzle`,
      )
      await mutate((current: { comments: PostComment[] } | undefined) => current && ({
        comments: current.comments.map((entry) => entry.id === comment.id
          ? {
              ...entry,
              nuzzled,
              nuzzleCount: Math.max(0, entry.nuzzleCount + (entry.nuzzled === nuzzled ? 0 : nuzzled ? 1 : -1)),
            }
          : entry),
      }), { revalidate: false })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not Nuzzle this comment.')
    }
  }

  async function confirmDelete() {
    setDeleting(true)
    try {
      await sendJSON(`/api/posts/${encodeURIComponent(post.id)}`, undefined, 'DELETE')
      await onDeleted()
      setDeleteOpen(false)
      toast.success('Post deleted.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete this post.')
    } finally {
      setDeleting(false)
    }
  }

  function renderComment(comment: PostComment, depth: number): React.ReactNode {
    const replies = childrenByParent.get(comment.id) ?? []
    return (
      <li key={comment.id} className="border-l-2 border-primary/20 pl-3" style={{ marginLeft: `${Math.min(depth, 4) * 12}px` }}>
        <div className="flex items-start gap-2">
          <Link href={`/u/${encodeURIComponent(comment.authorUsername)}`} aria-label={`Visit ${comment.authorDisplayName}'s Poke Site`}>
            <img src={comment.authorAvatar || '/placeholder.svg'} alt="" className="size-7 rounded-full border border-border object-cover" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs">
              <Link href={`/u/${encodeURIComponent(comment.authorUsername)}`} className="font-semibold hover:underline">
                {comment.authorDisplayName}
                <span className="ml-1 font-normal text-muted-foreground">@{comment.authorUsername}</span>
              </Link>
              <span className="ml-1 text-muted-foreground">· {timeAgo(comment.createdAt)}</span>
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.text}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Button
                type="button"
                variant={comment.nuzzled ? 'default' : 'ghost'}
                size="xs"
                className="h-6 px-1.5"
                aria-label={comment.nuzzled ? 'Remove Nuzzle from comment' : 'Nuzzle comment'}
                aria-pressed={comment.nuzzled}
                disabled={comment.authorId === viewerId}
                title={comment.authorId === viewerId ? "You can't Nuzzle your own comment." : undefined}
                onClick={() => void nuzzleComment(comment)}
              >
                <Heart className="size-3" fill={comment.nuzzled ? 'currentColor' : 'none'} />
                {comment.nuzzled ? 'Nuzzled' : 'Nuzzle'}
              </Button>
              <span className="text-[11px] text-muted-foreground">
                This comment has been nuzzled {comment.nuzzleCount} {comment.nuzzleCount === 1 ? 'time' : 'times'}
              </span>
              <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setReplyTo(comment)}>
                Reply
              </button>
            </div>
          </div>
        </div>
        {replies.length > 0 && <ul className="mt-3 flex flex-col gap-3">{replies.map((reply) => renderComment(reply, depth + 1))}</ul>}
      </li>
    )
  }

  return (
    <article id={`post-${post.id}`} className="rounded-xl border-2 border-border bg-card p-4 ink-shadow">
      <header className="flex items-start gap-3">
        <Link href={`/u/${encodeURIComponent(post.authorUsername)}`} className="shrink-0">
          <img
            src={post.authorAvatar || '/placeholder.svg'}
            alt=""
            className="size-11 rounded-full border-2 border-border object-cover"
          />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            <Link href={`/u/${encodeURIComponent(post.authorUsername)}`} className="hover:underline">
              {post.authorDisplayName}
              <span className="ml-1 text-sm font-normal text-muted-foreground">@{post.authorUsername}</span>
            </Link>
          </p>
          <time className="text-xs text-muted-foreground" dateTime={new Date(post.createdAt).toISOString()}>
            {formatPostDateTime(post.createdAt)} · {timeAgo(post.createdAt)}
          </time>
        </div>
        {post.authorId === viewerId && (
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-destructive"
            aria-label="Delete post"
            title="Delete post"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 />
          </Button>
        )}
      </header>
      {post.text && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{post.text}</p>}
      {post.mediaUrl && post.mediaType?.startsWith('video/') ? (
        <video className="mt-3 max-h-[28rem] w-full rounded-lg border border-border bg-black object-contain" src={post.mediaUrl} controls preload="metadata" />
      ) : post.mediaUrl ? (
        <img src={post.mediaUrl} alt="Post attachment" className="mt-3 max-h-[32rem] w-full rounded-lg border border-border object-contain" />
      ) : null}
      <div className="mt-4 flex items-center gap-2 border-t border-border/20 pt-3">
        <Button
          variant={post.nuzzled ? 'default' : 'outline'}
          size="sm"
          className="border-2"
          aria-label={post.nuzzled ? 'Nuzzled' : 'Nuzzle'}
          disabled={post.authorId === viewerId}
          title={post.authorId === viewerId ? "You can't Nuzzle your own post." : undefined}
          onClick={onNuzzle}
        >
          <Heart data-icon="inline-start" fill={post.nuzzled ? 'currentColor' : 'none'} />
          {post.nuzzled ? 'Nuzzled' : 'Nuzzle'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCommentsOpen((open) => !open)}
          aria-expanded={commentsOpen}
        >
          <MessageCircle data-icon="inline-start" />
          Comment
          <span className="text-xs text-muted-foreground">{post.commentCount}</span>
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        This post has been nuzzled {post.nuzzleCount} {post.nuzzleCount === 1 ? 'time' : 'times'}
      </p>
      {commentsOpen && (
        <section className="mt-3 border-t border-border/20 pt-3" aria-label="Post comments">
          {error ? (
            <p role="alert" className="text-sm text-destructive">Could not load comments: {error.message}</p>
          ) : commentsLoading ? (
            <p className="mb-3 text-center text-sm text-muted-foreground">Loading comments…</p>
          ) : comments.length ? (
            <ul className="mb-4 flex flex-col gap-3">{(childrenByParent.get(null) ?? []).map((comment) => renderComment(comment, 0))}</ul>
          ) : (
            <p className="mb-3 text-center text-sm text-muted-foreground">No comments yet. Start the conversation.</p>
          )}
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs">
              Replying to @{replyTo.authorUsername}
              <Button type="button" variant="ghost" size="icon-xs" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
                <X />
              </Button>
            </div>
          )}
          <form onSubmit={submitComment} className="flex items-end gap-2">
            <Textarea
              aria-label="Write a comment"
              value={commentText}
              maxLength={500}
              rows={2}
              placeholder="Write a comment…"
              onChange={(event) => setCommentText(event.target.value)}
            />
            <Button type="submit" size="icon" className="shrink-0 border-2 border-border" disabled={sending || !commentText.trim()} aria-label="Send comment">
              <Send />
            </Button>
          </form>
          {!viewerId && (
            <button type="button" className="mt-2 text-xs font-semibold text-primary hover:underline" onClick={onLogin}>
              Log in to join the conversation
            </button>
          )}
        </section>
      )}
      <Dialog open={deleteOpen} onOpenChange={(open) => !deleting && setDeleteOpen(open)}>
        <DialogContent className="border-2 border-border ink-shadow sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal">Delete this post?</DialogTitle>
            <DialogDescription>
              This permanently deletes the post, its comments, and its Nuzzles. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? 'Deleting…' : 'Delete post'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  )
}
