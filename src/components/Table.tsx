import type { ReactNode } from 'react'
import type { Meld } from '../engine/scoring'
import { type GameState, HUMAN, meldTiles, seatWind } from '../engine/table'
import { WIND_NAMES } from '../engine/tiles'
import { Tile, type TileSize } from './Tile'

export function FlowerGroup({ s, seat, size }: { s: GameState; seat: number; size: TileSize }) {
  const p = s.players[seat]
  if (!p.flowers.length) return null
  const sw = seatWind(s, seat)
  const sets = [34, 38].filter((b) => p.flowers.filter((k) => k >= b && k < b + 4).length === 4)
  return (
    <div
      className="flowers"
      title={`Flowers: bonus tiles, set aside when drawn and replaced. A flower or season numbered ${sw + 1} matches the ${WIND_NAMES[sw]} seat for +1 faan.`}
    >
      {p.flowers.map((k) => {
        const mine = (k - 34) % 4 === sw || sets.some((b) => k >= b && k < b + 4)
        return <Tile key={k} kind={k} size={size} className={mine ? 'is-seat-flower' : ''} badge={mine ? <span className="flower-badge">+1</span> : undefined} />
      })}
    </div>
  )
}

export function MeldView({ m, size = 'sm', hint }: { m: Meld; size?: TileSize; hint?: boolean }) {
  const tiles = meldTiles(m)
  return (
    <div className={`meld ${m.concealed ? 'is-concealed' : ''}`} title={m.concealed ? 'Concealed kong' : `${m.type[0].toUpperCase()}${m.type.slice(1)}`}>
      {tiles.map((k, i) => (
        <Tile key={i} kind={k} size={size} hint={hint} back={m.concealed && (i === 0 || i === 3)} />
      ))}
    </div>
  )
}

function SeatLabel({ s, seat, you }: { s: GameState; seat: number; you?: boolean }) {
  const w = seatWind(s, seat)
  const active = s.turn === seat && s.phase === 'act'
  return (
    <div className={`area-label ${active ? 'is-active' : ''}`}>
      {active && <span className="turn-dot" />}
      {you ? 'Your hand' : s.players[seat].name}
      <span className="sep">·</span>
      {WIND_NAMES[w]}
      {w === 0 && <span className="dealer-tag">dealer</span>}
      {!you && <span className="pts">{s.players[seat].points}</span>}
    </div>
  )
}

function Opponent({ s, seat, pos, open }: { s: GameState; seat: number; pos: 'top' | 'left' | 'right'; open: boolean }) {
  const p = s.players[seat]
  const reveal = open || s.phase === 'over'
  const tiles = reveal ? [...p.hand].sort((a, b) => a - b) : p.hand
  return (
    <div className={`opponent opp-${pos}`}>
      <SeatLabel s={s} seat={seat} />
      <div className={`opp-hand ${reveal ? 'is-open' : ''}`}>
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
  const last = s.lastDiscard?.from === seat && (s.phase === 'claims' || s.phase === 'over')
  return (
    <div className={`pond pond-${pos}`}>
      {p.discards.map((k, i) => (
        <Tile key={i} kind={k} size="sm" className={last && i === p.discards.length - 1 ? 'is-last' : ''} />
      ))}
    </div>
  )
}

export interface TileMark {
  tone: 'best' | 'ok' | 'close' | 'bad'
  label?: string
}

interface HandProps {
  hints: boolean
  marks?: Map<number, TileMark>
  selected?: number
  canDiscard: boolean
  onDiscard: (k: number) => void
  onHover: (k: number | undefined) => void
}

export function Felt({ s, showBots, banner, ...hand }: { s: GameState; showBots: boolean; banner?: ReactNode } & HandProps) {
  return (
    <div className="felt">
      <div className="felt-texture" />
      <Opponent s={s} seat={2} pos="top" open={showBots} />
      <Opponent s={s} seat={3} pos="left" open={showBots} />
      <Opponent s={s} seat={1} pos="right" open={showBots} />
      <div className="center">
        <Pond s={s} seat={2} pos="top" />
        <Pond s={s} seat={3} pos="left" />
        <div className="inscription">
          <span className="inscription-main">{WIND_NAMES[s.prevailing]} round</span>
          <span className="inscription-sub">{s.wall.length} tiles left</span>
        </div>
        <Pond s={s} seat={1} pos="right" />
        <Pond s={s} seat={HUMAN} pos="bottom" />
      </div>
      <HandRack s={s} {...hand} />
      {banner}
    </div>
  )
}

function HandRack({ s, hints, marks, selected, canDiscard, onDiscard, onHover }: { s: GameState } & HandProps) {
  const p = s.players[HUMAN]
  const list = handOrder(s)
  const hasDrawn = s.turn === HUMAN && s.drawn !== undefined && s.phase === 'act'
  return (
    <div className="you">
      <SeatLabel s={s} seat={HUMAN} you />
      <div className="you-row">
        <div className="hand">
          {list.map((k, i) => {
            const mark = marks?.get(k)
            const isDrawn = hasDrawn && i === list.length - 1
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
        {(p.melds.length > 0 || p.flowers.length > 0) && (
          <div className="you-melds">
            {p.melds.map((m, i) => (
              <MeldView key={i} m={m} size="md" hint={hints} />
            ))}
            <FlowerGroup s={s} seat={HUMAN} size="md" />
          </div>
        )}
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
