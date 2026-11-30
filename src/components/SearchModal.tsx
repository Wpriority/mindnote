import { useEffect, useMemo, useRef, useState } from 'react'
import type { SearchMatch, SearchResult } from '../types'

type Props = {
  onClose: () => void
  onOpenMatch: (match: SearchMatch) => void
}

export default function SearchModal({ onClose, onOpenMatch }: Props) {
  const [query, setQuery] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [result, setResult] = useState<SearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const keyword = query.trim()
    if (!keyword) {
      setResult(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const next = await window.api.searchFiles(keyword, { caseSensitive })
        if (!cancelled) setResult(next)
      } catch {
        if (!cancelled) setResult(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, caseSensitive])

  const groups = useMemo(() => {
    const map = new Map<string, SearchMatch[]>()
    for (const match of result?.matches ?? []) {
      const list = map.get(match.filePath) ?? []
      list.push(match)
      map.set(match.filePath, list)
    }
    return [...map.entries()]
  }, [result])

  const total = result?.matches.length ?? 0

  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div className="search-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="search-head">
          <input
            ref={inputRef}
            className="search-input"
            placeholder="全库搜索：输入关键词，搜索工作区所有 Markdown"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose()
            }}
          />
          <button
            type="button"
            className={`find-toggle${caseSensitive ? ' is-on' : ''}`}
            onClick={() => setCaseSensitive((value) => !value)}
            title="区分大小写"
          >
            Aa
          </button>
          <span className="search-count">
            {loading ? '搜索中…' : result ? `${total} 处 / ${groups.length} 个文件` : ''}
          </span>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭 (Esc)">
            ×
          </button>
        </div>

        <div className="search-results">
          {!query.trim() && <div className="search-empty">输入关键词开始搜索</div>}
          {query.trim() && !loading && result && total === 0 && (
            <div className="search-empty">没有找到匹配内容</div>
          )}
          {groups.map(([filePath, matches]) => (
            <div key={filePath}>
              <div className="search-file" title={filePath}>
                {matches[0].fileName}
              </div>
              {matches.map((match) => (
                <button
                  type="button"
                  key={`${match.filePath}:${match.line}:${match.column}`}
                  className="search-hit"
                  onClick={() => onOpenMatch(match)}
                  title={`${filePath}:${match.line}`}
                >
                  <span className="search-line">{match.line}</span>
                  <span className="search-snippet">{match.snippet || ' '}</span>
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="search-foot">
          {result?.truncated && <span>结果超过 300 条，已截断</span>}
          {result && !result.truncated && <span>扫描 {result.filesScanned} 个文件</span>}
          <span className="topbar-spacer" />
          <span>点击结果打开文件 · Esc 关闭</span>
        </div>
      </div>
    </div>
  )
}
