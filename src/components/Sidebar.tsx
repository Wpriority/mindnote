import { useEffect, useMemo, useState } from 'react'
import type { DragEvent as ReactDragEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import type { FileNode } from '../types'

type Props = {
  root: string | null
  tree: FileNode[]
  activeFile: string | null
  onOpenFile: (path: string) => void
  onOpenFolder: () => void
  onNewFile: (dir?: string) => void
  onRename: (path: string, newName: string) => Promise<void>
  onDelete: (path: string) => Promise<void>
  onMove: (src: string, destDir: string) => Promise<void>
  onReveal: (path: string) => void
}

type MenuState = {
  x: number
  y: number
  node: FileNode
}

function dirname(target: string): string {
  const index = Math.max(target.lastIndexOf('/'), target.lastIndexOf('\\'))
  return index > 0 ? target.slice(0, index) : target
}

function folderName(root: string | null): string {
  if (!root) return '未打开文件夹'
  const parts = root.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? root
}

const ROOT_DROP = '__root__'

export default function Sidebar({
  root,
  tree,
  activeFile,
  onOpenFile,
  onOpenFolder,
  onNewFile,
  onRename,
  onDelete,
  onMove,
  onReveal
}: Props) {
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [renamingPath, setRenamingPath] = useState<string | null>(null)
  const [renamingValue, setRenamingValue] = useState('')
  const [deleting, setDeleting] = useState<FileNode | null>(null)
  const [dragOverPath, setDragOverPath] = useState<string | null>(null)

  // 顶层文件夹默认展开
  useEffect(() => {
    setExpandedDirs((prev) => {
      const next = new Set(prev)
      for (const node of tree) {
        if (node.type === 'dir') next.add(node.path)
      }
      return next
    })
  }, [tree])

  // 点空白处 / Esc 关闭右键菜单
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const totalFiles = useMemo(() => {
    const count = (nodes: FileNode[]): number =>
      nodes.reduce((sum, node) => sum + (node.type === 'file' ? 1 : count(node.children ?? [])), 0)
    return count(tree)
  }, [tree])

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const startRename = (node: FileNode) => {
    setRenamingPath(node.path)
    setRenamingValue(node.name)
  }

  const cancelRename = () => {
    setRenamingPath(null)
    setRenamingValue('')
  }

  const commitRename = () => {
    const path = renamingPath
    const value = renamingValue.trim()
    cancelRename()
    if (!path || !value) return
    void onRename(path, value)
  }

  const openMenu = (event: ReactMouseEvent, node: FileNode) => {
    event.preventDefault()
    event.stopPropagation()
    setMenu({ x: event.clientX, y: event.clientY, node })
  }

  const onDragStartFile = (event: ReactDragEvent, node: FileNode) => {
    event.dataTransfer.setData('text/plain', node.path)
    event.dataTransfer.effectAllowed = 'move'
  }

  const onDropToDir = (event: ReactDragEvent, node: FileNode) => {
    event.preventDefault()
    event.stopPropagation()
    setDragOverPath(null)
    const src = event.dataTransfer.getData('text/plain')
    if (!src || src === node.path) return
    if (dirname(src) === node.path) return
    void onMove(src, node.path)
  }

  const onDropToRoot = (event: ReactDragEvent) => {
    event.preventDefault()
    setDragOverPath(null)
    const src = event.dataTransfer.getData('text/plain')
    if (!src || !root) return
    if (dirname(src) === root) return
    void onMove(src, root)
  }

  const renderNode = (node: FileNode, depth: number): ReactNode => {
    if (node.type === 'dir') {
      const open = expandedDirs.has(node.path)
      return (
        <div key={node.path}>
          <div
            role="button"
            tabIndex={0}
            className={`tree-row dir${dragOverPath === node.path ? ' drop-target' : ''}`}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => toggleDir(node.path)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') toggleDir(node.path)
            }}
            onContextMenu={(event) => openMenu(event, node)}
            onDragOver={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setDragOverPath(node.path)
            }}
            onDragLeave={(event) => {
              event.stopPropagation()
              setDragOverPath((prev) => (prev === node.path ? null : prev))
            }}
            onDrop={(event) => onDropToDir(event, node)}
            title={node.path}
          >
            <span className="chevron">{open ? '▾' : '▸'}</span>
            <span className="tree-icon">📁</span>
            <span className="tree-label">{node.name}</span>
          </div>
          {open && node.children?.map((child) => renderNode(child, depth + 1))}
        </div>
      )
    }

    if (renamingPath === node.path) {
      return (
        <div className="tree-row file" style={{ paddingLeft: 8 + depth * 14 + 18 }} key={node.path}>
          <span className="tree-icon">📄</span>
          <input
            className="rename-input"
            value={renamingValue}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setRenamingValue(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commitRename()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                cancelRename()
              }
            }}
            onBlur={cancelRename}
          />
        </div>
      )
    }

    const active = activeFile === node.path
    return (
      <div
        key={node.path}
        role="button"
        tabIndex={0}
        draggable
        className={`tree-row file${active ? ' active' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 + 18 }}
        onClick={() => onOpenFile(node.path)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onOpenFile(node.path)
        }}
        onContextMenu={(event) => openMenu(event, node)}
        onDragStart={(event) => onDragStartFile(event, node)}
        onDragEnd={() => setDragOverPath(null)}
        title={node.path}
      >
        <span className="tree-icon">📄</span>
        <span className="tree-label">{node.name}</span>
      </div>
    )
  }

  const menuIsFile = menu?.node.type === 'file'

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="sidebar-title" title={root ?? ''}>
          {folderName(root)}
          {root && <span className="sidebar-count">{totalFiles}</span>}
        </div>
        <div className="sidebar-actions">
          <button type="button" className="icon-btn" onClick={onOpenFolder} title="打开文件夹 (Ctrl+O)">
            📂
          </button>
          <button type="button" className="icon-btn" onClick={() => onNewFile()} title="新建笔记 (Ctrl+N)">
            ＋
          </button>
        </div>
      </div>

      <div
        className={`tree${dragOverPath === ROOT_DROP ? ' drop-root' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOverPath(ROOT_DROP)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragOverPath(null)
        }}
        onDrop={onDropToRoot}
      >
        {tree.length === 0 ? (
          <div className="sidebar-empty">
            还没有笔记
            <br />
            点右上角 📂 选一个文件夹
          </div>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>

      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {menuIsFile && (
            <button
              type="button"
              onClick={() => {
                onOpenFile(menu.node.path)
                setMenu(null)
              }}
            >
              打开
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onNewFile(menuIsFile ? dirname(menu.node.path) : menu.node.path)
              setMenu(null)
            }}
          >
            在此新建笔记
          </button>
          {menuIsFile && (
            <button
              type="button"
              onClick={() => {
                startRename(menu.node)
                setMenu(null)
              }}
            >
              重命名
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onReveal(menu.node.path)
              setMenu(null)
            }}
          >
            在文件夹中显示
          </button>
          {menuIsFile && (
            <>
              <div className="menu-sep" />
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setDeleting(menu.node)
                  setMenu(null)
                }}
              >
                删除
              </button>
            </>
          )}
        </div>
      )}

      {deleting && (
        <div className="modal-mask" onMouseDown={() => setDeleting(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <h3>删除「{deleting.name}」？</h3>
            <p>删除后不可恢复；系统支持时会移到回收站。</p>
            <div className="modal-actions">
              <button type="button" className="ghost-btn" onClick={() => setDeleting(null)}>
                取消
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  const target = deleting
                  setDeleting(null)
                  void onDelete(target.path)
                }}
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
