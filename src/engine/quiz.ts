import { discardOptions, shanten, waitsOf } from './hand'
import { type Meld, type Score, scoreWin, type WinHow } from './scoring'
import { ALL_KINDS, isBonus, isDragon, isHonor, isSuited, isWind, sortKinds, suitOf, tileName, toCounts } from './tiles'

export type DrillId = 'names' | 'discard' | 'waits' | 'faan' | 'shanten'

export const DRILLS: { id: DrillId; title: string; blurb: string; level: string }[] = [
  { id: 'names', title: 'Know your tiles', blurb: 'Name the tile. The first thing to get fast at.', level: 'Beginner' },
  { id: 'shanten', title: 'How close is it?', blurb: 'Count how many tiles a hand is from ready.', level: 'Beginner' },
  { id: 'discard', title: 'Best discard', blurb: 'Pick the discard that keeps the most winning chances open.', level: 'Core skill' },
  { id: 'waits', title: 'Find the waits', blurb: 'Spot every tile that completes a ready hand.', level: 'Core skill' },
  { id: 'faan', title: 'Count the faan', blurb: 'Score a finished hand like the table would.', level: 'Scoring' },
]

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

type Style = 'mixed' | 'two-suit' | 'one-suit' | 'pure' | 'pungs' | 'dragons' | 'winds'

interface Built {
  sets: { type: 'chow' | 'pung'; kind: number }[]
  pair: number
}

/** A random complete hand (four sets + pair) in a given style. */
export function randomComplete(style: Style = 'mixed'): Built {
  for (let attempt = 0; attempt < 500; attempt++) {
    const suitA = Math.floor(Math.random() * 3)
    const suitB = (suitA + 1 + Math.floor(Math.random() * 2)) % 3
    const suitPool = style === 'one-suit' || style === 'pure' ? [suitA] : style === 'two-suit' ? [suitA, suitB] : [0, 1, 2]
    const honorP = style === 'pure' ? 0 : style === 'one-suit' ? 0.3 : style === 'dragons' || style === 'winds' ? 0.5 : 0.18
    const pungP = style === 'pungs' ? 1 : 0.3
    const counts = new Array(34).fill(0)
    const sets: Built['sets'] = []
    const honorTile = () => (style === 'dragons' ? 31 + Math.floor(Math.random() * 3) : style === 'winds' ? 27 + Math.floor(Math.random() * 4) : 27 + Math.floor(Math.random() * 7))
    let ok = true
    for (let i = 0; i < 4 && ok; i++) {
      if (Math.random() < honorP) {
        const k = honorTile()
        if (counts[k] + 3 > 4) {
          ok = false
          break
        }
        counts[k] += 3
        sets.push({ type: 'pung', kind: k })
        continue
      }
      const suit = pick(suitPool)
      if (Math.random() < pungP) {
        const k = suit * 9 + Math.floor(Math.random() * 9)
        if (counts[k] + 3 > 4) {
          ok = false
          break
        }
        counts[k] += 3
        sets.push({ type: 'pung', kind: k })
      } else {
        const k = suit * 9 + Math.floor(Math.random() * 7)
        if (counts[k] >= 4 || counts[k + 1] >= 4 || counts[k + 2] >= 4) {
          ok = false
          break
        }
        counts[k]++, counts[k + 1]++, counts[k + 2]++
        sets.push({ type: 'chow', kind: k })
      }
    }
    if (!ok) continue
    const pair = Math.random() < honorP ? honorTile() : pick(suitPool) * 9 + Math.floor(Math.random() * 9)
    if (counts[pair] + 2 > 4) continue
    return { sets, pair }
  }
  return { sets: [{ type: 'chow', kind: 0 }, { type: 'chow', kind: 3 }, { type: 'chow', kind: 9 }, { type: 'pung', kind: 27 }], pair: 31 }
}

const builtTiles = (b: Built) => [...b.sets.flatMap((s) => (s.type === 'chow' ? [s.kind, s.kind + 1, s.kind + 2] : [s.kind, s.kind, s.kind])), b.pair, b.pair]

const randomPlayable = (suits?: number[]) => (suits ? pick(suits) * 9 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 34))

function swapRandom(tiles: number[], n: number, suits?: number[]): number[] {
  const out = [...tiles]
  for (let i = 0; i < n; i++) {
    for (let tries = 0; tries < 50; tries++) {
      const idx = Math.floor(Math.random() * out.length)
      const k = randomPlayable(suits)
      const c = toCounts(out)
      if (c[k] >= 4 || out[idx] === k) continue
      out[idx] = k
      break
    }
  }
  return out
}

