// Essai de l'APK sur un émulateur : chaque rôle arrive dans son espace, et la
// position du livreur continue d'arriver en base écran éteint plus de 5 minutes
// (au-delà, Android bride les requêtes de la WebView).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { _android } from '@playwright/test'
import { sessionCookie } from '../stack/jwt.mjs'

const OUT = process.argv[2]
const PKG = 'dz.wassalli.app'
const DRIVER = '00000000-0000-4000-8000-00000000d001'
const ORDER = '22222222-0000-4000-8000-000000000001'
const ROLES = [
  ['client', '00000000-0000-4000-8000-00000000c001', '/'],
  ['boutique', '00000000-0000-4000-8000-00000000b001', '/boutique'],
  ['livreur', DRIVER, '/livreur'],
]
const SCREEN_OFF_MINUTES = 7

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' })
const shot = (name) => writeFileSync(`${OUT}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }))
const gps = (lat, lng) => adb('emu', 'geo', 'fix', String(lng), String(lat))
const sql = (q) => execFileSync('psql', ['-X', '-A', '-t', '-F', ' ', '-d', 'wassalli_e2e', '-c', q], { encoding: 'utf8' }).trim()
const read = (table, lat, at, where) => {
  const [value, age] = sql(`select ${lat}, extract(epoch from now() - ${at})::int from ${table} where ${where}`).split(' ').map(Number)
  return { lat: value, age }
}
const heartbeat = () => read('driver_profiles', 'current_lat', 'last_seen_at', `id = '${DRIVER}'`)
const tracking = () => read('order_tracking', 'lat', 'updated_at', `order_id = '${ORDER}'`)
const near = (a, b) => Math.abs(a - b) < 0.0005

async function until(label, check, seconds) {
  const end = Date.now() + seconds * 1000
  let last
  while (Date.now() < end) {
    last = check()
    if (last.ok) return
    await sleep(2000)
  }
  assert.fail(`${label} : ${JSON.stringify(last)}`)
}

const [device] = await _android.devices()
assert(device, 'aucun émulateur')
gps(36.48, 2.84)
adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`)
const page = await (await device.webView({ pkg: PKG })).page()
await page.waitForLoadState()
await sleep(4000)
shot('1-visiteur')
assert.equal(await page.evaluate(() => window.Capacitor?.isNativePlatform?.()), true, 'pont natif absent')

for (const [i, [role, id, home]] of ROLES.entries()) {
  await page.evaluate((v) => { document.cookie = `sb-localhost-auth-token=${v}; path=/` }, sessionCookie(id))
  await page.goto('http://localhost:3200/')
  assert.equal(new URL(page.url()).pathname, home, `accueil du rôle ${role}`)
  await sleep(4000)
  shot(`${i + 2}-${role}`)
  console.log(`✓ ${role} arrive sur ${home}`)
}

await until('livreur en ligne', () => { const h = heartbeat(); return { ...h, ok: near(h.lat, 36.48) && h.age < 40 } }, 60)
console.log('✓ position du livreur en ligne reçue')

await page.getByRole('link', { name: /Reprendre ma course/ }).click()
await page.waitForURL(/livreur\/course/)
await until('course suivie', () => { const c = tracking(); return { ...c, ok: near(c.lat, 36.48) && c.age < 40 } }, 60)
await sleep(3000)
shot('5-course')
const service = adb('shell', 'dumpsys', 'activity', 'services', PKG)
assert.match(service, /isForeground=true/, 'service de suivi au premier plan absent')
console.log('✓ course suivie, notification permanente active')

adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP')
const start = Date.now()
let lat = 36.48
while (Date.now() - start < SCREEN_OFF_MINUTES * 60_000) {
  lat += 0.002
  gps(lat, 2.84)
  await sleep(45_000)
  const h = heartbeat()
  const c = tracking()
  console.log(`écran éteint ${Math.round((Date.now() - start) / 1000)} s : envoyé ${lat.toFixed(3)}, en ligne ${h.lat} (${h.age} s), course ${c.lat} (${c.age} s)`)
  assert(near(c.lat, lat) && c.age < 60, 'la course n’est plus suivie écran éteint')
  assert(near(h.lat, lat) && h.age < 90, 'le livreur en ligne n’est plus suivi écran éteint')
}
console.log(`✓ position reçue pendant ${SCREEN_OFF_MINUTES} min écran éteint`)
await device.close()
