import { NextResponse } from 'next/server'
import { getSessionUserId, jsonError } from '@/lib/server/auth'
import { limit } from '@/lib/server/rate-limit'
import {
  getPostAuthorId,
  getPostCommentAuthorId,
  isBlockedBetween,
  togglePostCommentNuzzle,
} from '@/lib/server/store'

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> },
) {
  const userId = await getSessionUserId()
  if (!userId) return jsonError('Log in to Nuzzle a comment', 401)
  const tooMany = await limit(['postNuzzle'], userId)
  if (tooMany) return tooMany

  const { id: postId, commentId } = await params
  const [postAuthorId, commentAuthorId] = await Promise.all([
    getPostAuthorId(postId),
    getPostCommentAuthorId(commentId, postId),
  ])
  if (
    !postAuthorId ||
    !commentAuthorId ||
    (postAuthorId !== userId && (await isBlockedBetween(userId, postAuthorId))) ||
    (commentAuthorId !== userId && (await isBlockedBetween(userId, commentAuthorId))) ||
    (postAuthorId !== commentAuthorId && (await isBlockedBetween(postAuthorId, commentAuthorId)))
  ) {
    return jsonError('This comment does not exist', 404)
  }
  if (commentAuthorId === userId) return jsonError('You cannot Nuzzle your own comment', 400)

  const result = await togglePostCommentNuzzle(commentId, userId)
  return NextResponse.json(result)
}
