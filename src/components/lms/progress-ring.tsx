export function ProgressRing({ value, size = 120, stroke = 10, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value))
  const color = pct === 100 ? '#22a861' : '#D42020'
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f0eeed" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="absolute text-center">
        <div className="font-extrabold leading-none" style={{ color, fontSize: size >= 96 ? 24 : 17 }}>{pct}%</div>
        {label && <div className="font-semibold text-gray-400 uppercase tracking-wide mt-1" style={{ fontSize: size >= 96 ? 10.5 : 8.5 }}>{label}</div>}
      </div>
    </div>
  )
}
