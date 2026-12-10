import type { ReactNode } from 'react'
import { FAAN_TABLE, LIMIT, POINTS } from '../engine/scoring'
import { tileName } from '../engine/tiles'
import { Tile } from './Tile'

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i)

function Gallery({ kinds, label }: { kinds: number[]; label: string }) {
  return (
    <div className="gallery">
      <span className="gallery-label">{label}</span>
      <div className="gallery-tiles">
        {kinds.map((k) => (
          <figure key={k}>
            <Tile kind={k} size="md" />
            <figcaption>{tileName(k).replace(' (', '\n(')}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}

function Example({ tiles, caption }: { tiles: number[][]; caption: ReactNode }) {
  return (
    <div className="example">
      <div className="example-tiles">
        {tiles.map((grp, i) => (
          <div key={i} className="meld">
            {grp.map((k, j) => (
              <Tile key={j} kind={k} size="sm" />
            ))}
          </div>
        ))}
      </div>
      <p className="muted small">{caption}</p>
    </div>
  )
}

const SECTIONS = [
  ['tiles', 'The tiles'],
  ['goal', 'Building a hand'],
  ['turn', 'A turn'],
  ['seats', 'Seats & rounds'],
  ['faan', 'Faan & scoring'],
  ['strategy', 'Getting good'],
  ['path', 'Practice plan'],
  ['keys', 'Shortcuts'],
] as const

export function Learn() {
  const go = (id: string) => document.getElementById(`learn-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const groups = [
    ['win', 'How you won'],
    ['bonus', 'Flowers'],
    ['set', 'Value sets'],
    ['pattern', 'Hand patterns'],
    ['limit', `Limit hands (${LIMIT} faan)`],
  ] as const
  return (
    <div className="learn">
      <nav className="learn-nav">
        <div className="eyebrow">Hong Kong mahjong</div>
        {SECTIONS.map(([id, t]) => (
          <button key={id} className="learn-link" onClick={() => go(id)}>
            {t}
          </button>
        ))}
      </nav>
      <article className="learn-body">
        <section id="learn-tiles">
          <h2>The tiles</h2>
          <p>
            144 tiles: three suits numbered 1–9 (four copies of each), seven honor tiles (four copies each) and eight one-off bonus tiles. 1s and 9s are called <b>terminals</b>.
          </p>
          <Gallery label="Characters (萬)" kinds={range(0, 9)} />
          <Gallery label="Dots (筒)" kinds={range(9, 18)} />
          <Gallery label="Bamboo (索)" kinds={range(18, 27)} />
          <Gallery label="Winds" kinds={range(27, 31)} />
          <Gallery label="Dragons" kinds={range(31, 34)} />
          <Gallery label="Flowers & seasons" kinds={range(34, 42)} />
        </section>

        <section id="learn-goal">
          <h2>Building a hand</h2>
          <p>
            A winning hand is <b>four sets and a pair</b> (14 tiles). A set is one of:
          </p>
          <Example tiles={[[19, 20, 21]]} caption="Chow: three in a row of one suit. Honors can't make chows." />
          <Example tiles={[[31, 31, 31]]} caption="Pung: three identical tiles." />
          <Example tiles={[[4, 4, 4, 4]]} caption="Kong: four identical tiles. Counts as one set; you draw a replacement tile." />
          <Example tiles={[[13, 13]]} caption="Pair (the 'eyes'): exactly one per hand." />
          <Example tiles={[[0, 1, 2], [12, 13, 14], [24, 24, 24], [27, 27, 27], [32, 32]]} caption="A complete hand: 123 Characters, 456 Dots, three 7 Bamboo, three East, pair of Green Dragon." />
          <p>
            The one special shape is <b>Thirteen Orphans</b>: one of every 1, 9, wind and dragon plus a pair of any of them. Hong Kong rules don't count seven pairs.
          </p>
        </section>

        <section id="learn-turn">
          <h2>A turn</h2>
          <ol>
            <li>
              <b>Draw</b> a tile from the wall. If it's a flower or season, set it aside face up and draw again from the back.
            </li>
            <li>
              If your 14 tiles are a winning hand with enough faan, declare <b>Mahjong (self-drawn)</b>. With four of a kind you may declare a <b>kong</b> and draw a replacement.
            </li>
            <li>
              <b>Discard</b> one tile face up.
            </li>
          </ol>
          <p>When someone discards, anyone can claim the tile:</p>
          <ul>
            <li>
              <b>Win</b> with it (any player). If two can win, the one next in turn order gets it.
            </li>
            <li>
              <b>Pung</b> or <b>kong</b> it with a pair or three of a kind in your hand (any player).
            </li>
            <li>
              <b>Chow</b> it, but only if you are the next player (the discarder sits on your left).
            </li>
          </ul>
          <p>
            Priority is win, then pung/kong, then chow. You put the claimed set face up and discard; play continues from you, so claiming can skip people's turns. A claimed set
            makes your hand <b>open</b>: you lose the Concealed faan.
          </p>
          <p>If you add a drawn tile to one of your exposed pungs to make a kong, anyone who wins on that tile can <b>rob the kong</b>. When the wall runs out with no winner, the hand is a draw.</p>
        </section>

        <section id="learn-seats">
          <h2>Seats &amp; rounds</h2>
          <p>
            The dealer is <b>East</b>; the others are South, West and North in turn order (play passes to the right). The dealer starts with 14 tiles and discards first. If the
            dealer wins, or the hand is a draw, they deal again. Otherwise the deal passes to the right. Once everyone has dealt, the <b>prevailing wind</b> moves from East to South,
            and so on.
          </p>
          <p>Your seat wind and the prevailing wind matter for scoring: a pung of either is worth a faan (both, if they're the same wind).</p>
        </section>

        <section id="learn-faan">
          <h2>Faan &amp; scoring</h2>
          <p>
            Each winning hand scores <b>faan</b> (番, "doubles"). You need a minimum to be allowed to win, usually <b>3</b> at Hong Kong tables (change it in Settings). Faan add up; limit
            hands are capped at {LIMIT}.
          </p>
          {groups.map(([g, title]) => (
            <div key={g} className="faan-group">
              <h3>{title}</h3>
              <table className="faan-ref">
                <tbody>
                  {FAAN_TABLE.filter((f) => f.group === g).map((f) => (
                    <tr key={f.id}>
                      <td className="num">{f.faan}</td>
                      <td>
                        <strong>{f.name}</strong> <span className="cn">{f.cn}</span>
                        <div className="muted small">{f.desc}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <h3>Payouts</h3>
          <p>Faan converts to points on a doubling table. Self-drawn: all three players pay the amount. On a discard: the discarder pays it, the other two pay half.</p>
          <div className="points-table">
            {POINTS.map((p, f) => (
              <div key={f}>
                <span className="muted small">{f === LIMIT ? `${f}+` : f} faan</span>
                <strong>{p}</strong>
              </div>
            ))}
          </div>
          <p className="muted small">House rules vary a lot between tables; this is one common Hong Kong scoring.</p>
        </section>

        <section id="learn-strategy">
          <h2>Getting good</h2>
          <h3>1. Tile efficiency</h3>
          <p>
            Most of mahjong is getting ready faster than everyone else. Two numbers measure it: <b>shanten</b> (how many tiles from ready you are) and <b>acceptance</b> (how many
            unseen tiles would bring you closer). Each turn, pick the discard that keeps shanten lowest, then acceptance highest. The coach shows both.
          </p>
          <Example tiles={[[3, 4]]} caption="Two-sided (4–5 waits on 3 or 6): 8 tiles. The best partial set." />
          <Example tiles={[[3, 5]]} caption="Closed (4_6 waits on 5): 4 tiles." />
          <Example tiles={[[0, 1]]} caption="Edge (1–2 waits on 3 only): 4 tiles. Weak; break these first." />
          <ul>
            <li>Throw lone honors that score nothing for you early, while they're still safe and before others pair them.</li>
            <li>Then isolated terminals (1, 9), then isolated 2s and 8s. Middle tiles (3–7) connect the most ways.</li>
            <li>Keep exactly one pair as your eyes. Several pairs are slow unless you're going for All Pungs.</li>
            <li>Tiles you can see (in discards and sets) can't be drawn: a wait with 3 copies out is nearly dead.</li>
          </ul>
          <h3>2. Plan your faan from the start</h3>
          <p>At a 3-faan table, an ordinary chow hand won on a discard is only worth Concealed + maybe No flowers. Pick a direction early:</p>
          <ul>
            <li>
              <b>Mixed one suit</b> (3) when 8+ tiles are one suit plus honors. It's the most common way to reach 3.
            </li>
            <li>
              <b>Value pungs</b>: dragons, your seat wind and the prevailing wind are each worth a faan. Keep a pair of them.
            </li>
            <li>
              <b>All pungs</b> (3) with four or more pairs.
            </li>
            <li>
              <b>Stay concealed</b>: Concealed (1) + Self-drawn (1) + No flowers (1) gets a plain hand to 3.
            </li>
          </ul>
          <h3>3. When to claim</h3>
          <ul>
            <li>Pung value tiles almost always: faan and speed.</li>
            <li>Chow and pung ordinary tiles only when your hand already has its faan (e.g. you're going one-suit). Opening a plain hand can leave you unable to win.</li>
            <li>Claiming shows everyone your plan. Three exposed sets of one suit tells the table exactly what not to discard.</li>
          </ul>
          <h3>4. Defense</h3>
          <ul>
            <li>When someone shows three sets, or the wall is nearly empty, assume they're ready.</li>
            <li>If you're far from ready, stop pushing: throw tiles that are already out (3 copies visible), tiles that player just let go by, and suits they clearly aren't collecting.</li>
            <li>Dealing in costs you the full amount, twice what you pay when someone else deals in. Folding a bad hand is a winning play.</li>
          </ul>
        </section>

        <section id="learn-path">
          <h2>Practice plan</h2>
          <ol>
            <li>
              <b>Know your tiles</b> drill until you're at 95% without thinking.
            </li>
            <li>
              <b>How close is it?</b> until you can count shanten at a glance.
            </li>
            <li>
              <b>Best discard</b> on Normal, then One suit (the hardest efficiency puzzles).
            </li>
            <li>
              <b>Find the waits</b> on Normal, then One suit.
            </li>
            <li>
              <b>Count the faan</b> until scoring is automatic.
            </li>
            <li>Play with Beginner mode on and 0 or 1 minimum faan. Read every coach note.</li>
            <li>Turn on <b>Quiz me</b> so you decide before you see the advice. Aim for 85%+ good calls.</li>
            <li>Move to the 3-faan minimum and watch your win rate and deal-in rate in Stats.</li>
            <li>Turn off Beginner mode. Use "Show everyone's hands" now and then to study how the bots build.</li>
          </ol>
        </section>

        <section id="learn-keys">
          <h2>Shortcuts</h2>
          <table className="keys">
            <tbody>
              <tr>
                <td>
                  <kbd>←</kbd> <kbd>→</kbd> then <kbd>Enter</kbd>
                </td>
                <td>Pick and discard a tile (or click it)</td>
              </tr>
              <tr>
                <td>
                  <kbd>W</kbd>
                </td>
                <td>Declare Mahjong</td>
              </tr>
              <tr>
                <td>
                  <kbd>P</kbd> <kbd>K</kbd> <kbd>C</kbd>
                </td>
                <td>Pung, kong, chow</td>
              </tr>
              <tr>
                <td>
                  <kbd>Space</kbd>
                </td>
                <td>Pass on a discard</td>
              </tr>
              <tr>
                <td>
                  <kbd>Enter</kbd>
                </td>
                <td>Next hand / next question</td>
              </tr>
            </tbody>
          </table>
        </section>
      </article>
    </div>
  )
}
