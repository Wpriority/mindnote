const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  readDir: (dir) => ipcRenderer.invoke('fs:readDir', dir),
  readFile: (file) => ipcRenderer.invoke('fs:readFile', file),
  writeFile: (file, content) => ipcRenderer.invoke('fs:writeFile', file, content),
  createFile: (dir) => ipcRenderer.invoke('fs:createFile', dir),
  saveImage: (docPath, fileName, bytes) => ipcRenderer.invoke('fs:saveImage', docPath, fileName, bytes),
  rename: (oldPath, newName) => ipcRenderer.invoke('fs:rename', oldPath, newName),
  trash: (target) => ipcRenderer.invoke('fs:trash', target),
  move: (src, destDir) => ipcRenderer.invoke('fs:move', src, destDir),
  reveal: (target) => ipcRenderer.invoke('fs:reveal', target),
  historyList: (filePath) => ipcRenderer.invoke('history:list', filePath),
  historyListAll: () => ipcRenderer.invoke('history:listAll'),
  historyClear: (filePath) => ipcRenderer.invoke('history:clear', filePath),
  historyPrune: (days, filePath) => ipcRenderer.invoke('history:prune', days, filePath),
  historyRead: (filePath, id) => ipcRenderer.invoke('history:read', filePath, id),
  historyRecord: (filePath, content, label) => ipcRenderer.invoke('history:record', filePath, content, label),
  historyRestore: (filePath, id, currentContent) =>
    ipcRenderer.invoke('history:restore', filePath, id, currentContent),
  findInPage: (text, options) => ipcRenderer.invoke('find:start', text, options),
  stopFind: (action) => ipcRenderer.invoke('find:stop', action),
  exportHtml: (bodyHtml, docPath) => ipcRenderer.invoke('export:html', bodyHtml, docPath),
  exportPdf: (bodyHtml, docPath) => ipcRenderer.invoke('export:pdf', bodyHtml, docPath),
  searchFiles: (query, options) => ipcRenderer.invoke('search:files', query, options),
  onFindResult: (callback) => {
    const handler = (_event, result) => callback(result)
    ipcRenderer.on('find:result', handler)
    return () => ipcRenderer.removeListener('find:result', handler)
  },
  getRecent: () => ipcRenderer.invoke('app:getRecent'),
  setRecent: (data) => ipcRenderer.invoke('app:setRecent', data),
  onMenuAction: (callback) => {
    const handler = (_event, action) => callback(action)
    ipcRenderer.on('menu:action', handler)
    return () => ipcRenderer.removeListener('menu:action', handler)
  }
})
