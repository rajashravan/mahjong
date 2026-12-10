import { describe, expect, it } from 'vitest'
import { botAct, botClaim } from './ai'
import { gameReducer, newGame, waitingOnHuman } from './game'
import { decompositions, discardOptions, shanten, waitsOf } from './hand'
import { payments, scoreWin, type WinInput } from './scoring'
import { claimOptions, type GameState, HUMAN, meldTiles, robOptions } from './table'
import { toCounts } from './tiles'

/** "123m 456p 789s EE" style: m=characters, p=dots, s=bamboo, z=honors 1-7 (E S W N Red Green White). */
function h(str: string): number[] {
  const out: number[] = []
  for (const grp of str.trim().split(/\s+/)) {
    const suit = grp[grp.length - 1]
    const base = { m: 0, p: 9, s: 18, z: 27 }[suit]!
    for (const d of grp.slice(0, -1)) out.push(base + Number(d) - 1)
  }
  return out
}
const c = (str: string) => toCounts(h(str))

describe('shanten and waits', () => {
  it('scores a complete hand as -1 and a ready hand as 0', () => {
    expect(shanten(c('123m 456m 789p 111s 55z'))).toBe(-1)
    expect(shanten(c('123m 456m 789p 111s 5z'))).toBe(0)
  })
  it('counts a scattered hand as several steps away', () => {
    expect(shanten(c('147m 258p 369s 1234z'))).toBeGreaterThanOrEqual(5)
  })
  it('recognises thirteen orphans as complete and ready', () => {
    expect(shanten(c('19m 19p 19s 1234567z 1z'))).toBe(-1)
    expect(waitsOf(c('19m 19p 19s 1234567z'), 0)).toHaveLength(13)
  })
  it('does not count seven pairs (not a Hong Kong hand)', () => {
    expect(shanten(c('11m 33m 55p 77p 99s 11z 22z'))).toBeGreaterThan(-1)
  })
  it('finds every wait of the nine-gates shape', () => {
    expect(waitsOf(c('1112345678999m'), 0)).toEqual(h('123456789m'))
  })
  it('finds a two-sided wait', () => {
    expect(waitsOf(c('23m 456p 789p 111s 55z'), 0)).toEqual(h('14m'))
  })
  it('accounts for open melds', () => {
    expect(shanten(c('23m 55z'), 3)).toBe(0)
    expect(waitsOf(c('23m 55z'), 3)).toEqual(h('14m'))
  })
  it('ranks the isolated honor as the best discard', () => {
    const opts = discardOptions(c('123m 456m 78p 99s 345s 7z'), 0, c('123m 456m 78p 99s 345s 7z'))
    expect(opts[0].kind).toBe(h('7z')[0])
    expect(opts[0].shanten).toBe(0)
  })
  it('lists both readings of an ambiguous hand', () => {
    expect(decompositions(c('111222333m 456p 99s')).length).toBe(2)
  })
})

const env = { seatWind: 0, prevailing: 0, flowers: [] as number[] }
const win = (closed: string, extra: Partial<WinInput> = {}) => {
  const tiles = h(closed)
  return scoreWin({ closed: tiles, melds: [], winTile: tiles[tiles.length - 1], how: 'discard', env, ...extra })
}
const ids = (s?: { items: { id: string }[] }) => s?.items.map((i) => i.id).sort()

