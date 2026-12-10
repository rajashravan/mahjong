import type { ReactNode } from 'react'
import type { Meld } from '../engine/scoring'
import { type GameState, HUMAN, meldTiles, seatWind } from '../engine/table'
import { WIND_CN, WIND_NAMES } from '../engine/tiles'

export function FlowerGroup({ s, seat, size }: { s: GameState; seat: number; size: TileSize }) {
  const p = s.players[seat]
  if (!p.flowers.length) return null
  const sw = seatWind(s, seat)
  const sets = [34, 38].filter((b) => p.flowers.filter((k) => k >= b && k < b + 4).length === 4)
  return (
    <div className="flowers" title={`Bonus tiles: set aside when drawn, with a replacement drawn. A flower or season numbered ${sw + 1} matches this ${WIND_NAMES[sw]} seat: +1 faan.`}>
      <span className="flowers-label">Flowers</span>
      <div className="flowers-tiles">
        {p.flowers.map((k) => {
          const mine = (k - 34) % 4 === sw || sets.some((b) => k >= b && k < b + 4)
          return (
            <Tile
              key={k}
              kind={k}
              size={size}
              className={mine ? 'is-seat-flower' : ''}
              badge={mine ? <span className="flower-badge">+1</span> : undefined}
            />
          )
        })}
      </div>
    </div>
  )
}
import { Tile, type TileSize } from './Tile'

export function MeldView({ m, size = 'sm', hint }: { m: Meld; size?: TileSize; hint?: boolean }) {
  const tiles = meldTiles(m)
  return (
    <div className={`meld ${m.concealed ? 'is-concealed' : ''}`} title={m.concealed ? 'Concealed kong' : `${m.type[0].toUpperCase()}${m.type.slice(1)}`}>
      {tiles.map((k, i) => (
        <Tile
          key={i}
          kind={k}
          size={size}
          hint={hint}
          back={m.concealed && (i === 0 || i === 3)}
          className={m.claimed === k && !m.concealed && i === tiles.indexOf(k) ? 'is-claimed' : ''}
        />
      ))}
    </div>
  )
}

function SeatBadge({ s, seat }: { s: GameState; seat: number }) {
  const w = seatWind(s, seat)
  const p = s.players[seat]
  const active = s.turn === seat && (s.phase === 'act' || s.phase === 'draw')
  return (
    <div className={`seat-badge ${active ? 'is-active' : ''}`}>
      <span className={`wind-chip ${w === 0 ? 'is-dealer' : ''}`} title={`${WIND_NAMES[w]} seat${w === 0 ? ' (dealer)' : ''}`}>
        {WIND_CN[w]}
      </span>
      <div className="seat-meta">
        <span className="seat-name">{p.name}</span>
        <span className="seat-points">{p.points.toLocaleString()} pts</span>
      </div>
    </div>
  )
}

function Opponent({ s, seat, pos, open }: { s: GameState; seat: number; pos: 'top' | 'left' | 'right'; open: boolean }) {
  const p = s.players[seat]
  const reveal = open || s.phase === 'over'
  const tiles = reveal ? [...p.hand].sort((a, b) => a - b) : p.hand
  return (
    <div className={`opponent opp-${pos}`}>
      <SeatBadge s={s} seat={seat} />
      <div className="opp-hand">
        {tiles.map((k, i) => (
          <Tile key={i} kind={k} back={!reveal} size="xs" />
        ))}
      </div>
      {(p.melds.length > 0 || p.flowers.length > 0) && (
        <div className="opp-melds">
          {p.melds.map((m, i) => (
            <MeldView key={i} m={m} size="xs" />
          ))}
          <FlowerGroup s={s} seat={seat} size="xs" />
        </div>
      )}
    </div>
  )
}

function Pond({ s, seat, pos }: { s: GameState; seat: number; pos: string }) {
  const p = s.players[seat]
  const last = s.lastDiscard?.from === seat && s.phase === 'claims'
  return (
    <div className={`pond pond-${pos}`}>
      {p.discards.map((k, i) => (
        <Tile key={i} kind={k} size="sm" className={last && i === p.discards.length - 1 ? 'is-last' : ''} />
      ))}
    </div>
  )
}

