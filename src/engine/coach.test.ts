import { describe, expect, it } from 'vitest'
import { adviseDiscard, evaluateDiscards, gradeAdvice } from './coach'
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
