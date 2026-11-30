import { useEffect, useRef, useState } from 'react'
import type { FindResult } from '../types'

type Props = {
  mode: 'find' | 'replace'
  result: FindResult | null
  regex: boolean
  matchCase: boolean
  onClose: () => void
  onFind: (text: string, forward: boolean, findNext: boolean, regex: boolean, matchCase: boolean) => void
  onReplaceAll: (search: string, replace: string, regex: boolean, matchCase: boolean) => void
  onReplaceCurrent: (search: string, replace: string, regex: boolean, matchCase: boolean) => void
  onToggleRegex: () => void
  onToggleCase: () => void
}

export default function FindBar({
  mode,
  result,
  regex,
  matchCase,
  onClose,
  onFind,
  onReplaceAll,
  onReplaceCurrent,
  onToggleRegex,
  onToggleCase
}: Props) {
  const [search, setSearch] = useState('')
  const [replace, setReplace] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const onFindRef = useRef(onFind)
  onFindRef.current = onFind

  useEffect(() => {
    searchRef.current?.focus()
  }, [mode])

  // 输入 / 切换正则 / 切换大小写时重新查找
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFindRef.current(search, true, false, regex, matchCase)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [search, regex, matchCase])

  const next = (forward: boolean) => {
    if (!search) return
    onFind(search, forward, true, regex, matchCase)
  }

  return (
    <div className="findbar">
      <input
        ref={searchRef}
        className="find-input"
        placeholder={regex ? '正则表达式' : '查找'}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            next(!event.shiftKey)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          }
        }}
      />

      <button
        type="button"
        className={`find-toggle${regex ? ' is-on' : ''}`}
        onClick={onToggleRegex}
        title="正则表达式（导航仍按字面量；替换支持 $1 分组）"
      >
        .*
      </button>
      <button
        type="button"
        className={`find-toggle${matchCase ? ' is-on' : ''}`}
        onClick={onToggleCase}
        title="区分大小写"
      >
        Aa
      </button>

      <span className="find-count">
        {search ? (result ? `${result.activeMatchOrdinal || 0}/${result.matches || 0}` : '…') : ''}
      </span>
      <button
        type="button"
        className="find-nav"
        onClick={() => next(false)}
        title="上一个 (Shift+Enter)"
        disabled={regex}
      >
        ↑
      </button>
      <button
        type="button"
        className="find-nav"
        onClick={() => next(true)}
        title="下一个 (Enter)"
        disabled={regex}
      >
        ↓
      </button>

      {mode === 'replace' && (
        <>
          <input
            className="find-input replace-input"
            placeholder="替换为（正则支持 $1）"
            value={replace}
            onChange={(event) => setReplace(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose()
            }}
          />
          <button
            type="button"
            className="find-action"
            onClick={() => onReplaceCurrent(search, replace, regex, matchCase)}
            disabled={!search}
            title="优先替换编辑器里选中的内容；没有选区时替换第一处匹配"
          >
            替换
          </button>
          <button
            type="button"
            className="find-action"
            onClick={() => onReplaceAll(search, replace, regex, matchCase)}
            disabled={!search}
          >
            全部替换
          </button>
        </>
      )}

      <button type="button" className="find-close" onClick={onClose} title="关闭 (Esc)">
        ×
      </button>
    </div>
  )
}
