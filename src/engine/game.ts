import { botAct, botClaim } from './ai'
import { payments, type WinHow } from './scoring'
import {
  canWin,
  type Claim,
  claimOptions,
  DEFAULT_RULES,
  type GameEvent,
  type GameState,
  HUMAN,
  kongOptions,
  type Player,
  robOptions,
  type Rules,
} from './table'
import { fullSet, isBonus, shuffle, tileName, WIND_NAMES } from './tiles'

export const BOT_NAMES = ['You', 'Wing', 'Mei', 'Kit']
export const STARTING_POINTS = 500

export type GameAction =
  | { type: 'STEP' }
  | { type: 'DISCARD'; kind: number }
  | { type: 'KONG'; kind: number }
  | { type: 'WIN' }
  | { type: 'CLAIM'; claim: Claim | 'pass' }
  | { type: 'NEXT_HAND' }
  | { type: 'NEW_GAME'; seed?: number }
  | { type: 'SET_RULES'; rules: Rules }

const emptyPlayer = (name: string, points: number): Player => ({ name, hand: [], melds: [], flowers: [], discards: [], points })

export function newGame(rules: Rules = DEFAULT_RULES, seed = Date.now() % 2147483647): GameState {
  const base: GameState = {
    v: 1,
    rules,
    rng: seed,
    wall: [],
    players: BOT_NAMES.map((n) => emptyPlayer(n, STARTING_POINTS)),
    dealer: HUMAN,
    prevailing: 0,
    handNo: 0,
    turn: HUMAN,
    phase: 'over',
    kongDraw: false,
    firstTurn: true,
    events: [],
  }
  return deal(base)
}

const say = (s: GameState, seat: number, text: string) => {
  s.events = [...s.events, { seat, text }].slice(-40)
}

/** Takes a tile from the wall (the back for replacements), replacing flowers. Returns false if the wall ran out. */
function drawInto(s: GameState, seat: number, fromBack: boolean): boolean {
  const p = s.players[seat]
  let back = fromBack
  for (;;) {
    if (!s.wall.length) return false
    const k = back ? s.wall[s.wall.length - 1] : s.wall[0]
    s.wall = back ? s.wall.slice(0, -1) : s.wall.slice(1)
    if (isBonus(k)) {
      p.flowers = [...p.flowers, k]
      say(s, seat, `reveals ${tileName(k)}`)
      back = true
      continue
    }
    p.hand = [...p.hand, k]
    s.drawn = k
    return true
  }
}

function clone(s: GameState): GameState {
  return { ...s, players: s.players.map((p) => ({ ...p, hand: [...p.hand], melds: [...p.melds], flowers: [...p.flowers], discards: [...p.discards] })) }
}

function deal(prev: GameState): GameState {
  const [wall, rng] = shuffle(fullSet(), prev.rng)
  const s: GameState = {
    ...prev,
    rng,
    wall,
    players: prev.players.map((p) => emptyPlayer(p.name, p.points)),
    handNo: prev.handNo + 1,
    turn: prev.dealer,
    phase: 'act',
    drawn: undefined,
    mustDiscard: false,
    lastDiscard: undefined,
    robKong: undefined,
    humanClaim: undefined,
    kongDraw: false,
    firstTurn: true,
    result: undefined,
    events: [],
  }
  for (let i = 0; i < 4; i++) {
    const seat = (s.dealer + i) % 4
    s.players[seat].hand = s.wall.slice(0, i === 0 ? 14 : 13)
    s.wall = s.wall.slice(i === 0 ? 14 : 13)
  }
  for (let i = 0; i < 4; i++) {
    const seat = (s.dealer + i) % 4
    const p = s.players[seat]
    const bonus = p.hand.filter(isBonus)
    if (!bonus.length) continue
    p.hand = p.hand.filter((k) => !isBonus(k))
    p.flowers = bonus
    say(s, seat, `reveals ${bonus.map(tileName).join(', ')}`)
    for (let j = 0; j < bonus.length; j++) drawInto(s, seat, true)
  }
  s.drawn = undefined
  say(s, s.dealer, `deals · ${WIND_NAMES[s.prevailing]} round`)
  return s
}

function removeOne(hand: number[], k: number): number[] {
  const i = hand.indexOf(k)
  if (i < 0) throw new Error(`tile ${k} not in hand`)
  return [...hand.slice(0, i), ...hand.slice(i + 1)]
}

