import { useState } from 'react'
import type { Theme } from '../types'

type Props = {
  theme: Theme
  customCss: string
  onApply: (theme: Theme, css: string) => void
  onClose: () => void
}

const PRESETS: Array<{ value: Theme; label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'sepia', label: '护眼' }
]

const EXAMPLE = `/* 例：只改正文宽度和字体 */
.vditor-reset {
  max-width: 760px;
  font-size: 16px;
}

/* 例：改引用块颜色 */
.vditor-reset blockquote {
  border-left-color: #c96442;
}`

export default function AppearancePanel({ theme, customCss, onApply, onClose }: Props) {
  const [draftTheme, setDraftTheme] = useState<Theme>(theme)
  const [draftCss, setDraftCss] = useState(customCss)

  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div className="appearance-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="appearance-head">
          <h3>外观</h3>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭">
            ×
          </button>
        </div>

        <div className="appearance-body">
          <div className="appearance-row">
            <span className="appearance-label">主题</span>
            <div className="theme-presets">
              {PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.value}
                  className={`theme-preset${draftTheme === preset.value ? ' active' : ''}`}
                  onClick={() => setDraftTheme(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="appearance-row column">
            <span className="appearance-label">自定义 CSS</span>
            <textarea
              className="appearance-css"
              value={draftCss}
              onChange={(event) => setDraftCss(event.target.value)}
              placeholder={EXAMPLE}
              spellCheck={false}
            />
            <span className="appearance-hint">
              作用于整个界面；常用选择器：<code>.vditor-reset</code>（正文）、
              <code>.app</code>（外壳）。留空表示不覆盖。
            </span>
          </div>
        </div>

        <div className="appearance-foot">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setDraftCss('')
              setDraftTheme('light')
            }}
          >
            重置
          </button>
          <span className="topbar-spacer" />
          <button type="button" className="ghost-btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="primary-btn" onClick={() => onApply(draftTheme, draftCss)}>
            应用
          </button>
        </div>
      </div>
    </div>
  )
}
