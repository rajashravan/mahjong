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
  /** 0 (safe) to 1: how likely this discard is to hand someone a win. */
  danger: number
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
    const dz = danger(s, seat, o.kind)
    if (o.shanten !== 0) return { ...o, effShanten: o.shanten, metric: o.total, danger: dz }
    const hand13 = [...p.hand]
    hand13.splice(hand13.indexOf(o.kind), 1)
    const waits = waitInfo(hand13, s, seat, visible)
    // Self-draw-only waits are worth about a third: you'd need to draw it yourself.
    const winTiles = waits.reduce((a, w) => a + (w.okDiscard ? w.left : w.okSelf ? w.left / 3 : 0), 0)
    const anyOk = waits.some((w) => w.okDiscard || w.okSelf)
    return { ...o, waits, winTiles, effShanten: anyOk ? 0 : 1, metric: anyOk ? winTiles : o.total / 4, danger: dz }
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

export type Mode = 'attack' | 'balance' | 'defend'

export interface DiscardAdvice {
  mode: Mode
  /** The coach's pick. */
  pick: DiscardEval
  /** The fastest discard, ignoring danger. */
  fastest: DiscardEval
  /** 0–1: how likely it is that someone is ready. */
  threat: number
  /** Why the coach switched off pure speed (empty when attacking). */
  reason: string
}

