import { SettingsNav } from './settings-nav'

// Company Settings: shared header + section tabs. Access is limited to HR by
// the parent HR layout (and by RLS on each setting's table).
export default function CompanySettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-5">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>HR Management</div>
        <h1 className="text-xl md:text-2xl font-extrabold">Company Settings</h1>
        <p className="text-[13px] text-gray-400 mt-1">Company-wide settings for the Employee Portal.</p>
      </div>
      <SettingsNav />
      {children}
    </div>
  )
}
