import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CoachPanel, type Feedback } from './components/CoachPanel'
import { Drills } from './components/Drills'
import { Learn } from './components/Learn'
import { ResultPanel, SettingsModal, StatsModal, Toggle } from './components/Modals'
import { Felt, handOrder, type TileMark } from './components/Table'
import { Tile } from './components/Tile'
import { adviseDiscard, claimAdvice, claimLabel, evaluateDiscards, fmtTiles, gradeAdvice, riskLabel, safetyReason, tileReason } from './engine/coach'
import { gameReducer, newGame, waitingOnHuman } from './engine/game'
import type { DrillId } from './engine/quiz'
import { canWin, type Claim, claimOptions, type GameState, HUMAN, kongOptions, robOptions } from './engine/table'
import { tileName, tileShort } from './engine/tiles'
import {
  DEFAULT_PREFS,
  emptyStats,
  loadJSON,
  type Prefs,
  recordDecision,
  recordDrill,
  saveJSON,
  SPEED_MS,
  type Stats,
} from './state/store'

const GAME_KEY = 'mj.game.v1'
const PREFS_KEY = 'mj.prefs.v1'
const STATS_KEY = 'mj.stats.v1'

type Tab = 'play' | 'drills' | 'learn'

function loadGame(prefs: Prefs): GameState {
  try {
    const raw = localStorage.getItem(GAME_KEY)
    if (raw) {
      const g = JSON.parse(raw) as GameState
      if (g.v === 1 && g.players?.length === 4) return g
    }
  } catch {
    /* fall through to a fresh game */
  }
  return newGame(prefs.rules)
}