function finishWin(s: GameState, winner: number, how: WinHow, kind?: number, from?: number) {
  const score = canWin(s, winner, how, kind)!
  const p = s.players[winner]
  if (how !== 'self') p.hand = [...p.hand, kind!]
  const pay = payments(score.faan, winner, how, from)
  s.players.forEach((q, i) => (q.points += pay[i]))
  s.result = { winner, from, how, winTile: how === 'self' ? s.drawn : kind, score, payments: pay, hands: s.players.map((q) => [...q.hand]) }
  s.phase = 'over'
  say(s, winner, how === 'self' ? `wins, self-drawn · ${score.faan} faan` : `wins on ${s.players[from!].name}'s ${tileName(kind!)} · ${score.faan} faan`)
}

function exhaustive(s: GameState) {
  s.result = { payments: [0, 0, 0, 0], hands: s.players.map((q) => [...q.hand]) }
  s.phase = 'over'
  say(s, s.turn, 'The wall is empty: a draw')
}

function startTurn(s: GameState, seat: number, fromBack = false) {
  s.turn = seat
  s.mustDiscard = false
  s.lastDiscard = undefined
  s.humanClaim = undefined
  if (!drawInto(s, seat, fromBack)) return exhaustive(s)
  s.phase = 'act'
}

function discard(s: GameState, seat: number, kind: number) {
  const p = s.players[seat]
  p.hand = removeOne(p.hand, kind)
  p.discards = [...p.discards, kind]
  s.lastDiscard = { kind, from: seat }
  s.drawn = undefined
  s.mustDiscard = false
  s.kongDraw = false
  s.firstTurn = false
  s.humanClaim = undefined
  s.phase = 'claims'
}

function declareKong(s: GameState, seat: number, kind: number) {
  const p = s.players[seat]
  const pung = p.melds.findIndex((m) => m.type === 'pung' && m.kind === kind)
  if (pung >= 0) {
    // Adding to an exposed pung: others may rob it.
    s.robKong = { seat, kind }
    s.phase = 'robkong'
    s.humanClaim = undefined
    say(s, seat, `adds ${tileName(kind)} to make a kong`)
    if (![0, 1, 2, 3].some((i) => robOptions(s, i).length)) completeAddedKong(s)
    return
  }
  p.hand = p.hand.filter((k) => k !== kind)
  p.melds = [...p.melds, { type: 'kong', kind, concealed: true }]
  say(s, seat, 'declares a concealed kong')
  s.firstTurn = false
  startTurn(s, seat, true)
  s.kongDraw = true
}

function completeAddedKong(s: GameState) {
  const { seat, kind } = s.robKong!
  const p = s.players[seat]
  p.hand = removeOne(p.hand, kind)
  p.melds = p.melds.map((m) => (m.type === 'pung' && m.kind === kind ? { ...m, type: 'kong' } : m))
  s.robKong = undefined
  s.firstTurn = false
  startTurn(s, seat, true)
  s.kongDraw = true
}

function resolveRob(s: GameState) {
  const { seat, kind } = s.robKong!
  for (let i = 1; i < 4; i++) {
    const q = (seat + i) % 4
    const choice = q === HUMAN ? s.humanClaim : botClaim(s, q)
    if (choice && choice !== 'pass' && choice.type === 'win') {
      s.players[seat].hand = removeOne(s.players[seat].hand, kind)
      s.robKong = undefined
      return finishWin(s, q, 'rob', kind, seat)
    }
  }
  completeAddedKong(s)
}

