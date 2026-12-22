import { useEffect, useRef } from 'react'
import { mallee } from './mallee'

let etched: HTMLCanvasElement | undefined
export function Land() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')
    if (!c) return
    if (etched) {
      c.drawImage(etched, 0, 0)
      return
    }
    const art = new Image()
    art.onload = () => {
      const stamp = document.createElement('canvas')
      stamp.width = 1360
      stamp.height = 830
      const g = stamp.getContext('2d')!
      mallee(g)
      g.drawImage(art, 165, 0, 830, 830)
      etched = stamp
      c.drawImage(stamp, 0, 0)
    }
    art.src = './art/level.png'
  }, [])
  return (
    <canvas
      ref={ref}
      className="land"
      width="1360"
      height="830"
      role="img"
      aria-label="Sokkia SDL50 on a tripod overlooking the Murray River, red gums and Mallee cliffs at sunset"
    />
  )
}
