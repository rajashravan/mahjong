import { type ReactNode, useEffect } from 'react'
import { DRILLS } from '../engine/quiz'
import type { GameState } from '../engine/table'
import { HUMAN } from '../engine/table'
import { WIND_NAMES } from '../engine/tiles'
import { pct, type Prefs, type Stats } from '../state/store'
import { MeldView } from './Table'
import { Tile } from './Tile'

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" />
      <span className="switch-label">{label}</span>
    </label>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function StatsModal({ stats, onClose, onReset }: { stats: Stats; onClose: () => void; onReset: () => void }) {
  const d = stats.decisions
  const rate = (x: { n: number; correct: number; close: number }) => (x.n ? pct((x.correct + x.close) / x.n) : '–')
  return (
    <Modal title="Your progress" onClose={onClose} wide>
      <div className="stat-grid">
        <Stat label="Hands played" value={stats.hands} />
        <Stat label="Win rate" value={stats.hands ? pct(stats.wins / stats.hands) : '–'} sub={`${stats.wins} wins · ${stats.selfDraws} self-drawn`} />
        <Stat label="Deal-in rate" value={stats.hands ? pct(stats.dealIns / stats.hands) : '–'} sub="Hands you lost on your own discard" tone={stats.hands && stats.dealIns / stats.hands > 0.18 ? 'neg' : undefined} />
        <Stat label="Avg faan per win" value={stats.wins ? (stats.faanWon / stats.wins).toFixed(1) : '–'} />
        <Stat label="Discard accuracy" value={rate(d.discard)} sub={`${d.discard.n} graded discards`} />
        <Stat label="Claim calls" value={rate(d.claim)} sub={`${d.claim.n} graded claims`} />
        <Stat label="Best streak" value={stats.bestStreak} sub={`Current: ${stats.streak}`} />
        <Stat label="Points" value={stats.points > 0 ? `+${stats.points}` : stats.points} tone={stats.points < 0 ? 'neg' : stats.points > 0 ? 'pos' : undefined} />
      </div>
      <p className="muted small">
        Strong Hong Kong players win roughly 25–30% of hands at a four-player table and deal in under 15%. Win rate rises with tile efficiency; deal-in rate drops with defense.
      </p>
      <h3>Drills</h3>
      <div className="drill-stats">
        {DRILLS.map((x) => {
          const st = stats.drills[x.id]
          return (
            <div key={x.id} className="drill-stat">
              <span>{x.title}</span>
              <span className="muted">{st?.n ? `${pct(st.correct / st.n)} of ${st.n}` : 'Not tried'}</span>
              <span className="muted small">best streak {st?.best ?? 0}</span>
            </div>
          )
        })}
      </div>
      {stats.mistakes.length > 0 && (
        <>
          <h3>Recent misses</h3>
          <ul className="mistakes">
            {stats.mistakes.slice(0, 12).map((m) => (
              <li key={m.t}>
                <strong>{m.label}</strong>
                <span className="muted small">{m.note}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={() => confirm('Reset all progress?') && onReset()}>
          Reset progress
        </button>
      </div>
    </Modal>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: 'pos' | 'neg' }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <strong className={tone}>{value}</strong>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

export function SettingsModal({
  prefs,
  onChange,
  onClose,
  onNewGame,
}: {
  prefs: Prefs
  onChange: (p: Prefs) => void
  onClose: () => void
  onNewGame: () => void
}) {
  const set = (patch: Partial<Prefs>) => onChange({ ...prefs, ...patch })
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="setting">
        <div>
          <strong>Minimum faan to win</strong>
          <p className="muted small">Hong Kong tables usually play 3. Start at 0 or 1 while you learn the flow of the game.</p>
        </div>
        <div className="seg">
          {[0, 1, 3].map((n) => (
            <button key={n} className={prefs.rules.minFaan === n ? 'is-on' : ''} onClick={() => set({ rules: { ...prefs.rules, minFaan: n } })}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <div>
          <strong>Game speed</strong>
          <p className="muted small">How long the other players take per move.</p>
        </div>
        <div className="seg">
          {(['slow', 'normal', 'fast'] as const).map((sp) => (
            <button key={sp} className={prefs.speed === sp ? 'is-on' : ''} onClick={() => set({ speed: sp })}>
              {sp}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <div>
          <strong>Tile labels</strong>
          <p className="muted small">Small English labels under your tiles (3B = 3 Bamboo, 7C = 7 Characters, 5D = 5 Dots).</p>
        </div>
        <Toggle on={prefs.hints} onChange={(v) => set({ hints: v })} label="" />
      </div>
      <div className="setting">
        <div>
          <strong>Show everyone's hands</strong>
          <p className="muted small">Study mode: play with the other hands face up to see how they build.</p>
        </div>
        <Toggle on={prefs.showBots} onChange={(v) => set({ showBots: v })} label="" />
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={() => confirm('Start a new game? Scores reset to 500 each.') && onNewGame()}>
          New game
        </button>
      </div>
    </Modal>
  )
}

export function ResultPanel({ s, onNext, recap }: { s: GameState; onNext: () => void; recap?: string }) {
  const r = s.result!
  const w = r.winner
  const title = w === undefined ? 'Draw: the wall ran out' : w === HUMAN ? 'You win!' : `${s.players[w].name} wins`
  const sub =
    w === undefined
      ? 'Nobody completed a hand. The dealer keeps the deal.'
      : r.how === 'self'
        ? 'Self-drawn: everyone pays.'
        : r.how === 'rob'
          ? `Robbed ${s.players[r.from!].name}'s kong.`
          : `On ${r.from === HUMAN ? 'your' : `${s.players[r.from!].name}'s`} discard.`
  const winner = w !== undefined ? s.players[w] : undefined
  return (
    <div className="result-backdrop">
      <div className={`result ${w === HUMAN ? 'is-win' : r.from === HUMAN ? 'is-loss' : ''}`}>
        <div className="eyebrow">
          Hand {s.handNo} · {WIND_NAMES[s.prevailing]} round
        </div>
        <h2>{title}</h2>
        <p className="muted">{sub}</p>
        {winner && r.score && (
          <>
            <div className="result-hand">
              {[...winner.hand]
                .sort((a, b) => a - b)
                .map((k, i) => (
                  <Tile key={i} kind={k} size="sm" className={k === r.winTile ? 'is-win-tile' : ''} />
                ))}
              {winner.melds.map((m, i) => (
                <MeldView key={i} m={m} size="sm" />
              ))}
              {winner.flowers.map((k) => (
                <Tile key={k} kind={k} size="sm" />
              ))}
            </div>
            <table className="faan-table">
              <tbody>
                {r.score.items.map((it, i) => (
                  <tr key={i}>
                    <td>
                      {it.name} <span className="cn">{it.cn}</span>
                    </td>
                    <td className="num">{it.faan}</td>
                  </tr>
                ))}
                <tr className="total">
                  <td>{r.score.limit ? 'Limit hand' : 'Total'}</td>
                  <td className="num">{r.score.faan} faan</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
        <div className="payments">
          {s.players.map((p, i) => (
            <div key={i} className="payment">
              <span>{i === HUMAN ? 'You' : p.name}</span>
              <strong className={r.payments[i] > 0 ? 'pos' : r.payments[i] < 0 ? 'neg' : 'muted'}>
                {r.payments[i] > 0 ? '+' : ''}
                {r.payments[i]}
              </strong>
            </div>
          ))}
        </div>
        {recap && <p className="recap">{recap}</p>}
        <button className="btn btn-gold" onClick={onNext} autoFocus>
          Next hand <kbd>Enter</kbd>
        </button>
      </div>
    </div>
  )
}
