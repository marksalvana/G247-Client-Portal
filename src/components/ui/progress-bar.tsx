'use client'

interface ProgressBarProps {
  value: number
  height?: number
  color?: string
}

export function ProgressBar({ value, height = 4, color }: ProgressBarProps) {
  const c = color ?? (
    value === 100 ? '#22a861' :
    value >= 70   ? '#2563eb' :
    value >= 40   ? '#c97a10' : '#D42020'
  )
  return (
    <div style={{ height, background: '#f0eeed', borderRadius: height, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${value}%`, background: c, borderRadius: height, transition: 'width 0.6s ease' }} />
    </div>
  )
}
