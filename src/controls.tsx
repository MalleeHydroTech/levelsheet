import React, { useEffect, useRef, useState } from 'react'
import * as D from '@radix-ui/react-dialog'
import { X, ChevronDown, Mic, Square, Check, AlertCircle, ChevronRight } from 'lucide-react'
import { Input } from './ui/input'
import { cn } from './ui/utils'
import type { Policy, Profile, Verdict } from './model'
export function Icon({
  label,
  children,
  ...o
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" {...o} className={cn('icon', o.className)} title={label} aria-label={label}>
      {children}
    </button>
  )
}
export function Panel({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  const [leaving, leave] = useState(false)
  useEffect(() => {
    if (!leaving) return
    const id = window.setTimeout(close, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 165)
    return () => clearTimeout(id)
  }, [leaving, close])
  return (
    <D.Root
      open
      onOpenChange={(v) => {
        if (!v) leave(true)
      }}
    >
      <D.Portal>
        <D.Overlay data-exit={leaving} className="veil" />
        <D.Content
          data-exit={leaving}
          aria-describedby={undefined}
          className={cn('panel', wide && 'wide')}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus()
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="ptop">
            <D.Title>{title}</D.Title>
            <D.Close asChild>
              <Icon label="Close" data-sound="back">
                <X />
              </Icon>
            </D.Close>
          </div>
          <div className="body">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
type BaseField = { label: string; value: string; on: (v: string) => void }
export function Field({
  label,
  value,
  on,
  num = false,
  unit = '',
  signed = false,
  ...p
}: BaseField & { num?: boolean; unit?: string; signed?: boolean } & Omit<
    React.ComponentProps<'input'>,
    'value' | 'onChange'
  >) {
  const id = React.useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control">
        {signed && (
          <button
            type="button"
            className="neg"
            title="Change sign"
            aria-label={'Change sign of ' + label}
            onClick={() => on(value.startsWith('-') ? value.slice(1) : '-' + value.replace(/^\+/, ''))}
          >
            ±
          </button>
        )}
        <Input
          {...p}
          id={id}
          aria-describedby={unit ? id + '-unit' : undefined}
          autoComplete="off"
          spellCheck={!num}
          maxLength={num ? 14 : 200}
          inputMode={num ? 'decimal' : undefined}
          value={value}
          onChange={(e) => on(num ? e.target.value.replace(',', '.') : e.target.value)}
        />
        {unit && <small id={id + '-unit'}>{unit}</small>}
      </div>
    </div>
  )
}
export function Pick({
  label,
  value,
  on,
  options,
  locked = false,
  unavailable = [],
}: BaseField & { options: Record<string, string>; locked?: boolean; unavailable?: string[] }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="control">
        <select disabled={locked} value={value} onChange={(e) => on(e.target.value)}>
          {Object.entries(options).map(([k, v]) => (
            <option key={k} value={k} disabled={unavailable.includes(k)}>
              {v}
            </option>
          ))}
        </select>
        <ChevronDown size={17} />
      </div>
    </label>
  )
}
export function Tick({ label, checked, on }: { label: string; checked: boolean; on: (v: boolean) => void }) {
  return (
    <label className="tick">
      <input type="checkbox" checked={checked} onChange={(e) => on(e.target.checked)} />
      {label}
    </label>
  )
}
export function Notes({ label, value, on, hint, rows = 2 }: BaseField & { hint?: string; rows?: number }) {
  const current = useRef({ value, on })
  current.current = { value, on }
  const live = useRef<any>(null),
    [msg, set] = useState(''),
    [active, switchOn] = useState(false)
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  useEffect(
    () => () => {
      if (live.current) {
        live.current.onresult = null
        live.current.onend = null
        live.current.onerror = null
        live.current.abort()
      }
    },
    [],
  )
  function dictate() {
    if (live.current) {
      live.current.stop()
      return
    }
    if (!Speech) {
      set('Use the microphone on your keyboard.')
      return
    }
    if (
      !window.confirm(
        'Start dictation? Your browser may send audio to its speech service. Type notes to keep them on this device.',
      )
    )
      return
    try {
      const rec = new Speech()
      rec.lang = 'en-AU'
      rec.continuous = false
      rec.interimResults = false
      rec.onresult = (e: any) =>
        current.current.on(
          [current.current.value, e.results[0][0].transcript].filter(Boolean).join(' ').slice(0, 6000),
        )
      rec.onerror = () => set('Dictation unavailable. Use the microphone on your keyboard.')
      rec.onend = () => {
        live.current = null
        switchOn(false)
      }
      rec.start()
      live.current = rec
      set('')
      switchOn(true)
    } catch {
      set('Use the microphone on your keyboard.')
    }
  }
  return (
    <div className="field">
      <label>
        {label}
        <textarea
          aria-label={label}
          rows={rows}
          maxLength={6000}
          value={value}
          placeholder={hint}
          onChange={(e) => on(e.target.value)}
        />
      </label>
      <Icon
        className={cn('voice', active && 'active')}
        label={active ? 'Stop dictation' : 'Dictate ' + label.toLowerCase()}
        onClick={dictate}
      >
        {active ? <Square /> : <Mic />}
      </Icon>
      {active && <small role="status">Listening. Check the text before you save.</small>}
      {msg && <small role="status">{msg}</small>}
    </div>
  )
}
export const valid = (v: string, signed = false) =>
  new RegExp('^' + (signed ? '[+-]?' : '') + '(?:[0-9]+(?:[.][0-9]{0,4})?|[.][0-9]{1,4})$').test(v.trim()) &&
  Math.abs(Number(v)) < 1e6
export function Status({ v }: { v: Verdict }) {
  return (
    <span className={cn('badge', v)}>
      {v === 'pass' ? <Check /> : v === 'fail' ? <AlertCircle /> : null}
      {v === 'pass' ? 'Within tolerance' : v === 'fail' ? 'Outside tolerance' : 'Incomplete'}
    </span>
  )
}
export function Disclosure({
  title,
  children,
  open = false,
}: {
  title: string
  children: React.ReactNode
  open?: boolean
}) {
  return (
    <details open={open || undefined}>
      <summary>
        {title}
        <ChevronRight />
      </summary>
      <div className="group">{children}</div>
    </details>
  )
}
export const rules: Record<Policy['rule'], string> = {
  workbook: 'Greater of 4 mm or √changes',
  fixed: 'Fixed limit',
  changes: 'Base plus √changes',
}
export function policyOK(p: Policy) {
  return (
    [p.plateLimit, p.fixed, p.base, p.per, p.rate, p.minimum, p.months].every((v) => valid(v)) &&
    +p.per > 0 &&
    +p.minimum > 0 &&
    +p.months > 0 &&
    Number.isInteger(+p.months)
  )
}
export function Limits({ p, on, kind }: { p: Policy; on: (p: Policy) => void; kind?: 'test' | 'survey' }) {
  const field = (k: keyof Policy) => ({ value: p[k], on: (v: string) => on({ ...p, [k]: v }) })
  return (
    <>
      {kind !== 'test' && (
        <>
          <Pick label="Allowable misclose" {...field('rule')} options={rules} />
          {p.rule !== 'workbook' && (
            <Field
              num
              label={p.rule === 'fixed' ? 'Fixed limit' : 'Base allowance'}
              {...field(p.rule === 'fixed' ? 'fixed' : 'base')}
              unit="mm"
            />
          )}
          <Field num label="Plate adjustment threshold" {...field('plateLimit')} unit="mm" />
        </>
      )}
      {kind !== 'survey' && (
        <>
          <div className="pair">
            <Field num label="Collimation limit" {...field('rate')} unit="mm" />
            <Field num label="Per distance" {...field('per')} unit="m" />
          </div>
          <div className="line">
            <button type="button" className="minor" onClick={() => on({ ...p, rate: '1', per: '20' })}>
              1 mm per 20 m
            </button>
            <button type="button" className="minor" onClick={() => on({ ...p, rate: '1', per: '10' })}>
              CC8 · 1 mm per 10 m
            </button>
          </div>
          <div className="pair">
            <Field label="Peg spacing, min." num unit="m" {...field('minimum')} />
            <Field label="Reminder" num unit="months" {...field('months')} />
          </div>
        </>
      )}
    </>
  )
}
export function haptic(p: Profile) {
  if (p.haptic) navigator.vibrate?.(12)
}
export function Messages({ messages }: { messages: string[] }) {
  return messages.length ? (
    <div className="advice">
      {Array.from(new Set(messages)).map((v) => (
        <p key={v}>{v}</p>
      ))}
    </div>
  ) : null
}
