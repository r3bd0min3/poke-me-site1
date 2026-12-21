'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { mutate as mutateSWR } from 'swr'
import { toast } from 'sonner'
import { Bell, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useUI } from '@/components/app-providers'
import { AgeGapCopy } from '@/components/site/poke-button'
import { useMe, useNotifications } from '@/hooks/use-data'
import { ApiError, sendJSON } from '@/lib/api'
import type { AppNotification, PokeStatus } from '@/lib/types'
import type { AgeGap } from '@/lib/site-utils'

function timeAgo(ts: number) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

export function NotificationBell() {
  const { me } = useMe()
  const { openChat, playSound } = useUI()
  const { notifications, loaded, mutate } = useNotifications(me?.id ?? null)
  const [pendingPokeId, setPendingPokeId] = useState<string | null>(null)
  const [deletingNotificationId, setDeletingNotificationId] = useState<string | null>(null)
  const [ageGapPrompt, setAgeGapPrompt] = useState<{ notification: AppNotification; gap: AgeGap } | null>(null)
  const unread = notifications.filter((n) => !n.read).length
  const seen = useRef<Set<string> | null>(null)
  const seenFor = useRef<string | null>(null)

  // Pop a toast for anything that arrives while you're looking at the page.
  useEffect(() => {
    if (!me) return
    if (!loaded) {
      seen.current = null
      return
    }
    if (seenFor.current !== me.id) {
      seenFor.current = me.id
      seen.current = null
    }
    if (seen.current === null) {
      seen.current = new Set(notifications.map((n) => n.id))
      return
    }
    const newNotifications = notifications.filter((notification) => !seen.current?.has(notification.id))
    if (newNotifications.some((notification) => notification.type === 'mutual')) playSound('mutual')
    else if (newNotifications.some((notification) => notification.type === 'poke')) playSound('poke')
    for (const n of newNotifications) {
      seen.current.add(n.id)
      if (n.type === 'poke') toast(`${n.fromDisplayName} poked you!`, { description: 'Poke back to unlock chat.' })
      else if (n.type === 'mutual')
        toast.success(`It's mutual with ${n.fromDisplayName}!`, {
          action: n.threadId ? { label: 'Open chat', onClick: () => openChat(n.threadId) } : undefined,
        })
      else if (n.type === 'custom_badge_awarded')
        toast.success(`The owner awarded you the custom badge ${n.badgeTitle ?? 'a badge'}.`, {
          description: "It's now in your badge collection.",
        })
      else if (n.type === 'post_nuzzle') {
        const postUrl = n.postId
          ? `/posts?scope=mine&focus=${encodeURIComponent(n.postId)}`
          : '/posts?scope=mine'
        toast(`${n.fromDisplayName} Nuzzled your post.`, {
          action: { label: 'View post', onClick: () => window.location.assign(postUrl) },
        })
      } else if (n.type === 'post_comment') {
        const postUrl = n.postId
          ? `/posts?scope=mine&focus=${encodeURIComponent(n.postId)}`
          : '/posts?scope=mine'
        toast(`${n.fromDisplayName} commented on your post.`, {
          action: { label: 'View post', onClick: () => window.location.assign(postUrl) },
        })
      } else if (n.type === 'site_comment') {
        const ownerUsername = n.siteOwnerUsername
        toast.success(`${n.fromDisplayName} commented on your Poke Site.`, {
          action: ownerUsername
            ? { label: 'View comment', onClick: () => window.location.assign(`/u/${encodeURIComponent(ownerUsername)}#comments`) }
            : undefined,
        })
      } else
        toast.success(`You received ${n.badgeTitle ?? 'a badge'}!`, {
          description: "It's now in your badge collection.",
        })
    }
  }, [notifications, loaded, me, openChat, playSound])

  async function markRead(open: boolean) {
    if (open && unread > 0) {
      await sendJSON('/api/notifications')
      mutate()
    }
  }

  async function pokeBack(notification: AppNotification, confirmAgeGap = false) {
    setPendingPokeId(notification.id)
    try {
      const result = await sendJSON<{ status: PokeStatus; threadId: string | null }>('/api/pokes', {
        username: notification.fromUsername,
        confirmAgeGap,
      })
      setAgeGapPrompt(null)
      await Promise.all([
        mutate(),
        mutateSWR(`/api/sites/${encodeURIComponent(notification.fromUsername)}`),
        mutateSWR('/api/sites'),
        mutateSWR((key) => typeof key === 'string' && key.startsWith('/api/chats')),
      ])
      if (result.status === 'mutual') {
        toast.success(`It's mutual with ${notification.fromDisplayName}!`, {
          action: result.threadId ? { label: 'Open chat', onClick: () => openChat(result.threadId) } : undefined,
        })
      } else {
        toast(`You poked ${notification.fromDisplayName} back!`)
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'age_gap') {
        setAgeGapPrompt({ notification, gap: error.data?.direction as AgeGap })
      } else {
        toast.error(error instanceof Error ? error.message : 'Could not poke back')
      }
    } finally {
      setPendingPokeId(null)
    }
  }

  async function deleteNotification(notification: AppNotification) {
    setDeletingNotificationId(notification.id)
    try {
      await sendJSON('/api/notifications', { id: notification.id }, 'DELETE')
      await mutate()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete notification')
    } finally {
      setDeletingNotificationId(null)
    }
  }

  return (
    <>
      <Popover onOpenChange={markRead}>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              className="relative border-2"
              aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            >
              <Bell />
              {unread > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border-2 border-border bg-primary text-[11px] font-bold text-primary-foreground">
                  {unread}
                </span>
              )}
            </Button>
          }
        />
        <PopoverContent align="end" className="w-80 border-2 border-border p-0 ink-shadow">
          <p className="border-b-2 border-border px-4 py-2 font-display text-lg">Notifications</p>
          {notifications.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id} className="flex items-center gap-3 border-b border-border/20 px-4 py-3 last:border-0">
                  <span className={`size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-primary'}`} aria-hidden />
                  <div className="flex-1 text-sm leading-relaxed">
                    {n.type === 'badge_earned' ? (
                      <>
                        You received <strong>{n.badgeTitle ?? 'a badge'}</strong>! It&apos;s now in your{' '}
                        <Link href="/badges" className="font-semibold underline-offset-4 hover:underline">
                          badge collection
                        </Link>
                        .
                      </>
                    ) : n.type === 'custom_badge_awarded' ? (
                      <>
                        The owner awarded you the custom badge <strong>{n.badgeTitle ?? 'a badge'}</strong>. It&apos;s now in your{' '}
                        <Link href="/badges" className="font-semibold underline-offset-4 hover:underline">
                          badge collection
                        </Link>
                        .
                      </>
                    ) : n.type === 'post_nuzzle' ? (
                      <>
                        <Link
                          href={`/u/${encodeURIComponent(n.fromUsername)}`}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          {n.fromDisplayName}
                        </Link>{' '}
                        Nuzzled your{' '}
                        <Link
                          href={n.postId
                            ? `/posts?scope=mine&focus=${encodeURIComponent(n.postId)}`
                            : '/posts?scope=mine'}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          post
                        </Link>
                      </>
                    ) : n.type === 'site_comment' ? (
                      <>
                        <Link
                          href={`/u/${encodeURIComponent(n.fromUsername)}`}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          {n.fromDisplayName}
                        </Link>{' '}
                        commented on your{' '}
                        {n.siteOwnerUsername ? (
                          <Link
                            href={`/u/${encodeURIComponent(n.siteOwnerUsername)}#comments`}
                            className="font-semibold underline-offset-4 hover:underline"
                          >
                            Poke Site
                          </Link>
                        ) : 'Poke Site'}
                      </>
                    ) : n.type === 'post_comment' ? (
                      <>
                        <Link
                          href={`/u/${encodeURIComponent(n.fromUsername)}`}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          {n.fromDisplayName}
                        </Link>{' '}
                        commented on your{' '}
                        <Link
                          href={n.postId
                            ? `/posts?scope=mine&focus=${encodeURIComponent(n.postId)}`
                            : '/posts?scope=mine'}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          post
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link
                          href={`/u/${encodeURIComponent(n.fromUsername)}`}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          {n.fromDisplayName}
                        </Link>{' '}
                        {n.type === 'poke' ? 'poked you' : 'poked you back — chat unlocked!'}
                      </>
                    )}
                    <span className="block text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                  </div>
                  {n.type === 'poke' ? (
                    n.pokedBack && n.threadId ? (
                      <Button size="xs" className="border-2 border-border" onClick={() => openChat(n.threadId)}>
                        Chat
                      </Button>
                    ) : (
                      <Button
                        size="xs"
                        variant="outline"
                        className="border-2"
                        disabled={pendingPokeId === n.id}
                        onClick={() => void pokeBack(n)}
                      >
                        {pendingPokeId === n.id ? 'Poking…' : 'Poke back'}
                      </Button>
                    )
                  ) : n.type === 'mutual' && n.threadId ? (
                    <Button size="xs" className="border-2 border-border" onClick={() => openChat(n.threadId)}>
                      Chat
                    </Button>
                  ) : n.type === 'post_nuzzle' || n.type === 'post_comment' ? (
                    <Button
                      size="xs"
                      variant="outline"
                      className="border-2"
                      onClick={() => window.location.assign(
                        n.postId
                          ? `/posts?scope=mine&focus=${encodeURIComponent(n.postId)}`
                          : '/posts?scope=mine',
                      )}
                    >
                      View
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="text-muted-foreground"
                    aria-label={`Delete notification from ${n.fromDisplayName}`}
                    title="Delete notification"
                    disabled={deletingNotificationId === n.id}
                    onClick={() => void deleteNotification(n)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      <Dialog open={ageGapPrompt !== null} onOpenChange={(open) => !open && setAgeGapPrompt(null)}>
        <DialogContent className="border-2 border-border ink-shadow sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal">Before you poke…</DialogTitle>
          </DialogHeader>
          {ageGapPrompt && <AgeGapCopy gap={ageGapPrompt.gap} name={ageGapPrompt.notification.fromDisplayName} />}
          <DialogFooter>
            <Button
              variant="outline"
              className="border-2"
              onClick={() => setAgeGapPrompt(null)}
              disabled={pendingPokeId !== null}
            >
              Cancel
            </Button>
            <Button
              className="border-2 border-border"
              onClick={() => ageGapPrompt && void pokeBack(ageGapPrompt.notification, true)}
              disabled={pendingPokeId !== null}
            >
              {pendingPokeId !== null ? 'Poking…' : 'Poke anyway'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
