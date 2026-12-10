import { afterClaim, botClaim, danger, planFor, valueHonors } from './ai'
import { type Accept, discardOptions, isIsolated, shanten } from './hand'
import { scoreWin } from './scoring'
import { type Claim, claimOptions, type GameState, robOptions, scoreEnv, seatWind, visibleTo } from './table'
import { EAST, isHonor, isSuited, isTerminal, KINDS, rankOf, SUIT_NAMES, suitOf, tileName, tileShort, toCounts, WIND_NAMES } from './tiles'

export interface WaitInfo {
  kind: number
  left: number
  /** Faan if won on someone's discard / self-drawn (undefined = not a win). */
  faanDiscard?: number
  faanSelf?: number
  okDiscard: boolean
  okSelf: boolean
}

export interface DiscardEval {
  kind: number
  shanten: number
  accepts: Accept[]
  total: number
  waits?: WaitInfo[]
  /** Unseen tiles that would win with at least the minimum faan. */
  winTiles?: number
  /** Ready but no wait reaches the minimum counts as a step further away. */
  effShanten: number
  /** What we rank by within a shanten: winning tiles when ready, else accepted tiles. */
  metric: number
}

/** Waits of a 3n+1 hand, with the faan each wait would score. */
export function waitInfo(hand13: number[], s: GameState, seat: number, visible: number[]): WaitInfo[] {
  const p = s.players[seat]
  const env = scoreEnv(s, seat)
  const out: WaitInfo[] = []
  const counts = toCounts(hand13)
  for (let k = 0; k < KINDS; k++) {
    if (counts[k] >= 4) continue
    const closed = [...hand13, k]
    const d = scoreWin({ closed, melds: p.melds, winTile: k, how: 'discard', env })
    if (!d) continue
    const sf = scoreWin({ closed, melds: p.melds, winTile: k, how: 'self', env })
    out.push({
      kind: k,
      left: Math.max(0, 4 - visible[k]),
      faanDiscard: d.faan,
      faanSelf: sf?.faan,
      okDiscard: d.faan >= s.rules.minFaan,
      okSelf: (sf?.faan ?? 0) >= s.rules.minFaan,
    })
  }
  return out
}

export function evaluateDiscards(s: GameState, seat: number): DiscardEval[] {
  const p = s.players[seat]
  const visible = visibleTo(s, seat)
  const opts = discardOptions(toCounts(p.hand), p.melds.length, visible)
  const evals = opts.map((o): DiscardEval => {
    if (o.shanten !== 0) return { ...o, effShanten: o.shanten, metric: o.total }
    const hand13 = [...p.hand]
    hand13.splice(hand13.indexOf(o.kind), 1)
    const waits = waitInfo(hand13, s, seat, visible)
    // Self-draw-only waits are worth about a third: you'd need to draw it yourself.
    const winTiles = waits.reduce((a, w) => a + (w.okDiscard ? w.left : w.okSelf ? w.left / 3 : 0), 0)
    const anyOk = waits.some((w) => w.okDiscard || w.okSelf)
    return { ...o, waits, winTiles, effShanten: anyOk ? 0 : 1, metric: anyOk ? winTiles : o.total / 4 }
  })
  return evals.sort((a, b) => a.effShanten - b.effShanten || b.metric - a.metric || a.kind - b.kind)
}

export type Grade = 'correct' | 'close' | 'mistake'

export function gradeDiscard(evals: DiscardEval[], chosen: number): { grade: Grade; chosen: DiscardEval; best: DiscardEval } {
  const best = evals[0]
  const ch = evals.find((e) => e.kind === chosen)!
  if (ch.effShanten > best.effShanten) return { grade: 'mistake', chosen: ch, best }
  if (ch.metric >= best.metric - 1e-9) return { grade: 'correct', chosen: ch, best }
  if (ch.metric >= best.metric * 0.8 || best.metric - ch.metric <= 2) return { grade: 'close', chosen: ch, best }
  return { grade: 'mistake', chosen: ch, best }
}

export const shantenLabel = (n: number) =>
  n < 0 ? 'Complete hand' : n === 0 ? 'Ready (1 tile from winning)' : `${n} away from ready`

export const fmtTiles = (n: number) => `${Math.round(n * 10) / 10} tile${Math.round(n) === 1 ? '' : 's'}`

