import { isSuited, isTerminalOrHonor, KINDS } from './tiles'

/**
 * Shanten: how many tile swaps a hand is from ready (tenpai).
 *   -1 = complete, 0 = ready (one tile from winning), 1 = one swap from ready, …
 * Standard hands are four sets + a pair; Thirteen Orphans is the one special shape (closed hands only).
 * Hong Kong rules don't recognise Seven Pairs, so it isn't counted.
 */

type Partial = [melds: number, partials: number, pairs: number]

const groupMemo = new Map<string, Partial[]>()

function groupOptions(c: number[], sequences: boolean): Partial[] {
  const key = (sequences ? 's' : 'h') + c.join('')
  const hit = groupMemo.get(key)
  if (hit) return hit
  let i = 0
  while (i < c.length && c[i] === 0) i++
  if (i === c.length) {
    const done: Partial[] = [[0, 0, 0]]
    groupMemo.set(key, done)
    return done
  }
  const out: Partial[] = []
  // Each move removes tiles starting at the first non-empty rank and adds [melds, partials, pairs].
  const tryMove = (offsets: number[], add: Partial) => {
    const next = [...c]
    for (const o of offsets) {
      if (i + o >= next.length || next[i + o] === 0) return
      next[i + o]--
    }
    for (const [m, t, p] of groupOptions(next, sequences)) out.push([m + add[0], t + add[1], p + add[2]])
  }
  tryMove([0, 0, 0], [1, 0, 0])
  if (sequences) tryMove([0, 1, 2], [1, 0, 0])
  tryMove([0, 0], [0, 0, 1])
  if (sequences) tryMove([0, 1], [0, 1, 0])
  if (sequences) tryMove([0, 2], [0, 1, 0])
  tryMove([0], [0, 0, 0])
  const opts = prune(out)
  groupMemo.set(key, opts)
  return opts
}

function prune(opts: Partial[]): Partial[] {
  return opts.filter(
    (a, i) => !opts.some((b, j) => j !== i && b[0] >= a[0] && b[1] >= a[1] && b[2] >= a[2] && (b[0] > a[0] || b[1] > a[1] || b[2] > a[2] || j < i)),
  )
}

export function standardShanten(counts: readonly number[], openMelds: number): number {
  const need = 4 - openMelds
  let combos: Partial[] = [[0, 0, 0]]
  for (let g = 0; g < 4; g++) {
    const opts = g < 3 ? groupOptions(counts.slice(g * 9, g * 9 + 9), true) : groupOptions(counts.slice(27, 34), false)
    const next: Partial[] = []
    for (const a of combos) for (const b of opts) next.push([a[0] + b[0], a[1] + b[1], a[2] + b[2]])
    combos = prune(next)
  }
  let best = 8
  for (const [m, t, pairs] of combos) {
    const p = pairs > 0 ? 1 : 0
    const mm = Math.min(m, need)
    const tt = Math.min(t + pairs - p, need - mm)
    best = Math.min(best, 2 * need - 2 * mm - tt - p)
  }
  return best
}

export const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]

export function orphansShanten(counts: readonly number[]): number {
  let kinds = 0
  let pair = 0
  for (const k of ORPHANS) {
    if (counts[k] > 0) kinds++
    if (counts[k] > 1) pair = 1
  }
  return 13 - kinds - pair
}

export function shanten(counts: readonly number[], openMelds = 0): number {
  const s = standardShanten(counts, openMelds)
  return openMelds === 0 ? Math.min(s, orphansShanten(counts)) : s
}

export interface SetPart {
  type: 'chow' | 'pung'
  kind: number
}
export interface Decomposition {
  pair: number
  sets: SetPart[]
}

/** All ways to split a complete closed part (3n+2 tiles) into n sets + a pair. */
export function decompositions(counts: readonly number[]): Decomposition[] {
  const out: Decomposition[] = []
  const c = [...counts]
  const sets: SetPart[] = []
  const rec = (pair: number) => {
    let i = 0
    while (i < KINDS && c[i] === 0) i++
    if (i === KINDS) {
      out.push({ pair, sets: [...sets] })
      return
    }
    if (c[i] >= 3) {
      c[i] -= 3
      sets.push({ type: 'pung', kind: i })
      rec(pair)
      sets.pop()
      c[i] += 3
    }
    if (isSuited(i) && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--, c[i + 1]--, c[i + 2]--
      sets.push({ type: 'chow', kind: i })
      rec(pair)
      sets.pop()
      c[i]++, c[i + 1]++, c[i + 2]++
    }
  }
  for (let p = 0; p < KINDS; p++) {
    if (c[p] < 2) continue
    c[p] -= 2
    rec(p)
    c[p] += 2
  }
  return out
}

export function isThirteenOrphans(counts: readonly number[]): boolean {
  return orphansShanten(counts) === -1 && counts.reduce((a, b) => a + b, 0) === 14
}

export function isWinningShape(counts: readonly number[], openMelds: number): boolean {
  if (openMelds === 0 && isThirteenOrphans(counts)) return true
  return decompositions(counts).length > 0
}

/** Kinds that complete a ready hand (ignores scoring minimums; see coach/scoring for those). */
export function waitsOf(counts: readonly number[], openMelds: number): number[] {
  const out: number[] = []
  const c = [...counts]
  for (let k = 0; k < KINDS; k++) {
    if (c[k] >= 4) continue
    c[k]++
    if (isWinningShape(c, openMelds)) out.push(k)
    c[k]--
  }
  return out
}

export interface Accept {
  kind: number
  /** Copies you can't see anywhere (still possibly drawable). */
  left: number
}

/** Tiles that would lower the shanten of a 3n+1 hand ("ukeire"). */
export function acceptance(counts: readonly number[], openMelds: number, visible: readonly number[], base?: number): Accept[] {
  const s0 = base ?? shanten(counts, openMelds)
  const c = [...counts]
  const out: Accept[] = []
  for (let k = 0; k < KINDS; k++) {
    if (c[k] >= 4) continue
    c[k]++
    if (shanten(c, openMelds) < s0) out.push({ kind: k, left: Math.max(0, 4 - visible[k]) })
    c[k]--
  }
  return out
}

export interface DiscardOption {
  kind: number
  shanten: number
  accepts: Accept[]
  total: number
}

/**
 * Every distinct discard from a 3n+2 hand, with the shanten it leaves and the tiles it then accepts.
 * `visible` counts every tile the player can see (their own hand included).
 */
export function discardOptions(counts: readonly number[], openMelds: number, visible: readonly number[]): DiscardOption[] {
  const c = [...counts]
  const out: DiscardOption[] = []
  for (let k = 0; k < KINDS; k++) {
    if (!c[k]) continue
    c[k]--
    const s = shanten(c, openMelds)
    const accepts = acceptance(c, openMelds, visible, s)
    out.push({ kind: k, shanten: s, accepts, total: accepts.reduce((a, x) => a + x.left, 0) })
    c[k]++
  }
  return out.sort((a, b) => a.shanten - b.shanten || b.total - a.total || a.kind - b.kind)
}

/** Shape helpers used in explanations. */
export function isIsolated(counts: readonly number[], k: number): boolean {
  if (counts[k] !== 1) return false
  if (!isSuited(k)) return true
  const r = k % 9
  for (let d = -2; d <= 2; d++) {
    if (d === 0) continue
    const r2 = r + d
    if (r2 < 0 || r2 > 8) continue
    if (counts[k + d] > 0) return false
  }
  return true
}

export const terminalOrHonorCount = (counts: readonly number[]) => counts.reduce((a, n, k) => a + (isTerminalOrHonor(k) ? n : 0), 0)
