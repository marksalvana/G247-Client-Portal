import { redirect } from 'next/navigation'
import { SETTINGS_SECTIONS } from '@/lib/settings'

// /employee/hr/settings → the first section.
export default function CompanySettingsPage() {
  redirect(SETTINGS_SECTIONS[0].href)
}
