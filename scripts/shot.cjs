// Drives the built app and saves screenshots: `npx electron scripts/shot.cjs <outDir> [width] [height]`
const { app, BrowserWindow } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

const args = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('shot.cjs'))
const out = args[0]
const width = Number(args[1] || 1440)
const height = Number(args[2] || 920)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true })
  const win = new BrowserWindow({ width, height, show: false, backgroundColor: '#07130e', paintWhenInitiallyHidden: true, webPreferences: { partition: 'shot', backgroundThrottling: false } })
  win.webContents.on('console-message', (_e, level, msg) => level >= 2 && console.log('console:', msg))
  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  const js = (code) => win.webContents.executeJavaScript(code)
  const snap = async (name, wait = 700) => {
    await sleep(wait)
    const img = await win.webContents.capturePage()
    fs.writeFileSync(path.join(out, name + '.png'), img.toPNG())
    console.log('saved', name)
  }
  const click = (sel, text) =>
    js(`(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})]; const el=els.find(e=>!${JSON.stringify(text || '')}||e.textContent.includes(${JSON.stringify(text || '')})); if(el){el.click();return true} return false })()`)

  await js(`localStorage.clear(); localStorage.setItem('mj.prefs.v1', JSON.stringify({speed:'fast', rules:{minFaan:1}}))`)
  await win.reload()
  await sleep(900)
  await snap('1-start')

  // Play: discard the coach's best tile a few times, passing on claims, until something interesting.
  let shotClaim = false
  for (let i = 0; i < 80; i++) {
    const state = await js(`(() => { const g=JSON.parse(localStorage.getItem('mj.game.v1')); return g.phase + ':' + g.turn })()`)
    if (state.startsWith('over')) break
    const claimBar = await js(`!!document.querySelector('.action-bar.is-claim')`)
    if (claimBar) {
      if (!shotClaim) { await snap('3-claim', 400); shotClaim = true }
      await click('.action-bar.is-claim .btn-ghost')
      await sleep(300)
      continue
    }
    const best = await js(`!!document.querySelector('.hand .tile.mark-best')`)
    if (best) {
      if (i === 0 || i === 6) await snap(i === 0 ? '2-your-turn' : '4-mid-hand', 300)
      const win = await click('.btn-gold.pulse')
      if (!win) await click('.hand .tile.mark-best')
    }
    await sleep(500)
  }
  await sleep(2500)
  await snap('5-end-or-later', 800)

  await click('.tabs button', 'Drills')
  await snap('6-drill-discard')
  await click('.drill-nav .drill-link', 'Count the faan')
  await snap('7-drill-faan')
  await click('.choice-row.numbers .choice', '3')
  await snap('8-drill-faan-answer')
  await click('.drill-nav .drill-link', 'Find the waits')
  await snap('9-drill-waits')
  await click('.drill-nav .drill-link', 'Know your tiles')
  await snap('10-drill-names')
  await click('.tabs button', 'Learn')
  await snap('11-learn')
  await js(`[...document.querySelectorAll('.gallery-label')].find(e=>e.textContent.includes('Flowers')).scrollIntoView({block:'center'})`)
  await snap('11b-learn-flowers')
  await js(`document.getElementById('learn-faan').scrollIntoView()`)
  await snap('12-learn-faan')
  await click('.tabs button', 'Play')
  await click('.icon-btn[title="Your progress"]')
  await snap('13-stats')
  app.quit()
})
