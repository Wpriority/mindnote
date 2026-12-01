import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'release'

if (!existsSync(dir)) {
  console.error(`目录不存在：${dir}`)
  process.exit(1)
}

const files = readdirSync(dir)
  .filter((name) => /\.(exe|dmg|zip)$/i.test(name))
  .sort()

if (files.length === 0) {
  console.error(`没有在 ${dir} 里找到 exe / dmg / zip`)
  process.exit(1)
}

const lines = files.map((name) => {
  const hash = createHash('sha256').update(readFileSync(join(dir, name))).digest('hex')
  return `${hash}  ${name}`
})

const output = join(dir, 'SHA256SUMS.txt')
writeFileSync(output, `${lines.join('\n')}\n`, 'utf8')

console.log(lines.join('\n'))
console.log(`\n已写入 ${output}`)
