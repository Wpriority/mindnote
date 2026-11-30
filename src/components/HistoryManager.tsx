import { useEffect, useMemo, useState } from 'react'
import type { HistoryFileGroup } from '../types'

type Props = {
  onClose: () => void
  onNotify: (message: string) => void
  onRestored: (filePath: string) => void
}

type Confirm =
  | { type: 'restore' }
  | { type: 'clear-file' }
  | { type: 'clear-all' }
  | { type: 'prune' }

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

function labelText(label: string): string {
  if (label === 'manual') return '手动'
  if (label === 'restore') return '恢复'
  if (label === 'before-restore') return '恢复前'
  return '自动'
}

export default function HistoryManager({ onClose, onNotify, onRestored }: Props) {
  const [groups, setGroups] = useState<HistoryFileGroup[]>([])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [versionId, setVersionId] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [pruneDays, setPruneDays] = useState(30)
  const [confirm, setConfirm] = useState<Confirm | null>(null)

  const selected = useMemo(
    () => groups.find((group) => group.key === selectedKey) ?? null,
    [groups, selectedKey]
  )

  const load = async (keepSelection = false) => {
    setLoading(true)
    try {
      const next = await window.api.historyListAll()
      setGroups(next)
      if (!keepSelection) {
        setSelectedKey(null)
        setVersionId(null)
        setPreview(null)
      }
    } catch (error) {
      onNotify(`读取历史失败：${String(error)}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectGroup = (group: HistoryFileGroup) => {
    setSelectedKey(group.key)
    setVersionId(null)
    setPreview(null)
  }

  const selectVersion = async (id: string) => {
    if (!selected?.filePath) return
    setVersionId(id)
    try {
      setPreview(await window.api.historyRead(selected.filePath, id))
    } catch (error) {
      onNotify(`读取版本失败：${String(error)}`)
      setPreview(null)
    }
  }

  const doRestore = async () => {
    if (!selected?.filePath || !versionId) return
    try {
      await window.api.historyRestore(selected.filePath, versionId, '')
      onNotify('已恢复该版本')
      onRestored(selected.filePath)
      await load(true)
      setVersionId(null)
      setPreview(null)
    } catch (error) {
      onNotify(`恢复失败：${String(error)}`)
    } finally {
      setConfirm(null)
    }
  }

  const doClearFile = async () => {
    if (!selected?.filePath) return
    try {
      await window.api.historyClear(selected.filePath)
      onNotify('已清空该文件的历史')
      setSelectedKey(null)
      await load()
    } catch (error) {
      onNotify(`清空失败：${String(error)}`)
    } finally {
      setConfirm(null)
    }
  }

  const doClearAll = async () => {
    try {
      await window.api.historyClear()
      onNotify('已清空全部历史')
      await load()
    } catch (error) {
      onNotify(`清空失败：${String(error)}`)
    } finally {
      setConfirm(null)
    }
  }

  const doPrune = async () => {
    try {
      const removed = await window.api.historyPrune(pruneDays)
      onNotify(removed > 0 ? `已清理 ${removed} 个旧版本` : '没有需要清理的版本')
      await load(true)
    } catch (error) {
      onNotify(`清理失败：${String(error)}`)
    } finally {
      setConfirm(null)
    }
  }

  const confirmText = (() => {
    if (!confirm) return ''
    if (confirm.type === 'restore') return '恢复会覆盖原文件（如果还存在），继续？'
    if (confirm.type === 'clear-file') return `清空「${selected?.fileName ?? ''}」的全部历史？`
    if (confirm.type === 'clear-all') return '清空所有文件的全部历史？此操作不可撤销。'
    return `清理 ${pruneDays} 天前的所有历史版本？`
  })()

  const runConfirm = () => {
    if (!confirm) return
    if (confirm.type === 'restore') void doRestore()
    if (confirm.type === 'clear-file') void doClearFile()
    if (confirm.type === 'clear-all') void doClearAll()
    if (confirm.type === 'prune') void doPrune()
  }

  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div className="history-manager" onMouseDown={(event) => event.stopPropagation()}>
        <div className="hm-head">
          <h3>历史管理</h3>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭">
            ×
          </button>
        </div>

        <div className="hm-body">
          <div className="hm-files">
            {loading && <div className="hm-empty">加载中…</div>}
            {!loading && groups.length === 0 && (
              <div className="hm-empty">
                还没有任何历史。
                <br />
                编辑并保存一次后会出现。
              </div>
            )}
            {groups.map((group) => (
              <button
                type="button"
                key={group.key}
                className={`hm-file${selectedKey === group.key ? ' active' : ''}`}
                onClick={() => selectGroup(group)}
                title={group.filePath}
              >
                <span className="hm-file-name">{group.fileName}</span>
                <span className="hm-file-meta">
                  <span className={`hm-badge${group.exists ? '' : ' deleted'}`}>
                    {group.exists ? '存在' : '已删除'}
                  </span>
                  {group.versions.length} 个版本
                </span>
              </button>
            ))}
          </div>

          <div className="hm-detail">
            {!selected && <div className="hm-empty">选一个文件，查看它的历史版本</div>}
            {selected && (
              <>
                <div className="hm-detail-head">
                  <span className="hm-path" title={selected.filePath}>
                    {selected.filePath || '路径未知'}
                  </span>
                  {versionId && selected.filePath && (
                    <button
                      type="button"
                      className="primary-btn small"
                      onClick={() => setConfirm({ type: 'restore' })}
                    >
                      恢复此版本
                    </button>
                  )}
                </div>

                <div className="hm-versions">
                  {selected.versions.map((version) => (
                    <button
                      type="button"
                      key={version.id}
                      className={`hm-version${versionId === version.id ? ' active' : ''}`}
                      onClick={() => void selectVersion(version.id)}
                    >
                      <span>{formatTime(version.timestamp)}</span>
                      <span className="hm-version-meta">
                        <span className={`history-label label-${version.label}`}>
                          {labelText(version.label)}
                        </span>
                        {formatSize(version.size)}
                      </span>
                    </button>
                  ))}
                </div>

                <pre className="hm-preview">
                  {preview ?? (selected.filePath ? '选一个版本查看内容' : '该历史缺少原路径信息，只能查看列表')}
                </pre>
              </>
            )}
          </div>
        </div>

        <div className="hm-foot">
          <label className="hm-prune">
            清理早于
            <select value={pruneDays} onChange={(event) => setPruneDays(Number(event.target.value))}>
              <option value={7}>7 天</option>
              <option value={30}>30 天</option>
              <option value={90}>90 天</option>
            </select>
            的版本
          </label>
          <button type="button" className="ghost-btn" onClick={() => setConfirm({ type: 'prune' })}>
            清理
          </button>
          <span className="topbar-spacer" />
          <button
            type="button"
            className="ghost-btn danger-text"
            disabled={!selected}
            onClick={() => setConfirm({ type: 'clear-file' })}
          >
            清空此文件历史
          </button>
          <button
            type="button"
            className="ghost-btn danger-text"
            onClick={() => setConfirm({ type: 'clear-all' })}
          >
            清空全部历史
          </button>
        </div>

        {confirm && (
          <div className="hm-confirm">
            <span>{confirmText}</span>
            <div className="hm-confirm-actions">
              <button type="button" className="ghost-btn" onClick={() => setConfirm(null)}>
                取消
              </button>
              <button type="button" className="danger-btn" onClick={runConfirm}>
                确认
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