/** One plain-English line about why a tile is (or isn't) a good discard. */
export function tileReason(s: GameState, seat: number, kind: number): string {
  const p = s.players[seat]
  const c = toCounts(p.hand)
  const seen = visibleTo(s, seat)[kind] - c[kind]
  const values = valueHonors(seatWind(s, seat), s.prevailing)
  if (isHonor(kind)) {
    if (c[kind] >= 2) return values.includes(kind) ? `${tileName(kind)} pair is worth a faan if you pung it` : `A pair of ${tileName(kind)}: only useful as your pair or a pung`
    if (values.includes(kind)) return seen >= 2 ? `Lone ${tileName(kind)}, and ${seen} are already out: it can't become a pung` : `Lone ${tileName(kind)}: a value tile, but it only helps if you draw two more`
    return `Lone ${tileName(kind)}: no faan for you and it can only make a pair or pung`
  }
  if (isIsolated(c, kind)) return `${tileShort(kind)} is isolated: nothing within two steps of it`
  const r = rankOf(kind)
  if (c[kind] >= 2) return `${tileShort(kind)} pair could be your eyes or a pung`
  if (isTerminal(kind)) {
    const n = r === 1 ? kind + 1 : kind - 1
    const n2 = r === 1 ? kind + 2 : kind - 2
    if (c[n] && !c[n2]) return `${tileShort(kind)}${tileShort(n)} is an edge wait: only ${tileShort(r === 1 ? kind + 2 : kind - 2)} completes it`
  }
  if (c[kind + 1] && r <= 8 && !c[kind - 1] && r >= 2) return `${tileShort(kind)}${tileShort(kind + 1)} is two-sided: it takes either end`
  return `${tileShort(kind)} is connected to your other ${SUIT_NAMES[suitOf(kind)].toLowerCase()}`
}

export interface PlanLine {
  label: string
  faan: number
  detail: string
  secured: boolean
}

