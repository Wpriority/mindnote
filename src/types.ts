export type FileNode = {
  name: string
  path: string
  type: 'dir' | 'file'
  children?: FileNode[]
}

export type RecentState = {
  root?: string
  lastFile?: string
}

export type EditorMode = 'ir' | 'wysiwyg' | 'sv'
export type Theme = 'light' | 'dark' | 'sepia'
export type MenuAction =
  | 'open-folder'
  | 'new-file'
  | 'save'
  | 'find'
  | 'replace'
  | 'export-html'
  | 'export-pdf'
  | 'focus'
  | 'typewriter'
  | 'search'

export type OpenDoc = {
  path: string
  content: string
  dirty: boolean
  savedAt: number | null
}

export type FindResult = {
  activeMatchOrdinal: number
  matches: number
  finalUpdate: boolean
}

export type HistoryVersion = {
  id: string
  timestamp: number
  size: number
  hash: string
  label: string
}

export type HistoryFileGroup = {
  key: string
  filePath: string
  fileName: string
  exists: boolean
  versions: HistoryVersion[]
}

export type SearchMatch = {
  filePath: string
  fileName: string
  line: number
  column: number
  snippet: string
}

export type SearchResult = {
  matches: SearchMatch[]
  filesScanned: number
  truncated: boolean
}

export type FindOptions = {
  forward?: boolean
  findNext?: boolean
  matchCase?: boolean
}

declare global {
  interface Window {
    api: {
      openFolder: () => Promise<{ root: string; tree: FileNode[] } | null>
      readDir: (dir: string) => Promise<FileNode[]>
      readFile: (file: string) => Promise<string>
      writeFile: (file: string, content: string) => Promise<boolean>
      createFile: (dir: string) => Promise<string>
      saveImage: (
        docPath: string,
        fileName: string,
        bytes: Uint8Array
      ) => Promise<{ relativePath: string; absolutePath: string }>
      rename: (oldPath: string, newName: string) => Promise<string>
      trash: (target: string) => Promise<boolean>
      move: (src: string, destDir: string) => Promise<string>
      reveal: (target: string) => Promise<boolean>
      historyList: (filePath: string) => Promise<HistoryVersion[]>
      historyListAll: () => Promise<HistoryFileGroup[]>
      historyClear: (filePath?: string) => Promise<boolean>
      historyPrune: (days: number, filePath?: string) => Promise<number>
      historyRead: (filePath: string, id: string) => Promise<string>
      historyRecord: (filePath: string, content: string, label?: string) => Promise<HistoryVersion>
      historyRestore: (filePath: string, id: string, currentContent?: string) => Promise<string>
      findInPage: (text: string, options?: FindOptions) => Promise<number | null>
      stopFind: (action?: 'clearSelection' | 'keepSelection' | 'activateSelection') => Promise<boolean>
      exportHtml: (bodyHtml: string, docPath: string) => Promise<string | null>
      exportPdf: (bodyHtml: string, docPath: string) => Promise<string | null>
      searchFiles: (query: string, options?: { caseSensitive?: boolean }) => Promise<SearchResult>
      onFindResult: (callback: (result: FindResult) => void) => () => void
      getRecent: () => Promise<RecentState>
      setRecent: (data: RecentState) => Promise<boolean>
      onMenuAction: (callback: (action: MenuAction) => void) => () => void
    }
  }
}
