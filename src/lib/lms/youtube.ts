// YouTube helpers shared by the training editor and the course player.
// HR can paste either a YouTube *embed code* (the <iframe …> snippet from
// Share → Embed) or any YouTube link. We only ever extract and validate the
// video id (+ start time) — raw embed HTML is never stored or rendered.

export type YouTubeRef = { id: string; start: number | null }

const ID = /^[A-Za-z0-9_-]{11}$/
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be'])

// "90", "90s", "1m30s", "1h2m3s" → seconds
function parseTime(v: string | null): number | null {
  if (!v) return null
  if (/^\d+$/.test(v)) return Number(v) || null
  const m = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  if (!m || !m[0]) return null
  const s = (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0)
  return s || null
}

export function parseYouTube(input: string | null | undefined): YouTubeRef | null {
  if (!input) return null
  let raw = input.trim()
  // Embed code: take the iframe's src attribute.
  if (/<iframe/i.test(raw)) {
    const src = raw.match(/\ssrc\s*=\s*["']([^"']+)["']/i)
    if (!src) return null
    // YouTube's embed codes HTML-escape the query string ("…?si=x&amp;start=5").
    raw = src[1].replace(/&amp;/gi, '&').replace(/&#0*38;/g, '&').replace(/&#x0*26;/gi, '&')
  }
  if (raw.startsWith('//')) raw = 'https:' + raw
  let u: URL
  try { u = new URL(raw) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || !HOSTS.has(u.hostname.toLowerCase())) return null

  const parts = u.pathname.split('/').filter(Boolean)
  let id: string | null = null
  if (u.hostname.toLowerCase().endsWith('youtu.be')) id = parts[0] ?? null
  else if (parts[0] === 'watch') id = u.searchParams.get('v')
  else if (['embed', 'shorts', 'live', 'v', 'e'].includes(parts[0])) id = parts[1] ?? null
  if (!id || !ID.test(id)) return null
  return { id, start: parseTime(u.searchParams.get('start') ?? u.searchParams.get('t')) }
}

// What we store on the lesson.
export const youTubeCanonicalUrl = ({ id, start }: YouTubeRef) =>
  `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`

// What we render (privacy-enhanced mode).
export const youTubeEmbedSrc = ({ id, start }: YouTubeRef) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? `&start=${start}` : ''}`

export const isHttpUrl = (v: string | null | undefined) => !!v && /^https?:\/\//i.test(v.trim())
