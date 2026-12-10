import type { ReactNode } from 'react'
import { strategy, type ClaimAdvice, type DiscardAdvice, type DiscardEval, riskLabel, safetyReason, faanOutlook, fmtTiles, type Grade, safestTiles, shantenLabel, threats, tileReason } from '../engine/coach'
import type { Score } from '../engine/scoring'
import { type GameState, HUMAN } from '../engine/table'
import { tileName, tileShort } from '../engine/tiles'
import { pct, type Stats } from '../state/store'
import { Tile, TileRow } from './Tile'

export interface Feedback {
  grade: Grade
  title: string
  lines: string[]
  chosen?: number
  best?: number
}

interface Props {
  s: GameState
  evals?: DiscardEval[]
  advice?: DiscardAdvice
  selfWin?: Score
  claim?: ClaimAdvice
  hover?: number
  quiz: boolean
  peek: boolean
  onPeek: () => void
  onToggleQuiz: () => void
  feedback?: Feedback
  stats: Stats
  onOpenStats: () => void
  onOpenLearn: () => void
}

const GRADE_TEXT: Record<Grade, string> = { correct: 'Great discard', close: 'Close call', mistake: 'Better option available' }

export function CoachPanel(p: Props) {
  const reveal = !p.quiz || p.peek
  const myTurn = p.s.phase === 'act' && p.s.turn === HUMAN
  const d = p.stats.decisions
  const n = d.discard.n + d.claim.n
  const ok = d.discard.correct + d.discard.close + d.claim.correct + d.claim.close
  return (
    <aside className="coach">
      <header className="coach-head">
        <div>
          <div className="eyebrow">Beginner mode</div>
          <h2>Your coach</h2>
        </div>
        <label className="switch small" title="Hide the advice until you act, then get graded">
          <input type="checkbox" checked={p.quiz} onChange={p.onToggleQuiz} />
          <span className="switch-track" />
          <span className="switch-label">Quiz me</span>
        </label>
      </header>

      <div className="coach-body">
        {p.feedback && <FeedbackCard f={p.feedback} />}

        {myTurn && p.evals && p.advice && (reveal ? <TurnCoach {...p} evals={p.evals} advice={p.advice} plan={p.s.phase !== 'over' ? <PlanCard s={p.s} /> : null} /> : <QuizPrompt text="Pick your discard, then I'll grade it." onPeek={p.onPeek} />)}

        {p.claim && (reveal ? <ClaimCoach s={p.s} a={p.claim} /> : <QuizPrompt text="Claim it or pass? Decide, then I'll tell you what I'd do." onPeek={p.onPeek} />)}

        {!myTurn && !p.claim && p.s.phase !== 'over' && <Watching s={p.s} />}

        {p.s.phase !== 'over' && !(myTurn && p.evals && p.advice && reveal) && <PlanCard s={p.s} />}
        {p.s.phase !== 'over' && <DefenseCard s={p.s} reveal={reveal} />}
      </div>

      <footer className="coach-foot">
        <button className="link-btn" onClick={p.onOpenLearn}>
          Rules &amp; faan table
        </button>
        <button className="link-btn" onClick={p.onOpenStats}>
          {n > 0 ? `${pct(ok / n)} good calls · stats` : 'Stats'}
        </button>
      </footer>
    </aside>
  )
}

