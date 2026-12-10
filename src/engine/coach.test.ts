import { describe, expect, it } from 'vitest'
import { adviseDiscard, evaluateDiscards, gradeAdvice, strategy } from './coach'
import { newGame } from './game'
import { type GameState, HUMAN } from './table'

function h(str: string): number[] {
  const out: number[] = []
  for (const grp of str.trim().split(/\s+/)) {
    const base = { m: 0, p: 9, s: 18, z: 27 }[grp[grp.length - 1]]!
    for (const d of grp.slice(0, -1)) out.push(base + Number(d) - 1)
  }
  return out
}

/** Human to act with `hand`; Mei (seat 2) optionally shows three bamboo pungs and has thrown `meiDiscards`. */
function table(hand: string, opts: { meiOpen?: boolean; meiDiscards?: string; wall?: number } = {}): GameState {
  const s = newGame({ minFaan: 0 }, 5)
  s.players[HUMAN].hand = h(hand)
  s.players[HUMAN].flowers = []
  s.players.forEach((p, i) => i !== HUMAN && ((p.discards = []), (p.melds = [])))
  s.players[HUMAN].discards = []
  if (opts.meiOpen)
    s.players[2].melds = [
      { type: 'pung', kind: h('1s')[0], from: 1 },
      { type: 'pung', kind: h('5s')[0], from: 1 },
      { type: 'pung', kind: h('9s')[0], from: 1 },
    ]
  if (opts.meiDiscards) s.players[2].discards = h(opts.meiDiscards)
  if (opts.wall !== undefined) s.wall = s.wall.slice(0, opts.wall)
  s.turn = HUMAN
  s.phase = 'act'
  return s
}

// A ragged hand, several steps from ready, holding live bamboo and a tile Mei already threw (6m).
const FAR = '147m 6m 258p 9p 3s 4s 7s 2z 3z 6z'

describe('discard advice', () => {
  it('plays for speed when nobody looks ready', () => {
    const s = table(FAR)
    const evals = evaluateDiscards(s, HUMAN)
    const a = adviseDiscard(s, HUMAN, evals)
    expect(a.mode).toBe('attack')
    expect(a.pick.kind).toBe(evals[0].kind)
  })

  it('folds to a safe tile when a one-suit hand is showing and yours is far from ready', () => {
    const s = table(FAR, { meiOpen: true, meiDiscards: '6m' })
    const evals = evaluateDiscards(s, HUMAN)
    const a = adviseDiscard(s, HUMAN, evals)
    expect(a.mode).toBe('defend')
    expect(a.pick.danger).toBe(Math.min(...evals.map((e) => e.danger)))
    // Bamboo feeds Mei's bamboo hand: throwing it is graded a mistake.
    expect(gradeAdvice(a, evals, h('4s')[0]).grade).toBe('mistake')
    expect(gradeAdvice(a, evals, a.pick.kind).grade).toBe('correct')
  })

  it('keeps pushing a live ready hand even under pressure', () => {
    const s = table('123m 456m 789p 33z 44z 2z', { meiOpen: true })
    const a = adviseDiscard(s, HUMAN, evaluateDiscards(s, HUMAN))
    // Discarding either honor leaves a ready hand with live waits.
    expect(a.pick.effShanten).toBe(0)
  })
})

describe('long-term strategy', () => {
  const at = (hand: string, minFaan: number) => {
    const s = table(hand)
    s.rules = { ...s.rules, minFaan }
    return strategy(s, HUMAN)
  }

  it('goes one-suit when most tiles are one suit and the minimum is not met', () => {
    const st = at('1234567s 99s 3p 5m 77z 1z', 3)
    expect(st.title).toBe('Mixed one suit in Bamboo')
    expect(st.dump).toEqual(h('5m 3p'))
    expect(st.target).toBeGreaterThanOrEqual(3)
  })

  it('plays for speed once the minimum is already covered', () => {
    expect(at('1234567s 99s 3p 5m 77z 1z', 0).title).toBe('Speed: win fast')
  })

  it('goes all pungs with five pairs spread across suits', () => {
    const st = at('11m 55m 2m 22p 9p 6p 33s 4s 77z', 3)
    expect(st.title).toBe('All pungs')
    expect(st.steps.join(' ')).toMatch(/Never chow/)
  })
})