/** How likely it is that an opponent is ready, from public information. */
export function threatLevel(s: GameState, seat: number): { level: number; who?: string } {
  let level = s.wall.length < 16 ? 0.7 : s.wall.length < 28 ? 0.4 : 0
  let who: string | undefined
  s.players.forEach((q, i) => {
    if (i === seat) return
    const suits = new Set(q.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
    const l = q.melds.length >= 3 ? 1 : q.melds.length === 2 && suits.size === 1 ? 0.6 : q.melds.length === 2 ? 0.45 : 0
    if (l > level || (l === level && l > 0 && !who)) {
      level = Math.max(level, l)
      who = q.name
    }
  })
  return { level, who }
}

const safest = (list: DiscardEval[]) =>
  [...list].sort((a, b) => a.danger - b.danger || a.effShanten - b.effShanten || b.metric - a.metric)[0]

/**
 * Speed vs safety. Attack (pure efficiency) unless someone looks ready; then
 * fold to the safest tile when far from winning, or take the safer of near-equal fast discards.
 */
export function adviseDiscard(s: GameState, seat: number, evals: DiscardEval[]): DiscardAdvice {
  const fastest = evals[0]
  const { level, who } = threatLevel(s, seat)
  const them = who ?? 'someone'
  const attack: DiscardAdvice = { mode: 'attack', pick: fastest, fastest, threat: level, reason: '' }
  if (level < 0.6) return attack
  const safe = safest(evals)
  if (fastest.effShanten >= 2) {
    if (safe.kind === fastest.kind) return attack
    return {
      mode: 'defend', pick: safe, fastest, threat: level,
      reason: `${them === 'someone' ? 'Someone' : them} is probably ready and you're ${fastest.effShanten} away. You won't win this hand, so stop feeding it: throw the safest tile.`,
    }
  }
  if (fastest.effShanten === 1) {
    const near = evals.filter((e) => e.effShanten === 1 && e.metric >= fastest.metric * 0.6)
    const pick = safest(near)
    if (fastest.danger >= 0.6 && pick.danger >= 0.5 && safe.danger < 0.15)
      return { mode: 'defend', pick: safe, fastest, threat: level, reason: `Every fast discard is dangerous with ${them} likely ready. Fold: one step from ready isn't worth dealing in.` }
    if (pick.kind === fastest.kind) return attack
    return { mode: 'balance', pick, fastest, threat: level, reason: `${them === 'someone' ? 'Someone' : them} may be ready. ${tileShort(pick.kind)} keeps you one step from ready almost as well as ${tileShort(fastest.kind)}, and it's safer.` }
  }
  // Ready: push, unless the wait is nearly dead and the discard is risky.
  if ((fastest.winTiles ?? 0) < 2 && fastest.danger >= 0.6) {
    const readySafe = safest(evals.filter((e) => e.effShanten === 0))
    const pick = readySafe.danger < 0.4 ? readySafe : safe
    if (pick.kind !== fastest.kind)
      return { mode: pick.effShanten === 0 ? 'balance' : 'defend', pick, fastest, threat: level, reason: `Your wait has almost no tiles left and ${tileShort(fastest.kind)} is risky against ${them}. Play safe.` }
  }
  return attack
}

/** Grade a discard against the coach's advice. */
export function gradeAdvice(adv: DiscardAdvice, evals: DiscardEval[], chosen: number): { grade: Grade; chosen: DiscardEval; best: DiscardEval } {
  if (adv.mode === 'attack') return gradeDiscard(evals, chosen)
  const ch = evals.find((e) => e.kind === chosen)!
  const best = adv.pick
  if (ch.kind === best.kind || (ch.danger <= best.danger + 0.05 && ch.effShanten <= best.effShanten)) return { grade: 'correct', chosen: ch, best }
  if (ch.danger <= best.danger + 0.15) return { grade: 'close', chosen: ch, best }
  return { grade: 'mistake', chosen: ch, best }
}

/** Why a tile is (or isn't) safe to throw right now. */
export function safetyReason(s: GameState, seat: number, kind: number): string {
  const seen = visibleTo(s, seat)[kind]
  const name = tileShort(kind)
  const { who } = threatLevel(s, seat)
  const threat = s.players.find((q) => q.name === who)
  const reasons: string[] = []
  if (threat?.discards.includes(kind)) reasons.push(`${who} already threw ${name} away, so they're unlikely to want it`)
  if (seen >= 3) reasons.push(`${seen} copies of ${name} are already out: nobody can pung it and few hands can use the last one`)
  if (threat) {
    const suits = new Set(threat.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
    if (threat.melds.length >= 2 && suits.size === 1 && isSuited(kind) && !suits.has(suitOf(kind)))
      reasons.push(`${who} is collecting ${SUIT_NAMES[[...suits][0]].toLowerCase()}; ${name} isn't`)
    else if (threat.melds.length >= 2 && suits.size === 1 && isSuited(kind)) reasons.push(`${who} is collecting ${SUIT_NAMES[suitOf(kind)].toLowerCase()}: ${name} is exactly what they want`)
  }
  if (!reasons.length) reasons.push(isHonor(kind) ? `Honors only win as a pair or pung, so they fit fewer waits` : isTerminal(kind) ? `1s and 9s fit fewer waits than middle tiles` : `Middle tiles fit the most waits, so they're the riskiest`)
  return reasons.join('. ')
}

export const riskLabel = (d: number) => (d < 0.15 ? 'Safe' : d < 0.4 ? 'Some risk' : 'Risky')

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

export interface Strategy {
  /** The hand this round is building toward, e.g. "Mixed one suit in Bamboo". */
  title: string
  /** Faan the plan is expected to reach, against the table minimum. */
  target: number
  why: string[]
  steps: string[]
  /** Tiles in hand the plan wants gone, most urgent first. */
  dump: number[]
}

const uniq = (ks: number[]) => [...new Set(ks)].sort((a, b) => a - b)
const listTiles = (ks: number[]) => ks.map(tileShort).join(' ')

/** The long-term route to a legal win for this hand, and the reasoning behind it. */
export function strategy(s: GameState, seat: number): Strategy {
  const p = s.players[seat]
  const min = s.rules.minFaan
  const o = faanOutlook(s, seat)
  const need = Math.max(0, min - o.secured)
  const c = toCounts(p.hand)
  const sw = seatWind(s, seat)
  const closed = p.melds.every((m) => m.type === 'kong' && m.concealed)
  const tiles = [...p.hand, ...p.melds.flatMap((m) => (m.type === 'chow' ? [m.kind, m.kind + 1, m.kind + 2] : [m.kind, m.kind, m.kind]))]
  const bySuit = [0, 1, 2].map((su) => tiles.filter((k) => isSuited(k) && suitOf(k) === su).length)
  const top = bySuit.indexOf(Math.max(...bySuit))
  const suit = SUIT_NAMES[top]
  const honors = tiles.filter(isHonor).length
  const offHand = p.hand.filter((k) => isSuited(k) && suitOf(k) !== top)
  const meldSuits = new Set(p.melds.filter((m) => isSuited(m.kind)).map((m) => suitOf(m.kind)))
  const suitOpen = meldSuits.size === 0 || (meldSuits.size === 1 && meldSuits.has(top))
  const values = valueHonors(sw, s.prevailing)
  const valuePairs = values.filter((k) => c[k] === 2)
  const securedLabels = o.lines.filter((l) => l.secured).map((l) => `${l.label} +${l.faan}`)
  const haveLine = securedLabels.length ? `You have ${o.secured} faan locked in (${securedLabels.join(', ')}).` : 'You have no faan locked in yet.'
  const plan = planFor(s, seat)
  const loneHonors = p.hand.filter((k) => isHonor(k) && c[k] === 1)
  const sh = shanten(c, p.melds.length)
  const losesConcealed = closed && o.lines.some((l) => l.label === 'Concealed hand') && o.secured - 1 < min

  // Enough faan already: the only job left is to finish quickly.
  if (need === 0) {
    const steps = ['Take the fastest discard every turn; shape beats style now.']
    if (losesConcealed) steps.push('Stay concealed: claiming a discard costs your Concealed faan and drops you under the minimum.')
    else steps.push('Claim pungs and chows that move you closer: an open hand still clears the minimum.')
    steps.push('Throw lone honors and edge tiles early, while they are still safe.')
    return {
      title: 'Speed: win fast',
      target: o.secured,
      why: [haveLine, `That already meets the ${min}-faan minimum, so any finished shape is a legal win. Every turn spent chasing more faan is a turn someone else might win.`],
      steps,
      dump: uniq(loneHonors.filter((k) => !values.includes(k))),
    }
  }

  const pure = honors === 0 && offHand.length <= 3
  const oneSuitFaan = pure ? 7 : 3
  const oneSuitOk = suitOpen && offHand.length <= 6 && o.secured + oneSuitFaan >= min
  // All pungs only pays if the pairs are already there; one suit is usually the cheaper route.
  if (plan.allPungs && p.melds.every((m) => m.type !== 'chow') && (!oneSuitOk || offHand.length > 3)) {
    const pairs = uniq(p.hand.filter((k) => c[k] >= 2))
    const singles = uniq(p.hand.filter((k) => c[k] === 1))
    return {
      title: 'All pungs',
      target: o.secured + 3,
      why: [
        haveLine,
        `You need ${need} more. You hold ${pairs.length} pair${pairs.length === 1 ? '' : 's'} or pungs (${listTiles(pairs)}), so four pungs and a pair is close. All pungs is worth 3 faan.`,
        'Pungs can be claimed from anyone, so this hand fills fast once people start throwing your pairs.',
      ],
      steps: ['Pung every pair tile the moment someone throws it.', 'Never chow: one run kills the hand.', `Throw singles that can't pair up${singles.length ? `: ${listTiles(singles.slice(0, 5))}` : ''}.`],
      dump: singles,
    }
  }

  if (oneSuitOk) {
    const offKinds = uniq(offHand)
    const inSuit = bySuit[top] + honors
    const why = [
      haveLine,
      `You need ${need} more. ${inSuit} of your ${tiles.length} tiles are ${suit.toLowerCase()}${honors ? ' or honors' : ''}, the most of any suit.`,
      pure
        ? `With no honors, an all-${suit.toLowerCase()} hand is Pure one suit: 7 faan, a big payout.`
        : `A hand of only ${suit.toLowerCase()} and honors is Mixed one suit: 3 faan, which clears the minimum on its own.`,
    ]
    if (valuePairs.length)
      why.push(valuePairs.length > 1 ? `Your ${listTiles(valuePairs)} pairs fit this hand and each adds a faan as a pung.` : `Your ${listTiles(valuePairs)} pair fits this hand and adds a faan as a pung.`)
    const steps = [
      offKinds.length ? `Throw your other suits first: ${listTiles(offKinds)}. Each one is a tile this hand can never use.` : `Your hand is already all ${suit.toLowerCase()}${honors ? ' and honors' : ''}: keep it that way.`,
      pure ? 'Throw honors too: they would drop it to Mixed one suit (3).' : 'Keep honor pairs: they slot in as pungs or your eyes.',
      `Claim ${suit.toLowerCase()} chows and pungs freely: one suit counts whether the hand is open or closed.`,
    ]
    const rival = s.players.find((q, i) => i !== seat && q.melds.filter((m) => isSuited(m.kind) && suitOf(m.kind) === top).length >= 2)
    if (rival) steps.push(`Watch out: ${rival.name} is also collecting ${suit.toLowerCase()}, so fewer of your tiles will come out.`)
    return { title: `${pure ? 'Pure' : 'Mixed'} one suit in ${suit}`, target: o.secured + oneSuitFaan, why, steps, dump: offKinds }
  }

  if (valuePairs.length && o.secured + valuePairs.length >= min) {
    const names = valuePairs.map(tileName).join(' and ')
    return {
      title: 'Value pungs',
      target: o.secured + valuePairs.length,
      why: [haveLine, `You need ${need} more. Your ${names} pair${valuePairs.length > 1 ? 's are' : ' is'} worth a faan each as a pung, enough to reach the minimum.`, 'One-suit is too far: your tiles are spread across suits.'],
      steps: [`Keep your ${names} pair${valuePairs.length > 1 ? 's' : ''} no matter what.`, 'Pung one the moment anyone throws it: claiming from anyone is allowed for pungs.', 'Build the rest for speed: chows are fine.'],
      dump: uniq(loneHonors.filter((k) => !values.includes(k))),
    }
  }

  // No route clears the minimum yet: lean toward the strongest option and keep the hand flexible.
  const handSuits = [0, 1, 2].filter((su) => su !== top && p.hand.some((k) => isSuited(k) && suitOf(k) === su))
  const weak = handSuits.sort((a, b) => bySuit[a] - bySuit[b])[0]
  const why = [
    haveLine,
    `You need ${need} more and nothing gets there yet: your tiles are spread across suits${valuePairs.length ? '' : ' with no value-honor pairs'}.`,
    `${suit} is your longest suit (${bySuit[top]} tiles), so it's the cheapest suit to build a one-suit hand around.`,
  ]
  if (sh >= 4) why.push(`You are ${sh} tiles from ready: this hand may not win. Don't feed anyone while you rebuild.`)
  return {
    title: `Rebuild toward ${suit}`,
    target: o.secured + 3,
    why,
    steps: [
      weak === undefined ? 'Throw lone honors that score nothing for you first.' : `Throw your weakest suit first: ${SUIT_NAMES[weak].toLowerCase()} (${listTiles(uniq(p.hand.filter((k) => isSuited(k) && suitOf(k) === weak)))}).`,
      'Keep dragon and seat or round wind pairs: each one can become a faan.',
      'Don\'t claim chows: an open, spread-out hand can never reach the minimum.',
    ],
    dump: weak === undefined ? uniq(loneHonors.filter((k) => !values.includes(k))) : uniq(p.hand.filter((k) => isSuited(k) && suitOf(k) === weak)),
  }
}