/** What faan this hand has locked in, and what it could reach. */
export function faanOutlook(s: GameState, seat: number): { lines: PlanLine[]; secured: number } {
  const p = s.players[seat]
  const c = toCounts(p.hand)
  const lines: PlanLine[] = []
  const sw = seatWind(s, seat)
  const closed = p.melds.every((m) => m.type === 'kong' && m.concealed)
  if (closed) lines.push({ label: 'Concealed hand', faan: 1, detail: 'Kept as long as you never claim a discard', secured: true })
  if (!p.flowers.length) lines.push({ label: 'No flowers', faan: 1, detail: 'Lost if you draw a flower or season', secured: true })
  const seatF = p.flowers.filter((k) => (k - 34) % 4 === sw).length
  if (seatF) lines.push({ label: 'Seat flower', faan: seatF, detail: `Flower/season ${sw + 1} matches your ${WIND_NAMES[sw]} seat`, secured: true })
  const values = valueHonors(sw, s.prevailing)
  for (const k of values) {
    const f = (k === EAST + sw ? 1 : 0) + (k === EAST + s.prevailing ? 1 : 0) + (k >= 31 ? 1 : 0)
    const melded = p.melds.some((m) => m.type !== 'chow' && m.kind === k)
    if (melded || c[k] >= 3) lines.push({ label: `${tileName(k)} pung`, faan: f, detail: melded ? 'On the table' : 'Concealed in your hand', secured: true })
    else if (c[k] === 2) lines.push({ label: `${tileName(k)} pair`, faan: f, detail: 'Pung it (claim a discard or draw one) for the faan', secured: false })
  }
  const plan = planFor(s, seat)
  const tiles = [...p.hand, ...p.melds.flatMap((m) => (m.type === 'chow' ? [m.kind, m.kind + 1, m.kind + 2] : [m.kind, m.kind, m.kind]))]
  const bySuit = [0, 1, 2].map((su) => tiles.filter((k) => isSuited(k) && suitOf(k) === su).length)
  const top = bySuit.indexOf(Math.max(...bySuit))
  const off = tiles.filter((k) => isSuited(k) && suitOf(k) !== top).length
  const meldSuits = new Set(p.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
  if (off === 0) lines.push({ label: tiles.some(isHonor) ? 'Mixed one suit' : 'Pure one suit', faan: tiles.some(isHonor) ? 3 : 7, detail: `All ${SUIT_NAMES[top].toLowerCase()}${tiles.some(isHonor) ? ' and honors' : ''}`, secured: false })
  else if (off <= 5 && (meldSuits.size <= 1 && (!meldSuits.size || meldSuits.has(top))))
    lines.push({ label: 'Mixed one suit', faan: 3, detail: `${off} tile${off === 1 ? '' : 's'} outside ${SUIT_NAMES[top].toLowerCase()} + honors to clear`, secured: false })
  if (plan.allPungs) lines.push({ label: 'All pungs', faan: 3, detail: 'Your pairs and pungs could make four pungs', secured: false })
  lines.push({ label: 'Self-drawn', faan: 1, detail: 'If you draw the winning tile yourself', secured: false })
  const secured = lines.filter((l) => l.secured).reduce((a, l) => a + l.faan, 0)
  return { lines, secured }
}

export interface ClaimAdvice {
  now: number
  best: Claim | 'pass'
  options: { claim: Claim; label: string; after?: number }[]
  reasons: string[]
}

export const claimLabel = (c: Claim) =>
  c.type === 'win' ? 'Mahjong!' : c.type === 'chow' ? `Chow ${tileShort(c.start!)}${tileShort(c.start! + 1)}${tileShort(c.start! + 2)}` : c.type === 'kong' ? 'Kong' : 'Pung'

export function claimAdvice(s: GameState, seat: number): ClaimAdvice | undefined {
  const opts = s.phase === 'robkong' ? robOptions(s, seat) : claimOptions(s, seat)
  if (!opts.length) return undefined
  const p = s.players[seat]
  const now = shanten(toCounts(p.hand), p.melds.length)
  const best = botClaim(s, seat)
  const k = s.phase === 'robkong' ? s.robKong!.kind : s.lastDiscard!.kind
  const options = opts.map((claim) => ({ claim, label: claimLabel(claim), after: claim.type === 'win' ? -1 : afterClaim(s, seat, claim) }))
  const reasons: string[] = []
  const closed = p.melds.every((m) => m.type === 'kong' && m.concealed)
  const values = valueHonors(seatWind(s, seat), s.prevailing)
  const outlook = faanOutlook(s, seat)
  if (best !== 'pass' && best.type === 'win') {
    const sc = scoreWin({ closed: [...p.hand, k], melds: p.melds, winTile: k, how: s.phase === 'robkong' ? 'rob' : 'discard', env: scoreEnv(s, seat) })
    reasons.push(`It completes your hand for ${sc?.faan} faan. Always take a legal win unless you're chasing a much bigger hand.`)
  } else {
    for (const o of options) {
      if (o.claim.type === 'win') continue
      const delta = now - (o.after ?? now)
      reasons.push(
        delta > 0
          ? `${o.label} takes you from ${now} to ${o.after} away from ready.`
          : `${o.label} doesn't get you closer (${now} → ${o.after}).`,
      )
    }
    if (values.includes(k) && options.some((o) => o.claim.type === 'pung' || o.claim.type === 'kong')) reasons.push(`${tileName(k)} is a value tile for you: a pung of it is worth faan.`)
    if (closed && best === 'pass') {
      const withoutConcealed = outlook.secured - 1
      if (withoutConcealed + (values.includes(k) ? 1 : 0) < s.rules.minFaan)
        reasons.push(`Claiming opens your hand and loses Concealed (1 faan). You'd have about ${withoutConcealed + (values.includes(k) ? 1 : 0)} faan secured, short of the ${s.rules.minFaan} you need.`)
      else reasons.push('Staying concealed keeps the Concealed faan and your hand hidden.')
    }
    if (best !== 'pass' && closed) reasons.push('You give up Concealed (1 faan), but you still have a path to the minimum.')
  }
  return { now, best, options, reasons }
}

export interface Threat {
  seat: number
  level: 'watch' | 'danger'
  note: string
}

export function threats(s: GameState, seat: number): Threat[] {
  const out: Threat[] = []
  s.players.forEach((q, i) => {
    if (i === seat) return
    const shown = q.melds.length
    const suits = new Set(q.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
    if (shown >= 3) {
      const flush = suits.size === 1 ? ` Their sets are all ${SUIT_NAMES[[...suits][0]].toLowerCase()}, so that suit and honors are hot.` : ''
      out.push({ seat: i, level: 'danger', note: `${q.name} has ${shown} sets showing and is likely ready.${flush}` })
    } else if (shown === 2 && suits.size === 1) {
      out.push({ seat: i, level: 'watch', note: `${q.name} is collecting ${SUIT_NAMES[[...suits][0]].toLowerCase()} (two sets showing).` })
    }
  })
  if (s.wall.length < 20) out.push({ seat: -1, level: 'watch', note: `Only ${s.wall.length} tiles left in the wall: someone is probably ready.` })
  return out
}

export function safestTiles(s: GameState, seat: number): { kind: number; danger: number }[] {
  const p = s.players[seat]
  const kinds = [...new Set(p.hand)]
  return kinds.map((k) => ({ kind: k, danger: danger(s, seat, k) })).sort((a, b) => a.danger - b.danger)
}
