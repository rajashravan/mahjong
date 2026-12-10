import { decompositions, isThirteenOrphans, type SetPart } from './hand'
import { EAST, FLOWER, isDragon, isHonor, isSuited, isTerminal, isWind, SEASON, suitOf, toCounts } from './tiles'

export interface Meld {
  type: 'chow' | 'pung' | 'kong'
  /** Lowest tile of a chow, or the tile of a pung/kong. */
  kind: number
  /** Concealed kong (declared from the hand, not claimed). */
  concealed?: boolean
  /** Seat the claimed tile came from. */
  from?: number
  /** The tile that was claimed (for chows, which of the three it was). */
  claimed?: number
}

export type WinHow = 'self' | 'discard' | 'rob'

export interface ScoreEnv {
  /** 0–3: East, South, West, North. */
  seatWind: number
  prevailing: number
  flowers: number[]
}

export interface WinInput {
  /** Closed tiles including the winning tile. */
  closed: number[]
  melds: Meld[]
  winTile: number
  how: WinHow
  env: ScoreEnv
  lastTile?: boolean
  kongDraw?: boolean
  heavenly?: boolean
}

export interface FaanItem {
  id: string
  name: string
  cn: string
  faan: number
}

export interface Score {
  faan: number
  /** Faan before the limit cap. */
  raw: number
  limit: boolean
  items: FaanItem[]
}

export const LIMIT = 10

/** Half-spicy (半辣) base points by faan; a limit hand is worth the 10-faan amount. */
export const POINTS = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128]
export const pointsFor = (faan: number) => POINTS[Math.min(Math.max(faan, 0), LIMIT)]

/** The faan table, in the order the Learn page lists it. */
export const FAAN_TABLE: (FaanItem & { desc: string; group: 'win' | 'set' | 'pattern' | 'bonus' | 'limit' })[] = [
  { id: 'self', name: 'Self-drawn', cn: '自摸', faan: 1, group: 'win', desc: 'You drew the winning tile yourself.' },
  { id: 'concealed', name: 'Concealed hand', cn: '門前清', faan: 1, group: 'win', desc: 'No claimed sets (concealed kongs are fine).' },
  { id: 'lastTile', name: 'Last tile', cn: '海底撈月', faan: 1, group: 'win', desc: 'Self-drawn on the very last tile of the wall.' },
  { id: 'kongDraw', name: 'Win on a kong', cn: '槓上開花', faan: 1, group: 'win', desc: 'Self-drawn on the replacement tile after a kong.' },
  { id: 'rob', name: 'Robbing the kong', cn: '搶槓', faan: 1, group: 'win', desc: 'Won on the tile someone added to a pung to make a kong.' },
  { id: 'noFlowers', name: 'No flowers', cn: '無花', faan: 1, group: 'bonus', desc: 'You collected no flower or season tiles.' },
  { id: 'seatFlower', name: 'Seat flower', cn: '正花', faan: 1, group: 'bonus', desc: 'Each flower or season whose number matches your seat (East 1, South 2, West 3, North 4).' },
  { id: 'flowerSet', name: 'Full set of flowers', cn: '一台花', faan: 2, group: 'bonus', desc: 'All four flowers, or all four seasons (per set; replaces its seat flower).' },
  { id: 'dragon', name: 'Dragon pung', cn: '三元牌', faan: 1, group: 'set', desc: 'Each pung or kong of a dragon.' },
  { id: 'seatWind', name: 'Seat wind pung', cn: '門風', faan: 1, group: 'set', desc: 'Pung or kong of your own seat wind.' },
  { id: 'prevailingWind', name: 'Prevailing wind pung', cn: '圈風', faan: 1, group: 'set', desc: "Pung or kong of the round's wind (stacks with seat wind)." },
  { id: 'allChows', name: 'All chows', cn: '平糊', faan: 1, group: 'pattern', desc: 'Four chows and a pair.' },
  { id: 'mixedTerminals', name: 'Mixed terminals', cn: '混么九', faan: 1, group: 'pattern', desc: 'Only 1s, 9s and honors (on top of All pungs).' },
  { id: 'allPungs', name: 'All pungs', cn: '對對糊', faan: 3, group: 'pattern', desc: 'Four pungs/kongs and a pair.' },
  { id: 'mixedSuit', name: 'Mixed one suit', cn: '混一色', faan: 3, group: 'pattern', desc: 'One suit plus honors.' },
  { id: 'smallDragons', name: 'Small three dragons', cn: '小三元', faan: 5, group: 'pattern', desc: 'Two dragon pungs and a dragon pair (includes the dragon pungs).' },
  { id: 'smallWinds', name: 'Small four winds', cn: '小四喜', faan: 6, group: 'pattern', desc: 'Three wind pungs and a wind pair (includes the wind pungs).' },
  { id: 'pureSuit', name: 'Pure one suit', cn: '清一色', faan: 7, group: 'pattern', desc: 'Every tile from a single suit, no honors.' },
  { id: 'bigDragons', name: 'Big three dragons', cn: '大三元', faan: 8, group: 'pattern', desc: 'Pungs of all three dragons (includes the dragon pungs).' },
  { id: 'orphans', name: 'Thirteen orphans', cn: '十三么', faan: LIMIT, group: 'limit', desc: 'One of each 1, 9, wind and dragon, plus a pair of any of them.' },
  { id: 'bigWinds', name: 'Big four winds', cn: '大四喜', faan: LIMIT, group: 'limit', desc: 'Pungs of all four winds.' },
  { id: 'allHonors', name: 'All honors', cn: '字一色', faan: LIMIT, group: 'limit', desc: 'Only winds and dragons.' },
  { id: 'allTerminals', name: 'All terminals', cn: '清么九', faan: LIMIT, group: 'limit', desc: 'Only 1s and 9s.' },
  { id: 'fourConcealedPungs', name: 'Four concealed pungs', cn: '坎坎糊', faan: LIMIT, group: 'limit', desc: 'Four pungs you built yourself, none claimed.' },
  { id: 'fourKongs', name: 'Four kongs', cn: '十八羅漢', faan: LIMIT, group: 'limit', desc: 'Four kongs.' },
  { id: 'nineGates', name: 'Nine gates', cn: '九蓮寶燈', faan: LIMIT, group: 'limit', desc: '1112345678999 of one suit, concealed, plus any tile of that suit.' },
  { id: 'eightFlowers', name: 'Eight flowers', cn: '八仙過海', faan: LIMIT, group: 'limit', desc: 'All eight bonus tiles.' },
  { id: 'heavenly', name: 'Heavenly hand', cn: '天糊', faan: LIMIT, group: 'limit', desc: "The dealer's opening 14 tiles are already a win." },
]

