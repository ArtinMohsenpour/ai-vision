'use client'

import { useEffect, useRef } from 'react'

import styles from './project-portfolio.module.css'

const cycle = Math.PI * 2

const sceneWidth = 480
const sceneHeight = 184
const surfaceY = 107
const ledgeY = 124
const lipY = ledgeY + 1
const beat = 3.2

const drips = [
  { x: 200, period: 2.8, delay: 1.5, distance: 30, radius: 2 },
  { x: 269, period: 3.4, delay: 0.25, distance: 35, radius: 2.4 },
]

function shoreline(angle: number, time: number) {
  const edge = 1 + 0.035 * Math.sin(5 * angle + 0.6) + 0.023 * Math.sin(9 * angle + time * 0.35)
  const front = Math.sin(angle)
  const x = 240 + Math.cos(angle) * 207 * edge
  if (front <= 0) return { x, y: surfaceY + front * 27 * edge }
  const y = Math.min(surfaceY + front * 18 * edge, ledgeY - 1.5)

  // Ease the front shore down to the divider only at the two drop origins.
  for (const drip of drips) {
    const distance = Math.abs(x - drip.x)
    if (distance >= 15) continue
    const u = Math.min(1, (15 - distance) / 12)
    return { x, y: y + (lipY - y) * u * u * (3 - 2 * u) }
  }
  return { x, y }
}

