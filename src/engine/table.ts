import { type Meld, type Score, type ScoreEnv, scoreWin, type WinHow } from './scoring'
import { isSuited, KINDS, suitOf, toCounts } from './tiles'

export const HUMAN = 0
export const SEATS = [0, 1, 2, 3] as const

export interface Player {
  name: string
  hand: number[]
  melds: Meld[]
  flowers: number[]
  discards: number[]
  points: number
}

export interface Rules {
  /** Minimum faan needed to declare a win. Hong Kong tables usually play 3. */
  minFaan: number
}

export const DEFAULT_RULES: Rules = { minFaan: 3 }

export type Phase = 'draw' | 'act' | 'claims' | 'robkong' | 'over'

export interface Claim {
  type: 'win' | 'kong' | 'pung' | 'chow'
  /** Lowest tile of the chow. */
  start?: number
}

export interface HandResult {
  winner?: number
  from?: number
  how?: WinHow
  winTile?: number
  score?: Score
  payments: number[]
  /** Hands as they stood at the end, for the reveal. */
  hands: number[][]
}

export interface GameEvent {
  seat: number
  text: string
}

export interface GameState {
  v: 1
  rules: Rules
  rng: number
  wall: number[]
  players: Player[]
  dealer: number
  prevailing: number
  /** Hands dealt so far in the whole session. */
  handNo: number
  turn: number
  phase: Phase
  /** The tile the turn player just drew (already in their hand). */
  drawn?: number
  /** After a chow or pung the claimer has to discard straight away. */
  mustDiscard?: boolean
  lastDiscard?: { kind: number; from: number }
  robKong?: { seat: number; kind: number }
  /** The human's answer for the current claim / rob window. */
  humanClaim?: Claim | 'pass'
  kongDraw: boolean
  firstTurn: boolean
  result?: HandResult
  events: GameEvent[]
}

export const seatWind = (s: GameState, seat: number) => (seat - s.dealer + 4) % 4

export const scoreEnv = (s: GameState, seat: number): ScoreEnv => ({
  seatWind: seatWind(s, seat),
  prevailing: s.prevailing,
  flowers: s.players[seat].flowers,
})

export function meldTiles(m: Meld): number[] {
  if (m.type === 'chow') return [m.kind, m.kind + 1, m.kind + 2]
  return new Array(m.type === 'kong' ? 4 : 3).fill(m.kind)
}

/** Every tile `seat` can see: its own hand, all discards, all melds. */
export function visibleTo(s: GameState, seat: number): number[] {
  const c = toCounts(s.players[seat].hand)
  for (const p of s.players) {
    for (const k of p.discards) c[k]++
    for (const m of p.melds) for (const k of meldTiles(m)) c[k]++
  }
  return c
}

/** Tiles in play an opponent's view: discards and melds only. */
export function publicCounts(s: GameState): number[] {
  const c = new Array(KINDS).fill(0)
  for (const p of s.players) {
    for (const k of p.discards) c[k]++
    for (const m of p.melds) for (const k of meldTiles(m)) c[k]++
  }
  return c
}

/** Score if `seat` won now (self-draw) or on `kind` (discard / robbed kong); undefined if it's not a winning hand. */
export function winScore(s: GameState, seat: number, how: WinHow, kind?: number): Score | undefined {
  const p = s.players[seat]
  const closed = how === 'self' ? p.hand : [...p.hand, kind!]
  return scoreWin({
    closed,
    melds: p.melds,
    winTile: how === 'self' ? (s.drawn ?? closed[closed.length - 1]) : kind!,
    how,
    env: scoreEnv(s, seat),
    lastTile: how === 'self' && s.wall.length === 0,
    kongDraw: how === 'self' && s.kongDraw,
    heavenly: how === 'self' && s.firstTurn && seat === s.dealer,
  })
}

export function canWin(s: GameState, seat: number, how: WinHow, kind?: number): Score | undefined {
  const sc = winScore(s, seat, how, kind)
  return sc && sc.faan >= s.rules.minFaan ? sc : undefined
}

export const count = (hand: number[], k: number) => hand.reduce((a, x) => a + (x === k ? 1 : 0), 0)

/** Claims `seat` may make on the last discard. */
export function claimOptions(s: GameState, seat: number): Claim[] {
  const d = s.lastDiscard
  if (!d || d.from === seat || s.phase !== 'claims') return []
  const hand = s.players[seat].hand
  const k = d.kind
  const out: Claim[] = []
  if (canWin(s, seat, 'discard', k)) out.push({ type: 'win' })
  // Off the last tile of the wall only a win can be claimed.
  if (s.wall.length === 0) return out
  const n = count(hand, k)
  if (n >= 3) out.push({ type: 'kong' })
  if (n >= 2) out.push({ type: 'pung' })
  if (seat === (d.from + 1) % 4 && isSuited(k)) {
    const r = k % 9
    for (const start of [k - 2, k - 1, k]) {
      if (start < 0 || suitOf(start) !== suitOf(k) || start % 9 > 6 || start % 9 > r || start % 9 < r - 2) continue
      const need = [start, start + 1, start + 2].filter((x) => x !== k)
      if (need.every((x) => hand.includes(x))) out.push({ type: 'chow', start })
    }
  }
  return out
}

export function robOptions(s: GameState, seat: number): Claim[] {
  if (s.phase !== 'robkong' || !s.robKong || s.robKong.seat === seat) return []
  return canWin(s, seat, 'rob', s.robKong.kind) ? [{ type: 'win' }] : []
}

/** Kongs the turn player may declare: concealed (four in hand) or adding a drawn tile to an exposed pung. */
export function kongOptions(s: GameState, seat: number): { kind: number; added: boolean }[] {
  if (s.phase !== 'act' || s.turn !== seat || s.mustDiscard || s.wall.length === 0) return []
  const p = s.players[seat]
  const c = toCounts(p.hand)
  const out: { kind: number; added: boolean }[] = []
  c.forEach((n, k) => n === 4 && out.push({ kind: k, added: false }))
  for (const m of p.melds) if (m.type === 'pung' && c[m.kind] > 0) out.push({ kind: m.kind, added: true })
  return out
}

export const openMelds = (p: Player) => p.melds.length