export function App() {
  const [prefs, setPrefs] = useState<Prefs>(() => loadJSON(PREFS_KEY, DEFAULT_PREFS))
  const [s, dispatch] = useReducer(gameReducer, prefs, loadGame)
  const [stats, setStats] = useState<Stats>(() => {
    const st = loadJSON(STATS_KEY, emptyStats())
    return { ...st, drills: { ...emptyStats().drills, ...st.drills } }
  })
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('mj.tab') as Tab) || 'play')
  const [modal, setModal] = useState<'stats' | 'settings'>()
  const [feedback, setFeedback] = useState<Feedback>()
  const [peek, setPeek] = useState(false)
  const [hover, setHover] = useState<number>()
  const [selected, setSelected] = useState<number>()
  const [tally, setTally] = useState({ n: 0, good: 0 })

  useEffect(() => saveJSON(GAME_KEY, s), [s])
  useEffect(() => saveJSON(PREFS_KEY, prefs), [prefs])
  useEffect(() => saveJSON(STATS_KEY, stats), [stats])
  useEffect(() => {
    try {
      localStorage.setItem('mj.tab', tab)
    } catch {
      /* ignore */
    }
  }, [tab])
  useEffect(() => {
    if (s.rules.minFaan !== prefs.rules.minFaan) dispatch({ type: 'SET_RULES', rules: prefs.rules })
  }, [prefs.rules, s.rules.minFaan])

  const myTurn = s.phase === 'act' && s.turn === HUMAN
  const claimOpts = useMemo(() => (s.phase === 'robkong' ? robOptions(s, HUMAN) : claimOptions(s, HUMAN)), [s])
  const claimWindow = claimOpts.length > 0 && s.humanClaim === undefined
  const evals = useMemo(() => (myTurn ? evaluateDiscards(s, HUMAN) : undefined), [s, myTurn])
  const advice = useMemo(() => (evals ? adviseDiscard(s, HUMAN, evals) : undefined), [s, evals])
  const selfWin = useMemo(() => (myTurn && !s.mustDiscard ? canWin(s, HUMAN, 'self') : undefined), [s, myTurn])
  const kongs = useMemo(() => kongOptions(s, HUMAN), [s])
  const claimTip = useMemo(() => (claimWindow ? claimAdvice(s, HUMAN) : undefined), [s, claimWindow])
  const reveal = prefs.beginner && (!prefs.quiz || peek)

  // A new decision point hides the advice again in quiz mode.
  useEffect(() => setPeek(false), [myTurn, claimWindow, s.players[HUMAN].hand.length])
  useEffect(() => setSelected(undefined), [myTurn, s.players[HUMAN].hand.length])

  // Bots move on a timer; the game waits whenever it's the human's call.
  useEffect(() => {
    if (tab !== 'play' || modal || waitingOnHuman(s)) return
    const base = SPEED_MS[prefs.speed]
    const t = setTimeout(() => dispatch({ type: 'STEP' }), s.phase === 'claims' ? base * 0.75 : base)
    return () => clearTimeout(t)
  }, [s, tab, modal, prefs.speed])

  // Count each finished hand once, even across reloads.
  const handKey = `${s.handNo}:${s.players.map((p) => p.points).join(',')}`
  const counted = useRef(s.phase === 'over' ? handKey : '')
  useEffect(() => {
    if (s.phase !== 'over' || !s.result || counted.current === handKey) return
    counted.current = handKey
    const r = s.result
    setStats((st) => ({
      ...st,
      hands: st.hands + 1,
      wins: st.wins + (r.winner === HUMAN ? 1 : 0),
      selfDraws: st.selfDraws + (r.winner === HUMAN && r.how === 'self' ? 1 : 0),
      dealIns: st.dealIns + (r.winner !== undefined && r.from === HUMAN ? 1 : 0),
      draws: st.draws + (r.winner === undefined ? 1 : 0),
      faanWon: st.faanWon + (r.winner === HUMAN ? r.score!.faan : 0),
      points: st.points + r.payments[HUMAN],
    }))
  }, [s.phase, s.result, handKey])

  const log = useCallback((d: Parameters<typeof recordDecision>[1], f: Feedback) => {
    setStats((st) => recordDecision(st, d))
    setTally((t) => ({ n: t.n + 1, good: t.good + (d.grade !== 'mistake' ? 1 : 0) }))
    setFeedback(f)
  }, [])

  const discard = useCallback(
    (k: number) => {
      if (!myTurn || !evals || !advice) return
      const g = gradeAdvice(advice, evals, k)
      const { chosen, best } = g
      const lines: string[] = []
      let grade = g.grade
      if (selfWin) {
        grade = 'mistake'
        lines.push(`You had a complete hand worth ${selfWin.faan} faan. Declare Mahjong instead of discarding.`)
      } else if (advice.mode !== 'attack') {
        if (g.grade === 'correct') lines.push(`${tileShort(k)} was ${riskLabel(chosen.danger).toLowerCase()}. ${advice.reason}`)
        else {
          lines.push(`${tileShort(k)} is ${riskLabel(chosen.danger).toLowerCase()} right now. ${tileShort(best.kind)} was ${riskLabel(best.danger).toLowerCase()}: ${safetyReason(s, HUMAN, best.kind)}.`)
          lines.push(advice.reason)
        }
      } else if (g.grade === 'correct') {
        lines.push(
          chosen.effShanten === 0
            ? `${tileShort(k)} leaves you ready with ${fmtTiles(chosen.winTiles ?? 0)} that win.`
            : `${tileShort(k)} keeps you ${chosen.shanten} away with ${chosen.total} tiles that help.`,
        )
      } else {
        lines.push(
          chosen.effShanten > best.effShanten
            ? `${tileShort(k)} moved you further from a winnable hand. ${tileShort(best.kind)} kept you ${best.effShanten === 0 ? 'ready' : `${best.shanten} away`}.`
            : best.effShanten === 0
              ? `${tileShort(k)} leaves ${fmtTiles(chosen.winTiles ?? 0)} to win; ${tileShort(best.kind)} would leave ${fmtTiles(best.winTiles ?? 0)}.`
              : `${tileShort(k)} accepts ${chosen.total} tiles; ${tileShort(best.kind)} accepts ${best.total}.`,
        )
        lines.push(`${tileReason(s, HUMAN, best.kind)}.`)
      }
      log(
        { t: Date.now(), kind: 'discard', label: `Discarded ${tileName(k)}`, note: lines[0], grade },
        { grade, title: '', lines, chosen: k, best: best.kind },
      )
      setHover(undefined)
      dispatch({ type: 'DISCARD', kind: k })
    },
    [myTurn, evals, advice, selfWin, log, s],
  )

  const claim = useCallback(
    (c: Claim | 'pass') => {
      if (!claimWindow) return
      const a = claimAdvice(s, HUMAN)
      if (a) {
        const bestType = a.best === 'pass' ? 'pass' : a.best.type
        const myType = c === 'pass' ? 'pass' : c.type
        const grade = bestType === myType ? 'correct' : bestType === 'win' ? 'mistake' : 'close'
        const bestLabel = a.best === 'pass' ? 'Pass' : claimLabel(a.best)
        const lines =
          grade === 'correct'
            ? a.reasons.slice(0, 2)
            : grade === 'mistake'
              ? ['You passed up a winning tile.', ...a.reasons.slice(0, 1)]
              : [`I'd have chosen ${bestLabel}. Claims are judgment calls; here's my reasoning:`, ...a.reasons.slice(0, 2)]
        const k = s.phase === 'robkong' ? s.robKong!.kind : s.lastDiscard!.kind
        log(
          { t: Date.now(), kind: 'claim', label: `${c === 'pass' ? 'Passed on' : claimLabel(c)} ${tileName(k)}`, note: lines[0], grade },
          { grade, title: grade === 'correct' ? 'Good call' : grade === 'close' ? 'Judgment call' : 'Missed win', lines },
        )
      }
      dispatch({ type: 'CLAIM', claim: c })
    },
    [claimWindow, s, log],
  )

  const nextHand = useCallback(() => {
    setFeedback(undefined)
    setTally({ n: 0, good: 0 })
    dispatch({ type: 'NEXT_HAND' })
  }, [])

  // Keyboard.
  useEffect(() => {
    if (tab !== 'play') return
    const onKey = (e: KeyboardEvent) => {
      if (modal || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (s.phase === 'over') {
        if (k === 'enter' || k === ' ') {
          e.preventDefault()
          nextHand()
        }
        return
      }
      if (claimWindow) {
        const find = (t: Claim['type']) => claimOpts.find((o) => o.type === t)
        const map: Record<string, Claim | undefined> = { w: find('win'), p: find('pung'), k: find('kong'), c: find('chow') }
        if (map[k]) claim(map[k]!)
        if (k === ' ' || k === 'escape') {
          e.preventDefault()
          claim('pass')
        }
        return
      }
      if (myTurn) {
        const order = handOrder(s)
        if (k === 'w' && selfWin) dispatch({ type: 'WIN' })
        if (k === 'k' && kongs[0]) dispatch({ type: 'KONG', kind: kongs[0].kind })
        if (k === 'arrowleft' || k === 'arrowright') {
          e.preventDefault()
          setSelected((i) => {
            const cur = i ?? order.length
            return (cur + (k === 'arrowleft' ? -1 : 1) + order.length) % order.length
          })
        }
        if ((k === 'enter' || k === ' ') && selected !== undefined) {
          e.preventDefault()
          discard(order[selected])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab, modal, s, claimWindow, claimOpts, claim, myTurn, selfWin, kongs, selected, discard, nextHand])

  const marks = useMemo(() => {
    if (!evals || !advice || !reveal) return undefined
    const m = new Map<number, TileMark>()
    for (const e of evals) {
      const g = gradeAdvice(advice, evals, e.kind).grade
      const label = e.kind === advice.pick.kind ? (advice.mode === 'attack' ? 'Best' : 'Safe') : undefined
      m.set(e.kind, { tone: g === 'correct' ? 'best' : g === 'close' ? 'close' : e.effShanten > advice.pick.effShanten || advice.mode !== 'attack' ? 'bad' : 'ok', label })
    }
    return m
  }, [evals, advice, reveal])

  const onDrill = useCallback((id: DrillId, correct: boolean) => setStats((st) => recordDrill(st, id, correct)), [])

  const me = s.players[HUMAN]
  const recap = tally.n ? `Coach: ${tally.good} of ${tally.n} of your calls this hand were good.` : undefined

  return (
    <div className={`app ${prefs.beginner && tab === 'play' ? 'with-coach' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">雀</span>
          <span className="brand-name">Sparrow</span>
          <span className="brand-sub">mahjong school</span>
        </div>
        <nav className="tabs">
          {(['play', 'drills', 'learn'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
              {t === 'play' ? 'Play' : t === 'drills' ? 'Drills' : 'Learn'}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <div className="bankroll">
            <span className="muted small">Points</span>
            <span className="bankroll-amt">{me.points.toLocaleString()}</span>
          </div>
          <Toggle on={prefs.beginner} onChange={(v) => setPrefs((p) => ({ ...p, beginner: v }))} label="Beginner mode" />
          <button className="icon-btn" onClick={() => setModal('stats')} title="Your progress">
            ◔
          </button>
          <button className="icon-btn" onClick={() => setModal('settings')} title="Settings">
            ⚙
          </button>
        </div>
      </header>

      {tab === 'play' && (
        <main className="main">
          <div className="table-wrap">
            <Felt
              s={s}
              showBots={prefs.showBots}
              banner={s.phase === 'over' && s.result ? <ResultPanel s={s} onNext={nextHand} recap={recap} /> : undefined}
              hints={prefs.hints}
              marks={marks}
              selected={selected}
              canDiscard={myTurn}
              onDiscard={discard}
              onHover={setHover}
            />
            <ActionBar
              s={s}
              myTurn={myTurn}
              claimOpts={claimWindow ? claimOpts : []}
              selfWin={!!selfWin}
              selfWinFaan={selfWin?.faan}
              kongs={kongs}
              recommended={reveal && claimTip ? claimTip.best : undefined}
              onWin={() => dispatch({ type: 'WIN' })}
              onKong={(k) => dispatch({ type: 'KONG', kind: k })}
              onClaim={claim}
            />
          </div>
          {prefs.beginner && (
            <CoachPanel
              s={s}
              evals={evals}
              selfWin={selfWin}
              claim={claimTip}
              advice={advice}
              hover={hover}
              quiz={prefs.quiz}
              peek={peek}
              onPeek={() => setPeek(true)}
              onToggleQuiz={() => setPrefs((p) => ({ ...p, quiz: !p.quiz }))}
              feedback={feedback}
              stats={stats}
              onOpenStats={() => setModal('stats')}
              onOpenLearn={() => setTab('learn')}
            />
          )}
        </main>
      )}
      {tab === 'drills' && <Drills stats={stats} minFaan={prefs.rules.minFaan} hints={prefs.hints} onResult={onDrill} />}
      {tab === 'learn' && <Learn />}

      {modal === 'stats' && <StatsModal stats={stats} onClose={() => setModal(undefined)} onReset={() => setStats(emptyStats())} />}
      {modal === 'settings' && (
        <SettingsModal
          prefs={prefs}
          onChange={setPrefs}
          onClose={() => setModal(undefined)}
          onNewGame={() => {
            setFeedback(undefined)
            dispatch({ type: 'NEW_GAME' })
            setModal(undefined)
          }}
        />
      )}
    </div>
  )
}

function ActionBar({
  s,
  myTurn,
  claimOpts,
  selfWin,
  selfWinFaan,
  kongs,
  recommended,
  onWin,
  onKong,
  onClaim,
}: {
  s: GameState
  myTurn: boolean
  claimOpts: Claim[]
  selfWin: boolean
  selfWinFaan?: number
  kongs: { kind: number; added: boolean }[]
  recommended?: Claim | 'pass'
  onWin: () => void
  onKong: (k: number) => void
  onClaim: (c: Claim | 'pass') => void
}) {
  const rec = (c: Claim | 'pass') =>
    recommended !== undefined && (recommended === 'pass' ? c === 'pass' : c !== 'pass' && c.type === recommended.type && (c.start === undefined || c.start === recommended.start))
  if (claimOpts.length) {
    const k = s.phase === 'robkong' ? s.robKong!.kind : s.lastDiscard!.kind
    const from = s.phase === 'robkong' ? s.robKong!.seat : s.lastDiscard!.from
    return (
      <div className="action-bar is-claim">
        <div className="claim-tile">
          <Tile kind={k} size="sm" />
          <span className="prompt-text">
            {s.players[from].name} {s.phase === 'robkong' ? 'is adding to a kong:' : 'discarded'} {tileName(k)}
          </span>
        </div>
        <div className="action-btns">
          {claimOpts.map((c, i) => (
            <button key={i} className={`btn ${c.type === 'win' ? 'btn-gold' : 'btn-claim'} ${rec(c) ? 'is-rec' : ''}`} onClick={() => onClaim(c)}>
              {claimLabel(c)}
              <kbd>{c.type === 'win' ? 'W' : c.type === 'pung' ? 'P' : c.type === 'kong' ? 'K' : 'C'}</kbd>
            </button>
          ))}
          <button className={`btn btn-ghost ${rec('pass') ? 'is-rec' : ''}`} onClick={() => onClaim('pass')}>
            Pass <kbd>Space</kbd>
          </button>
        </div>
      </div>
    )
  }
  if (myTurn)
    return (
      <div className="action-bar">
        <span className="prompt-text">{s.mustDiscard ? 'Discard a tile to finish your claim' : 'Your turn: pick a tile to discard'}</span>
        <div className="action-btns">
          {kongs.map((kg) => (
            <button key={kg.kind} className="btn btn-claim" onClick={() => onKong(kg.kind)}>
              Kong {tileShort(kg.kind)}
              <kbd>K</kbd>
            </button>
          ))}
          {selfWin && (
            <button className="btn btn-gold pulse" onClick={onWin}>
              Mahjong! {selfWinFaan} faan <kbd>W</kbd>
            </button>
          )}
        </div>
      </div>
    )
  return (
    <div className="action-bar is-idle">
      <span className="prompt-text is-waiting">{s.phase === 'over' ? 'Hand over' : `${s.players[s.turn].name} is playing…`}</span>
    </div>
  )
}