// Project a thin, flared sheet of water into the same perspective as the pool.
function drawCrown(
  ctx: CanvasRenderingContext2D,
  x: number,
  age: number,
  green: string,
  light: string,
  dark: string,
) {
  if (age <= 0 || age >= 1) return
  const lift = Math.sin(Math.PI * age) * (1 - 0.48 * age)
  const radius = 8 + 34 * age
  function lip(angle: number) {
    const peaks = (0.5 + 0.5 * Math.cos(7 * angle + 1.4 * Math.sin(3 * angle))) ** 2
    const r = radius + lift * (9 + peaks * 6)
    return {
      x: x + r * Math.cos(angle),
      y: surfaceY + 0.26 * r * Math.sin(angle) - lift * (16 + 34 * peaks),
    }
  }
  // Draw the far wall first so the near lip occludes its base.
  for (const start of [Math.PI, 0]) {
    const end = start + Math.PI
    ctx.beginPath()
    for (let i = 0; i <= 80; i++) {
      const p = lip(start + (Math.PI * i) / 80)
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.strokeStyle = light
    ctx.lineWidth = 1.2
    ctx.globalAlpha = lift * 0.9
    ctx.stroke()
    ctx.ellipse(x, surfaceY, radius, radius * 0.26, 0, end, start, true)
    ctx.closePath()
    const glass = ctx.createLinearGradient(x - radius, 0, x + radius, 0)
    glass.addColorStop(0, dark)
    glass.addColorStop(0.18, green)
    glass.addColorStop(0.34, light)
    glass.addColorStop(0.42, green)
    glass.addColorStop(0.68, dark)
    glass.addColorStop(0.91, green)
    glass.addColorStop(1, light)
    ctx.fillStyle = glass
    ctx.globalAlpha = lift * (start === 0 ? 0.9 : 0.65)
    ctx.fill()
  }
}

export function PortfolioWater({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(1.02)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const css = getComputedStyle(canvas)
    const color = (name: string) => css.getPropertyValue(name).trim()
    const moss = color('--primary')
    const light = color('--hero-current')
    const shadow = color('--primary-foreground')
    const olive = color('--chip')
    let width = 0
    let height = 0
    let visible = false
    let frame = 0
    let last = 0

    function draw() {
      if (!ctx || !width || !height) return
      const t = elapsed.current
      ctx.clearRect(0, 0, sceneWidth, sceneHeight)
      const phase = t % beat
      const impactX = 240 + 31 * Math.sin(Math.floor(t / beat) * 2.4)
      const age = phase - 0.68
      ctx.save()
      // One shallow surface. Its irregular shoreline encloses every reflection.
      ctx.beginPath()
      for (let i = 0; i <= 384; i++) {
        const { x, y } = shoreline((i * cycle) / 384, t)
        if (!i) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.clip()
      const sheen = ctx.createLinearGradient(0, surfaceY - 28, 0, ledgeY)
      sheen.addColorStop(0, olive)
      sheen.addColorStop(0.22, moss)
      sheen.addColorStop(0.4, olive)
      sheen.addColorStop(0.67, shadow)
      sheen.addColorStop(0.88, olive)
      sheen.addColorStop(1, moss)
      ctx.fillStyle = sheen
      ctx.globalAlpha = 0.82
      ctx.fill()

      for (let i = 0; i < 15; i++) {
        const r = 30 + i * 14
        const a = i * 2.38 + 0.19 * Math.sin(t * 0.75 + i)
        ctx.beginPath()
        ctx.ellipse(237, surfaceY, r, r * 0.13, 0, a, a + 0.85)
        ctx.lineWidth = 0.6 + (i % 3) * 0.3
        ctx.strokeStyle = light
        ctx.globalAlpha = 0.16 + 0.11 * Math.sin(a + t)
        ctx.stroke()
      }
      // The preceding impact continues expanding as the next drop approaches.
      for (let previous = 1; previous >= 0; previous--) {
        const rippleAge = age + previous * beat
        const origin = 240 + 31 * Math.sin((Math.floor(t / beat) - previous) * 2.4)
        for (let ring = 0; ring < 3; ring++) {
          const spread = rippleAge - ring * 0.14
          if (spread <= 0 || spread >= 3.6) continue
          const r = 8 + 71 * spread
          ctx.beginPath()
          ctx.ellipse(origin, surfaceY, r, r * 0.16, 0, 0, cycle)
          ctx.lineWidth = 1.8 - spread * 0.32
          ctx.strokeStyle = moss
          ctx.globalAlpha = 0.65 * (1 - spread / 3.6)
          ctx.stroke()
        }
      }
      ctx.restore()
      function drop(x: number, y: number, radius: number, stretch: number) {
        if (!ctx) return
        const glass = ctx.createRadialGradient(
          x - radius * 0.3,
          y - radius * 0.5,
          0,
          x,
          y,
          radius * stretch,
        )
        glass.addColorStop(0, light)
        glass.addColorStop(0.28, moss)
        glass.addColorStop(0.74, olive)
        glass.addColorStop(1, moss)
        ctx.fillStyle = glass
        ctx.beginPath()
        ctx.ellipse(x, y, radius, radius * stretch, 0, 0, cycle)
        ctx.fill()
      }
      if (age < 0) {
        const fall = phase / 0.68
        ctx.globalAlpha = Math.min(1, fall * 5)
        drop(impactX, 15 + (surfaceY - 15) * fall * fall, 3.5, 1 + fall * 0.55)
      } else {
        drawCrown(ctx, impactX, age / 0.94, moss, light, shadow)
        const flight = (age - 0.13) / 0.93
        if (flight > 0 && flight < 1) {
          ctx.globalAlpha = Math.min(1, flight * 8, (1 - flight) * 6)
          for (let i = 0; i < 9; i++) {
            const a = (i * cycle) / 9 + 0.42
            const r = 18 + (24 + 19 * Math.cos(a * 3)) * flight
            const h = (43 + 22 * Math.sin(a * 5)) * 4 * flight * (1 - flight)
            drop(
              impactX + Math.cos(a) * r,
              surfaceY + Math.sin(a) * r * 0.25 - h,
              1.3 + (i % 3) * 0.65,
              1.25,
            )
          }
        }
      }
      for (const spill of drips) {
        const seconds = (t - spill.delay + spill.period) % spill.period
        if (seconds >= 1.22) continue
        const growth = Math.min(1, seconds / 0.52)
        const fall = Math.max(0, (seconds - 0.52) / 0.7)
        const x = spill.x
        const y = lipY
        const radius = spill.radius * growth
        if (!radius) continue
        const neck = growth * Math.max(0, 1 - fall * 4)
        if (neck > 0) {
          ctx.beginPath()
          ctx.moveTo(x - 6 * neck, y - 1)
          ctx.bezierCurveTo(x - radius, y + 1, x - radius * neck, y + 9 * neck, x, y + 9 * neck)
          ctx.bezierCurveTo(x + radius * neck, y + 9 * neck, x + radius, y + 1, x + 6 * neck, y - 1)
          ctx.globalAlpha = 0.8 * growth
          ctx.fillStyle = moss
          ctx.fill()
        }
        ctx.globalAlpha = Math.min(1, growth * 3, (1 - fall) * 4)
        drop(x, y + 9 * growth + spill.distance * fall * fall, radius, 1.15 + 0.55 * fall)
      }
      ctx.globalAlpha = 1
    }

    function tick(now: number) {
      if (last) elapsed.current += Math.min(now - last, 64) / 1000
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      last = 0
      if (visible && !still && !document.hidden) frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width
      height = entry.contentRect.height
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      ctx.setTransform(canvas.width / sceneWidth, 0, 0, canvas.height / sceneHeight, 0, 0)
      draw()
    })
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    resize.observe(canvas)
    observer.observe(canvas)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [still])

  return (
    <div
      className={styles.waterline}
      style={{ aspectRatio: `${sceneWidth} / ${ledgeY}` }}
      aria-hidden="true"
    >
      <canvas className={styles.water} width={sceneWidth} height={sceneHeight} ref={ref} />
    </div>
  )
}
