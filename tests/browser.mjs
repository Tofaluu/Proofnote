import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import replay from '../fixtures/replay.json' with { type: 'json' }

const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  // Capture export without touching the host clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copiedNote = text
        },
      },
    })
  })
  page.setDefaultTimeout(4500)
  // Vite optimizes dependencies on the first visit after npm ci.
  page.setDefaultNavigationTimeout(30000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) errors.push(msg.text())
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const check = () => page.locator('.rd-consent input').first().click()
  const resize = (width) => page.setViewportSize({ width, height: 800 })
  const fits = async () => assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))

  // Intercept every model call so the test is repeatable with or without a key.
  let available = false
  let response = { findings: [] }
  let fail = false
  const requests = []
  await page.route('**/api/review', (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { available } })
    requests.push(request.postDataJSON())
    return fail
      ? route.fulfill({ status: 502, json: { error: 'Review failed' } })
      : route.fulfill({ json: response })
  })
  await page.goto(url)
  await page.getByText(/Live review needs/).waitFor()
  await click('Recorded example')
  await fits()
  assert.ok(await button('Apply full edit').isDisabled())
  await page.locator('.rd-consent input').focus()
  await page.keyboard.press('Space')
  assert.ok(await page.locator('.rd-consent input').evaluate((el) => el === document.activeElement))
  assert.equal(await page.locator('.rd-source').count(), 1)
  assert.ok((await page.locator('.rd-source mark').innerText()).includes(replay.findings[0].checks[1].quote))
  assert.ok(await button('Apply full edit').isDisabled())
  await page.keyboard.press('Space')
  await button('Apply full edit').focus()
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('.rd-source').count(), 1)
  assert.ok((await page.locator('.rd-source mark').innerText()).includes(replay.findings[1].checks[0].quote))
  await click('Applied · Finding 1')
  assert.ok(await button('Apply full edit').isDisabled())
  assert.ok((await page.locator('.rd-source mark').innerText()).includes(replay.findings[0].checks[0].quote))
  assert.ok((await page.locator('.rd-copy').innerText()).includes(replay.findings[0].suggestion))
  await click('Original')
  assert.ok((await page.locator('.rd-copy').innerText()).includes(replay.findings[0].noteQuote))
  await click('Undo')
  await click('Defer')
  await click('Preview note')
  assert.ok(await button('Copy draft').isDisabled())
  await page.locator('.preview details button').first().click()
  await click('Edit')
  await page.locator('.rd-draft textarea').fill('Custom text.')
  await click('Next finding')
  await click('Finish edit')
  assert.equal(await page.locator('.rd-draft textarea').inputValue(), 'Custom text.')
  await check()
  await check()
  await page.locator('.rd-draft textarea').fill('Updated text.')
  assert.ok(await button('Save edit').isDisabled())
  await check()
  await check()
  await click('Save edit')
  for (let i = 1; i < replay.findings.length; i++) {
    const f = replay.findings[i]
    if (f.checks.length > 1) for (const _ of f.checks) await check()
    if (f.kind === 'uncertain') {
      assert.equal(await button('Apply edit').count(), 0)
      await click('Write correction')
      assert.equal(await page.locator('.rd-draft textarea').inputValue(), '')
      await page.locator('.rd-draft textarea').fill('Product unconfirmed.')
      await check()
      await click('Save edit')
    } else await click(f.checks.length > 1 ? 'Apply full edit' : 'Apply edit')
  }
  await click('Preview note')
  assert.ok(await button('Copy draft').isEnabled())
  assert.equal(await page.locator('.preview details').evaluate((el) => el.open), false)
  assert.ok((await page.locator('.preview article').innerText()).includes('Updated text.'))
  assert.ok((await page.locator('.preview article').innerText()).includes('Product unconfirmed.'))
  await click('Copy draft')
  await page.getByText('Draft copied').waitFor()
  await page.getByLabel('Show changes').uncheck()
  assert.equal(
    await page.evaluate(() => window.copiedNote),
    await page.locator('.preview article').textContent(),
  )
  assert.ok(!(await page.evaluate(() => window.copiedNote)).includes(replay.findings[2].noteQuote))
  await page.keyboard.press('Escape')
  await click('Edit')
  await page.locator('.rd-draft textarea').fill('This is an unsaved change.')
  await click('Finish edit')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await click('Cancel')
  assert.equal(requests.length, 0)
  console.log('Recorded review, manual checks, editing, defer, preview and undo passed')

  await resize(390)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await fits()
  assert.ok(
    await button('Recorded example').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
  )
  await click('Recorded example')
  await click('Review 7 findings')
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  await click('Full conversation')
  await click('Close full conversation')
  await click('Defer')
  await page.keyboard.press('Escape')
  await click('Preview note')
  await click('Review finding 1')
  assert.ok(await button('Defer').isDisabled())
  await page.keyboard.press('Escape')
  await fits()
  await resize(320)
  await fits()
  console.log('Mobile review passed')

  available = true
  await resize(1190)
  await page.reload()
  await click('Clear both')
  const visit = { transcript: 'T: Later today.', note: 'Seen next year.' }
  await page.getByLabel('Visit transcript').fill('MRN: 123456')
  await page.getByLabel('Draft note').fill(visit.note)
  assert.ok(await button('Run live review').isDisabled())
  await page.getByLabel('Visit transcript').fill(visit.transcript)
  assert.equal(await button('Recorded example').count(), 0)
  fail = true
  await click('Run live review')
  await page.getByText('Review failed').waitFor()
  fail = false
  await click('Run live review')
  await page.getByRole('heading', { name: 'No findings returned' }).waitFor()
  assert.deepEqual(requests, [visit, visit])
  await click('New visit')
  // The review must follow the submitted records, regardless of layout or order.
  const custom = {
    transcript: 'A-2 / mañana → phone only.\n[other] today is mine.\nA-2 / Friday, yes.',
    note: '☎ / timing\nArriving today.\nOffice visit.\n' + 'Other text. '.repeat(250),
  }
  const make = (quote, noteQuote, suggestion) => ({
    kind: 'conflict',
    urgent: false,
    title: noteQuote,
    noteQuote,
    afterQuote: '',
    suggestion,
    checks: [{ label: 'Source', quote, explanation: 'Compare both texts.' }],
  })
  response = {
    findings: [
      make('A-2 / mañana → phone only.', 'Office visit.', 'Phone only.'),
      make('A-2 / Friday, yes.', 'Arriving today.', 'Friday.'),
    ],
  }
  await page.getByLabel('Visit transcript').fill(custom.transcript)
  await page.getByLabel('Draft note').fill(custom.note)
  await click('Run live review')
  await click('Apply edit')
  await click('Apply edit')
  await click('Preview note')
  await page.getByLabel('Show changes').uncheck()
  assert.equal(
    await page.locator('.preview article').textContent(),
    custom.note.replace('Arriving today.', 'Friday.').replace('Office visit.', 'Phone only.'),
  )
  assert.deepEqual(requests.at(-1), custom)
  await page.keyboard.press('Escape')
  page.once('dialog', (dialog) => dialog.accept())
  await click('New visit')
  await page.getByLabel('Visit transcript').fill(visit.transcript)
  await page.getByLabel('Draft note').fill(visit.note)
  response = {
    findings: [
      {
        ...replay.findings[0],
        urgent: true,
        noteQuote: visit.note,
        checks: [
          { label: 'When', quote: visit.transcript, explanation: 'Timing' },
          { label: 'Context', quote: 'Later today.', explanation: 'Check context' },
        ],
      },
    ],
  }
  await click('Run live review')
  await resize(391)
  await click('Review 1 finding')
  assert.ok(await button('Acknowledge flag').isDisabled())
  await check()
  await check()
  await click('Acknowledge flag')
  await click('Preview note')
  assert.ok(await button('Copy draft').isDisabled())
  assert.deepEqual(errors, [])
  console.log('Custom visit, identifier guard, retry, clean and urgent states passed')
} finally {
  await browser?.close()
  await server.close()
}
