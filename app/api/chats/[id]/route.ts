import { NextResponse } from 'next/server'
import { getSessionUserId, jsonError } from '@/lib/server/auth'
import { limit } from '@/lib/server/rate-limit'
import { addMessage, getThread, getUserById, isBlockedBetween, isChatTyping, messagesFor, setChatTyping } from '@/lib/server/store'

const MAX_LENGTH = 1000
// Reject anything that smuggles file data into a text message.
const EMBEDDED_FILE = /data:[\w.+-]+\/[\w.+-]+;base64,|blob:https?:\/\//i

async function authorizedThread(id: string) {
  const userId = await getSessionUserId()
  if (!userId) return { error: jsonError('Not logged in', 401) }
  const thread = await getThread(id)
  if (!thread || (thread.userA !== userId && thread.userB !== userId) || (await isBlockedBetween(thread.userA, thread.userB))) {
    return { error: jsonError('Chat not found', 404) }
  }
  const peerId = thread.userA === userId ? thread.userB : thread.userA
  const peer = await getUserById(peerId)
  if (!peer || peer.suspendedAt !== null) return { error: jsonError('Chat not found', 404) }
  return { userId, thread }
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const result = await authorizedThread(id)
  if ('error' in result) return result.error
  const peerId = result.thread.userA === result.userId ? result.thread.userB : result.thread.userA
  const [messages, typing] = await Promise.all([messagesFor(id), isChatTyping(id, peerId)])
  return NextResponse.json({ messages, typing })
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const result = await authorizedThread(id)
  if ('error' in result) return result.error
  const tooMany = await limit(['message', 'messageHour'], result.userId)
  if (tooMany) return tooMany

  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.startsWith('application/json')) {
    return jsonError('Chat is text-only — files and images are not allowed', 415)
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || Object.keys(body).some((key) => key !== 'text') || typeof body.text !== 'string') {
    return jsonError('Chat is text-only — files and images are not allowed', 400)
  }
  const text = body.text.trim()
  if (!text) return jsonError('Message is empty', 400)
  if (text.length > MAX_LENGTH) return jsonError(`Messages are limited to ${MAX_LENGTH} characters`, 400)
  if (EMBEDDED_FILE.test(text)) return jsonError('Chat is text-only — files and images are not allowed', 400)

  const message = await addMessage(id, result.userId, text)
  await setChatTyping(id, result.userId, false)
  return NextResponse.json({ message })
}
