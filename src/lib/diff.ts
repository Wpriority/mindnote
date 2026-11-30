export type DiffLine = {
  type: 'same' | 'add' | 'del'
  text: string
}

/** 行级 LCS diff；超大文档退化为整段删除+新增，避免 DP 爆内存 */
export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n')
  const b = newText.split('\n')

  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1

  let endA = a.length - 1
  let endB = b.length - 1
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1
    endB -= 1
  }

  const midA = a.slice(start, endA + 1)
  const midB = b.slice(start, endB + 1)
  const result: DiffLine[] = []

  for (let i = 0; i < start; i += 1) {
    result.push({ type: 'same', text: a[i] })
  }

  if (midA.length * midB.length > 1_500_000) {
    for (const line of midA) result.push({ type: 'del', text: line })
    for (const line of midB) result.push({ type: 'add', text: line })
  } else {
    const dp: Uint16Array[] = Array.from(
      { length: midA.length + 1 },
      () => new Uint16Array(midB.length + 1)
    )

    for (let i = midA.length - 1; i >= 0; i -= 1) {
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        dp[i][j] =
          midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }

    let i = 0
    let j = 0
    while (i < midA.length && j < midB.length) {
      if (midA[i] === midB[j]) {
        result.push({ type: 'same', text: midA[i] })
        i += 1
        j += 1
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.push({ type: 'del', text: midA[i] })
        i += 1
      } else {
        result.push({ type: 'add', text: midB[j] })
        j += 1
      }
    }
    while (i < midA.length) {
      result.push({ type: 'del', text: midA[i] })
      i += 1
    }
    while (j < midB.length) {
      result.push({ type: 'add', text: midB[j] })
      j += 1
    }
  }

  for (let i = endA + 1; i < a.length; i += 1) {
    result.push({ type: 'same', text: a[i] })
  }
  return result
}

export function diffStats(lines: DiffLine[]): { additions: number; deletions: number } {
  let additions = 0
  let deletions = 0
  for (const line of lines) {
    if (line.type === 'add') additions += 1
    if (line.type === 'del') deletions += 1
  }
  return { additions, deletions }
}
