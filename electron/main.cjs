const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const crypto = require('node:crypto')

const DEV_URL = process.env.VITE_DEV_SERVER_URL
let mainWindow = null

if (process.env.MINDNOTE_USERDATA) {
  app.setPath('userData', process.env.MINDNOTE_USERDATA)
}
if (process.env.MINDNOTE_SMOKE === '1') {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
  app.commandLine.appendSwitch('no-sandbox')
}

const recentPath = () => path.join(app.getPath('userData'), 'recent.json')

async function readRecent() {
  try {
    return JSON.parse(await fs.readFile(recentPath(), 'utf8'))
  } catch {
    return {}
  }
}

async function writeRecent(data) {
  try {
    await fs.mkdir(path.dirname(recentPath()), { recursive: true })
    await fs.writeFile(recentPath(), JSON.stringify(data, null, 2), 'utf8')
  } catch {
    // 忽略：最近记录失败不影响主流程
  }
}

/** 防止越权读写：目标必须在打开的根目录内 */
function isInside(root, target) {
  if (!root || !target) return false
  const r = path.resolve(root)
  const t = path.resolve(target)
  return t === r || t.startsWith(r + path.sep)
}

async function requireInside(target) {
  const recent = await readRecent()
  if (!isInside(recent.root, target)) throw new Error('路径不在已打开的工作区内')
  return recent.root
}

async function requireRoot() {
  const recent = await readRecent()
  if (!recent.root) throw new Error('还没有打开工作区')
  return recent.root
}

/** 目标不存在才继续；存在则抛错 */
async function assertNotExists(target) {
  try {
    await fs.access(target)
  } catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  throw new Error('同名文件已存在')
}

async function exists(target) {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

/* ---------------- 版本历史 ---------------- */

const HISTORY_KEEP = 50
const HISTORY_MIN_INTERVAL = 10_000

function sha1(text) {
  return crypto.createHash('sha1').update(text, 'utf8').digest('hex')
}

function historyKey(filePath) {
  return sha1(path.resolve(filePath)).slice(0, 16)
}

function historyDir(root, filePath) {
  return path.join(root, '.mindnote', 'history', historyKey(filePath))
}

async function readHistoryIndex(dir) {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, 'index.json'), 'utf8'))
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

async function readHistoryMeta(dir) {
  try {
    return JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf8'))
  } catch {
    return null
  }
}

async function writeHistoryMeta(dir, filePath) {
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(
    path.join(dir, 'meta.json'),
    JSON.stringify(
      { filePath: path.resolve(filePath), fileName: path.basename(filePath), updatedAt: Date.now() },
      null,
      2
    ),
    'utf8'
  )
}

async function writeHistoryIndex(dir, entries) {
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'index.json'), JSON.stringify(entries, null, 2), 'utf8')
}

async function recordHistory(root, filePath, content, label = 'auto', force = false) {
  const dir = historyDir(root, filePath)
  const entries = await readHistoryIndex(dir)
  const hash = sha1(content)
  const latest = entries[0]

  // 内容没变不重复记
  if (latest && latest.hash === hash) return latest
  // 自动快照做节流，手动快照强制记录
  if (!force && latest && Date.now() - latest.timestamp < HISTORY_MIN_INTERVAL) return latest

  const timestamp = Date.now()
  const id = `${timestamp}-${hash.slice(0, 8)}`
  await fs.mkdir(dir, { recursive: true })
  await writeHistoryMeta(dir, filePath)
  await fs.writeFile(path.join(dir, `${id}.md`), content, 'utf8')

  const entry = { id, timestamp, size: Buffer.byteLength(content, 'utf8'), hash, label }
  const next = [entry, ...entries].slice(0, HISTORY_KEEP)
  await writeHistoryIndex(dir, next)

  const keep = new Set(next.map((item) => `${item.id}.md`))
  for (const name of await fs.readdir(dir)) {
    if (name.endsWith('.md') && !keep.has(name)) {
      await fs.rm(path.join(dir, name), { force: true })
    }
  }
  return entry
}

