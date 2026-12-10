import type { CSSProperties, ReactNode } from 'react'
import { isBonus, isDragon, isWind, NUMERAL_CN, rankOf, suitOf, tileGlyph, tileName, tileShort } from '../engine/tiles'

const INK = '#1d2f66'
const RED = '#b8281f'
const GREEN = '#1e7a42'
const BLUE = '#2a5fae'
const CJK = "'Songti SC', 'STSong', 'Noto Serif SC', 'Noto Serif CJK SC', 'SimSun', 'PingFang SC', serif"

type Dot = [x: number, y: number, r: number, color: string]
const DOTS: Record<number, Dot[]> = {
  1: [[30, 40, 19, RED]],
  2: [
    [30, 21, 11, GREEN],
    [30, 59, 11, BLUE],
  ],
  3: [
    [15, 15, 9.5, BLUE],
    [30, 40, 9.5, RED],
    [45, 65, 9.5, GREEN],
  ],
  4: [
    [17, 21, 10, BLUE],
    [43, 21, 10, GREEN],
    [17, 59, 10, GREEN],
    [43, 59, 10, BLUE],
  ],
  5: [
    [15, 16, 8.5, BLUE],
    [45, 16, 8.5, GREEN],
    [30, 40, 8.5, RED],
    [15, 64, 8.5, GREEN],
    [45, 64, 8.5, BLUE],
  ],
  6: [
    [18, 15, 8, GREEN],
    [42, 15, 8, GREEN],
    [18, 42, 8, RED],
    [42, 42, 8, RED],
    [18, 65, 8, RED],
    [42, 65, 8, RED],
  ],
  7: [
    [13, 11, 6.5, GREEN],
    [30, 18, 6.5, GREEN],
    [47, 25, 6.5, GREEN],
    [18, 46, 7, RED],
    [42, 46, 7, RED],
    [18, 66, 7, RED],
    [42, 66, 7, RED],
  ],
  8: [11, 31, 49, 69].flatMap((y) => [
    [18, y, 7.5, BLUE] as Dot,
    [42, y, 7.5, BLUE] as Dot,
  ]),
  9: [15, 40, 65].flatMap((y, row) => [13, 30, 47].map((x) => [x, y, 7.5, [BLUE, RED, GREEN][row]] as Dot)),
}

function dots(n: number) {
  return DOTS[n].map(([x, y, r, c], i) => (
    <g key={i}>
      <circle cx={x} cy={y} r={r} fill={c} />
      <circle cx={x} cy={y} r={r * 0.68} fill="#fbf7ec" />
      <circle cx={x} cy={y} r={r * 0.45} fill={c} />
      {n === 1 && <circle cx={x} cy={y} r={r * 0.2} fill="#fbf7ec" />}
    </g>
  ))
}

function stick(x: number, y: number, h: number, color: string, key: number) {
  return (
    <g key={key}>
      <rect x={x - 3.4} y={y} width={6.8} height={h} rx={3} fill={color} />
      <rect x={x - 1} y={y + 2} width={2} height={h - 4} rx={1} fill="#fbf7ec" opacity={0.45} />
      <rect x={x - 4} y={y + h / 2 - 1.2} width={8} height={2.4} rx={1} fill={color} />
      <rect x={x - 4} y={y - 0.5} width={8} height={2.2} rx={1} fill={color} />
      <rect x={x - 4} y={y + h - 1.7} width={8} height={2.2} rx={1} fill={color} />
    </g>
  )
}

type Stick = [x: number, y: number, h: number, red?: boolean]
const STICKS: Record<number, Stick[]> = {
  2: [
    [30, 7, 30],
    [30, 43, 30],
  ],
  3: [
    [30, 7, 30],
    [18, 43, 30],
    [42, 43, 30],
  ],
  4: [
    [18, 7, 30],
    [42, 7, 30],
    [18, 43, 30],
    [42, 43, 30],
  ],
  5: [
    [13, 7, 30],
    [47, 7, 30],
    [30, 25, 30, true],
    [13, 43, 30],
    [47, 43, 30],
  ],
  6: [14, 30, 46].flatMap((x) => [[x, 7, 30] as Stick, [x, 43, 30] as Stick]),
  7: [[30, 4, 22, true], ...[14, 30, 46].flatMap((x) => [[x, 29, 22] as Stick, [x, 54, 22] as Stick])],
  8: [11, 24, 36, 49].flatMap((x) => [[x, 7, 30] as Stick, [x, 43, 30] as Stick]),
  9: [14, 30, 46].flatMap((x, i) => [4, 29, 54].map((y) => [x, y, 22, i === 1] as Stick)),
}

