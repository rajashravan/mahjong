import { useCallback, useEffect, useMemo, useState } from 'react'
import { acceptance, decompositions, discardOptions, isThirteenOrphans } from '../engine/hand'
import {
  discardQuestion,
  DRILLS,
  type DrillId,
  faanQuestion,
  namesQuestion,
  shantenQuestion,
  waitsQuestion,
} from '../engine/quiz'
import { LIMIT } from '../engine/scoring'
import { isBonus, isDragon, isWind, NUMERAL_CN, rankOf, suitOf, tileName, tileShort, toCounts, WIND_NAMES } from '../engine/tiles'
import { pct, type Stats } from '../state/store'
import { MeldView } from './Table'
import { Tile } from './Tile'

interface Props {
  stats: Stats
  minFaan: number
  hints: boolean
  onResult: (id: DrillId, correct: boolean) => void
}

export function Drills({ stats, minFaan, hints, onResult }: Props) {
  const [active, setActive] = useState<DrillId>('discard')
  const [hard, setHard] = useState(false)
  const st = stats.drills[active]
  return (
    <div className="drills">
      <nav className="drill-nav">
        <div className="eyebrow">Drills</div>
        {DRILLS.map((d) => {
          const s = stats.drills[d.id]
          return (
            <button key={d.id} className={`drill-link ${active === d.id ? 'is-on' : ''}`} onClick={() => setActive(d.id)}>
              <span className="drill-level">{d.level}</span>
              <strong>{d.title}</strong>
              <span className="muted small">{d.blurb}</span>
              {s?.n > 0 && <span className="drill-score">{pct(s.correct / s.n)} · {s.n} done</span>}
            </button>
          )
        })}
      </nav>
      <section className="drill-stage">
        <header className="drill-head">
          <div>
            <h2>{DRILLS.find((d) => d.id === active)!.title}</h2>
            <span className="muted small">
              Streak {st?.streak ?? 0} · best {st?.best ?? 0}
            </span>
          </div>
          {(active === 'discard' || active === 'waits') && (
            <div className="seg">
              <button className={!hard ? 'is-on' : ''} onClick={() => setHard(false)}>
                Normal
              </button>
              <button className={hard ? 'is-on' : ''} onClick={() => setHard(true)}>
                One suit (hard)
              </button>
            </div>
          )}
        </header>
        {active === 'names' && <NamesDrill onResult={(c) => onResult('names', c)} />}
        {active === 'shanten' && <ShantenDrill hints={hints} onResult={(c) => onResult('shanten', c)} />}
        {active === 'discard' && <DiscardDrill key={`d${hard}`} hard={hard} hints={hints} onResult={(c) => onResult('discard', c)} />}
        {active === 'waits' && <WaitsDrill key={`w${hard}`} hard={hard} hints={hints} onResult={(c) => onResult('waits', c)} />}
        {active === 'faan' && <FaanDrill minFaan={minFaan} hints={hints} onResult={(c) => onResult('faan', c)} />}
      </section>
    </div>
  )
}

/** Question state + Enter for next. */
function useQuestion<Q>(make: () => Q) {
  const [q, setQ] = useState(make)
  const [answered, setAnswered] = useState(false)
  const next = useCallback(() => {
    setQ(make())
    setAnswered(false)
  }, [make])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (answered && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answered, next])
  return { q, answered, setAnswered, next }
}

function NextBar({ correct, onNext, text }: { correct: boolean; onNext: () => void; text: string }) {
  return (
    <div className={`next-bar ${correct ? 'is-right' : 'is-wrong'}`}>
      <strong>{correct ? 'Correct' : 'Not quite'}</strong>
      <span>{text}</span>
      <button className="btn btn-gold" onClick={onNext} autoFocus>
        Next <kbd>Enter</kbd>
      </button>
    </div>
  )
}

function howToRead(k: number): string {
  if (isBonus(k)) return `Bonus tiles have a number in the corner (red = flowers, blue = seasons). Set them aside and draw a replacement; #${((k - 34) % 4) + 1} matches the ${WIND_NAMES[(k - 34) % 4]} seat.`
  if (isWind(k)) return `${tileName(k)}: the character ${'東南西北'[k - 27]} means ${WIND_NAMES[k - 27].toLowerCase()}.`
  if (isDragon(k)) return ['中 (zhōng, "center") is the Red Dragon.', '發 (fā, "prosper") is the Green Dragon.', 'The empty blue frame is the White Dragon.'][k - 31]
  const r = rankOf(k)
  if (suitOf(k) === 0) return `Characters have 萬 (ten thousand) in red at the bottom; the top is the numeral ${NUMERAL_CN[r - 1]} = ${r}.`
  if (suitOf(k) === 1) return `Dots: count the circles (${r}).`
  return r === 1 ? 'The 1 Bamboo is drawn as a bird (here a bamboo shoot with a red head), not a single stick.' : `Bamboo: count the sticks (${r}).`
}