const BY_ID = Object.fromEntries(FAAN_TABLE.map((f) => [f.id, f]))
const item = (id: string, times = 1): FaanItem => {
  const f = BY_ID[id]
  return { id, name: times > 1 ? `${f.name} ×${times}` : f.name, cn: f.cn, faan: f.faan * times }
}

function finish(items: FaanItem[]): Score {
  const limitItem = items.find((i) => i.faan >= LIMIT && BY_ID[i.id]?.group === 'limit')
  if (limitItem) return { faan: LIMIT, raw: LIMIT, limit: true, items: [limitItem] }
  const raw = items.reduce((a, i) => a + i.faan, 0)
  return { faan: Math.min(raw, LIMIT), raw, limit: raw >= LIMIT, items }
}

function situational(w: WinInput): FaanItem[] {
  const items: FaanItem[] = []
  if (w.how === 'self') items.push(item('self'))
  if (w.melds.every((m) => m.type === 'kong' && m.concealed)) items.push(item('concealed'))
  if (w.how === 'self' && w.lastTile) items.push(item('lastTile'))
  if (w.how === 'self' && w.kongDraw) items.push(item('kongDraw'))
  if (w.how === 'rob') items.push(item('rob'))
  const fl = w.env.flowers
  if (fl.length === 0) items.push(item('noFlowers'))
  let seatFlowers = 0
  for (const base of [FLOWER, SEASON]) {
    const set = fl.filter((k) => k >= base && k < base + 4)
    if (set.length === 4) items.push(item('flowerSet'))
    else if (set.includes(base + w.env.seatWind)) seatFlowers++
  }
  if (seatFlowers) items.push(item('seatFlower', seatFlowers))
  return items
}

interface Shape {
  sets: SetPart[]
  pair: number
  concealedPungs: number
  kongs: number
}

