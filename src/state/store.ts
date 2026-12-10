import type { Grade } from '../engine/coach'
import type { DrillId } from '../engine/quiz'
import { DEFAULT_RULES, type Rules } from '../engine/table'

export interface Prefs {
  beginner: boolean
  quiz: boolean
  hints: boolean
  showBots: boolean
  speed: 'slow' | 'normal' | 'fast'
  rules: Rules
}

export const DEFAULT_PREFS: Prefs = { beginner: true, quiz: false, hints: true, showBots: false, speed: 'normal', rules: DEFAULT_RULES }

export const SPEED_MS = { slow: 1100, normal: 650, fast: 260 } as const

export interface Decision {
  t: number
  kind: 'discard' | 'claim'
  label: string
  note: string
  grade: Grade
}

export interface DrillStats {
  n: number
  correct: number
  streak: number
  best: number
}

export interface Stats {
  decisions: { discard: { n: number; correct: number; close: number }; claim: { n: number; correct: number; close: number } }
  mistakes: Decision[]
  streak: number
  bestStreak: number
  hands: number
  wins: number
  selfDraws: number
  dealIns: number
  draws: number
  faanWon: number
  points: number
  drills: Record<DrillId, DrillStats>
}

const emptyDrill = (): DrillStats => ({ n: 0, correct: 0, streak: 0, best: 0 })

export function emptyStats(): Stats {
  return {
    decisions: { discard: { n: 0, correct: 0, close: 0 }, claim: { n: 0, correct: 0, close: 0 } },
    mistakes: [],
    streak: 0,
    bestStreak: 0,
    hands: 0,
    wins: 0,
    selfDraws: 0,
    dealIns: 0,
    draws: 0,
    faanWon: 0,
    points: 0,
    drills: { names: emptyDrill(), discard: emptyDrill(), waits: emptyDrill(), faan: emptyDrill(), shanten: emptyDrill() },
  }
}

export function recordDecision(s: Stats, d: Decision): Stats {
  const ok = d.grade !== 'mistake'
  const cat = s.decisions[d.kind]
  const streak = ok ? s.streak + 1 : 0
  return {
    ...s,
    decisions: {
      ...s.decisions,
      [d.kind]: { n: cat.n + 1, correct: cat.correct + (d.grade === 'correct' ? 1 : 0), close: cat.close + (d.grade === 'close' ? 1 : 0) },
    },
    mistakes: d.grade === 'mistake' ? [d, ...s.mistakes].slice(0, 40) : s.mistakes,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
  }
}

export function recordDrill(s: Stats, id: DrillId, correct: boolean): Stats {
  const d = s.drills[id] ?? emptyDrill()
  const streak = correct ? d.streak + 1 : 0
  return { ...s, drills: { ...s.drills, [id]: { n: d.n + 1, correct: d.correct + (correct ? 1 : 0), streak, best: Math.max(d.best, streak) } } }
}

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

export function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: progress just won't persist */
  }
}

export const pct = (x: number) => `${Math.round(x * 100)}%`
