// Video player for lessons: YouTube (from a pasted embed code or link — only
// the validated video id is used), Vimeo, direct video files, or a plain link.
import { parseYouTube, youTubeEmbedSrc, isHttpUrl } from '@/lib/lms/youtube'

export function videoEmbedUrl(url: string): { kind: 'iframe' | 'video' | 'link'; src: string; provider?: 'youtube' | 'vimeo' } {
  const yt = parseYouTube(url)
  if (yt) return { kind: 'iframe', src: youTubeEmbedSrc(yt), provider: 'youtube' }
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    const vimeo = u.pathname.match(/^\/(\d+)/)
    if (host === 'vimeo.com' && vimeo) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}`, provider: 'vimeo' }
    if (/^https?:$/.test(u.protocol) && /\.(mp4|webm|ogg)$/i.test(u.pathname)) return { kind: 'video', src: url }
  } catch {}
  return { kind: 'link', src: url }
}

export function LessonVideo({ url, title }: { url: string; title: string }) {
  const v = videoEmbedUrl(url)
  return (
    <div className="flex flex-col gap-2">
      {v.kind === 'iframe' && (
        <div className="relative w-full rounded-xl overflow-hidden bg-black" style={{ paddingTop: '56.25%' }}>
          <iframe src={v.src} title={title} className="absolute inset-0 w-full h-full" data-testid="lesson-video"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        </div>
      )}
      {v.kind === 'video' && <video src={v.src} controls className="w-full rounded-xl bg-black" />}
      {isHttpUrl(url) && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-semibold self-start" style={{ color: '#D42020' }}>
          {v.kind === 'link' ? 'Open video ↗' : v.provider === 'youtube' ? 'Watch on YouTube ↗' : 'Open video in a new tab ↗'}
        </a>
      )}
    </div>
  )
}
