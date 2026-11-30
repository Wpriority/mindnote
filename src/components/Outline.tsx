import { useMemo } from 'react'

type Props = {
  content: string
  onClose: () => void
}

type Heading = {
  level: number
  text: string
}

function parseHeadings(markdown: string): Heading[] {
  const headings: Heading[] = []
  let inFence = false

  for (const line of markdown.split('\n')) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (match) {
      headings.push({ level: match[1].length, text: match[2] })
    }
  }
  return headings
}

export default function Outline({ content, onClose }: Props) {
  const headings = useMemo(() => parseHeadings(content), [content])

  return (
    <aside className="outline">
      <div className="outline-head">
        <span>大纲</span>
        <button type="button" className="icon-btn" onClick={onClose} title="收起大纲">
          ×
        </button>
      </div>
      <div className="outline-list">
        {headings.length === 0 ? (
          <div className="outline-empty">用 # 写标题，这里会出现大纲</div>
        ) : (
          headings.map((heading, index) => (
            <div
              key={`${heading.level}-${heading.text}-${index}`}
              className="outline-item"
              style={{ paddingLeft: 8 + (heading.level - 1) * 14 }}
              title={heading.text}
            >
              {heading.text}
            </div>
          ))
        )}
      </div>
    </aside>
  )
}