function NamesDrill({ onResult }: { onResult: (c: boolean) => void }) {
  const { q, answered, setAnswered, next } = useQuestion(namesQuestion)
  const [picked, setPicked] = useState<number>()
  const choose = (k: number) => {
    if (answered) return
    setPicked(k)
    setAnswered(true)
    onResult(k === q.kind)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1
      if (!answered && i >= 0 && i < q.options.length) choose(q.options[i])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div className="drill-body center-col">
      <Tile kind={q.kind} size="xl" />
      <div className="choice-grid">
        {q.options.map((k, i) => (
          <button
            key={k}
            className={`choice ${answered && k === q.kind ? 'is-right' : ''} ${answered && k === picked && k !== q.kind ? 'is-wrong' : ''}`}
            onClick={() => choose(k)}
          >
            <kbd>{i + 1}</kbd> {tileName(k)}
          </button>
        ))}
      </div>
      {answered && (
        <NextBar
          correct={picked === q.kind}
          text={howToRead(q.kind)}
          onNext={() => {
            setPicked(undefined)
            next()
          }}
        />
      )}
    </div>
  )
}

function HandLine({ hand, hints, onPick, marks }: { hand: number[]; hints: boolean; onPick?: (k: number) => void; marks?: Map<number, string> }) {
  return (
    <div className="hand drill-hand">
      {hand.map((k, i) => (
        <Tile key={i} kind={k} size="lg" hint={hints} onClick={onPick ? () => onPick(k) : undefined} className={marks?.get(k) ?? ''} />
      ))}
    </div>
  )
}

function ShantenDrill({ hints, onResult }: { hints: boolean; onResult: (c: boolean) => void }) {
  const { q, answered, setAnswered, next } = useQuestion(shantenQuestion)
  const [picked, setPicked] = useState<number>()
  const choose = (n: number) => {
    if (answered) return
    setPicked(n)
    setAnswered(true)
    onResult(n === q.answer)
  }
  const c = toCounts(q.hand)
  const acc = answered ? acceptance(c, 0, c) : []
  return (
    <div className="drill-body">
      <p className="prompt">How many tiles away from ready is this 13-tile hand? (Ready = one tile from winning.)</p>
      <HandLine hand={q.hand} hints={hints} />
      <div className="choice-row">
        {[0, 1, 2, 3, 4].map((n) => (
          <button
            key={n}
            className={`choice ${answered && n === q.answer ? 'is-right' : ''} ${answered && n === picked && n !== q.answer ? 'is-wrong' : ''}`}
            onClick={() => choose(n)}
          >
            {n === 0 ? 'Ready' : `${n} away`}
          </button>
        ))}
      </div>
      {answered && (
        <>
          <div className="accepts">
            <span className="muted small">{q.answer === 0 ? 'Tiles that win it' : 'Tiles that bring it closer'}</span>
            <div className="accept-row">
              {acc.map((a) => (
                <div key={a.kind} className="accept">
                  <Tile kind={a.kind} size="sm" />
                  <span>{a.left}</span>
                </div>
              ))}
            </div>
          </div>
          <NextBar
            correct={picked === q.answer}
            text="Count it as: 8 minus 2 per complete set, minus 1 per partial set (two tiles of a set) and 1 for a pair, using at most 4 sets and partials. Plenty of partial sets don't help past that cap."
            onNext={() => {
              setPicked(undefined)
              next()
            }}
          />
        </>
      )}
    </div>
  )
}

