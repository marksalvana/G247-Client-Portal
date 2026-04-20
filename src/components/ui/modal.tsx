'use client'

interface ModalProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  width?: number
}

export function Modal({ title, subtitle, onClose, children, width = 560 }: ModalProps) {
  return (
    <div
      className="fixed inset-0 bg-black/50 z-[1000] flex items-center justify-center backdrop-blur-sm"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="bg-white rounded-2xl overflow-hidden flex flex-col max-h-[90vh] shadow-2xl"
        style={{ width, maxWidth: '95vw' }}
      >
        <div className="px-7 py-5 border-b border-[#e8e6e3] flex-shrink-0">
          <div className="flex items-start justify-between">
            <div>
              {subtitle && <div className="text-[11px] font-bold uppercase tracking-[1.1px] mb-1" style={{ color: 'var(--accent)' }}>{subtitle}</div>}
              <h2 className="text-lg font-extrabold">{title}</h2>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg leading-none px-1.5 py-0.5">✕</button>
          </div>
        </div>
        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  )
}
