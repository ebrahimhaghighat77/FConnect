import type { Whitelist } from '../../shared/types'

const CIDR = /^((?:\d{1,3}\.){3}\d{1,3})(?:\/(\d{1,2}))?$/

function parseEntry(raw: string): string | undefined {
  const bare = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '')
  const ip = CIDR.exec(bare.replace(/(?<=\d)(:\d+)?(\/(?!\d{1,2}$).*)?$/, ''))
  if (ip) return ip[1].split('.').every((n) => Number(n) <= 255) && Number(ip[2] ?? 32) <= 32 ? ip[0] : undefined
  try {
    const host = new URL(`http://${bare}`).hostname.replace(/^\*?\./, '').replace(/^www\./, '').replace(/\.$/, '')
    return /^([a-z0-9_-]+\.)+(xn--[a-z0-9-]+|[a-z]{2,})$/.test(host) ? host : undefined
  } catch {
    return undefined
  }
}

export function parseEntries(text: string): string[] {
  const found = text.split(/[\s,;]+/).filter(Boolean).map(parseEntry)
  return [...new Set(found.filter((e) => e !== undefined))]
}

export const directTag = (appId: string): string => `direct:${appId}`

export function whitelistRules(list: Whitelist, inboundTag: string, outboundTag: string): Record<string, unknown>[] {
  const ips = list.custom.filter((e) => CIDR.test(e))
  const domain = [...list.geos.map((g) => `geosite:located-in-${g}`), ...list.custom.filter((e) => !CIDR.test(e)).map((e) => `domain:${e}`)]
  const ip = [...list.geos.map((g) => `geoip:${g}`), ...ips]
  return [...(domain.length ? [{ domain }] : []), ...(ip.length ? [{ ip }] : [])].map((m) => ({ inboundTag: [inboundTag], ...m, outboundTag }))
}
