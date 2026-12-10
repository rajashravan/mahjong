import { discardOptions, shanten } from './hand'
import { canWin, type Claim, claimOptions, type GameState, kongOptions, robOptions, seatWind, visibleTo } from './table'
import { EAST, isHonor, isSuited, isTerminal, KINDS, suitOf, toCounts } from './tiles'

/** What a hand is aiming for, so bots (and the coach) can reach the minimum faan. */
export interface Plan {
  /** Suit index to keep for a one-suit hand. */
  suit?: number
  allPungs: boolean
  /** Honor kinds worth a faan as a pung for this seat. */
  valueHonors: number[]
}

export function valueHonors(seatW: number, prevailing: number): number[] {
  return [...new Set([31, 32, 33, EAST + seatW, EAST + prevailing])]
}

export function planFor(s: GameState, seat: number): Plan {
  const p = s.players[seat]
  const tiles = [...p.hand, ...p.melds.flatMap((m) => (m.type === 'chow' ? [m.kind, m.kind + 1, m.kind + 2] : [m.kind, m.kind, m.kind]))]
  const bySuit = [0, 0, 0]
  let honors = 0
  for (const k of tiles) {
    if (isSuited(k)) bySuit[suitOf(k)]++
    else honors++
  }
  const top = bySuit.indexOf(Math.max(...bySuit))
  const meldSuits = new Set(p.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
  const suitOk = meldSuits.size === 0 || (meldSuits.size === 1 && meldSuits.has(top))
  const suit = suitOk && bySuit[top] + honors >= 9 ? top : undefined
  const c = toCounts(p.hand)
  const pairsUp = c.filter((n) => n >= 2).length + p.melds.filter((m) => m.type !== 'chow').length
  const allPungs = p.melds.every((m) => m.type !== 'chow') && pairsUp >= 4
  return { suit, allPungs, valueHonors: valueHonors(seatWind(s, seat), s.prevailing) }
}

/** Rough count of faan already secured for an open hand (value pungs + flowers). */
function securedFaan(s: GameState, seat: number, plan: Plan): number {
  const p = s.players[seat]
  let f = 0
  for (const m of p.melds) if (m.type !== 'chow' && plan.valueHonors.includes(m.kind)) f += m.kind === EAST + s.prevailing && m.kind === EAST + seatWind(s, seat) ? 2 : 1
  const c = toCounts(p.hand)
  for (const k of plan.valueHonors) if (c[k] >= 3) f++
  if (p.flowers.length === 0) f++
  else f += p.flowers.filter((k) => (k - 34) % 4 === seatWind(s, seat)).length
  if (plan.suit !== undefined) f += 3
  if (plan.allPungs) f += 3
  return f
}

/** How likely a discard is to deal in, 0 (safe) to 1, judged from public information only. */
export function danger(s: GameState, seat: number, kind: number): number {
  const vis = visibleTo(s, seat)
  const seen = vis[kind]
  const threats = s.players
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => i !== seat)
    .filter(({ p }) => p.melds.length >= 2 || s.wall.length < 24)
  if (!threats.length) return 0
  let d = 0
  for (const { p } of threats) {
    let t = isHonor(kind) ? 0.35 : isTerminal(kind) ? 0.5 : 0.85
    if (p.discards.includes(kind)) t *= 0.35
    if (seen >= 3) t *= 0.15
    else if (seen === 2) t *= 0.6
    // A one-suit hand on the table makes that suit (and honors) hot.
    const suits = new Set(p.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
    if (p.melds.length >= 2 && suits.size === 1) {
      if (isSuited(kind) && suits.has(suitOf(kind))) t = Math.min(1, t * 1.5)
      else if (isSuited(kind)) t *= 0.3
    }
    d = Math.max(d, t * Math.min(1, p.melds.length / 3 + (s.wall.length < 24 ? 0.35 : 0)))
  }
  return d
}

export function botDiscard(s: GameState, seat: number): number {
  const p = s.players[seat]
  const counts = toCounts(p.hand)
  const opts = discardOptions(counts, p.melds.length, visibleTo(s, seat))
  const plan = planFor(s, seat)
  const s0 = opts[0].shanten
  const threatened = s.players.some((q, i) => i !== seat && q.melds.length >= 3) || s.wall.length < 16
  const scored = opts.map((o) => {
    let score = -o.shanten * 100 + o.total
    const k = o.kind
    if (plan.suit !== undefined && isSuited(k) && suitOf(k) !== plan.suit) score += 60
    if (plan.suit !== undefined && isSuited(k) && suitOf(k) === plan.suit) score -= 25
    if (plan.valueHonors.includes(k) && counts[k] >= 2) score -= 70
    if (isHonor(k) && counts[k] === 1 && !plan.valueHonors.includes(k)) score += 3
    if (plan.allPungs && counts[k] >= 2) score -= 40
    if (threatened && s0 >= 1) score -= danger(s, seat, k) * 140
    return { k, score }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored[0].k
}

function shantenAfterBestDiscard(hand: number[], melds: number): number {
  const c = toCounts(hand)
  let best = 9
  for (let k = 0; k < KINDS; k++) {
    if (!c[k]) continue
    c[k]--
    best = Math.min(best, shanten(c, melds))
    c[k]++
  }
  return best
}

/** Hand and shanten after taking `claim` on the last discard and making the best discard. */
export function afterClaim(s: GameState, seat: number, claim: Claim): number {
  const p = s.players[seat]
  const k = s.lastDiscard!.kind
  const hand = [...p.hand]
  const take = (x: number) => hand.splice(hand.indexOf(x), 1)
  if (claim.type === 'pung') (take(k), take(k))
  else if (claim.type === 'kong') (take(k), take(k), take(k))
  else if (claim.type === 'chow') for (const x of [claim.start!, claim.start! + 1, claim.start! + 2]) if (x !== k) take(x)
  if (claim.type === 'kong') return shanten(toCounts(hand), p.melds.length + 1)
  return shantenAfterBestDiscard(hand, p.melds.length + 1)
}

export function botClaim(s: GameState, seat: number): Claim | 'pass' {
  const opts = s.phase === 'robkong' ? robOptions(s, seat) : claimOptions(s, seat)
  if (!opts.length) return 'pass'
  const win = opts.find((o) => o.type === 'win')
  if (win) return win
  const p = s.players[seat]
  const k = s.lastDiscard!.kind
  const plan = planFor(s, seat)
  const now = shanten(toCounts(p.hand), p.melds.length)
  const isValue = plan.valueHonors.includes(k)
  const fitsSuit = plan.suit === undefined || !isSuited(k) || suitOf(k) === plan.suit
  // Opening the hand gives up Concealed (1 faan); only do it with a way to reach the minimum.
  const enough = securedFaan(s, seat, plan) + (isValue ? 1 : 0) >= s.rules.minFaan
  for (const o of opts) {
    if (o.type === 'kong' && (isValue || plan.allPungs || p.melds.length > 0) && fitsSuit) return o
    if (o.type === 'pung') {
      const after = afterClaim(s, seat, o)
      if (isValue && after <= now) return o
      if (after < now && fitsSuit && (enough || plan.allPungs) && (p.melds.length > 0 || now <= 3)) return o
    }
    if (o.type === 'chow') {
      const after = afterClaim(s, seat, o)
      if (after < now && fitsSuit && enough && !plan.allPungs && (p.melds.length > 0 || plan.suit !== undefined)) return o
    }
  }
  return 'pass'
}

export type BotMove = { type: 'win' } | { type: 'kong'; kind: number } | { type: 'discard'; kind: number }

export function botAct(s: GameState, seat: number): BotMove {
  const p = s.players[seat]
  if (!s.mustDiscard) {
    // A self-drawn win is always taken (bots don't chase bigger hands).
    const counts = toCounts(p.hand)
    if (canWin(s, seat, 'self')) return { type: 'win' }
    for (const kg of kongOptions(s, seat)) {
      if (kg.added) return { type: 'kong', kind: kg.kind }
      const c = [...counts]
      c[kg.kind] -= 4
      if (shanten(c, p.melds.length + 1) <= shanten(counts, p.melds.length)) return { type: 'kong', kind: kg.kind }
    }
  }
  return { type: 'discard', kind: botDiscard(s, seat) }
}
