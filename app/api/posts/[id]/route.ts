import { NextResponse } from 'next/server'
import { getSessionUserId, jsonError } from '@/lib/server/auth'
import { deletePost } from '@/lib/server/store'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authorId = await getSessionUserId()
  if (!authorId) return jsonError('Log in to delete a post', 401)

  const { id } = await params
  if (!(await deletePost(id, authorId))) return jsonError('This post does not exist', 404)
  return NextResponse.json({ ok: true })
}
