// Company Settings (HR Management → Company Settings): company-wide settings
// for the Employee Portal. Each section is a page under SETTINGS_PATH; add new
// settings by adding a section here and a page at `${SETTINGS_PATH}/<id>`.

export const SETTINGS_PATH = '/employee/hr/settings'
export const HOLIDAYS_PATH = `${SETTINGS_PATH}/holidays`

export const SETTINGS_SECTIONS = [
  { id: 'holidays', label: 'Public holidays', href: HOLIDAYS_PATH, description: 'Public holidays for each country. They aren’t counted as leave days for employees in that country.' },
] as const

// Link to one country's holidays (e.g. from an employee record).
export const holidaysHref = (countryCode?: string | null) => (countryCode ? `${HOLIDAYS_PATH}?country=${countryCode}` : HOLIDAYS_PATH)
