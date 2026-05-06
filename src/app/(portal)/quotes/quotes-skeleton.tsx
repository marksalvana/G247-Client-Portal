// Suspense fallback for /quotes — renders the same card grid shape as the
// real list so the layout doesn't shift when data arrives.

const SHIMMER = 'animate-pulse bg-gray-200/70 rounded'

function SkeletonCard() {
  return (
    <div className="bg-white border border-[#e8e6e3] rounded-2xl p-5">
      <div className="flex justify-between items-start mb-3 gap-2">
        <div className="flex-1 space-y-2">
          <div className={`${SHIMMER} h-3 w-24`} />
          <div className={`${SHIMMER} h-4 w-3/4`} />
        </div>
        <div className={`${SHIMMER} h-5 w-20 rounded-full`} />
      </div>
      <div className={`${SHIMMER} h-8 w-32 mb-4`} />
      <div className="space-y-1.5 mb-4">
        <div className={`${SHIMMER} h-3 w-full`} />
        <div className={`${SHIMMER} h-3 w-5/6`} />
        <div className={`${SHIMMER} h-3 w-2/3`} />
      </div>
      <div className="flex gap-2">
        <div className={`${SHIMMER} h-9 flex-1`} />
        <div className={`${SHIMMER} h-9 w-20`} />
      </div>
    </div>
  )
}

export function QuotesSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] gap-4">
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  )
}
