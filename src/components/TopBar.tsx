import { useState } from 'react'
import type { EditorMode, Theme } from '../types'

type Props = {
  dirty: boolean
  theme: Theme
  mode: EditorMode
  showOutline: boolean
  historyOpen: boolean
  canSave: boolean
  focusMode: boolean
  typewriter: boolean
  onOpenFolder: () => void
  onNewFile: () => void
  onSave: () => void
  onToggleTheme: () => void
  onModeChange: (mode: EditorMode) => void
  onToggleOutline: () => void
  onToggleHistory: () => void
  onToggleFocus: () => void
  onToggleTypewriter: () => void
  onOpenSearch: () => void
  onOpenAppearance: () => void
  onExportHtml: () => void
  onExportPdf: () => void
}

export default function TopBar({
  dirty,
  theme,
  mode,
  showOutline,
  historyOpen,
  canSave,
  focusMode,
  typewriter,
  onOpenFolder,
  onNewFile,
  onSave,
  onToggleTheme,
  onModeChange,
  onToggleOutline,
  onToggleHistory,
  onToggleFocus,
  onToggleTypewriter,
  onOpenSearch,
  onOpenAppearance,
  onExportHtml,
  onExportPdf
}: Props) {
  const [exportOpen, setExportOpen] = useState(false)

  if (focusMode) {
    return (
      <header className="topbar focus-topbar">
        <div className="brand">
          <span className="brand-mark">◈</span>
          <span className="brand-name">MindNote</span>
          {dirty && <span className="dot" title="有未保存修改" />}
        </div>
        <div className="topbar-spacer" />
        <button
          type="button"
          className={`ghost-btn${typewriter ? ' is-on' : ''}`}
          onClick={onToggleTypewriter}
          title="打字机模式 (Ctrl+Shift+T)"
        >
          打字机
        </button>
        <button type="button" className="ghost-btn" onClick={onToggleFocus} title="退出专注 (Esc)">
          退出专注
        </button>
        <button type="button" className="ghost-btn" onClick={onToggleTheme} title="切换主题">
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </header>
    )
  }

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">◈</span>
        <span className="brand-name">MindNote</span>
        {dirty && <span className="dot" title="有未保存修改" />}
      </div>

      <div className="topbar-group">
        <button type="button" className="ghost-btn" onClick={onOpenFolder} title="打开文件夹 (Ctrl+O)">
          打开文件夹
        </button>
        <button type="button" className="ghost-btn" onClick={onNewFile} title="新建笔记 (Ctrl+N)">
          新建
        </button>
        <button
          type="button"
          className="ghost-btn"
          onClick={onSave}
          disabled={!canSave}
          title="保存 (Ctrl+S)"
        >
          保存
        </button>
      </div>

      <div className="topbar-spacer" />

      <label className="mode-select" title="编辑模式">
        <select value={mode} onChange={(event) => onModeChange(event.target.value as EditorMode)}>
          <option value="ir">即时渲染</option>
          <option value="wysiwyg">所见即所得</option>
          <option value="sv">分屏预览</option>
        </select>
      </label>

      <button
        type="button"
        className={`ghost-btn${showOutline ? ' is-on' : ''}`}
        onClick={onToggleOutline}
        title="大纲"
      >
        大纲
      </button>

      <button
        type="button"
        className={`ghost-btn${historyOpen ? ' is-on' : ''}`}
        onClick={onToggleHistory}
        title="历史版本"
      >
        历史
      </button>

      <button type="button" className="ghost-btn" onClick={onOpenSearch} title="全库搜索 (Ctrl+Shift+G)">
        搜索
      </button>

      <button
        type="button"
        className="ghost-btn"
        onClick={onToggleFocus}
        title="专注模式 (Ctrl+Shift+F)"
      >
        专注
      </button>

      <button
        type="button"
        className={`ghost-btn${typewriter ? ' is-on' : ''}`}
        onClick={onToggleTypewriter}
        title="打字机模式 (Ctrl+Shift+T)"
      >
        打字机
      </button>

      <div className="export-wrap" onMouseLeave={() => setExportOpen(false)}>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => setExportOpen((value) => !value)}
          disabled={!canSave}
          title="导出"
        >
          导出 ▾
        </button>
        {exportOpen && (
          <div className="export-menu">
            <button
              type="button"
              onClick={() => {
                setExportOpen(false)
                onExportHtml()
              }}
            >
              导出 HTML
            </button>
            <button
              type="button"
              onClick={() => {
                setExportOpen(false)
                onExportPdf()
              }}
            >
              导出 PDF
            </button>
          </div>
        )}
      </div>

      <button type="button" className="ghost-btn" onClick={onOpenAppearance} title="外观 / 自定义 CSS">
        外观
      </button>

      <button type="button" className="ghost-btn" onClick={onToggleTheme} title="切换主题">
        {theme === 'dark' ? '☀️' : '🌙'}
      </button>
    </header>
  )
}
