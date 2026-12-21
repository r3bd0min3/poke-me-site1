import { PostsPage } from '@/components/posts/posts-page'

type SearchParams = Record<string, string | string[] | undefined>

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  const scope = typeof params.scope === 'string' ? params.scope : ''
  const focus = typeof params.focus === 'string' ? params.focus : null
  const initialScope = scope === 'mine' ? 'mine' : scope === 'nuzzled' ? 'nuzzled' : 'feed'
  return <PostsPage initialScope={initialScope} initialFocusPostId={focus} />
}
