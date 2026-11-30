import type { HistoryVersion } from '../types'
import { diffStats, type DiffLine } from '../lib/diff'

type Props = {
  versions: HistoryVersion[]
  selectedId: string | null
  diff: DiffLine[] | null
  loading: boolean
  onSelect: (id: string) => void
  onRestore: (id: string) => void
  onSnapshot: () => void
  onRefresh: () => void
  onManage: () => void
  onClose: () => void
}

function labelText(label: string): string {
  if (label === 'manual') return '手动'
  if (label === 'restore') return '恢复'
  if (label === 'before-restore') return '恢复前'
  return '自动'
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

function formatSize(size: number): string {
  return size < 1024 ? `${size} B` : `${Math.max(1, Math.round(size / 1024))} KB`
}

export default function HistoryPanel({
  versions,
  selectedId,
  diff,
  loading,
  onSelect,
  onRestore,
  onSnapshot,
  onRefresh,
  onManage,
  onClose
}: Props) {
  const stats = diff ? diffStats(diff) : null

  return (
    <aside className="history-panel">
      <div className="history-head">
        <span>历史版本</span>
        <div className="history-actions">
          <button type="button" className="icon-btn" onClick={onManage} title="历史管理（全部文件 / 清理）">
            ⚙
          </button>
          <button type="button" className="icon-btn" onClick={onSnapshot} title="把当前内容存为手动版本">
            ＋
          </button>
          <button type="button" className="icon-btn" onClick={onRefresh} title="刷新">
            ↻
          </button>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭">
            ×
          </button>
        </div>
      </div>

      <div className="history-list">
        {loading && <div className="history-empty">加载中…</div>}
        {!loading && versions.length === 0 && (
          <div className="history-empty">
            还没有历史版本。
            <br />
            保存一次后会自动记录。
          </div>
        )}
        {versions.map((version) => (
          <button
            type="button"
            key={version.id}
            className={`history-item${selectedId === version.id ? ' active' : ''}`}
            onClick={() => onSelect(version.id)}
          >
            <span className="history-time">{formatTime(version.timestamp)}</span>
            <span className="history-meta">
              <span className={`history-label label-${version.label}`}>{labelText(version.label)}</span>
              {formatSize(version.size)}
            </span>
          </button>
        ))}
      </div>

      <div className="history-diff">
        {!selectedId && <div className="history-empty">选一个版本，查看它和当前内容的差异</div>}
        {selectedId && diff && (
          <>
            <div className="history-diff-head">
              <span>
                <span className="diff-add-text">+{stats?.additions ?? 0}</span>{' '}
                <span className="diff-del-text">-{stats?.deletions ?? 0}</span>
              </span>
              <button type="button" className="primary-btn small" onClick={() => onRestore(selectedId)}>
                恢复此版本
              </button>
            </div>
            <pre className="diff-view">
              {diff.map((line, index) => (
                <div key={index} className={`diff-line diff-${line.type}`}>
                  <span className="diff-sign">
                    {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                  </span>
                  <span className="diff-text">{line.text || ' '}</span>
                </div>
              ))}
            </pre>
          </>
        )}
      </div>
    </aside>
  )
}
