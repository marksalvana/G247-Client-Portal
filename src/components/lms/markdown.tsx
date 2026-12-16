// Minimal, safe Markdown renderer for lesson content: headings (#, ##, ###),
// paragraphs, bullet / numbered lists, > quotes, **bold**, *italic*, `code`
// and [links](https://…). Produces React elements only — no raw HTML — and
// only allows http(s)/mailto links, so admin-authored content can't inject script.
import React from 'react'

function inline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g
  let last = 0, m: RegExpExecArray | null, i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0], k = `${keyBase}-${i++}`
    if (t.startsWith('**')) out.push(<strong key={k}>{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) out.push(<code key={k} className="px-1 py-0.5 rounded bg-[#f4f3f1] text-[0.92em]">{t.slice(1, -1)}</code>)
    else if (t.startsWith('[')) {
      const [, label, href] = t.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/) ?? []
      out.push(/^(https?:|mailto:)/i.test(href ?? '')
        ? <a key={k} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: '#D42020' }}>{label}</a>
        : label)
    } else out.push(<em key={k}>{t.slice(1, -1)}</em>)
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0, k = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      const cls = h[1].length === 1 ? 'text-[20px] font-extrabold mt-2' : h[1].length === 2 ? 'text-[16.5px] font-bold mt-2' : 'text-[14.5px] font-bold mt-1'
      blocks.push(React.createElement(`h${h[1].length + 1}`, { key: k++, className: cls }, inline(h[2], `h${k}`)))
      i++; continue
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line)
      const items: string[] = []
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/).test(lines[i])) {
        items.push(lines[i].replace(ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/, '')); i++
      }
      const Tag = ordered ? 'ol' : 'ul'
      blocks.push(<Tag key={k++} className={`${ordered ? 'list-decimal' : 'list-disc'} pl-5 flex flex-col gap-1`}>
        {items.map((it, j) => <li key={j}>{inline(it, `l${k}-${j}`)}</li>)}
      </Tag>)
      continue
    }
    if (line.startsWith('>')) {
      const quote: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) { quote.push(lines[i].replace(/^>\s?/, '')); i++ }
      blocks.push(<blockquote key={k++} className="border-l-4 pl-4 py-1 text-gray-600 italic" style={{ borderColor: '#D42020' }}>{inline(quote.join(' '), `q${k}`)}</blockquote>)
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*]\s|\s*\d+\.\s|>)/.test(lines[i])) { para.push(lines[i]); i++ }
    blocks.push(<p key={k++}>{inline(para.join(' '), `p${k}`)}</p>)
  }
  return <div className="flex flex-col gap-3 text-[14px] leading-relaxed text-[#2a2a2a]">{blocks}</div>
}
