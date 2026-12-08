/**
 * Capture real screenshots of the running application.
 *
 * Requires the API (:8000) and the Vite dev server (:5173) to be running, plus
 * a seeded account. Credentials come from the environment:
 *
 *   SEED_EMAIL=demo@example.com SEED_PASSWORD='...' npm run screenshots
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

import puppeteer from 'puppeteer-core'

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const EMAIL = process.env.SEED_EMAIL
const PASSWORD = process.env.SEED_PASSWORD
const OUT_DIR = process.env.SCREENSHOT_DIR ?? path.resolve(process.cwd(), '..', 'screenshots')
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome'

if (!EMAIL || !PASSWORD) {
  console.error('SEED_EMAIL and SEED_PASSWORD must be set to capture screenshots.')
  process.exit(2)
}

const routes = [
  { name: 'dashboard', path: '/', ready: '.stat-value' },
  { name: 'transactions', path: '/transactions', ready: 'table.data-table' },
  { name: 'categories', path: '/categories', ready: '.category-card' },
  { name: 'budgets', path: '/budgets', ready: 'table.data-table' },
  { name: 'profile', path: '/profile', ready: '#profile-name' },
]

await mkdir(OUT_DIR, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
})

try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 })

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' })
  await page.screenshot({ path: path.join(OUT_DIR, 'login.png') })
  console.log('captured login.png')

  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle0' })
  await page.screenshot({ path: path.join(OUT_DIR, 'register.png') })
  console.log('captured register.png')

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' })
  await page.type('#email', EMAIL)
  await page.type('#password', PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForSelector('.stat-value', { timeout: 20000 })
  await new Promise((resolve) => setTimeout(resolve, 1200))

  for (const route of routes) {
    await page.goto(`${BASE}${route.path}`, { waitUntil: 'networkidle0' })
    await page.waitForSelector(route.ready, { timeout: 20000 })
    await new Promise((resolve) => setTimeout(resolve, 900))
    await page.screenshot({ path: path.join(OUT_DIR, `${route.name}.png`) })
    console.log(`captured ${route.name}.png`)
  }

  // English dashboard, to show the language switch.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.lang-toggle button:nth-child(2)', { timeout: 20000 })
  await page.click('.lang-toggle button:nth-child(2)')
  await page.waitForSelector('.stat-value', { timeout: 20000 })
  await new Promise((resolve) => setTimeout(resolve, 1200))
  await page.screenshot({ path: path.join(OUT_DIR, 'dashboard-en.png') })
  console.log('captured dashboard-en.png')
} finally {
  await browser.close()
}
