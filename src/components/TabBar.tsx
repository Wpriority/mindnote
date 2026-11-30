import type { OpenDoc } from '../types'

type Props = {
  docs: OpenDoc[]
  activePath: string | null
  onSelect: (path: string) => void
  onClose: (path: string) => void
}

function fileName(target: string): string {
  const parts = target.split(/[\\/]/)
  return parts[parts.length - 1] ?? target
}

export default function TabBar({ docs, activePath, onSelect, onClose }: Props) {
  if (docs.length === 0) return null

  return (
    <div className="tabbar">
      {docs.map((doc) => (
        <div
          key={doc.path}
          role="button"
          tabIndex={0}
          className={`tab${doc.path === activePath ? ' active' : ''}`}
          title={doc.path}
          onClick={() => onSelect(doc.path)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onSelect(doc.path)
          }}
          onAuxClick={(event) => {
            if (event.button === 1) onClose(doc.path)
          }}
        >
          <span className="tab-name">{fileName(doc.path)}</span>
          {doc.dirty && <span className="tab-dot" title="未保存" />}
          <button
            type="button"
            className="tab-close"
            title="关闭"
            onClick={(event) => {
              event.stopPropagation()
              onClose(doc.path)
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
