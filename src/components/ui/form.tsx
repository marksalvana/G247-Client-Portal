'use client'

import { cn } from '@/lib/utils'

export function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11.5px] font-bold text-gray-500 block mb-1 uppercase tracking-[0.8px]">
        {label}{required && ' *'}
      </label>
      {children}
    </div>
  )
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn('w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] outline-none focus:border-[#D42020] transition-colors', className)}
    />
  )
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn('w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] outline-none focus:border-[#D42020] transition-colors resize-y', className)}
    />
  )
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn('w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] bg-white outline-none', className)}
    >
      {children}
    </select>
  )
}

interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
  size?: 'sm' | 'md' | 'lg'
}

const variantClasses = {
  primary:   'bg-[#D42020] text-white hover:bg-[#b01818]',
  secondary: 'bg-white text-gray-700 border-[1.5px] border-[#e8e6e3] hover:border-gray-300',
  ghost:     'bg-transparent text-[#D42020] hover:bg-red-50',
  danger:    'bg-red-50 text-[#D42020] hover:bg-red-100',
  success:   'bg-[#22a861] text-white hover:bg-[#1a8a4f]',
}

const sizeClasses = {
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-[13.5px]',
  lg: 'px-6.5 py-3 text-[15px]',
}

export function Btn({ variant = 'primary', size = 'md', className, disabled, children, ...props }: BtnProps) {
  return (
    <button
      {...props}
      disabled={disabled}
      className={cn(
        'font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
    >
      {children}
    </button>
  )
}

export function EmptyState({ icon = '◈', message, sub }: { icon?: string; message: string; sub?: string }) {
  return (
    <div className="text-center py-12 px-6 text-gray-400">
      <div className="text-4xl opacity-20 mb-3">{icon}</div>
      <div className="text-[15px] font-semibold mb-1.5">{message}</div>
      {sub && <div className="text-[13px]">{sub}</div>}
    </div>
  )
}
