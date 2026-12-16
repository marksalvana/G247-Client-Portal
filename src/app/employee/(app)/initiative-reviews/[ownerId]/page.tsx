import { redirect } from 'next/navigation'
import { REVIEWS_PATH } from '@/lib/initiatives/shared'

// Old link to a colleague's plan → Review Initiatives "View as" them.
export default async function ReviewPlanRedirect({ params }: { params: Promise<{ ownerId: string }> }) {
  const { ownerId } = await params
  redirect(`${REVIEWS_PATH}?as=${encodeURIComponent(ownerId)}`)
}
