type Props = {
  filePath: string | null
  content: string
  dirty: boolean
  saving: boolean
  savedAt: number | null
}

function fileName(filePath: string | null): string {
  if (!filePath) return '未打开文件'
  const parts = filePath.split(/[\\/]/)
  return parts[parts.length - 1] ?? filePath
}

export default function StatusBar({ filePath, content, dirty, saving, savedAt }: Props) {
  const chars = content.replace(/\s/g, '').length
  const lines = content.length === 0 ? 0 : content.split('\n').length

  return (
    <footer className="statusbar">
      <span className="status-file" title={filePath ?? ''}>
        {fileName(filePath)}
      </span>
      <span>字数 {chars}</span>
      <span>行数 {lines}</span>
      <span className="status-spacer" />
      <span className={dirty ? 'status-dirty' : 'status-saved'}>
        {saving
          ? '保存中…'
          : dirty
            ? '● 未保存'
            : savedAt
              ? `已保存 ${new Date(savedAt).toLocaleTimeString('zh-CN', { hour12: false })}`
              : '—'}
      </span>
    </footer>
  )
}
