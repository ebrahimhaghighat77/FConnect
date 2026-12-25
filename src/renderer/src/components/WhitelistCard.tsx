import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { Geo, Snapshot } from '../../../shared/types'
import { errorText } from '../lib'
import { Switch } from './Switch'
import { toast } from './Toast'

const COUNTRIES: { geo: Geo; name: string; detail: string }[] = [
  { geo: 'ir', name: 'Iran', detail: 'Banks, shops, streaming, government and every .ir site.' },
  { geo: 'ru', name: 'Russia', detail: 'Banks, marketplaces, government and other Russian sites.' },
  { geo: 'cn', name: 'China', detail: 'Shopping, video, banks and other Chinese sites.' }
]

export function WhitelistCard({ snap }: { snap: Snapshot }) {
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const { geos, custom } = snap.settings.whitelist ?? { geos: [], custom: [] }
  const browsers = snap.apps.filter((a) => a.browser && snap.settings.selectedApps.includes(a.id))

  const run = async (fn: () => Promise<void>, done?: () => void) => {
    setBusy(true)
    try {
      await fn()
      done?.()
    } catch (e) {
      toast(errorText(e), 'bad')
    } finally {
      setBusy(false)
    }
  }
  const add = () => text.trim() && void run(() => window.fc.addWhitelist(text), () => setText(''))

  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="px-5 py-4">
        <div className="text-[14px] font-medium">Sites that skip the tunnel</div>
        <p className="mt-1 max-w-[72ch] text-[12.5px] leading-relaxed text-faint">
          They open with your normal internet and see your real IP. Only browsers are affected, never games or other apps. Reload pages
          that are already open after a change.
        </p>
        <p className={`mt-1.5 text-[12.5px] ${browsers.length ? 'text-cyan' : 'text-warn'}`}>
          {browsers.length ? `Works in ${browsers.map((b) => b.name).join(', ')}.` : 'No browser is picked in the Library yet, so this does nothing for now.'}
        </p>
      </div>
      {COUNTRIES.map((c) => (
        <div key={c.geo} className="flex items-center gap-4 px-5 py-3.5">
          <span className="w-8 shrink-0 rounded bg-violet/20 py-0.5 text-center font-display text-[12px] font-semibold uppercase text-violet">{c.geo}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-medium">{c.name}</div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">{c.detail}</p>
          </div>
          <Switch on={geos.includes(c.geo)} busy={busy} onChange={(v) => void run(() => window.fc.setWhitelistGeo(c.geo, v))} label={`Whitelist ${c.name}`} />
        </div>
      ))}
      <div className="px-5 py-4">
        <div className="text-[14px] font-medium">Your own sites</div>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">A site covers its subdomains too. An IP or range only counts when you open that address directly.</p>
        <div className="mt-3 flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="example.com or 5.160.0.0/16"
            aria-label="Site or IP to whitelist"
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-void px-3 text-[13px] outline-none focus:border-violet/60"
          />
          <button
            disabled={busy || !text.trim()}
            onClick={add}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3.5 text-[13px] hover:border-violet/60 disabled:opacity-50"
          >
            <Plus className="size-4" />
            Add
          </button>
        </div>
        {custom.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {custom.map((e) => (
              <span key={e} className="flex max-w-full items-center gap-1 rounded-lg bg-raised py-1 pl-2.5 pr-1 text-[12.5px]">
                <span className="truncate">{e}</span>
                <button
                  disabled={busy}
                  onClick={() => void run(() => window.fc.removeWhitelist(e))}
                  title="Remove"
                  aria-label={`Remove ${e}`}
                  className="grid size-5 shrink-0 place-items-center rounded text-muted hover:text-bad"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