describe('faan scoring', () => {
  it('scores a plain concealed chow hand won by discard', () => {
    const s = win('123m 456m 789p 234s 55s')
    expect(ids(s)).toEqual(['allChows', 'concealed', 'noFlowers'])
    expect(s?.faan).toBe(3)
  })
  it('adds self-drawn', () => {
    expect(win('123m 456m 789p 234s 55s', { how: 'self' })?.faan).toBe(4)
  })
  it('scores dragons and seat/prevailing winds', () => {
    const s = win('555z 111z 123m 456m 99m', { env: { seatWind: 0, prevailing: 0, flowers: [35] } })
    // Red dragon pung, East is both seat and prevailing wind; mixed one suit; flower 2 is not East's.
    expect(ids(s)).toEqual(['concealed', 'dragon', 'mixedSuit', 'prevailingWind', 'seatWind'])
    expect(s?.faan).toBe(7)
  })
  it('scores pure one suit', () => {
    expect(ids(win('123s 345s 567s 789s 99s'))).toContain('pureSuit')
  })
  it('caps at the limit and recognises limit hands', () => {
    expect(win('19m 19p 19s 1234567z 1z')?.items[0].id).toBe('orphans')
    expect(win('111z 222z 333z 444z 55z')?.faan).toBe(10)
  })
  it('never awards a limit to tiles that are not a winning hand', () => {
    expect(win('123m 456m 789p 234s 5s 1z', { how: 'self', heavenly: true })).toBeUndefined()
  })
  it('prefers the higher-scoring reading', () => {
    // 111222333m can be three pungs or three chows; with 444m + pair it's pure one suit either way.
    const s = win('111m 222m 333m 444m 55m', { how: 'self' })
    expect(s?.faan).toBe(10) // four concealed pungs (self-drawn) is a limit
  })
  it('does not count a pung finished by a discard as concealed', () => {
    const s = win('111m 222m 333m 99p 444m')
    expect(s?.items.some((i) => i.id === 'fourConcealedPungs')).toBe(false)
  })
  it('scores open hands without the concealed faan', () => {
    const s = scoreWin({
      closed: h('234m 567m 55p'),
      melds: [
        { type: 'pung', kind: h('5z')[0], from: 1 },
        { type: 'chow', kind: h('1m')[0], from: 3 },
      ],
      winTile: h('5p')[0],
      how: 'discard',
      env,
    })
    expect(ids(s)).toEqual(['dragon', 'noFlowers'])
  })
  it('splits payments: discarder pays full, others half; self-draw everyone pays', () => {
    expect(payments(3, 0, 'discard', 2)).toEqual([16, -4, -8, -4])
    expect(payments(3, 0, 'self', undefined)).toEqual([24, -8, -8, -8])
  })
})

function totalTiles(s: GameState) {
  return (
    s.wall.length +
    s.players.reduce((a, p) => a + p.hand.length + p.flowers.length + p.discards.length + p.melds.reduce((b, m) => b + meldTiles(m).length, 0), 0) -
    // a kong has a 4th tile in place of the replacement it triggers; claimed tiles live in melds
    0
  )
}

function autoplay(s: GameState, maxSteps = 4000) {
  for (let i = 0; i < maxSteps && s.phase !== 'over'; i++) {
    if (waitingOnHuman(s)) {
      if (s.phase === 'act') {
        const m = botAct(s, HUMAN)
        s = gameReducer(s, m.type === 'win' ? { type: 'WIN' } : m.type === 'kong' ? { type: 'KONG', kind: m.kind } : { type: 'DISCARD', kind: m.kind })
      } else s = gameReducer(s, { type: 'CLAIM', claim: botClaim(s, HUMAN) })
    } else s = gameReducer(s, { type: 'STEP' })
  }
  return s
}

describe('game flow', () => {
  it('deals 13 to each player and 14 to the dealer', () => {
    const s = newGame(undefined, 42)
    expect(s.players[s.dealer].hand).toHaveLength(14)
    expect(s.players.filter((_, i) => i !== s.dealer).every((p) => p.hand.length === 13)).toBe(true)
    expect(totalTiles(s)).toBe(144)
  })

  it('plays many complete hands with every tile accounted for and points conserved', () => {
    let wins = 0
    let draws = 0
    for (const minFaan of [0, 1, 3]) {
      let s = newGame({ minFaan }, 1000 + minFaan)
      for (let hand = 0; hand < 25; hand++) {
        s = autoplay(s)
        expect(s.phase).toBe('over')
        expect(totalTiles(s)).toBe(144)
        expect(s.players.reduce((a, p) => a + p.points, 0)).toBe(2000)
        if (s.result?.winner !== undefined) {
          wins++
          expect(s.result.score!.faan).toBeGreaterThanOrEqual(minFaan)
          const w = s.players[s.result.winner]
          const closed = w.hand.length
          expect(closed + w.melds.length * 3).toBe(14)
        } else draws++
        s = gameReducer(s, { type: 'NEXT_HAND' })
      }
    }
    expect(wins).toBeGreaterThan(draws)
  }, 60000)

  it('only offers a chow to the next player', () => {
    for (let seed = 1; seed < 25; seed++) {
      let s = newGame(undefined, seed)
      for (let i = 0; i < 400 && s.phase !== 'over'; i++) {
        if (s.phase === 'claims') {
          for (let seat = 0; seat < 4; seat++)
            for (const o of claimOptions(s, seat)) if (o.type === 'chow') expect(seat).toBe((s.lastDiscard!.from + 1) % 4)
        }
        if (s.phase === 'robkong') expect(robOptions(s, s.robKong!.seat)).toEqual([])
        s = waitingOnHuman(s) ? autoplay(s, 1) : gameReducer(s, { type: 'STEP' })
      }
    }
  }, 60000)
})