function DiscardDrill({ hard, hints, onResult }: { hard: boolean; hints: boolean; onResult: (c: boolean) => void }) {
  const make = useCallback(() => discardQuestion(hard), [hard])
  const { q, answered, setAnswered, next } = useQuestion(make)
  const [picked, setPicked] = useState<number>()
  const opts = useMemo(() => discardOptions(toCounts(q.hand), 0, toCounts(q.hand)), [q])
  const best = opts[0]
  const ok = (k?: number) => {
    const o = opts.find((x) => x.kind === k)
    return !!o && o.shanten === best.shanten && o.total === best.total
  }
  const choose = (k: number) => {
    if (answered) return
    setPicked(k)
    setAnswered(true)
    onResult(ok(k))
  }
  const marks = answered ? new Map<number, string>(opts.map((o) => [o.kind, ok(o.kind) ? 'mark-best' : o.kind === picked ? 'mark-bad' : ''])) : undefined
  const chosen = opts.find((o) => o.kind === picked)
  return (
    <div className="drill-body">
      <p className="prompt">You drew your 14th tile. Which one do you discard to keep the most winning chances? (Only tile efficiency counts here: ignore faan.)</p>
      <HandLine hand={q.hand} hints={hints} onPick={choose} marks={marks} />
      {answered && chosen && (
        <>
          <table className="options wide">
            <thead>
              <tr>
                <th>Discard</th>
                <th>Leaves</th>
                <th className="num">Tiles accepted</th>
                <th>Accepted tiles</th>
              </tr>
            </thead>
            <tbody>
              {opts.map((o) => (
                <tr key={o.kind} className={`${ok(o.kind) ? 'is-best' : ''} ${o.kind === picked ? 'is-hover' : ''}`}>
                  <td>
                    <span className="opt-tile">
                      <Tile kind={o.kind} size="xs" /> {tileShort(o.kind)}
                    </span>
                  </td>
                  <td>{o.shanten === 0 ? 'Ready' : `${o.shanten} away`}</td>
                  <td className="num">{o.total}</td>
                  <td className="muted small">{o.accepts.map((a) => tileShort(a.kind)).join(' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <NextBar
            correct={ok(picked)}
            text={
              ok(picked)
                ? `${tileShort(picked!)} keeps you ${best.shanten === 0 ? 'ready' : `${best.shanten} away`} with ${best.total} tiles that help.`
                : chosen.shanten > best.shanten
                  ? `${tileShort(picked!)} breaks a useful shape and moves you further from ready. ${tileShort(best.kind)} keeps ${best.total} tiles live.`
                  : `${tileShort(picked!)} accepts ${chosen.total} tiles; ${tileShort(best.kind)} accepts ${best.total}. Same distance, fewer ways in.`
            }
            onNext={() => {
              setPicked(undefined)
              next()
            }}
          />
        </>
      )}
    </div>
  )
}

function WaitsDrill({ hard, hints, onResult }: { hard: boolean; hints: boolean; onResult: (c: boolean) => void }) {
  const make = useCallback(() => waitsQuestion(hard), [hard])
  const { q, answered, setAnswered, next } = useQuestion(make)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const suit = suitOf(q.hand.find((k) => k < 27) ?? 0)
  const candidates = hard ? Array.from({ length: 9 }, (_, i) => suit * 9 + i) : Array.from({ length: 34 }, (_, i) => i)
  const right = answered && q.waits.length === sel.size && q.waits.every((k) => sel.has(k))
  const check = () => {
    if (answered) return
    setAnswered(true)
    onResult(q.waits.length === sel.size && q.waits.every((k) => sel.has(k)))
  }
  const toggle = (k: number) => {
    if (answered) return
    const n = new Set(sel)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    setSel(n)
  }
  return (
    <div className="drill-body">
      <p className="prompt">This hand is ready. Select every tile that would complete it, then check.</p>
      <HandLine hand={q.hand} hints={hints} />
      <div className={`wait-grid ${hard ? 'one-suit' : ''}`}>
        {candidates.map((k) => {
          const isWait = q.waits.includes(k)
          const cls = answered ? (isWait && sel.has(k) ? 'is-right' : isWait ? 'is-missed' : sel.has(k) ? 'is-wrong' : 'is-dim') : sel.has(k) ? 'is-picked' : ''
          return <Tile key={k} kind={k} size="sm" hint={hints} onClick={() => toggle(k)} className={`pick ${cls}`} />
        })}
      </div>
      {!answered && (
        <button className="btn btn-gold" onClick={check} disabled={!sel.size}>
          Check
        </button>
      )}
      {answered && (
        <>
          <div className="explain-waits">
            {q.waits.map((w) => (
              <WaitExplain key={w} hand={q.hand} wait={w} />
            ))}
          </div>
          <NextBar
            correct={right}
            text={`Waits: ${q.waits.map(tileShort).join(', ')}. Try splitting the hand different ways: each split can leave a different tile missing.`}
            onNext={() => {
              setSel(new Set())
              next()
            }}
          />
        </>
      )}
    </div>
  )
}

function WaitExplain({ hand, wait }: { hand: number[]; wait: number }) {
  const c = toCounts([...hand, wait])
  if (isThirteenOrphans(c)) return <div className="wait-explain">{tileShort(wait)}: Thirteen Orphans</div>
  const d = decompositions(c)[0]
  if (!d) return null
  return (
    <div className="wait-explain">
      <Tile kind={wait} size="sm" />
      <span className="arrow">→</span>
      {d.sets.map((s, i) => (
        <div key={i} className="meld">
          {(s.type === 'chow' ? [s.kind, s.kind + 1, s.kind + 2] : [s.kind, s.kind, s.kind]).map((k, j) => (
            <Tile key={j} kind={k} size="xs" />
          ))}
        </div>
      ))}
      <div className="meld">
        <Tile kind={d.pair} size="xs" />
        <Tile kind={d.pair} size="xs" />
      </div>
    </div>
  )
}

function FaanDrill({ minFaan, hints, onResult }: { minFaan: number; hints: boolean; onResult: (c: boolean) => void }) {
  const make = useCallback(() => faanQuestion(minFaan), [minFaan])
  const { q, answered, setAnswered, next } = useQuestion(make)
  const [picked, setPicked] = useState<number>()
  const choose = (n: number) => {
    if (answered) return
    setPicked(n)
    setAnswered(true)
    onResult(n === q.score.faan)
  }
  const winIdx = q.closed.lastIndexOf(q.winTile)
  return (
    <div className="drill-body">
      <p className="prompt">Score this winning hand. How many faan is it worth? (Limit hands score {LIMIT}.)</p>
      <div className="context-chips">
        <span className="chip-pill">Seat: {WIND_NAMES[q.seatWind]}</span>
        <span className="chip-pill">Round: {WIND_NAMES[q.prevailing]}</span>
        <span className="chip-pill">{q.how === 'self' ? 'Self-drawn' : 'Won on a discard'}</span>
        <span className="chip-pill">{q.flowers.length ? `Flowers: ${q.flowers.map(tileShort).join(' ')}` : 'No flowers'}</span>
      </div>
      <div className="faan-hand">
        <div className="hand">
          {q.closed.map((k, i) => (
            <Tile key={i} kind={k} size="md" hint={hints} className={i === winIdx ? 'is-win-tile' : ''} />
          ))}
        </div>
        {q.melds.length > 0 && (
          <div className="rack-melds">
            <span className="muted small">Claimed</span>
            {q.melds.map((m, i) => (
              <MeldView key={i} m={m} size="md" hint={hints} />
            ))}
          </div>
        )}
        {q.flowers.length > 0 && (
          <div className="flowers">
            {q.flowers.map((k) => (
              <Tile key={k} kind={k} size="sm" />
            ))}
          </div>
        )}
      </div>
      <div className="choice-row numbers">
        {Array.from({ length: LIMIT + 1 }, (_, n) => (
          <button
            key={n}
            className={`choice ${answered && n === q.score.faan ? 'is-right' : ''} ${answered && n === picked && n !== q.score.faan ? 'is-wrong' : ''}`}
            onClick={() => choose(n)}
          >
            {n}
          </button>
        ))}
      </div>
      {answered && (
        <>
          <table className="faan-table">
            <tbody>
              {q.score.items.map((it, i) => (
                <tr key={i}>
                  <td>
                    {it.name} <span className="cn">{it.cn}</span>
                  </td>
                  <td className="num">{it.faan}</td>
                </tr>
              ))}
              <tr className="total">
                <td>{q.score.limit ? 'Limit hand' : 'Total'}</td>
                <td className="num">{q.score.faan}</td>
              </tr>
            </tbody>
          </table>
          <NextBar
            correct={picked === q.score.faan}
            text={
              q.score.faan >= minFaan
                ? `Worth ${q.score.faan} faan: enough to win at a ${minFaan}-faan table.`
                : `Only ${q.score.faan} faan: at a ${minFaan}-faan table you couldn't declare this win.`
            }
            onNext={() => {
              setPicked(undefined)
              next()
            }}
          />
        </>
      )}
    </div>
  )
}
