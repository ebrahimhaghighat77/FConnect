import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { parseEntries } from '../src/main/core/whitelist'
import { xrayTunnelConfig } from '../src/main/core/xrayConfig'
import { isBrowser } from '../src/main/presets'
import type { Profile, Whitelist } from '../src/shared/types'

const XRAY = join(__dirname, '..', 'resources', 'bin', 'xray.exe')
const TMP = mkdtempSync(join(tmpdir(), 'fconnect-wl-'))
const PORTS = { apps: [{ id: 'chrome', port: 53201, browser: true }, { id: 'dota2', port: 53202 }], probe: 53203, metrics: 53204, api: 53205 }
const PROFILE = { id: 'x', name: 'x', engine: 'xray', protocol: 'xray-json', transport: '', address: '', xrayJson: { outbounds: [{ tag: 'proxy', protocol: 'blackhole' }] } } as Profile

let core: ChildProcess | undefined
let log = ''
afterAll(() => core?.kill())

const config = (list: Whitelist) => xrayTunnelConfig(PROFILE, PORTS, false, list)

async function until(check: () => unknown): Promise<void> {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 50))
}

async function route(port: number, ip: string, host?: string): Promise<string | undefined> {
  log = ''
  const s = connect(port, '127.0.0.1')
  s.on('error', () => undefined)
  s.write(`CONNECT ${ip}:80 HTTP/1.1\r\nHost: ${ip}:80\r\n\r\n`)
  s.once('data', () => s.write(host ? `GET / HTTP/1.1\r\nHost: ${host}\r\n\r\n` : 'not a known protocol\r\n\r\n'))
  const found = () => /accepted \S+ \[app:\S+ (?:->|>>) ([^\]]+)\]/.exec(log)?.[1]
  await until(found)
  s.destroy()
  return found()
}

describe('browser whitelist', () => {
  it('cleans up pasted sites and addresses', () => {
    expect(parseEntries('https://www.telewebion.com/live?x=1, *.Example.org\n5.160.10.20 5.160.0.0/16 http://1.2.3.4:8080/a')).toEqual([
      'telewebion.com',
      'example.org',
      '5.160.10.20',
      '5.160.0.0/16',
      '1.2.3.4'
    ])
    expect(parseEntries('hello 999.1.1.1 1.2.3.0/40 localhost :: /')).toEqual([])
  })

  it('recognises browsers by their program', () => {
    const app = (name: string, exe: string, custom = false) => isBrowser({ name, processNames: custom ? [exe] : [], iconExe: custom ? undefined : `C:\\Apps\\${exe}` })
    expect([app('Google Chrome', 'chrome.exe'), app('chrome', 'chrome.exe', true), app('Firefox', 'firefox.exe'), app('Opera GX Browser', 'launcher.exe')]).toEqual([true, true, true, true])
    expect([app('Discord', 'Discord.exe'), app('Dota 2', 'dota2.exe', true), app('Visual Studio Code', 'Code.exe')]).toEqual([false, false, false])
  })

  it('sends whitelisted sites direct from the browser only, and changes live', async () => {
    const file = join(TMP, 'c.json')
    writeFileSync(file, JSON.stringify(config({ geos: ['ir'], custom: ['telewebion.com', '203.0.113.0/24'] })))
    core = spawn(XRAY, ['run', '-c', file])
    core.stdout!.on('data', (d) => (log += d))
    await until(() => /started/.test(log))

    const DEAD = '198.51.100.7'
    expect(await route(53201, DEAD, 'www.digikala.com')).toBe('direct:chrome')
    expect(await route(53201, DEAD, 'some-unlisted-name.ir')).toBe('direct:chrome')
    expect(await route(53201, DEAD, 'live.telewebion.com')).toBe('direct:chrome')
    expect(await route(53201, '10.10.34.36', 'www.youtube.com')).toBe('proxy')
    expect(await route(53201, DEAD, 'yandex.ru')).toBe('proxy')
    expect(await route(53201, '5.160.10.20')).toBe('direct:chrome')
    expect(await route(53201, '203.0.113.9')).toBe('direct:chrome')
    expect(await route(53201, '8.8.8.8')).toBe('proxy')
    expect(await route(53202, DEAD, 'www.digikala.com')).toBe('proxy')

    const rules = join(TMP, 'r.json')
    writeFileSync(rules, JSON.stringify({ routing: config({ geos: ['ru'], custom: [] }).routing }))
    execFileSync(XRAY, ['api', 'adrules', '--server=127.0.0.1:53205', rules])
    expect(await route(53201, DEAD, 'yandex.ru')).toBe('direct:chrome')
    expect(await route(53201, DEAD, 'www.digikala.com')).toBe('proxy')
    expect(await route(53202, DEAD, 'yandex.ru')).toBe('proxy')
    expect(core.exitCode).toBeNull()
  }, 60000)
})
