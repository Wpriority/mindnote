import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import Vditor from 'vditor'
import type { EditorMode, Theme } from '../types'

export type EditorHandle = {
  getHTML: () => string
  getValue: () => string
  getSelection: () => string
  insertValue: (text: string) => void
}

type Props = {
  filePath: string
  initialValue: string
  theme: Theme
  mode: EditorMode
  typewriter: boolean
  onInput: (value: string) => void
  onNotify: (message: string) => void
}

/** 把文档所在目录转成 file:// URL，供 Markdown 相对路径（assets/xxx.png）解析 */
function dirBaseUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const slash = normalized.lastIndexOf('/')
  const dir = slash >= 0 ? normalized.slice(0, slash + 1) : ''
  const prefix = dir.startsWith('/') ? 'file://' : 'file:///'
  return prefix + encodeURI(dir).replace(/#/g, '%23').replace(/\?/g, '%3F')
}

const EditorPane = forwardRef<EditorHandle, Props>(function EditorPane(
  { filePath, initialValue, theme, mode, typewriter, onInput, onNotify },
  ref
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const instanceRef = useRef<Vditor | null>(null)
  const onInputRef = useRef(onInput)
  onInputRef.current = onInput

  useImperativeHandle(
    ref,
    () => ({
      getHTML: () => instanceRef.current?.getHTML() ?? '',
      getValue: () => instanceRef.current?.getValue() ?? '',
      getSelection: () => instanceRef.current?.getSelection() ?? '',
      insertValue: (text: string) => instanceRef.current?.insertValue(text)
    }),
    []
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    host.innerHTML = ''
    let instance: Vditor | null = null

    const vditor = new Vditor(host, {
      mode,
      height: '100%',
      value: initialValue,
      cdn: './vditor',
      theme: theme === 'dark' ? 'dark' : 'classic',
      cache: { enable: false },
      outline: { enable: false, position: 'left' },
      resize: { enable: false },
      counter: { enable: false },
      preview: {
        hljs: { style: theme === 'dark' ? 'native' : 'github' },
        math: { engine: 'KaTeX' },
        markdown: { linkBase: dirBaseUrl(filePath) }
      },
      upload: {
        accept: 'image/*',
        multiple: false,
        handler: (files: File[]) => {
          const file = files[0]
          if (!file) return null
          if (!file.type.startsWith('image/')) {
            onNotify('只支持图片文件')
            return null
          }
          if (file.size > 20 * 1024 * 1024) {
            onNotify('图片不能超过 20MB')
            return null
          }
          return (async (): Promise<null> => {
            try {
              const bytes = new Uint8Array(await file.arrayBuffer())
              const saved = await window.api.saveImage(filePath, file.name, bytes)
              instance?.insertValue(`![](${saved.relativePath})\n`)
              onNotify('图片已保存到 assets/')
            } catch (error) {
              onNotify(`图片保存失败：${String(error)}`)
            }
            return null
          })()
        }
      },
      input: (value) => onInputRef.current(value),
      after: () => {
        instance = vditor
        instanceRef.current = vditor
      }
    })

    return () => {
      try {
        vditor.destroy()
      } catch {
        // 编辑器销毁失败不影响切换
      }
      instanceRef.current = null
    }
    // initialValue 故意不进入依赖：输入时父组件更新不应重建编辑器
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath, mode, theme])

  // 打字机模式：让光标所在行尽量停在编辑区垂直中间
  useEffect(() => {
    if (!typewriter) return
    const host = hostRef.current
    if (!host) return

    const centerCaret = () => {
      const selection = window.getSelection()
      if (!selection || selection.rangeCount === 0) return
      if (!host.contains(selection.anchorNode)) return

      const range = selection.getRangeAt(0).cloneRange()
      range.collapse(true)
      const rects = range.getClientRects()
      const anchor = selection.anchorNode
      const element =
        anchor?.nodeType === Node.TEXT_NODE ? anchor.parentElement : (anchor as HTMLElement | null)
      const fallbackTop = element?.getBoundingClientRect().top ?? 0
      const caretTop = rects.length > 0 ? rects[0].top : fallbackTop
      if (!caretTop) return

      const scroller =
        (host.querySelector('.vditor-content') as HTMLElement | null) ?? (host as HTMLElement)
      const scrollerRect = scroller.getBoundingClientRect()
      const delta = caretTop - (scrollerRect.top + scroller.clientHeight / 2)
      if (Math.abs(delta) > 8) {
        scroller.scrollTop += delta
      }
    }

    const schedule = () => requestAnimationFrame(centerCaret)
    host.addEventListener('keyup', schedule)
    host.addEventListener('click', schedule)
    host.addEventListener('input', schedule)
    return () => {
      host.removeEventListener('keyup', schedule)
      host.removeEventListener('click', schedule)
      host.removeEventListener('input', schedule)
    }
  }, [typewriter, filePath, mode])

  return <div className="editor-host" ref={hostRef} />
})

export default EditorPane