function patternItems(sh: Shape, w: WinInput): FaanItem[] {
  const all = sh.sets
  const kinds = [...all.flatMap((s) => (s.type === 'chow' ? [s.kind, s.kind + 1, s.kind + 2] : [s.kind])), sh.pair]
  const pungs = all.filter((s) => s.type === 'pung').map((s) => s.kind)
  const chows = all.filter((s) => s.type === 'chow')
  const suits = new Set(kinds.filter(isSuited).map(suitOf))
  const honors = kinds.some(isHonor)

  if (!suits.size) return [item('allHonors')]
  if (kinds.every(isTerminal)) return [item('allTerminals')]
  const windPungs = pungs.filter(isWind)
  if (windPungs.length === 4) return [item('bigWinds')]
  if (sh.kongs === 4) return [item('fourKongs')]
  if (sh.concealedPungs === 4) return [item('fourConcealedPungs')]
  if (w.melds.length === 0 && suits.size === 1 && !honors) {
    const c = toCounts(w.closed)
    const base = [...suits][0] * 9
    const r = (i: number) => c[base + i]
    if (r(0) >= 3 && r(8) >= 3 && [1, 2, 3, 4, 5, 6, 7].every((i) => r(i) >= 1)) return [item('nineGates')]
  }

  const items: FaanItem[] = []
  const dragonPungs = pungs.filter(isDragon)
  if (dragonPungs.length === 3) items.push(item('bigDragons'))
  else if (dragonPungs.length === 2 && isDragon(sh.pair)) items.push(item('smallDragons'))
  else if (dragonPungs.length) items.push(item('dragon', dragonPungs.length))

  if (windPungs.length === 3 && isWind(sh.pair)) items.push(item('smallWinds'))
  else {
    if (pungs.includes(EAST + w.env.seatWind)) items.push(item('seatWind'))
    if (pungs.includes(EAST + w.env.prevailing)) items.push(item('prevailingWind'))
  }

  if (chows.length === 4) items.push(item('allChows'))
  if (chows.length === 0) items.push(item('allPungs'))
  if (chows.length === 0 && kinds.every((k) => isTerminal(k) || isHonor(k))) items.push(item('mixedTerminals'))

  if (suits.size === 1) items.push(item(honors ? 'mixedSuit' : 'pureSuit'))
  return items
}

/** Best score for a winning hand, or undefined if the tiles don't form a winning shape. */
export function scoreWin(w: WinInput): Score | undefined {
  const counts = toCounts(w.closed)
  const base = situational(w)

  const candidates: Score[] = []
  if (w.melds.length === 0 && isThirteenOrphans(counts)) candidates.push(finish([item('orphans')]))

  const meldSets: SetPart[] = w.melds.map((m) => ({ type: m.type === 'chow' ? 'chow' : 'pung', kind: m.kind }))
  const concealedKongs = w.melds.filter((m) => m.type === 'kong' && m.concealed).length
  const kongs = w.melds.filter((m) => m.type === 'kong').length
  for (const d of decompositions(counts)) {
    // A pung finished with someone else's tile counts as exposed, unless the winning tile could sit elsewhere.
    let concealedPungs = d.sets.filter((s) => s.type === 'pung').length + concealedKongs
    if (w.how !== 'self') {
      const winInPung = d.sets.some((s) => s.type === 'pung' && s.kind === w.winTile)
      const winElsewhere = d.pair === w.winTile || d.sets.some((s) => s.type === 'chow' && w.winTile >= s.kind && w.winTile <= s.kind + 2)
      if (winInPung && !winElsewhere) concealedPungs--
    }
    const shape: Shape = { sets: [...d.sets, ...meldSets], pair: d.pair, concealedPungs, kongs }
    candidates.push(finish([...patternItems(shape, w), ...base]))
  }
  if (!candidates.length) return undefined
  if (w.heavenly) return finish([item('heavenly')])
  if (w.env.flowers.length === 8) return finish([item('eightFlowers')])
  return candidates.sort((a, b) => b.faan - a.faan || b.raw - a.raw)[0]
}

/** Points paid to the winner. Self-drawn: everyone pays the table amount. Discard: the discarder pays it, the other two pay half. */
export function payments(faan: number, winner: number, how: WinHow, from: number | undefined): number[] {
  const t = pointsFor(faan)
  const pay = [0, 0, 0, 0]
  for (let i = 0; i < 4; i++) {
    if (i === winner) continue
    const amount = how === 'self' ? t : i === from ? t : t / 2
    pay[i] -= amount
    pay[winner] += amount
  }
  return pay
}
