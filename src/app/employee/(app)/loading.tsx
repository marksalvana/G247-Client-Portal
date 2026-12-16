// Shown instantly on any portal-route navigation while the next page's
// server render is in flight. Lives inside (portal)/layout so the sidebar
// and topbar stay put and only the content area swaps to the loader.

export default function PortalLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center p-8">
      <div className="flex items-center gap-3 text-[13px] text-gray-400">
        <Spinner />
        <span>Loading…</span>
      </div>
    </div>
  )
}

function Spinner() {
  return (
    <svg
      className="animate-spin h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" stroke="#D42020" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="#D42020" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