function bamboo(n: number) {
  if (n === 1)
    return (
      <g>
        <path d="M30 70 C30 52 26 40 30 22" stroke={GREEN} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d="M30 46 C18 42 12 34 11 24 C20 28 26 34 30 46Z" fill={GREEN} />
        <path d="M30 40 C42 36 48 28 49 18 C40 22 34 28 30 40Z" fill={GREEN} opacity={0.85} />
        <circle cx={30} cy={16} r={8} fill={RED} />
        <circle cx={27.5} cy={14} r={2} fill="#fbf7ec" />
        <path d="M22 72 L38 72" stroke={BLUE} strokeWidth={3} strokeLinecap="round" />
      </g>
    )
  return STICKS[n].map(([x, y, h, red], i) => stick(x, y, h, red ? RED : GREEN, i))
}

function glyph(text: string, color: string, size = 42, y = 54) {
  return (
    <text x={30} y={y} textAnchor="middle" fontSize={size} fontFamily={CJK} fontWeight={700} fill={color}>
      {text}
    </text>
  )
}

const FLOWER_COLORS = ['#d0457a', '#8a4fc4', '#d08a10', '#2c8a4e']

function face(k: number): ReactNode {
  if (k < 27) {
    const suit = suitOf(k)
    const r = rankOf(k)
    if (suit === 1) return dots(r)
    if (suit === 2) return bamboo(r)
    return (
      <g>
        {glyph(NUMERAL_CN[r - 1], INK, 27, 33)}
        {glyph('萬', RED, 30, 70)}
      </g>
    )
  }
  if (isWind(k)) return glyph(tileGlyph(k), INK)
  if (isDragon(k)) {
    if (k === 31) return glyph('中', RED, 46, 56)
    if (k === 32) return glyph('發', GREEN, 44, 55)
    return (
      <g>
        <rect x={9} y={10} width={42} height={60} rx={3} fill="none" stroke={BLUE} strokeWidth={3.5} />
        <rect x={15} y={16} width={30} height={48} rx={2} fill="none" stroke={BLUE} strokeWidth={1.4} />
      </g>
    )
  }
  const i = (k - 34) % 4
  const c = FLOWER_COLORS[i]
  const season = k >= 38
  return (
    <g>
      {season ? (
        <g>
          {Array.from({ length: 8 }, (_, j) => (
            <rect key={j} x={29} y={7} width={2.4} height={6} rx={1.2} fill="#d99a1e" transform={`rotate(${j * 45} 30.2 20)`} />
          ))}
          <circle cx={30.2} cy={20} r={6.5} fill="#e8a91f" />
        </g>
      ) : (
        <g>
          {Array.from({ length: 5 }, (_, j) => (
            <ellipse key={j} cx={30} cy={13.5} rx={4.6} ry={6.5} fill={c} opacity={0.9} transform={`rotate(${j * 72} 30 20)`} />
          ))}
          <circle cx={30} cy={20} r={3.2} fill="#f2c94c" />
        </g>
      )}
      {glyph(tileGlyph(k), c, 28, 62)}
      <text x={6} y={14} fontSize={12} fontWeight={800} fontFamily="Inter, sans-serif" fill={season ? BLUE : RED}>
        {i + 1}
      </text>
    </g>
  )
}

const faceCache = new Map<number, ReactNode>()
const cachedFace = (k: number) => {
  let f = faceCache.get(k)
  if (!f) faceCache.set(k, (f = face(k)))
  return f
}

export type TileSize = 'xl' | 'lg' | 'md' | 'sm' | 'xs'

interface Props {
  kind?: number
  size?: TileSize
  back?: boolean
  hint?: boolean
  className?: string
  style?: CSSProperties
  onClick?: () => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
  badge?: ReactNode
  title?: string
}

export function Tile({ kind, size = 'md', back, hint, className = '', style, onClick, onMouseEnter, onMouseLeave, badge, title }: Props) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      className={`tile tile-${size} ${back ? 'is-back' : ''} ${onClick ? 'is-clickable' : ''} ${kind !== undefined && isBonus(kind) ? 'is-bonus' : ''} ${className}`}
      style={style}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      title={title ?? (kind !== undefined && !back ? tileName(kind) : undefined)}
      type={onClick ? 'button' : undefined}
    >
      {!back && kind !== undefined && (
        <svg viewBox="0 0 60 80" className="tile-face" aria-label={tileName(kind)}>
          {cachedFace(kind)}
        </svg>
      )}
      {hint && kind !== undefined && !back && <span className="tile-hint">{tileShort(kind)}</span>}
      {badge}
    </Tag>
  )
}

export function TileRow({ kinds, size = 'sm', hint, gap }: { kinds: number[]; size?: TileSize; hint?: boolean; gap?: boolean }) {
  return (
    <div className={`tile-row ${gap ? 'gap' : ''}`}>
      {kinds.map((k, i) => (
        <Tile key={i} kind={k} size={size} hint={hint} />
      ))}
    </div>
  )
}
