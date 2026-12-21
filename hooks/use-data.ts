'use client'

import useSWR from 'swr'
import { useUI } from '@/components/app-providers'
import { toLocalDemoPreview } from '@/lib/guest-demo'
import { POLL, pollEvery } from '@/lib/polling'
import type { AppNotification, ChatMessage, ChatSummary, PublicUser, SiteDetail, SitePreview } from '@/lib/types'

export function useMe() {
  const { guestDemo, guestDemoLoaded } = useUI()
  const { data, isLoading } = useSWR<{ user: PublicUser | null }>(
    guestDemoLoaded && !guestDemo ? '/api/auth/me' : null,
  )
  return {
    me: guestDemo?.user ?? data?.user ?? null,
    isLoading: !guestDemoLoaded || (!guestDemo && isLoading),
  }
}

export function useDemoUsers() {
  const { guestDemo, guestDemoLoaded } = useUI()
  const { data } = useSWR<{ users: PublicUser[] }>(
    guestDemoLoaded && !guestDemo ? '/api/auth/demo-users' : null,
  )
  return data?.users ?? []
}

export function useDirectory() {
  const { guestDemo, guestDemoLoaded } = useUI()
  const { data, isLoading, error } = useSWR<{ sites: SitePreview[] }>(
    guestDemoLoaded && !guestDemo ? '/api/sites' : null,
    { refreshInterval: pollEvery(POLL.directory) },
  )
  const sites = data?.sites ?? []
  return {
    sites: guestDemo ? [...sites, toLocalDemoPreview(guestDemo)] : sites,
    isLoading: !guestDemoLoaded || (!guestDemo && isLoading),
    error: guestDemo ? undefined : error,
  }
}

export function useRecentSites() {
  const { guestDemoLoaded } = useUI()
  const { data, isLoading, error } = useSWR<{ sites: SitePreview[] }>(
    guestDemoLoaded ? '/api/sites/recent' : null,
    { refreshInterval: pollEvery(POLL.discovery) },
  )
  return { sites: data?.sites ?? [], isLoading: !guestDemoLoaded || isLoading, error }
}

export function useSite(username: string) {
  const { guestDemo, guestDemoLoaded } = useUI()
  const localSite = guestDemo?.site.username === username ? guestDemo.site : null
  const localData: SiteDetail | undefined = localSite
    ? { site: localSite, displayedBadges: [], pokeStatus: 'self', threadId: null, receivedPokeCount: 0 }
    : undefined
  const result = useSWR<SiteDetail>(
    guestDemoLoaded && !guestDemo ? `/api/sites/${encodeURIComponent(username)}` : null,
    { refreshInterval: pollEvery(POLL.site) },
  )
  return {
    ...result,
    data: localData ?? result.data,
    error: guestDemo ? undefined : result.error,
    isLoading: guestDemo ? false : result.isLoading,
  }
}

export function useNotifications(userId: string | null) {
  const key = userId ? `/api/notifications?user=${encodeURIComponent(userId)}` : null
  const { data, mutate } = useSWR<{ notifications: AppNotification[] }>(key, {
    refreshInterval: pollEvery(POLL.notifications),
  })
  return { notifications: data?.notifications ?? [], loaded: !userId || data !== undefined, mutate }
}

export function useChats(userId: string | null) {
  const key = userId ? `/api/chats?user=${encodeURIComponent(userId)}` : null
  const { data, mutate } = useSWR<{ chats: ChatSummary[] }>(key, { refreshInterval: pollEvery(POLL.chatList) })
  return { chats: data?.chats ?? [], loaded: !userId || data !== undefined, mutate }
}

export function useMessages(threadId: string | null) {
  return useSWR<{ messages: ChatMessage[]; typing: boolean }>(
    threadId ? `/api/chats/${threadId}` : null,
    { refreshInterval: pollEvery(POLL.openChat) },
  )
}
