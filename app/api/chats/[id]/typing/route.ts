import { NextResponse } from 'next/server'
import { getSessionUserId, jsonError } from '@/lib/server/auth'
import { getThread, getUserById, isBlockedBetween, setChatTyping } from '@/lib/server/store'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getSessionUserId()
  if (!userId) return jsonError('Not logged in', 401)

  const { id } = await params
  const thread = await getThread(id)
  if (!thread || (thread.userA !== userId && thread.userB !== userId) || (await isBlockedBetween(thread.userA, thread.userB))) {
    return jsonError('Chat not found', 404)
  }
  const peerId = thread.userA === userId ? thread.userB : thread.userA
  const peer = await getUserById(peerId)
  if (!peer || peer.suspendedAt !== null) return jsonError('Chat not found', 404)

  const body = (await request.json().catch(() => null)) as { typing?: unknown } | null
  if (typeof body?.typing !== 'boolean' || Object.keys(body).some((key) => key !== 'typing')) {
    return jsonError('A typing status is required', 400)
  }

  await setChatTyping(id, userId, body.typing)
  return NextResponse.json({ ok: true })
}
