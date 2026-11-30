import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import EditorPane, { type EditorHandle } from './components/EditorPane'
import AppearancePanel from './components/AppearancePanel'
import FindBar from './components/FindBar'
import HistoryManager from './components/HistoryManager'
import HistoryPanel from './components/HistoryPanel'
import Outline from './components/Outline'
import SearchModal from './components/SearchModal'
import Sidebar from './components/Sidebar'
import StatusBar from './components/StatusBar'
import TabBar from './components/TabBar'
import TopBar from './components/TopBar'
import { diffLines } from './lib/diff'
import type { EditorMode, FileNode, FindResult, HistoryVersion, OpenDoc, SearchMatch, Theme } from './types'

function findFirstFile(nodes: FileNode[]): string | null {
  for (const node of nodes) {
    if (node.type === 'file') return node.path
    if (node.children) {
      const found = findFirstFile(node.children)
      if (found) return found
    }
  }
  return null
}

function fileName(target: string | null): string {
  if (!target) return '未打开文件'
  const parts = target.split(/[\\/]/)
  return parts[parts.length - 1] ?? target
}

function makeRegex(pattern: string, flags: string, matchCase: boolean): RegExp | null {
  try {
    return new RegExp(pattern, flags + (matchCase ? '' : 'i'))
  } catch {
    return null
  }
}

function countMatches(content: string, search: string, regex: boolean, matchCase: boolean): number {
  if (!search) return 0
  if (regex) {
    const re = makeRegex(search, 'g', matchCase)
    return re ? [...content.matchAll(re)].length : 0
  }
  if (matchCase) {
    return content.split(search).length - 1
  }
  const lowerContent = content.toLowerCase()
  const lowerSearch = search.toLowerCase()
  let count = 0
  let index = lowerContent.indexOf(lowerSearch)
  while (index >= 0) {
    count += 1
    index = lowerContent.indexOf(lowerSearch, index + lowerSearch.length)
  }
  return count
}