async function migrateHistory(root, oldPath, newPath) {
  const oldDir = historyDir(root, oldPath)
  const newDir = historyDir(root, newPath)
  if (oldDir === newDir) return
  if (!(await exists(oldDir)) || (await exists(newDir))) return
  await fs.mkdir(path.dirname(newDir), { recursive: true })
  await fs.rename(oldDir, newDir)
  await writeHistoryMeta(newDir, newPath)
}

async function readTree(dir, depth = 0) {  if (depth > 8) return []
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const nodes = []
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: full,
        type: 'dir',
        children: await readTree(full, depth + 1)
      })
    } else if (/\.(md|markdown|mdx|txt)$/i.test(entry.name)) {
      nodes.push({ name: entry.name, path: full, type: 'file' })
    }
  }
  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
    return a.name.localeCompare(b.name, 'zh-CN')
  })
  return nodes
}

async function collectMarkdownFiles(dir, output, depth = 0) {
  if (depth > 8 || output.length >= 2000) return
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'assets') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await collectMarkdownFiles(full, output, depth + 1)
      if (output.length >= 2000) return
    } else if (/\.(md|markdown|mdx|txt)$/i.test(entry.name)) {
      output.push(full)
    }
  }
}

async function uniquePath(dir, base = '未命名') {
  for (let i = 0; i < 1000; i++) {
    const name = i === 0 ? `${base}.md` : `${base}-${i}.md`
    const full = path.join(dir, name)
    try {
      await fs.access(full)
    } catch {
      return full
    }
  }
  return path.join(dir, `${base}-${Date.now()}.md`)
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        {
          label: '打开文件夹…',
          accelerator: 'CmdOrCtrl+O',
          click: () => mainWindow?.webContents.send('menu:action', 'open-folder')
        },
        {
          label: '新建笔记',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow?.webContents.send('menu:action', 'new-file')
        },
        { type: 'separator' },
        {
          label: '保存',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindow?.webContents.send('menu:action', 'save')
        },
        { type: 'separator' },
        {
          label: '导出 HTML…',
          click: () => mainWindow?.webContents.send('menu:action', 'export-html')
        },
        {
          label: '导出 PDF…',
          click: () => mainWindow?.webContents.send('menu:action', 'export-pdf')
        },
        { type: 'separator' },
        { role: 'quit', label: '退出' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        {
          label: '查找',
          accelerator: 'CmdOrCtrl+F',
          click: () => mainWindow?.webContents.send('menu:action', 'find')
        },
        {
          label: '替换',
          accelerator: 'CmdOrCtrl+H',
          click: () => mainWindow?.webContents.send('menu:action', 'replace')
        },
        {
          label: '全库搜索',
          accelerator: 'CmdOrCtrl+Shift+G',
          click: () => mainWindow?.webContents.send('menu:action', 'search')
        }
      ]
    },
    {
      label: '视图',
      submenu: [
        {
          label: '专注模式',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => mainWindow?.webContents.send('menu:action', 'focus')
        },
        {
          label: '打字机模式',
          accelerator: 'CmdOrCtrl+Shift+T',
          click: () => mainWindow?.webContents.send('menu:action', 'typewriter')
        },
        { type: 'separator' },
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function dirFileUrl(dir) {
  const normalized = dir.replace(/\\/g, '/')
  const withSlash = normalized.endsWith('/') ? normalized : normalized + '/'
  const prefix = withSlash.startsWith('/') ? 'file://' : 'file:///'
  return prefix + encodeURI(withSlash).replace(/#/g, '%23').replace(/\?/g, '%3F')
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  })
}

function buildExportHtml(bodyHtml, docPath) {
  const title = path.basename(docPath).replace(/\.(md|markdown|mdx|txt)$/i, '')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${dirFileUrl(path.dirname(docPath))}">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light; }
  body {
    margin: 0;
    padding: 40px 24px;
    background: #fff;
    color: #24292f;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 16px;
    line-height: 1.75;
  }
  .markdown-body { max-width: 860px; margin: 0 auto; }
  h1, h2, h3, h4 { line-height: 1.3; margin: 1.6em 0 0.6em; }
  h1 { font-size: 2em; border-bottom: 1px solid #eaecef; padding-bottom: .3em; }
  h2 { font-size: 1.5em; border-bottom: 1px solid #eaecef; padding-bottom: .3em; }
  a { color: #0969da; }
  img { max-width: 100%; height: auto; }
  code { background: #f6f8fa; padding: .2em .4em; border-radius: 4px; font-size: .9em; }
  pre { background: #f6f8fa; padding: 16px; border-radius: 8px; overflow: auto; }
  pre code { background: none; padding: 0; }
  blockquote { margin: 0; padding: 0 1em; color: #57606a; border-left: 4px solid #d0d7de; }
  table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  th, td { border: 1px solid #d0d7de; padding: 6px 12px; }
  th { background: #f6f8fa; }
  hr { border: 0; border-top: 1px solid #d0d7de; margin: 2em 0; }
  @media print {
    body { padding: 0; }
    .markdown-body { max-width: none; }
    @page { size: A4; margin: 18mm; }
  }
</style>
</head>
<body>
<article class="markdown-body">${bodyHtml}</article>
</body>
</html>`
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'MindNote',
    backgroundColor: '#faf9f7',
    show: process.env.MINDNOTE_SMOKE === '1',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  })

  if (process.env.MINDNOTE_SMOKE !== '1') {
    mainWindow.once('ready-to-show', () => mainWindow?.show())
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('found-in-page', (_event, result) => {
    mainWindow?.webContents.send('find:result', {
      activeMatchOrdinal: result.activeMatchOrdinal,
      matches: result.matches,
      finalUpdate: result.finalUpdate
    })
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return
    event.preventDefault()
  })

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  if (process.env.MINDNOTE_SMOKE === '1' && process.env.MINDNOTE_SMOKE_OUT) {
    mainWindow.webContents.once('did-finish-load', async () => {
      await new Promise((resolve) => setTimeout(resolve, 4000))
      try {
        if (process.env.MINDNOTE_SMOKE_MENU) {
          mainWindow.webContents.send('menu:action', process.env.MINDNOTE_SMOKE_MENU)
          const wait = process.env.MINDNOTE_SMOKE_MENU.startsWith('export') ? 3500 : 700
          await new Promise((resolve) => setTimeout(resolve, wait))
        }
        if (process.env.MINDNOTE_SMOKE_EVAL) {
          const evalResult = await mainWindow.webContents.executeJavaScript(process.env.MINDNOTE_SMOKE_EVAL)
          if (evalResult !== undefined) console.log('SMOKE_EVAL', JSON.stringify(evalResult))
          await new Promise((resolve) => setTimeout(resolve, 1200))
        }
        const image = await mainWindow.webContents.capturePage()
        await fs.writeFile(process.env.MINDNOTE_SMOKE_OUT, image.toPNG())
        console.log('SMOKE_OK')
      } catch (error) {
        console.error('SMOKE_FAIL', error)
      }
      app.quit()
    })
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择笔记文件夹',
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || !result.filePaths[0]) return null
  const root = result.filePaths[0]
  const tree = await readTree(root)
  await writeRecent({ root })
  return { root, tree }
})

ipcMain.handle('fs:readDir', async (_event, dir) => {
  const recent = await readRecent()
  if (!isInside(recent.root, dir)) throw new Error('目录不在已打开的工作区内')
  return readTree(dir)
})

ipcMain.handle('fs:readFile', async (_event, file) => {
  const recent = await readRecent()
  if (!isInside(recent.root, file)) throw new Error('文件不在已打开的工作区内')
  return fs.readFile(file, 'utf8')
})

ipcMain.handle('fs:writeFile', async (_event, file, content) => {
  const recent = await readRecent()
  if (!isInside(recent.root, file)) throw new Error('文件不在已打开的工作区内')

  // 先写临时文件再替换，降低写一半崩溃导致内容损坏的概率
  const temp = `${file}.tmp-${process.pid}-${Date.now()}`
  await fs.writeFile(temp, content, 'utf8')
  try {
    await fs.rename(temp, file)
  } catch {
    await fs.rm(file, { force: true })
    await fs.rename(temp, file)
  }

  await recordHistory(recent.root, file, content, 'auto')
  return true
})

ipcMain.handle('fs:createFile', async (_event, dir) => {
  const recent = await readRecent()
  if (!isInside(recent.root, dir)) throw new Error('目录不在已打开的工作区内')
  const file = await uniquePath(dir)
  await fs.writeFile(file, '# 未命名\n\n', 'utf8')
  return file
})

ipcMain.handle('fs:saveImage', async (_event, docPath, fileName, bytes) => {
  await requireInside(docPath)
  const assetsDir = path.join(path.dirname(docPath), 'assets')
  await fs.mkdir(assetsDir, { recursive: true })

  const allowed = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp']
  const rawExt = path.extname(String(fileName ?? '')).toLowerCase()
  const ext = allowed.includes(rawExt) ? rawExt : '.png'
  const base =
    (path.parse(String(fileName ?? 'image')).name || 'image')
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .slice(0, 40) || 'image'

  let name = `${base}-${Date.now()}${ext}`
  let full = path.join(assetsDir, name)
  for (let index = 1; index < 100 && (await exists(full)); index++) {
    name = `${base}-${Date.now()}-${index}${ext}`
    full = path.join(assetsDir, name)
  }

  let buffer
  if (Buffer.isBuffer(bytes)) buffer = bytes
  else if (bytes instanceof ArrayBuffer) buffer = Buffer.from(bytes)
  else buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (buffer.length > 20 * 1024 * 1024) throw new Error('图片不能超过 20MB')
  await fs.writeFile(full, buffer)
  return { relativePath: `assets/${name}`, absolutePath: full }
})

ipcMain.handle('fs:rename', async (_event, oldPath, newName) => {
  const root = await requireInside(oldPath)
  let name = String(newName ?? '').trim()
  if (!name) throw new Error('名称不能为空')
  if (/[\\/:*?"<>|]/.test(name) || name === '.' || name === '..') {
    throw new Error('名称包含非法字符')
  }
  // 用户只改主文件名时，保留原扩展名，避免文件从树里消失
  const oldExt = path.extname(oldPath)
  if (oldExt && !path.extname(name)) name += oldExt

  const dir = path.dirname(oldPath)
  const next = path.join(dir, name)
  if (path.resolve(next) === path.resolve(oldPath)) return oldPath
  await assertNotExists(next)
  await fs.rename(oldPath, next)
  await migrateHistory(root, oldPath, next)
  return next
})

ipcMain.handle('fs:trash', async (_event, target) => {
  await requireInside(target)
  try {
    await shell.trashItem(target)
  } catch {
    // 某些容器/受限环境没有回收站，退化为直接删除
    await fs.rm(target, { recursive: true, force: true })
  }
  return true
})

ipcMain.handle('fs:move', async (_event, src, destDir) => {
  const root = await requireInside(src)
  if (!isInside(root, destDir)) throw new Error('目标目录不在工作区内')
  const destStat = await fs.stat(destDir)
  if (!destStat.isDirectory()) throw new Error('目标不是文件夹')

  const srcStat = await fs.stat(src)
  if (srcStat.isDirectory() && isInside(src, destDir)) {
    throw new Error('不能把文件夹移动到它自己内部')
  }

  const next = path.join(destDir, path.basename(src))
  if (path.resolve(next) === path.resolve(src)) return src
  await assertNotExists(next)
  await fs.rename(src, next)
  await migrateHistory(root, src, next)
  return next
})

ipcMain.handle('fs:reveal', async (_event, target) => {
  await requireInside(target)
  shell.showItemInFolder(target)
  return true
})

ipcMain.handle('history:list', async (_event, filePath) => {
  const root = await requireInside(filePath)
  return readHistoryIndex(historyDir(root, filePath))
})

ipcMain.handle('history:listAll', async () => {
  const root = await requireRoot()
  const historyRoot = path.join(root, '.mindnote', 'history')
  if (!(await exists(historyRoot))) return []

  const groups = []
  for (const name of await fs.readdir(historyRoot)) {
    const dir = path.join(historyRoot, name)
    const stat = await fs.stat(dir).catch(() => null)
    if (!stat?.isDirectory()) continue
    const meta = await readHistoryMeta(dir)
    const versions = await readHistoryIndex(dir)
    const filePath = meta?.filePath ?? ''
    groups.push({
      key: name,
      filePath,
      fileName: meta?.fileName ?? name,
      exists: filePath ? await exists(filePath) : false,
      versions
    })
  }
  groups.sort((a, b) => (b.versions[0]?.timestamp ?? 0) - (a.versions[0]?.timestamp ?? 0))
  return groups
})

ipcMain.handle('history:clear', async (_event, filePath) => {
  const root = await requireRoot()
  if (filePath) {
    await requireInside(filePath)
    await fs.rm(historyDir(root, filePath), { recursive: true, force: true })
  } else {
    await fs.rm(path.join(root, '.mindnote', 'history'), { recursive: true, force: true })
  }
  return true
})

ipcMain.handle('history:prune', async (_event, days, filePath) => {
  const root = await requireRoot()
  const cutoff = Date.now() - Math.max(0, Number(days) || 0) * 24 * 60 * 60 * 1000
  const historyRoot = path.join(root, '.mindnote', 'history')

  let dirs = []
  if (filePath) {
    await requireInside(filePath)
    dirs = [historyDir(root, filePath)]
  } else if (await exists(historyRoot)) {
    for (const name of await fs.readdir(historyRoot)) {
      const dir = path.join(historyRoot, name)
      const stat = await fs.stat(dir).catch(() => null)
      if (stat?.isDirectory()) dirs.push(dir)
    }
  }

  let removed = 0
  for (const dir of dirs) {
    const entries = await readHistoryIndex(dir)
    const keep = entries.filter((entry) => entry.timestamp >= cutoff)
    removed += entries.length - keep.length

    if (keep.length === 0) {
      await fs.rm(dir, { recursive: true, force: true })
      continue
    }

    await writeHistoryIndex(dir, keep)
    const keepNames = new Set(keep.map((entry) => `${entry.id}.md`))
    for (const name of await fs.readdir(dir)) {
      if (name.endsWith('.md') && !keepNames.has(name)) {
        await fs.rm(path.join(dir, name), { force: true })
      }
    }
  }
  return removed
})

ipcMain.handle('history:read', async (_event, filePath, id) => {
  const root = await requireInside(filePath)
  if (!/^\d+-[a-f0-9]{8}$/.test(String(id))) throw new Error('版本 ID 不合法')
  return fs.readFile(path.join(historyDir(root, filePath), `${id}.md`), 'utf8')
})

ipcMain.handle('history:record', async (_event, filePath, content, label) => {
  const root = await requireInside(filePath)
  return recordHistory(root, filePath, String(content ?? ''), String(label ?? 'manual'), true)
})

ipcMain.handle('history:restore', async (_event, filePath, id, currentContent) => {
  const root = await requireInside(filePath)
  if (!/^\d+-[a-f0-9]{8}$/.test(String(id))) throw new Error('版本 ID 不合法')

  const content = await fs.readFile(path.join(historyDir(root, filePath), `${id}.md`), 'utf8')
  let current = ''
  try {
    current = await fs.readFile(filePath, 'utf8')
  } catch {
    current = ''
  }

  // 恢复前先留一份“恢复前”快照（优先用编辑器里的未保存内容）
  const before = typeof currentContent === 'string' ? currentContent : current
  await recordHistory(root, filePath, before, 'before-restore', true)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, 'utf8')
  await recordHistory(root, filePath, content, 'restore', true)
  return content
})

ipcMain.handle('find:start', async (_event, text, options = {}) => {
  if (!mainWindow || !text) return null
  return mainWindow.webContents.findInPage(text, {
    forward: options.forward !== false,
    findNext: Boolean(options.findNext),
    matchCase: Boolean(options.matchCase)
  })
})

ipcMain.handle('find:stop', async (_event, action = 'clearSelection') => {
  mainWindow?.webContents.stopFindInPage(action)
  return true
})

ipcMain.handle('search:files', async (_event, query, options = {}) => {
  const root = await requireRoot()
  const keyword = String(query ?? '').trim()
  if (!keyword) return { matches: [], filesScanned: 0, truncated: false }

  const caseSensitive = Boolean(options.caseSensitive)
  const needle = caseSensitive ? keyword : keyword.toLowerCase()
  const files = []
  await collectMarkdownFiles(root, files)

  const matches = []
  let truncated = false
  let scanned = 0

  for (const file of files) {
    if (matches.length >= 300) {
      truncated = true
      break
    }
    const stat = await fs.stat(file).catch(() => null)
    if (!stat || stat.size > 2 * 1024 * 1024) continue
    scanned += 1

    const text = await fs.readFile(file, 'utf8').catch(() => '')
    if (!text) continue
    const lines = text.split('\n')
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]
      const haystack = caseSensitive ? line : line.toLowerCase()
      const column = haystack.indexOf(needle)
      if (column >= 0) {
        matches.push({
          filePath: file,
          fileName: path.basename(file),
          line: index + 1,
          column: column + 1,
          snippet: line.trim().slice(0, 200)
        })
        if (matches.length >= 300) {
          truncated = true
          break
        }
      }
    }
  }

  matches.sort(
    (a, b) => a.fileName.localeCompare(b.fileName, 'zh-CN') || a.line - b.line
  )
  return { matches, filesScanned: scanned, truncated }
})

ipcMain.handle('export:html', async (_event, bodyHtml, docPath) => {
  await requireInside(docPath)
  let targetPath = process.env.MINDNOTE_EXPORT_HTML_PATH
  if (!targetPath) {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出 HTML',
      defaultPath: docPath.replace(/\.(md|markdown|mdx|txt)$/i, '.html'),
      filters: [{ name: 'HTML', extensions: ['html'] }]
    })
    if (result.canceled || !result.filePath) return null
    targetPath = result.filePath
  }
  await fs.writeFile(targetPath, buildExportHtml(bodyHtml, docPath), 'utf8')
  return targetPath
})

ipcMain.handle('export:pdf', async (_event, bodyHtml, docPath) => {
  await requireInside(docPath)
  let targetPath = process.env.MINDNOTE_EXPORT_PDF_PATH
  if (!targetPath) {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出 PDF',
      defaultPath: docPath.replace(/\.(md|markdown|mdx|txt)$/i, '.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (result.canceled || !result.filePath) return null
    targetPath = result.filePath
  }

  const tempFile = path.join(path.dirname(docPath), `.mindnote-export-${Date.now()}.html`)
  await fs.writeFile(tempFile, buildExportHtml(bodyHtml, docPath), 'utf8')

  const printWindow = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1400,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      javascript: false
    }
  })

  try {
    await printWindow.loadFile(tempFile)
    // 等本地图片解码完成；无 JS 环境下用固定等待
    await new Promise((resolve) => setTimeout(resolve, 700))
    const pdf = await printWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 }
    })
    await fs.writeFile(targetPath, pdf)
    return targetPath
  } finally {
    if (!printWindow.isDestroyed()) printWindow.destroy()
    await fs.rm(tempFile, { force: true })
  }
})

ipcMain.handle('app:getRecent', async () => {
  const recent = await readRecent()
  if (!recent.root) return {}
  try {
    await fs.access(recent.root)
  } catch {
    return {}
  }
  return recent
})

ipcMain.handle('app:setRecent', async (_event, data) => {
  await writeRecent(data)
  return true
})

app.whenReady().then(async () => {
  if (process.env.MINDNOTE_SAMPLE) {
    await writeRecent({
      root: process.env.MINDNOTE_SAMPLE,
      lastFile: path.join(process.env.MINDNOTE_SAMPLE, '欢迎.md')
    })
  }
  buildMenu()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