function Compass({ s }: { s: GameState }) {
  const posOf = ['bottom', 'right', 'top', 'left']
  return (
    <div className="compass">
      {[0, 1, 2, 3].map((seat) => {
        const w = seatWind(s, seat)
        const active = s.turn === seat && s.phase !== 'over'
        return (
          <span key={seat} className={`compass-wind cw-${posOf[seat]} ${active ? 'is-active' : ''} ${w === 0 ? 'is-dealer' : ''}`}>
            {WIND_CN[w]}
          </span>
        )
      })}
      <div className="compass-center">
        <span className="round-glyph">{WIND_CN[s.prevailing]}</span>
        <span className="round-label">{WIND_NAMES[s.prevailing]} round</span>
        <span className="wall-count">{s.wall.length} left</span>
      </div>
    </div>
  )
}

export function Felt({ s, showBots, banner }: { s: GameState; showBots: boolean; banner?: ReactNode }) {
  return (
    <div className="felt">
      <div className="felt-texture" />
      <Opponent s={s} seat={2} pos="top" open={showBots} />
      <Opponent s={s} seat={3} pos="left" open={showBots} />
      <Opponent s={s} seat={1} pos="right" open={showBots} />
      <div className="center">
        <Pond s={s} seat={2} pos="top" />
        <Pond s={s} seat={3} pos="left" />
        <Compass s={s} />
        <Pond s={s} seat={1} pos="right" />
        <Pond s={s} seat={HUMAN} pos="bottom" />
      </div>
      {banner}
    </div>
  )
}

export interface TileMark {
  tone: 'best' | 'ok' | 'close' | 'bad'
  label?: string
}

export function HandRack({
  s,
  hints,
  marks,
  selected,
  canDiscard,
  onDiscard,
  onHover,
}: {
  s: GameState
  hints: boolean
  marks?: Map<number, TileMark>
  selected?: number
  canDiscard: boolean
  onDiscard: (k: number) => void
  onHover: (k: number | undefined) => void
}) {
  const p = s.players[HUMAN]
  const sorted = [...p.hand].sort((a, b) => a - b)
  let drawn: number | undefined
  if (s.turn === HUMAN && s.drawn !== undefined && s.phase === 'act' && sorted.includes(s.drawn)) {
    sorted.splice(sorted.indexOf(s.drawn), 1)
    drawn = s.drawn
  }
  const list = drawn === undefined ? sorted : [...sorted, drawn]
  return (
    <div className="rack">
      <div className="rack-top">
        <SeatBadge s={s} seat={HUMAN} />
        <div className="rack-melds">
          {p.melds.map((m, i) => (
            <MeldView key={i} m={m} size="sm" hint={hints} />
          ))}
          <FlowerGroup s={s} seat={HUMAN} size="sm" />
        </div>
      </div>
      <div className="hand">
        {list.map((k, i) => {
          const mark = marks?.get(k)
          const isDrawn = drawn !== undefined && i === list.length - 1
          return (
            <Tile
              key={`${i}-${k}`}
              kind={k}
              size="lg"
              hint={hints}
              className={`${isDrawn ? 'is-drawn' : ''} ${selected === i ? 'is-selected' : ''} ${mark ? `mark-${mark.tone}` : ''}`}
              onClick={canDiscard ? () => onDiscard(k) : undefined}
              onMouseEnter={() => onHover(k)}
              onMouseLeave={() => onHover(undefined)}
              badge={mark?.label ? <span className={`tile-badge tone-${mark.tone}`}>{mark.label}</span> : undefined}
            />
          )
        })}
      </div>
    </div>
  )
}

export const handOrder = (s: GameState): number[] => {
  const p = s.players[HUMAN]
  const sorted = [...p.hand].sort((a, b) => a - b)
  if (s.turn === HUMAN && s.drawn !== undefined && s.phase === 'act' && sorted.includes(s.drawn)) {
    sorted.splice(sorted.indexOf(s.drawn), 1)
    sorted.push(s.drawn)
  }
  return sorted
}
