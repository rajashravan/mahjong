/**
 * Tile kinds are integers:
 *   0–8 characters 1–9, 9–17 dots 1–9, 18–26 bamboo 1–9,
 *   27–30 winds (East, South, West, North), 31–33 dragons (Red, Green, White),
 *   34–37 flowers 1–4, 38–41 seasons 1–4.
 * Kinds 0–33 are the 34 playable kinds (four copies each); 34–41 are single bonus tiles.
 */
export const KINDS = 34
export const EAST = 27
export const RED = 31
export const GREEN = 32
export const WHITE = 33
export const FLOWER = 34
export const SEASON = 38


export const SUIT_NAMES = ['Characters', 'Dots', 'Bamboo'] as const
export const SUIT_SHORT = ['C', 'D', 'B'] as const
export const WIND_NAMES = ['East', 'South', 'West', 'North'] as const
export const WIND_CN = ['東', '南', '西', '北'] as const
const DRAGON_NAMES = ['Red', 'Green', 'White'] as const
const DRAGON_CN = ['中', '發', '白'] as const
const FLOWER_NAMES = ['Plum', 'Orchid', 'Chrysanthemum', 'Bamboo'] as const
const FLOWER_CN = ['梅', '蘭', '菊', '竹'] as const
const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const
const SEASON_CN = ['春', '夏', '秋', '冬'] as const
export const NUMERAL_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'] as const

export const isSuited = (k: number) => k < 27
export const isHonor = (k: number) => k >= 27 && k < 34
export const isWind = (k: number) => k >= 27 && k <= 30
export const isDragon = (k: number) => k >= 31 && k <= 33
export const isBonus = (k: number) => k >= 34
export const suitOf = (k: number) => Math.floor(k / 9)
export const rankOf = (k: number) => (k % 9) + 1
export const isTerminal = (k: number) => k < 27 && (k % 9 === 0 || k % 9 === 8)
export const isTerminalOrHonor = (k: number) => isTerminal(k) || isHonor(k)
export const tileOf = (suit: number, rank: number) => suit * 9 + rank - 1

export function tileName(k: number): string {
  if (k < 27) return `${rankOf(k)} ${SUIT_NAMES[suitOf(k)]}`
  if (isWind(k)) return `${WIND_NAMES[k - 27]} Wind`
  if (isDragon(k)) return `${DRAGON_NAMES[k - 31]} Dragon`
  if (k < 38) return `${FLOWER_NAMES[k - 34]} (Flower ${k - 33})`
  return `${SEASON_NAMES[k - 38]} (Season ${k - 37})`
}

/** Compact label for beginners, e.g. "3B", "E", "Red", "F2". */
export function tileShort(k: number): string {
  if (k < 27) return `${rankOf(k)}${SUIT_SHORT[suitOf(k)]}`
  if (isWind(k)) return WIND_NAMES[k - 27][0]
  if (isDragon(k)) return ['Red', 'Grn', 'Wht'][k - 31]
  if (k < 38) return `F${k - 33}`
  return `S${k - 37}`
}

export function tileGlyph(k: number): string {
  if (isWind(k)) return WIND_CN[k - 27]
  if (isDragon(k)) return DRAGON_CN[k - 31]
  if (k >= 34 && k < 38) return FLOWER_CN[k - 34]
  if (k >= 38) return SEASON_CN[k - 38]
  return ''
}

export const ALL_KINDS = Array.from({ length: KINDS }, (_, i) => i)

/** Sort order used for hands: suits, then winds, dragons, bonus. */
export const sortKinds = (ks: number[]) => [...ks].sort((a, b) => a - b)

export function toCounts(ks: readonly number[]): number[] {
  const c = new Array(KINDS).fill(0)
  for (const k of ks) if (k < KINDS) c[k]++
  return c
}

export function fromCounts(c: readonly number[]): number[] {
  const out: number[] = []
  c.forEach((n, k) => {
    for (let i = 0; i < n; i++) out.push(k)
  })
  return out
}

/** Small deterministic PRNG so games and tests are reproducible. Returns [value in [0,1), next state]. */
export function rand(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) | 0
  const next = t
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

export function shuffle<T>(arr: T[], seed: number): [T[], number] {
  const a = [...arr]
  let s = seed
  for (let i = a.length - 1; i > 0; i--) {
    const [r, n] = rand(s)
    s = n
    const j = Math.floor(r * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return [a, s]
}

export function fullSet(): number[] {
  const out: number[] = []
  for (let k = 0; k < KINDS; k++) for (let i = 0; i < 4; i++) out.push(k)
  for (let k = 34; k < 42; k++) out.push(k)
  return out
}
