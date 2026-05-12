// Suspense fallback for /projects — placeholder cards matching the list
// shape so swapping in real data doesn't shift the layout.

const SHIMMER = 'animate-pulse bg-gray-200/70 rounded'

function SkeletonCard() {
  return (
    <div className="bg-white border border-[#e8e6e3] rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex-1 space-y-2">
          <div className={`${SHIMMER} h-4 w-3/5`} />
          <div className={`${SHIMMER} h-3 w-1/4`} />
        </div>
        <div className={`${SHIMMER} h-5 w-20 rounded-full`} />
      </div>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="space-y-1.5">
          <div className={`${SHIMMER} h-2.5 w-16`} />
          <div className={`${SHIMMER} h-3 w-10`} />
        </div>
        <div className="space-y-1.5">
          <div className={`${SHIMMER} h-2.5 w-14`} />
          <div className={`${SHIMMER} h-3 w-12`} />
        </div>
        <div className="space-y-1.5">
          <div className={`${SHIMMER} h-2.5 w-16`} />
          <div className={`${SHIMMER} h-3 w-10`} />
        </div>
      </div>
      <div className="pt-3 border-t border-[#e8e6e3]">
        <div className={`${SHIMMER} h-3 w-32`} />
      </div>
    </div>
  )
}

export function ProjectsSkeleton() {
  return (
    <div className="p-4 md:p-7 flex flex-col gap-3">
      <div className="flex items-center justify-between mb-2">
        <div className={`${SHIMMER} h-6 w-32`} />
        <div className={`${SHIMMER} h-8 w-24`} />
      </div>
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  )
}
