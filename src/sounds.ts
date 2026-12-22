import { useEffect } from 'react'
import { createBank } from '../soundboard/bank.js'

// Keep the approved SB1 action order independent of button labels and visual styles.
const actions = ['tap', 'back', 'start', 'reading', 'foresight', 'backsight', 'finish', 'pdf']
const bank = createBank()
const clips = new Map<number, AudioBuffer>()
let speaker: AudioContext | undefined
let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined

function tapBuffer(ctx: AudioContext, role: number) {
  const cached = clips.get(role)
  if (cached) return cached
  const samples = bank.get(role, bank.suggested[role])
  // Keep the original sample rate even if the phone's output device runs at 44.1 kHz.
  const buffer = ctx.createBuffer(1, samples.length, bank.rate)
  buffer.getChannelData(0).set(samples)
  clips.set(role, buffer)
  return buffer
}

export function playTap(action = 'tap') {
  try {
    if (!speaker || speaker.state === 'closed') speaker = new AudioContext({ latencyHint: 'interactive' })
    const ctx = speaker
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    const source = ctx.createBufferSource()
    source.buffer = tapBuffer(ctx, Math.max(0, actions.indexOf(action)))
    const gain = ctx.createGain()
    gain.gain.value = bank.gain()
    source.connect(gain).connect(ctx.destination)
    // Fade a previous press over 4 ms so quick taps neither pile up nor crackle.
    if (playing && playing.source.context === ctx) {
      const t = ctx.currentTime
      playing.gain.gain.setValueAtTime(bank.gain(), t)
      playing.gain.gain.linearRampToValueAtTime(0, t + 0.004)
      playing.source.stop(t + 0.005)
    }
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (playing?.source === source) playing = undefined
    }
    source.start()
    playing = { source, gain }
  } catch {
    // Audio support or permission must never interrupt a survey.
  }
}

export function useButtonSounds(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    // One activation covers touch, mouse and keyboard, including portalled dialogs.
    // A press acknowledges the control. It never announces a successful save.
    const press = (event: MouseEvent) => {
      if (!event.isTrusted || !(event.target instanceof Element)) return
      const button = event.target.closest('button, summary')
      if (!button || button.matches(':disabled, [aria-disabled="true"]')) return
      playTap(button.getAttribute('data-sound') ?? 'tap')
    }
    document.addEventListener('click', press, true)
    return () => document.removeEventListener('click', press, true)
  }, [enabled])
}