function resolveClaims(s: GameState) {
  const { kind, from } = s.lastDiscard!
  const order = [1, 2, 3].map((i) => (from + i) % 4)
  const intents = order.map((seat) => ({ seat, c: seat === HUMAN ? (s.humanClaim ?? 'pass') : botClaim(s, seat) }))
  const pick =
    intents.find((x) => x.c !== 'pass' && x.c.type === 'win') ??
    intents.find((x) => x.c !== 'pass' && (x.c.type === 'pung' || x.c.type === 'kong')) ??
    intents.find((x) => x.c !== 'pass' && x.c.type === 'chow')
  if (!pick || pick.c === 'pass') return startTurn(s, (from + 1) % 4)
  const claim = pick.c
  const seat = pick.seat
  const p = s.players[seat]
  s.players[from].discards = s.players[from].discards.slice(0, -1)
  if (claim.type === 'win') return finishWin(s, seat, 'discard', kind, from)
  s.turn = seat
  s.lastDiscard = undefined
  s.humanClaim = undefined
  s.drawn = undefined
  if (claim.type === 'chow') {
    const start = claim.start!
    for (const x of [start, start + 1, start + 2]) if (x !== kind) p.hand = removeOne(p.hand, x)
    p.melds = [...p.melds, { type: 'chow', kind: start, from, claimed: kind }]
    say(s, seat, `chows ${tileName(kind)}`)
  } else {
    const n = claim.type === 'kong' ? 3 : 2
    for (let i = 0; i < n; i++) p.hand = removeOne(p.hand, kind)
    p.melds = [...p.melds, { type: claim.type, kind, from, claimed: kind }]
    say(s, seat, `${claim.type === 'kong' ? 'kongs' : 'pungs'} ${tileName(kind)}`)
  }
  if (claim.type === 'kong') {
    startTurn(s, seat, true)
    s.kongDraw = true
    return
  }
  s.phase = 'act'
  s.mustDiscard = true
}

/** Whether the game is waiting on the human (so the UI shouldn't auto-step). */
export function waitingOnHuman(s: GameState): boolean {
  if (s.phase === 'act') return s.turn === HUMAN
  if (s.phase === 'claims') return claimOptions(s, HUMAN).length > 0 && s.humanClaim === undefined
  if (s.phase === 'robkong') return robOptions(s, HUMAN).length > 0 && s.humanClaim === undefined
  return s.phase === 'over'
}

function step(s: GameState) {
  switch (s.phase) {
    case 'draw':
      return startTurn(s, s.turn)
    case 'act': {
      if (s.turn === HUMAN) return
      const m = botAct(s, s.turn)
      if (m.type === 'win') return finishWin(s, s.turn, 'self')
      if (m.type === 'kong') return declareKong(s, s.turn, m.kind)
      say(s, s.turn, `discards ${tileName(m.kind)}`)
      return discard(s, s.turn, m.kind)
    }
    case 'claims':
      if (waitingOnHuman(s)) return
      return resolveClaims(s)
    case 'robkong':
      if (waitingOnHuman(s)) return
      return resolveRob(s)
  }
}

export function nextDealer(s: GameState): { dealer: number; prevailing: number } {
  const r = s.result
  const keep = !r || r.winner === undefined || r.winner === s.dealer
  if (keep) return { dealer: s.dealer, prevailing: s.prevailing }
  const dealer = (s.dealer + 1) % 4
  return { dealer, prevailing: dealer === HUMAN ? (s.prevailing + 1) % 4 : s.prevailing }
}

export function gameReducer(prev: GameState, a: GameAction): GameState {
  switch (a.type) {
    case 'NEW_GAME':
      return newGame(prev.rules, a.seed)
    case 'SET_RULES':
      return { ...prev, rules: a.rules }
    case 'NEXT_HAND': {
      if (prev.phase !== 'over') return prev
      return deal({ ...prev, ...nextDealer(prev) })
    }
  }
  const s = clone(prev)
  switch (a.type) {
    case 'STEP':
      step(s)
      return s
    case 'DISCARD':
      if (s.phase !== 'act' || s.turn !== HUMAN || !s.players[HUMAN].hand.includes(a.kind)) return prev
      say(s, HUMAN, `discard ${tileName(a.kind)}`)
      discard(s, HUMAN, a.kind)
      return s
    case 'KONG':
      if (!kongOptions(s, HUMAN).some((k) => k.kind === a.kind)) return prev
      declareKong(s, HUMAN, a.kind)
      return s
    case 'WIN':
      if (s.phase !== 'act' || s.turn !== HUMAN || s.mustDiscard || !canWin(s, HUMAN, 'self')) return prev
      finishWin(s, HUMAN, 'self')
      return s
    case 'CLAIM': {
      const opts = s.phase === 'robkong' ? robOptions(s, HUMAN) : claimOptions(s, HUMAN)
      if (!opts.length || s.humanClaim !== undefined) return prev
      if (a.claim !== 'pass' && !opts.some((o) => o.type === (a.claim as Claim).type && o.start === (a.claim as Claim).start)) return prev
      s.humanClaim = a.claim
      if (s.phase === 'robkong') resolveRob(s)
      else resolveClaims(s)
      return s
    }
  }
  return prev
}

export type { GameEvent }