function FeedbackCard({ f }: { f: Feedback }) {
  return (
    <section className={`coach-card feedback grade-${f.grade}`}>
      <div className="feedback-head">
        <span className={`grade-dot grade-${f.grade}`} />
        <strong>{f.title || GRADE_TEXT[f.grade]}</strong>
      </div>
      {f.grade !== 'correct' && (f.chosen !== undefined || f.best !== undefined) && (
        <div className="feedback-tiles">
          {f.chosen !== undefined && (
            <div>
              <span className="muted small">You</span>
              <Tile kind={f.chosen} size="sm" />
            </div>
          )}
          {f.best !== undefined && f.best !== f.chosen && (
            <div>
              <span className="muted small">Coach</span>
              <Tile kind={f.best} size="sm" />
            </div>
          )}
        </div>
      )}
      <ul className="why">
        {f.lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </section>
  )
}

function QuizPrompt({ text, onPeek }: { text: string; onPeek: () => void }) {
  return (
    <section className="coach-card quiz-prompt">
      <div className="eyebrow">Quiz</div>
      <p>{text}</p>
      <button className="btn btn-ghost btn-sm" onClick={onPeek}>
        Show me the answer
      </button>
    </section>
  )
}

function TurnCoach({ s, evals, advice, selfWin, hover, plan }: Props & { evals: DiscardEval[]; advice: DiscardAdvice; plan: ReactNode }) {
  const best = advice.pick
  const showRisk = advice.threat >= 0.6
  const top = [best, ...evals.filter((e) => e.kind !== best.kind)].slice(0, showRisk ? 4 : 3)
  const hovered = hover !== undefined ? evals.find((e) => e.kind === hover) : undefined
  const focus = hovered ?? best
  const now = advice.fastest.shanten
  const ready = focus.waits && focus.effShanten === 0
  const st = strategy(s, HUMAN)
  const onPlan = evals.find((e) => st.dump.includes(e.kind) && e.effShanten === focus.effShanten && e.metric >= focus.metric * 0.8)
  const planNote = st.dump.includes(focus.kind)
    ? `Fits your plan (${st.title}): it's a tile you want gone.`
    : onPlan && advice.mode === 'attack' && focus.effShanten > 0
      ? `Plan option: ${tileShort(onPlan.kind)} is nearly as fast and moves you toward ${st.title}.`
      : undefined
  return (
    <>
      {selfWin && (
        <section className="coach-card hero win-hero">
          <span className="eyebrow">You can win</span>
          <strong className="big-call">Declare Mahjong!</strong>
          <p>
            Your hand is complete for <b>{selfWin.faan} faan</b> ({selfWin.items.map((i) => i.name).join(', ')}).
          </p>
        </section>
      )}
      {advice.mode !== 'attack' && (
        <section className={`coach-card mode-card mode-${advice.mode}`}>
          <span className="eyebrow">{advice.mode === 'defend' ? 'Defend' : 'Play it safe'}</span>
          <p>{advice.reason}</p>
        </section>
      )}
      <section className="coach-card hero">
        <div className="status-line">
          <span className={`shanten-pill s${Math.min(Math.max(now, 0), 3)}`}>{now <= 0 ? 'Ready' : `${now} away`}</span>
          <span className="muted small">after the fastest discard</span>
        </div>
        <div className="best-move">
          <span className="eyebrow">{hovered && hovered.kind !== best.kind ? `If you discard ${tileShort(hovered.kind)}` : advice.mode === 'attack' ? 'Best discard' : 'Safest discard'}</span>
          <div className="best-row">
            <Tile kind={focus.kind} size="md" />
            <div>
              <strong>{tileName(focus.kind)}</strong>
              <div className="muted small">{shantenLabel(focus.shanten)}</div>
              <div className="metric">
                {ready ? `${fmtTiles(focus.winTiles ?? 0)} win for you` : `Accepts ${focus.total} tiles (${focus.accepts.length} kinds)`}
              </div>
            </div>
          </div>
        </div>
        <ul className="why">
          <li>{advice.mode !== 'attack' ? safetyReason(s, HUMAN, focus.kind) : tileReason(s, HUMAN, focus.kind)}.</li>
          {planNote && <li>{planNote}</li>}
          {showRisk && <li className={focus.danger >= 0.4 ? 'neg' : ''}>Deal-in risk: {riskLabel(focus.danger).toLowerCase()}.</li>}
          {hovered && hovered.kind !== best.kind && <li>Best is {tileShort(best.kind)}: {best.effShanten === 0 ? `${fmtTiles(best.winTiles ?? 0)} to win` : `accepts ${best.total}`}.</li>}
          {focus.shanten === 0 && focus.effShanten > 0 && <li>Ready, but no wait reaches the {s.rules.minFaan}-faan minimum yet.</li>}
        </ul>
        {ready ? (
          <WaitList waits={focus.waits!} min={s.rules.minFaan} />
        ) : (
          focus.accepts.length > 0 && (
            <div className="accepts">
              <span className="muted small">Tiles that improve it</span>
              <div className="accept-row">
                {focus.accepts.map((a) => (
                  <div key={a.kind} className={`accept ${a.left === 0 ? 'is-dead' : ''}`}>
                    <Tile kind={a.kind} size="xs" />
                    <span>{a.left}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </section>
      {plan}
      <section className="coach-card">
        <h3>Your options</h3>
        <table className="options">
          <thead>
            <tr>
              <th>Discard</th>
              <th>Leaves</th>
              <th className="num">Tiles</th>
              {showRisk && <th>Risk</th>}
            </tr>
          </thead>
          <tbody>
            {top.map((e, i) => (
              <tr key={e.kind} className={`${i === 0 ? 'is-best' : ''} ${hover === e.kind ? 'is-hover' : ''}`}>
                <td>
                  <span className="opt-tile">
                    <Tile kind={e.kind} size="xs" /> {tileShort(e.kind)}
                  </span>
                </td>
                <td>{e.effShanten === 0 ? 'Ready' : e.shanten === 0 ? 'Ready (no faan)' : `${e.shanten} away`}</td>
                <td className="num">{e.effShanten === 0 ? `${Math.round((e.winTiles ?? 0) * 10) / 10} win` : e.total}</td>
                {showRisk && <td className={`risk risk-${riskLabel(e.danger).split(' ')[0].toLowerCase()}`}>{riskLabel(e.danger)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Hover a tile in your hand to see what discarding it does.</p>
      </section>
    </>
  )
}

function WaitList({ waits, min }: { waits: NonNullable<DiscardEval['waits']>; min: number }) {
  return (
    <div className="waits">
      <span className="muted small">Your waits</span>
      {waits.map((w) => (
        <div key={w.kind} className={`wait ${w.okDiscard ? '' : w.okSelf ? 'is-self' : 'is-bad'}`}>
          <Tile kind={w.kind} size="xs" />
          <span>{w.left} left</span>
          <span className="wait-faan">
            {w.okDiscard ? `${w.faanDiscard} faan · ${w.faanSelf} self-drawn` : w.okSelf ? `self-draw only (${w.faanSelf} faan)` : `only ${w.faanSelf} faan: below ${min}`}
          </span>
        </div>
      ))}
    </div>
  )
}

function ClaimCoach({ s, a }: { s: GameState; a: ClaimAdvice }) {
  const k = s.phase === 'robkong' ? s.robKong!.kind : s.lastDiscard!.kind
  const best = a.best === 'pass' ? 'Pass' : a.options.find((o) => o.claim.type === (a.best as { type: string }).type)?.label
  return (
    <section className="coach-card hero">
      <span className="eyebrow">{s.phase === 'robkong' ? 'Rob the kong?' : `${s.players[s.lastDiscard!.from].name} discarded`}</span>
      <div className="best-row">
        <Tile kind={k} size="md" />
        <div>
          <span className="muted small">I'd say</span>
          <strong className="big-call">{best}</strong>
        </div>
      </div>
      <ul className="why">
        {a.reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </section>
  )
}

function Watching({ s }: { s: GameState }) {
  const ld = s.lastDiscard
  return (
    <section className="coach-card">
      <h3>{s.players[s.turn].name}'s turn</h3>
      {ld ? (
        <p className="muted">
          Last discard: {tileName(ld.kind)} from {s.players[ld.from].name}. Note what each player throws away: it tells you which suits they're not collecting.
        </p>
      ) : (
        <p className="muted">Watch the discards: tiles that are already out can't be part of anyone's hand.</p>
      )}
    </section>
  )
}

function PlanCard({ s }: { s: GameState }) {
  const o = faanOutlook(s, HUMAN)
  const st = strategy(s, HUMAN)
  const min = s.rules.minFaan
  return (
    <section className="coach-card plan-card">
      <div className="plan-head">
        <div>
          <span className="eyebrow">Long-term plan</span>
          <h3 className="plan-title">{st.title}</h3>
        </div>
        <span className={`faan-meter ${o.secured >= min ? 'is-ok' : ''}`} title="Faan locked in vs. the table minimum">
          {o.secured} / {min} faan
        </span>
      </div>
      <div className="plan-label">Why</div>
      <ul className="why">
        {st.why.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      <div className="plan-label">How</div>
      <ol className="plan-steps">
        {st.steps.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ol>
      {st.dump.length > 0 && (
        <div className="plan-dump">
          <span className="muted small">Get rid of</span>
          <TileRow kinds={st.dump} size="xs" />
        </div>
      )}
      <details className="plan-sources">
        <summary className="muted small">All faan sources</summary>
        <ul className="plan">
          {o.lines.map((l, i) => (
            <li key={i} className={l.secured ? 'is-secured' : ''}>
              <span className="plan-faan">+{l.faan}</span>
              <div>
                <strong>{l.label}</strong>
                <span className="muted small">{l.detail}</span>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

function DefenseCard({ s, reveal }: { s: GameState; reveal: boolean }) {
  const t = threats(s, HUMAN)
  if (!t.length) return null
  const safe = s.turn === HUMAN && s.phase === 'act' ? safestTiles(s, HUMAN) : []
  return (
    <section className="coach-card defense">
      <h3>Defense</h3>
      <ul className="why">
        {t.map((x, i) => (
          <li key={i} className={x.level === 'danger' ? 'neg' : ''}>
            {x.note}
          </li>
        ))}
      </ul>
      {reveal && safe.length > 0 && (
        <div className="accepts">
          <span className="muted small">Safest to throw (left = safest)</span>
          <div className="accept-row">
            {safe.slice(0, 6).map((x) => (
              <div key={x.kind} className="accept">
                <Tile kind={x.kind} size="xs" />
                <span className={x.danger > 0.45 ? 'neg' : x.danger < 0.15 ? 'pos' : ''}>{Math.round(x.danger * 100)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
