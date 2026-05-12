// Page-shaped placeholder for the dashboard. Streams immediately after auth
// is resolved while the role-specific data fetches finish in the background.
// Matches the gross shape of all three roles' dashboards so swapping in the
// real content doesn't shift the layout.

const SHIMMER = 'animate-pulse bg-gray-200/70 rounded-lg'

export function DashboardSkeleton() {
  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      {/* Header */}
      <div className="mb-6 md:mb-7 space-y-2">
        <div className={`${SHIMMER} h-3 w-32`} />
        <div className={`${SHIMMER} h-7 w-72 max-w-full`} />
        <div className={`${SHIMMER} h-3 w-56 max-w-full`} />
      </div>

      {/* Retainer strip */}
      <div className={`${SHIMMER} h-[68px] w-full mb-6 md:mb-7`} />

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3.5 mb-6 md:mb-7">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className={`${SHIMMER} h-[100px]`} />
        ))}
      </div>

      {/* Two-column body */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="flex flex-col gap-3">
          <div className={`${SHIMMER} h-[260px]`} />
          <div className={`${SHIMMER} h-[160px]`} />
        </div>
        <div className="flex flex-col gap-3">
          <div className={`${SHIMMER} h-[200px]`} />
          <div className={`${SHIMMER} h-[140px]`} />
        </div>
      </div>
    </div>
  )
}