// ---------- tile names ----------
export interface NamesQ {
  kind: number
  options: number[]
}
export function namesQuestion(): NamesQ {
  const kind = Math.floor(Math.random() * 42)
  const similar = ALL_KINDS.concat([34, 35, 36, 37, 38, 39, 40, 41]).filter((k) => {
    if (k === kind) return false
    if (isSuited(kind)) return isSuited(k) && (suitOf(k) === suitOf(kind) || k % 9 === kind % 9)
    if (isBonus(kind)) return isBonus(k)
    return isHonor(k)
  })
  const opts = new Set<number>([kind])
  while (opts.size < 4) opts.add(pick(similar))
  return { kind, options: [...opts].sort(() => Math.random() - 0.5) }
}

// ---------- shanten ----------
export interface ShantenQ {
  hand: number[]
  answer: number
}
export function shantenQuestion(): ShantenQ {
  for (;;) {
    const b = randomComplete(pick(['mixed', 'two-suit', 'mixed'] as Style[]))
    const tiles = builtTiles(b)
    tiles.splice(Math.floor(Math.random() * tiles.length), 1)
    const hand = sortKinds(swapRandom(tiles, Math.floor(Math.random() * 5)))
    const answer = shanten(toCounts(hand))
    if (answer >= 0 && answer <= 4) return { hand, answer }
  }
}

// ---------- best discard ----------
export interface DiscardQ {
  hand: number[]
  hard: boolean
}
export function discardQuestion(hard: boolean): DiscardQ {
  for (;;) {
    const b = randomComplete(hard ? 'pure' : pick(['mixed', 'two-suit'] as Style[]))
    const suits = hard ? [suitOf(b.sets.find((s) => s.kind < 27)?.kind ?? b.pair)] : undefined
    const hand = sortKinds(swapRandom(builtTiles(b), hard ? 2 : 2 + Math.floor(Math.random() * 3), suits))
    const opts = discardOptions(toCounts(hand), 0, toCounts(hand))
    const best = opts[0]
    // Skip trivial puzzles where several discards tie for the best.
    const ties = opts.filter((o) => o.shanten === best.shanten && o.total === best.total).length
    if (best.shanten >= 0 && best.shanten <= 2 && ties <= 2 && opts.length >= 4) return { hand, hard }
  }
}

// ---------- waits ----------
export interface WaitsQ {
  hand: number[]
  waits: number[]
  hard: boolean
}
export function waitsQuestion(hard: boolean): WaitsQ {
  for (let i = 0; ; i++) {
    const tiles = builtTiles(randomComplete(hard ? 'pure' : pick(['mixed', 'two-suit', 'one-suit'] as Style[])))
    tiles.splice(Math.floor(Math.random() * tiles.length), 1)
    const hand = sortKinds(tiles)
    const waits = waitsOf(toCounts(hand), 0)
    if (waits.length >= (hard ? 2 : 1) || i > 40) return { hand, waits, hard }
  }
}

// ---------- faan ----------
export interface FaanQ {
  closed: number[]
  melds: Meld[]
  winTile: number
  how: WinHow
  seatWind: number
  prevailing: number
  flowers: number[]
  score: Score
}
export function faanQuestion(minFaan: number): FaanQ {
  for (;;) {
    const style = pick(['mixed', 'two-suit', 'one-suit', 'pure', 'pungs', 'dragons', 'winds', 'mixed'] as Style[])
    const b = randomComplete(style)
    const nMelds = pick([0, 0, 1, 1, 2, 2, 3])
    const order = [...b.sets].sort(() => Math.random() - 0.5)
    const melds: Meld[] = order.slice(0, nMelds).map((s) => ({ type: s.type, kind: s.kind, from: 1 }))
    const closedSets = order.slice(nMelds)
    const closed = [...closedSets.flatMap((s) => (s.type === 'chow' ? [s.kind, s.kind + 1, s.kind + 2] : [s.kind, s.kind, s.kind])), b.pair, b.pair]
    const winTile = pick(closed)
    const how: WinHow = Math.random() < 0.4 ? 'self' : 'discard'
    const flowers = [34, 35, 36, 37, 38, 39, 40, 41].filter(() => Math.random() < 0.12)
    const seatWind = Math.floor(Math.random() * 4)
    const prevailing = Math.random() < 0.5 ? 0 : Math.floor(Math.random() * 4)
    const score = scoreWin({ closed, melds, winTile, how, env: { seatWind, prevailing, flowers } })
    if (!score) continue
    // Keep most questions in the interesting range, and some below the minimum.
    if (score.limit && Math.random() < 0.7) continue
    if (score.faan < minFaan && Math.random() < 0.5) continue
    return { closed: sortKinds(closed), melds, winTile, how, seatWind, prevailing, flowers, score }
  }
}

export const isValueHonor = (k: number, seatW: number, prev: number) => isDragon(k) || (isWind(k) && (k - 27 === seatW || k - 27 === prev))

export const nameOf = tileName
