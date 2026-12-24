import { useEffect } from 'react'

// The browser owns the keyboard. Avoid a second pan while it opens. Move just
// enough to show the label and field, and only if the browser left them covered.
function reveal(input: Element) {
  const vp = window.visualViewport
  const field = input.closest('.field') || input
  const bounds = field.getBoundingClientRect()
  const viewportTop = vp?.offsetTop ?? 0
  const viewportEnd = viewportTop + (vp?.height ?? window.innerHeight)
  const box = bounds.height > viewportEnd - viewportTop - 26 ? input.getBoundingClientRect() : bounds
  const delta =
    box.bottom > viewportEnd - 14
      ? box.bottom - viewportEnd + 14
      : box.top < viewportTop + 8
        ? box.top - viewportTop - 8
        : 0
  if (Math.abs(delta) < 2) return
  const panel = input.closest<HTMLElement>('.body')
  if (panel) {
    const r = panel.getBoundingClientRect()
    if (box.bottom > r.bottom || box.top < r.top)
      input.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    else panel.scrollBy({ top: delta, behavior: 'instant' })
  } else window.scrollBy({ top: delta, behavior: 'instant' })
}

export function focusReading(el?: HTMLInputElement | null) {
  if (!el?.isConnected) return
  el.focus({ preventScroll: true })
  // On touch devices reveal once, after the viewport has resized.
  if (document.activeElement === el && !window.matchMedia('(pointer: coarse)').matches) reveal(el)
}

export function useFieldFocus() {
  useEffect(() => {
    const vp = window.visualViewport
    let timer = 0
    const settle = () => {
      clearTimeout(timer)
      const target = document.activeElement
      if (
        !target?.matches(
          '.booking-form input, .booking-form textarea, .test input, .body input, .body textarea',
        )
      )
        return
      if (!window.matchMedia('(pointer: coarse)').matches) return
      timer = window.setTimeout(() => {
        if (target.isConnected && document.activeElement === target && (vp?.scale ?? 1) === 1) reveal(target)
      }, 200)
    }
    document.addEventListener('focusin', settle)
    vp?.addEventListener('resize', settle)
    window.addEventListener('resize', settle)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('focusin', settle)
      vp?.removeEventListener('resize', settle)
      window.removeEventListener('resize', settle)
    }
  }, [])
}
