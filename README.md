# Sparrow

A Hong Kong mahjong app (Electron + React) for getting good at mahjong. You play against three bots, and Beginner mode adds a coach that:

- ranks every discard by shanten (how far from ready) and by how many unseen tiles each discard accepts
- when you're ready, shows your waits and the faan each one would score, so you don't sit on a hand that can't win
- recommends whether to claim or pass, tracks your faan plan, and warns when someone looks ready
- has a **Quiz me** toggle that hides the advice until you decide, then grades you

**Drills**: name the tile, count shanten, best discard (normal / one suit), find the waits, count the faan.
**Learn**: rules, the full faan table, payouts, strategy and a practice plan.

- `npm run dev`: hot-reloading desktop app (`npm run web` for the browser only)
- `npm start`: build and run
- `npm run dist`: package `release/mac-arm64/Sparrow.app`
- `npm test`: engine tests, including full simulated games

Rules: 144 tiles with flowers, 3-faan minimum by default (0/1/3 in Settings), half-spicy (半辣) points table; the discarder pays full, the others half. House rules vary; these are one common Hong Kong set.

Play it in the browser: https://rajashravan.ca/mahjong/