export default function App() {
  const [root, setRoot] = useState<string | null>(null)
  const [tree, setTree] = useState<FileNode[]>([])
  const [docs, setDocs] = useState<OpenDoc[]>([])
  const [activePath, setActivePath] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>('light')
  const [customCss, setCustomCss] = useState(() => {
    try {
      return localStorage.getItem('mindnote.customCss') ?? ''
    } catch {
      return ''
    }
  })
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mode, setMode] = useState<EditorMode>('ir')
  const [showOutline, setShowOutline] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const [findMode, setFindMode] = useState<'find' | 'replace' | null>(null)
  const [findResult, setFindResult] = useState<FindResult | null>(null)
  const [regexMode, setRegexMode] = useState(false)
  const [matchCase, setMatchCase] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [typewriter, setTypewriter] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyVersions, setHistoryVersions] = useState<HistoryVersion[]>([])
  const [historySelected, setHistorySelected] = useState<string | null>(null)
  const [historyContent, setHistoryContent] = useState<string | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyManagerOpen, setHistoryManagerOpen] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<{ id: string; path: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [closingPath, setClosingPath] = useState<string | null>(null)
  const [editorNonce, setEditorNonce] = useState(0)

  const toastTimer = useRef<number | undefined>(undefined)
  const editorRef = useRef<EditorHandle | null>(null)
  const historyOpenRef = useRef(false)
  const docsRef = useRef<OpenDoc[]>([])
  const activePathRef = useRef<string | null>(null)
  const rootRef = useRef<string | null>(null)
  docsRef.current = docs
  activePathRef.current = activePath
  rootRef.current = root
  historyOpenRef.current = historyOpen

  const activeDoc = docs.find((doc) => doc.path === activePath) ?? null
  const historyDiff = useMemo(() => {
    if (historyContent === null || !activeDoc) return null
    return diffLines(historyContent, activeDoc.content)
  }, [historyContent, activeDoc?.content])

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  // 自定义 CSS 注入 + 持久化
  useEffect(() => {
    let element = document.getElementById('mindnote-custom-css') as HTMLStyleElement | null
    if (!element) {
      element = document.createElement('style')
      element.id = 'mindnote-custom-css'
      document.head.appendChild(element)
    }
    element.textContent = customCss
    try {
      localStorage.setItem('mindnote.customCss', customCss)
    } catch {
      // localStorage 不可用时忽略
    }
  }, [customCss])

  const refreshTree = useCallback(async () => {
    const currentRoot = rootRef.current
    if (!currentRoot) return
    try {
      setTree(await window.api.readDir(currentRoot))
    } catch (error) {
      notify(`刷新文件树失败：${String(error)}`)
    }
  }, [notify])

  const updateDoc = useCallback((path: string, patch: Partial<OpenDoc>) => {
    setDocs((prev) => prev.map((doc) => (doc.path === path ? { ...doc, ...patch } : doc)))
  }, [])

  const refreshHistory = useCallback(
    async (path?: string) => {
      const target = path ?? activePathRef.current
      if (!target) {
        setHistoryVersions([])
        return
      }
      setHistoryLoading(true)
      try {
        setHistoryVersions(await window.api.historyList(target))
      } catch (error) {
        notify(`读取历史失败：${String(error)}`)
      } finally {
        setHistoryLoading(false)
      }
    },
    [notify]
  )

  const saveDoc = useCallback(
    async (path: string) => {
      const doc = docsRef.current.find((item) => item.path === path)
      if (!doc) return
      setSaving(true)
      try {
        await window.api.writeFile(path, doc.content)
        updateDoc(path, { dirty: false, savedAt: Date.now() })
        if (historyOpenRef.current) void refreshHistory(path)
      } catch (error) {
        notify(`保存失败：${String(error)}`)
      } finally {
        setSaving(false)
      }
    },
    [updateDoc, refreshHistory, notify]
  )

  const saveActive = useCallback(async () => {
    const path = activePathRef.current
    if (path) await saveDoc(path)
  }, [saveDoc])

  const selectTab = useCallback(
    (path: string) => {
      const currentPath = activePathRef.current
      if (currentPath && currentPath !== path) {
        const current = docsRef.current.find((item) => item.path === currentPath)
        if (current?.dirty) void saveDoc(currentPath)
      }
      setActivePath(path)
    },
    [saveDoc]
  )

  const toggleHistory = useCallback(() => {
    setHistoryOpen((prev) => {
      if (prev) {
        setHistorySelected(null)
        setHistoryContent(null)
      }
      return !prev
    })
  }, [])

  const selectHistory = useCallback(
    async (id: string) => {
      const path = activePathRef.current
      if (!path) return
      setHistorySelected(id)
      try {
        setHistoryContent(await window.api.historyRead(path, id))
      } catch (error) {
        notify(`读取版本失败：${String(error)}`)
        setHistoryContent(null)
      }
    },
    [notify]
  )

  const handleSnapshot = useCallback(async () => {
    const doc = docsRef.current.find((item) => item.path === activePathRef.current)
    if (!doc) return
    try {
      await window.api.historyRecord(doc.path, doc.content, 'manual')
      await refreshHistory(doc.path)
      notify('已保存手动版本')
    } catch (error) {
      notify(`保存版本失败：${String(error)}`)
    }
  }, [refreshHistory, notify])

  const requestRestore = useCallback((id: string) => {
    const path = activePathRef.current
    if (!path) return
    setRestoreTarget({ id, path })
  }, [])

  const handleHistoryRestored = useCallback(
    async (filePath: string) => {
      await refreshTree()
      try {
        const text = await window.api.readFile(filePath)
        setDocs((prev) => {
          if (prev.some((doc) => doc.path === filePath)) {
            return prev.map((doc) =>
              doc.path === filePath ? { ...doc, content: text, dirty: false, savedAt: Date.now() } : doc
            )
          }
          return [...prev, { path: filePath, content: text, dirty: false, savedAt: Date.now() }]
        })
        setActivePath(filePath)
        setEditorNonce((value) => value + 1)
        await refreshHistory(filePath)
      } catch (error) {
        notify(`打开恢复后的文件失败：${String(error)}`)
      }
    },
    [refreshTree, refreshHistory, notify]
  )

  const confirmRestore = useCallback(async () => {
    const target = restoreTarget
    if (!target) return
    const doc = docsRef.current.find((item) => item.path === target.path)
    try {
      const content = await window.api.historyRestore(target.path, target.id, doc?.content)
      if (doc) {
        updateDoc(target.path, { content, dirty: false, savedAt: Date.now() })
      }
      if (activePathRef.current === target.path) {
        setEditorNonce((value) => value + 1)
      }
      setRestoreTarget(null)
      setHistorySelected(null)
      setHistoryContent(null)
      await refreshHistory(target.path)
      notify('已恢复到该版本')
    } catch (error) {
      notify(`恢复失败：${String(error)}`)
    }
  }, [restoreTarget, updateDoc, refreshHistory, notify])

  const openFile = useCallback(
    async (path: string) => {
      if (docsRef.current.some((doc) => doc.path === path)) {
        setActivePath(path)
        return
      }
      try {
        const text = await window.api.readFile(path)
        setDocs((prev) => {
          if (prev.some((doc) => doc.path === path)) return prev
          return [...prev, { path, content: text, dirty: false, savedAt: null }]
        })
        setActivePath(path)
        if (rootRef.current) void window.api.setRecent({ root: rootRef.current, lastFile: path })
      } catch (error) {
        notify(`读取失败：${String(error)}`)
      }
    },
    [notify]
  )

  const handleOpenMatch = useCallback(
    async (match: SearchMatch) => {
      setSearchOpen(false)
      await openFile(match.filePath)
      const needle = match.snippet.trim().slice(0, 60)
      if (needle) {
        window.setTimeout(() => {
          void window.api.findInPage(needle, { forward: true, findNext: false, matchCase: true })
        }, 700)
      }
    },
    [openFile]
  )

  const openFolder = useCallback(async () => {
    try {
      const result = await window.api.openFolder()
      if (!result) return
      setRoot(result.root)
      setTree(result.tree)
      setDocs([])
      setActivePath(null)
      const first = findFirstFile(result.tree)
      if (first) {
        const text = await window.api.readFile(first)
        setDocs([{ path: first, content: text, dirty: false, savedAt: null }])
        setActivePath(first)
        await window.api.setRecent({ root: result.root, lastFile: first })
      } else {
        await window.api.setRecent({ root: result.root })
      }
      notify('工作区已打开')
    } catch (error) {
      notify(`打开失败：${String(error)}`)
    }
  }, [notify])

  const newFile = useCallback(
    async (dir?: string) => {
      const targetDir = dir ?? rootRef.current
      if (!targetDir) {
        await openFolder()
        return
      }
      try {
        const file = await window.api.createFile(targetDir)
        await refreshTree()
        const text = await window.api.readFile(file)
        setDocs((prev) => [...prev, { path: file, content: text, dirty: false, savedAt: null }])
        setActivePath(file)
        if (rootRef.current) void window.api.setRecent({ root: rootRef.current, lastFile: file })
        notify('已新建笔记')
      } catch (error) {
        notify(`新建失败：${String(error)}`)
      }
    },
    [openFolder, refreshTree, notify]
  )

  const removeDoc = useCallback((path: string) => {
    const current = docsRef.current
    const index = current.findIndex((doc) => doc.path === path)
    const next = current.filter((doc) => doc.path !== path)
    setDocs(next)
    if (activePathRef.current === path) {
      const neighbor = next[Math.min(index, next.length - 1)]
      setActivePath(neighbor?.path ?? null)
    }
  }, [])

  const requestClose = useCallback(
    (path: string) => {
      const doc = docsRef.current.find((item) => item.path === path)
      if (doc?.dirty) setClosingPath(path)
      else removeDoc(path)
    },
    [removeDoc]
  )

  const handleRename = useCallback(
    async (oldPath: string, newName: string) => {
      try {
        const nextPath = await window.api.rename(oldPath, newName)
        await refreshTree()
        if (nextPath !== oldPath) {
          setDocs((prev) => prev.map((doc) => (doc.path === oldPath ? { ...doc, path: nextPath } : doc)))
          setActivePath((prev) => (prev === oldPath ? nextPath : prev))
          if (rootRef.current) void window.api.setRecent({ root: rootRef.current, lastFile: nextPath })
          notify('已重命名')
        }
      } catch (error) {
        notify(`重命名失败：${String(error)}`)
      }
    },
    [refreshTree, notify]
  )

  const handleDelete = useCallback(
    async (path: string) => {
      try {
        await window.api.trash(path)
        await refreshTree()
        removeDoc(path)
        notify('已移到回收站')
      } catch (error) {
        notify(`删除失败：${String(error)}`)
      }
    },
    [refreshTree, removeDoc, notify]
  )

  const handleMove = useCallback(
    async (src: string, destDir: string) => {
      try {
        const nextPath = await window.api.move(src, destDir)
        await refreshTree()
        if (nextPath !== src) {
          setDocs((prev) => prev.map((doc) => (doc.path === src ? { ...doc, path: nextPath } : doc)))
          setActivePath((prev) => (prev === src ? nextPath : prev))
          notify('已移动')
        }
      } catch (error) {
        notify(`移动失败：${String(error)}`)
      }
    },
    [refreshTree, notify]
  )

  const handleReveal = useCallback((path: string) => {
    void window.api.reveal(path)
  }, [])

  const handleInput = useCallback((value: string) => {
    const path = activePathRef.current
    if (!path) return
    setDocs((prev) => prev.map((doc) => (doc.path === path ? { ...doc, content: value, dirty: true } : doc)))
  }, [])

  const closeFind = useCallback(() => {
    setFindMode(null)
    setFindResult(null)
    void window.api.stopFind('clearSelection')
  }, [])

  const handleFind = useCallback(
    async (text: string, forward: boolean, findNext: boolean, regex: boolean, caseSensitive: boolean) => {
      if (!text) {
        await window.api.stopFind('clearSelection')
        setFindResult(null)
        return
      }
      if (regex) {
        const doc = docsRef.current.find((item) => item.path === activePathRef.current)
        if (!doc) return
        const matches = countMatches(doc.content, text, true, caseSensitive)
        setFindResult({
          activeMatchOrdinal: matches > 0 ? 1 : 0,
          matches,
          finalUpdate: true
        })
        return
      }
      await window.api.findInPage(text, { forward, findNext, matchCase: caseSensitive })
    },
    []
  )

  const handleReplaceAll = useCallback(
    (search: string, replace: string, regex: boolean, caseSensitive: boolean) => {
      const doc = docsRef.current.find((item) => item.path === activePathRef.current)
      if (!doc || !search) return

      let nextContent = ''
      let count = 0
      if (regex) {
        const re = makeRegex(search, 'g', caseSensitive)
        if (!re) {
          notify('正则表达式有误')
          return
        }
        count = [...doc.content.matchAll(re)].length
        if (count === 0) {
          notify('没有找到匹配内容')
          return
        }
        nextContent = doc.content.replace(re, replace)
      } else {
        count = countMatches(doc.content, search, false, caseSensitive)
        if (count === 0) {
          notify('没有找到匹配内容')
          return
        }
        nextContent = caseSensitive
          ? doc.content.split(search).join(replace)
          : doc.content.replace(
              new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
              () => replace
            )
      }

      updateDoc(doc.path, { content: nextContent, dirty: true })
      setEditorNonce((value) => value + 1)
      setFindMode(null)
      setFindResult(null)
      void window.api.stopFind('clearSelection')
      notify(`已替换 ${count} 处`)
    },
    [updateDoc, notify]
  )

  const handleReplaceCurrent = useCallback(
    (search: string, replace: string, regex: boolean, caseSensitive: boolean) => {
      const doc = docsRef.current.find((item) => item.path === activePathRef.current)
      if (!doc || !search) return

      // 1) 编辑器里有选区，且选区正好匹配，直接替换选区
      const selection = editorRef.current?.getSelection() ?? ''
      const selectionRegex = regex ? makeRegex(`^(?:${search})$`, '', caseSensitive) : null
      if (selection) {
        const selectionMatches = regex
          ? Boolean(selectionRegex?.test(selection))
          : caseSensitive
            ? selection === search
            : selection.toLowerCase() === search.toLowerCase()
        if (selectionMatches) {
          const replacement = selectionRegex ? selection.replace(selectionRegex, replace) : replace
          editorRef.current?.insertValue(replacement)
          const nextContent = editorRef.current?.getValue() ?? doc.content
          updateDoc(doc.path, { content: nextContent, dirty: true })
          notify('已替换当前选中内容')
          return
        }
      }

      // 2) 没有选区：替换正文里的第一处匹配
      let nextContent = ''
      if (regex) {
        const re = makeRegex(search, '', caseSensitive)
        if (!re || !re.test(doc.content)) {
          notify('没有找到匹配内容')
          return
        }
        nextContent = doc.content.replace(re, replace)
      } else {
        const haystack = caseSensitive ? doc.content : doc.content.toLowerCase()
        const needle = caseSensitive ? search : search.toLowerCase()
        const index = haystack.indexOf(needle)
        if (index < 0) {
          notify('没有找到匹配内容')
          return
        }
        nextContent = doc.content.slice(0, index) + replace + doc.content.slice(index + search.length)
      }

      updateDoc(doc.path, { content: nextContent, dirty: true })
      setEditorNonce((value) => value + 1)
      notify('已替换 1 处')
    },
    [updateDoc, notify]
  )

  const handleExportHtml = useCallback(async () => {
    const doc = docsRef.current.find((item) => item.path === activePathRef.current)
    if (!doc) {
      notify('先打开一篇笔记')
      return
    }
    const html = editorRef.current?.getHTML() ?? ''
    if (!html) {
      notify('编辑器还没准备好')
      return
    }
    try {
      const saved = await window.api.exportHtml(html, doc.path)
      if (saved) notify('已导出 HTML')
    } catch (error) {
      notify(`导出 HTML 失败：${String(error)}`)
    }
  }, [notify])

  const handleExportPdf = useCallback(async () => {
    const doc = docsRef.current.find((item) => item.path === activePathRef.current)
    if (!doc) {
      notify('先打开一篇笔记')
      return
    }
    const html = editorRef.current?.getHTML() ?? ''
    if (!html) {
      notify('编辑器还没准备好')
      return
    }
    try {
      const saved = await window.api.exportPdf(html, doc.path)
      if (saved) notify('已导出 PDF')
    } catch (error) {
      notify(`导出 PDF 失败：${String(error)}`)
    }
  }, [notify])

  // 启动时恢复上次的工作区
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const recent = await window.api.getRecent()
        if (cancelled || !recent.root) return
        const nextTree = await window.api.readDir(recent.root)
        if (cancelled) return
        setRoot(recent.root)
        setTree(nextTree)
        if (recent.lastFile) {
          const text = await window.api.readFile(recent.lastFile)
          if (cancelled) return
          setDocs([{ path: recent.lastFile, content: text, dirty: false, savedAt: null }])
          setActivePath(recent.lastFile)
        }
      } catch {
        // 上次的文件夹可能已被移动或删除
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // 原生菜单动作
  useEffect(() => {
    const dispose = window.api.onMenuAction((action) => {
      if (action === 'save') void saveActive()
      if (action === 'open-folder') void openFolder()
      if (action === 'new-file') void newFile()
      if (action === 'find') setFindMode('find')
      if (action === 'replace') setFindMode('replace')
      if (action === 'export-html') void handleExportHtml()
      if (action === 'export-pdf') void handleExportPdf()
      if (action === 'focus') setFocusMode((value) => !value)
      if (action === 'typewriter') setTypewriter((value) => !value)
      if (action === 'search') setSearchOpen(true)
    })
    return dispose
  }, [saveActive, openFolder, newFile, handleExportHtml, handleExportPdf])

  // Esc：先关查找，再退专注
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (findMode) {
        closeFind()
        return
      }
      if (focusMode) setFocusMode(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [findMode, focusMode, closeFind])

  // 查找结果回传
  useEffect(() => window.api.onFindResult((result) => setFindResult(result)), [])

  // 停止输入 1.2 秒后自动保存当前文档
  useEffect(() => {
    if (!activeDoc?.dirty) return
    const path = activeDoc.path
    const timer = window.setTimeout(() => {
      void saveDoc(path)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [activeDoc?.path, activeDoc?.content, activeDoc?.dirty, saveDoc])

  // 切到别的窗口时也落盘一次，减少“关窗口丢最后一句”的概率
  useEffect(() => {
    const saveOnBlur = () => {
      const path = activePathRef.current
      if (!path) return
      const doc = docsRef.current.find((item) => item.path === path)
      if (doc?.dirty) void saveDoc(path)
    }
    window.addEventListener('blur', saveOnBlur)
    return () => window.removeEventListener('blur', saveOnBlur)
  }, [saveDoc])

  // 打开历史面板 / 切换文件时刷新版本列表
  useEffect(() => {
    if (!historyOpen) return
    setHistorySelected(null)
    setHistoryContent(null)
    void refreshHistory()
  }, [historyOpen, activePath, refreshHistory])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  const toggleOutline = useCallback(() => {
    setShowOutline((prev) => !prev)
  }, [])

  const closingDoc = docs.find((doc) => doc.path === closingPath) ?? null

  return (
    <div className={`app theme-${theme}${focusMode ? ' focus-mode' : ''}${typewriter ? ' typewriter' : ''}`}>
      <TopBar
        dirty={Boolean(activeDoc?.dirty)}
        theme={theme}
        mode={mode}
        showOutline={showOutline}
        historyOpen={historyOpen}
        canSave={Boolean(activeDoc)}
        focusMode={focusMode}
        typewriter={typewriter}
        onOpenFolder={openFolder}
        onNewFile={() => void newFile()}
        onSave={() => void saveActive()}
        onToggleTheme={toggleTheme}
        onModeChange={setMode}
        onToggleOutline={toggleOutline}
        onToggleHistory={toggleHistory}
        onToggleFocus={() => setFocusMode((value) => !value)}
        onToggleTypewriter={() => setTypewriter((value) => !value)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAppearance={() => setAppearanceOpen(true)}
        onExportHtml={() => void handleExportHtml()}
        onExportPdf={() => void handleExportPdf()}
      />

      <div className="body">
        <Sidebar
          root={root}
          tree={tree}
          activeFile={activePath}
          onOpenFile={(path) => void openFile(path)}
          onOpenFolder={openFolder}
          onNewFile={(dir) => void newFile(dir)}
          onRename={handleRename}
          onDelete={handleDelete}
          onMove={handleMove}
          onReveal={handleReveal}
        />

        <main className="editor-wrap">
          <TabBar
            docs={docs}
            activePath={activePath}
            onSelect={selectTab}
            onClose={requestClose}
          />

          {findMode && activeDoc && (
            <FindBar
              mode={findMode}
              result={findResult}
              regex={regexMode}
              matchCase={matchCase}
              onClose={closeFind}
              onFind={handleFind}
              onReplaceAll={handleReplaceAll}
              onReplaceCurrent={handleReplaceCurrent}
              onToggleRegex={() => setRegexMode((value) => !value)}
              onToggleCase={() => setMatchCase((value) => !value)}
            />
          )}

          {activeDoc ? (
            <EditorPane
              ref={editorRef}
              key={`${activeDoc.path}:${editorNonce}`}
              filePath={activeDoc.path}
              initialValue={activeDoc.content}
              theme={theme}
              mode={mode}
              typewriter={typewriter}
              onInput={handleInput}
              onNotify={notify}
            />
          ) : (
            <div className="empty">
              <div className="empty-title">MindNote</div>
              <p>本地 Markdown 笔记 · 先把 Typora 的核心体验做出来</p>
              <div className="empty-actions">
                <button type="button" className="primary-btn" onClick={openFolder}>
                  打开文件夹
                </button>
                <button type="button" className="ghost-btn" onClick={() => void newFile()}>
                  新建一篇
                </button>
              </div>
            </div>
          )}
        </main>

        {historyOpen && activeDoc ? (
          <HistoryPanel
            versions={historyVersions}
            selectedId={historySelected}
            diff={historyDiff}
            loading={historyLoading}
            onSelect={(id) => void selectHistory(id)}
            onRestore={requestRestore}
            onSnapshot={() => void handleSnapshot()}
            onRefresh={() => void refreshHistory()}
            onManage={() => setHistoryManagerOpen(true)}
            onClose={toggleHistory}
          />
        ) : showOutline && activeDoc ? (
          <Outline content={activeDoc.content} onClose={() => setShowOutline(false)} />
        ) : null}
      </div>

      <StatusBar
        filePath={activePath}
        content={activeDoc?.content ?? ''}
        dirty={Boolean(activeDoc?.dirty)}
        saving={saving}
        savedAt={activeDoc?.savedAt ?? null}
      />

      {toast && <div className="toast">{toast}</div>}

      {historyManagerOpen && (
        <HistoryManager
          onClose={() => setHistoryManagerOpen(false)}
          onNotify={notify}
          onRestored={(path) => void handleHistoryRestored(path)}
        />
      )}

      {searchOpen && (
        <SearchModal
          onClose={() => setSearchOpen(false)}
          onOpenMatch={(match) => void handleOpenMatch(match)}
        />
      )}

      {appearanceOpen && (
        <AppearancePanel
          theme={theme}
          customCss={customCss}
          onApply={(nextTheme, css) => {
            setTheme(nextTheme)
            setCustomCss(css)
            setAppearanceOpen(false)
          }}
          onClose={() => setAppearanceOpen(false)}
        />
      )}

      {restoreTarget && (
        <div className="modal-mask" onMouseDown={() => setRestoreTarget(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <h3>恢复到这个历史版本？</h3>
            <p>当前内容会先保存为一个「恢复前」版本，之后仍可回退。</p>
            <div className="modal-actions">
              <button type="button" className="ghost-btn" onClick={() => setRestoreTarget(null)}>
                取消
              </button>
              <button type="button" className="primary-btn" onClick={() => void confirmRestore()}>
                恢复
              </button>
            </div>
          </div>
        </div>
      )}

      {closingDoc && (
        <div className="modal-mask" onMouseDown={() => setClosingPath(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <h3>「{fileName(closingDoc.path)}」有未保存修改</h3>
            <p>关闭前要保存吗？</p>
            <div className="modal-actions">
              <button type="button" className="ghost-btn" onClick={() => setClosingPath(null)}>
                取消
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  removeDoc(closingDoc.path)
                  setClosingPath(null)
                }}
              >
                不保存
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  void saveDoc(closingDoc.path)
                  removeDoc(closingDoc.path)
                  setClosingPath(null)
                }}
              >
                保存并关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
