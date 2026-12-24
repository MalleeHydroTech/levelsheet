import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { version } from '../package.json'
import { Disclosure } from './controls'

const releases = [
  [
    version,
    '24/12/2026',
    'Review the run before you leave the station. Record a plate adjustment or leave the plate in place. Gauge datum now appears as GD. Open Register for the CSV column guide. Back up and restore your field book in Settings.',
  ],
  [
    '0.3.0',
    '22/12/2026',
    'The field book shows only your saved records. Open the Field guide for examples and the illustrated walkthrough. Choose where the staff rests for water level sights. View local gauge height alongside AHD when the datum connection is known.',
  ],
  [
    '0.2.4',
    '18/12/2026',
    'Register updates keep withdrawn marks flagged. The practice records use fictional stations and instruments.',
  ],
  [
    '0.2.3',
    '13/12/2026',
    'Distinct sounds confirm actions such as saving a reading. Turn them off in Settings.',
  ],
  ['0.2.2', '13/12/2026', 'Added the river illustration and optional button sounds.'],
  ['0.2.1', '13/12/2026', 'Updated the instrument and tripod on the home screen.'],
  ['0.2.0', '13/12/2026', 'Added the station, mark and instrument register, CSV import and manual updates.'],
  ['0.1.0', '13/12/2026', 'First field trial with offline level runs, two-peg tests and reports.'],
]

// Browser update() can finish before the new worker has cached every file.
function waitForWorker(worker: ServiceWorker, target: 'installed' | 'activated') {
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => finish(false), 45000)
    function finish(ok: boolean) {
      clearTimeout(timeout)
      worker.removeEventListener('statechange', changed)
      if (ok) resolve()
      else reject(new Error('Update incomplete'))
    }
    function changed() {
      if (worker.state === target || worker.state === 'activated') finish(true)
      else if (worker.state === 'redundant') finish(false)
    }
    worker.addEventListener('statechange', changed)
    changed()
  })
}

function singleWindow(worker: ServiceWorker, action: 'check' | 'apply') {
  return new Promise<boolean>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    const timeout = window.setTimeout(() => finish('error'), 6000)
    function finish(result: unknown) {
      clearTimeout(timeout)
      port1.close()
      if (result === 'ready' || result === 'busy') resolve(result === 'ready')
      else reject(new Error('Update not available'))
    }
    port1.onmessage = (event) => finish(event.data)
    worker.postMessage('levelsheet:' + action, [port2])
  })
}

export function Updates({ unsaved = false }: { unsaved?: boolean }) {
  const [candidate, setCandidate] = useState<ServiceWorker | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, tell] = useState('')
  const canReload = useRef(false)
  useEffect(() => {
    canReload.current = !unsaved
    return () => {
      canReload.current = false
    }
  }, [unsaved])

  async function update() {
    const applying = Boolean(candidate)
    if (busy || (applying && unsaved)) return
    if (!('serviceWorker' in navigator)) return tell('This browser cannot update LevelSheet offline.')
    if (!applying && !navigator.onLine) return tell('Connect to the internet to check for updates.')
    setBusy(true)
    tell(applying ? 'Updating LevelSheet…' : 'Checking for updates…')
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration?.active) {
        tell('Open LevelSheet online and wait for Offline ready. Then check again.')
        return
      }
      if (!applying) {
        if (!registration.installing) await registration.update()
        const installing = registration.installing
        if (installing) await waitForWorker(installing, 'installed')
      }
      const waiting = registration.waiting
      setCandidate(null)
      if (!waiting) {
        tell(applying ? 'The update changed. Check again.' : 'LevelSheet is up to date.')
        return
      }
      if (applying && (waiting !== candidate || !canReload.current)) {
        tell('Check for updates again.')
        return
      }
      if (!(await singleWindow(waiting, applying ? 'apply' : 'check'))) {
        tell('Close other LevelSheet tabs and windows. Then check again.')
        return
      }
      if (!applying) {
        setCandidate(waiting)
        tell('The update is ready. LevelSheet will reopen.')
        return
      }
      await waitForWorker(waiting, 'activated')
      // Only the window that requested activation may reload. Leaving Settings
      // or changing a preference during the update cancels that reload.
      if (canReload.current) window.location.reload()
      else tell('Save settings and reopen LevelSheet to finish the update.')
    } catch {
      setCandidate(null)
      tell(
        applying
          ? 'Close all LevelSheet windows and reopen the app.'
          : 'Could not check for updates. Check your connection and try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="line update-line">
        <small>LevelSheet {version}</small>
        <button
          type="button"
          className="secondary compact push"
          onClick={update}
          disabled={busy || (!!candidate && unsaved)}
        >
          <RefreshCw size={16} aria-hidden="true" />
          {candidate ? 'Update now' : 'Check for updates'}
        </button>
      </div>
      <small className="update-status" role="status">
        {candidate && unsaved ? 'Save your settings before you update.' : notice}
      </small>
      <Disclosure title="Version history">
        {releases.map(([number, date, summary]) => (
          <div key={number}>
            <b>{number}</b> <small>{date}</small>
            <p>{summary}</p>
          </div>
        ))}
      </Disclosure>
    </div>
  )
}
