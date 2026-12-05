"use client"

import { useEffect, useRef } from "react"

export const REST = { x: -6, y: 0 }
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

// Rotation in degrees: x tilts it toward or away from you, y turns it around.
export type Motion = {
  x: number
  y: number
  vx: number
  vy: number
  dragging: boolean
  touched: boolean
  target: { x: number; y: number } | null
  pointer: { x: number; y: number } | null
}

// How a slab you can turn over moves: drag (or use the arrow keys) to rotate it, flick it to spin
// it, double-click or press Home to set it straight. Untouched, it sways gently. `onFrame` runs
// after every step with the current motion.
export function useSlabMotion(onFrame?: (motion: Motion) => void) {
  const motion = useRef<Motion>({
    x: REST.x,
    y: -18,
    vx: 0,
    vy: 0,
    dragging: false,
    touched: false,
    target: null,
    pointer: null,
  })
  const frameRef = useRef(onFrame)
  useEffect(() => {
    frameRef.current = onFrame
  })

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const m = motion.current
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      if (!m.dragging) {
        if (m.target) {
          m.x += (m.target.x - m.x) * (reduce ? 1 : 0.12)
          m.y += (m.target.y - m.y) * (reduce ? 1 : 0.12)
          if (Math.abs(m.target.x - m.x) + Math.abs(m.target.y - m.y) < 0.05) {
            m.x = m.target.x
            m.y = m.target.y
            m.target = null
          }
        } else if (!m.touched) {
          if (!reduce) {
            const t = (now - start) / 1000
            m.y = Math.sin(t * 0.7 - 0.8) * 22
            m.x = REST.x + Math.sin(t * 0.45) * 4
          } else {
            m.y = 0
          }
        } else if (!reduce && (Math.abs(m.vx) > 0.01 || Math.abs(m.vy) > 0.01)) {
          m.x = clamp(m.x + m.vx, -70, 70)
          m.y += m.vy
          m.vx *= 0.94
          m.vy *= 0.95
        }
      }
      frameRef.current?.(m)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  function settle() {
    const m = motion.current
    m.touched = true
    m.vx = m.vy = 0
    m.target = { x: REST.x, y: Math.round(m.y / 360) * 360 }
  }

  const handlers = {
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      if (event.button !== 0) return
      const m = motion.current
      event.currentTarget.setPointerCapture(event.pointerId)
      m.dragging = m.touched = true
      m.target = null
      m.vx = m.vy = 0
      m.pointer = { x: event.clientX, y: event.clientY }
    },
    onPointerMove(event: React.PointerEvent<HTMLElement>) {
      const m = motion.current
      if (!m.dragging || !m.pointer) return
      const dx = (event.clientX - m.pointer.x) * 0.6
      const dy = (event.clientY - m.pointer.y) * 0.6
      m.pointer = { x: event.clientX, y: event.clientY }
      m.y += dx
      m.x = clamp(m.x - dy, -70, 70)
      m.vy = dx
      m.vx = -dy
    },
    onPointerUp() {
      const m = motion.current
      m.dragging = false
      m.pointer = null
    },
    onPointerCancel() {
      const m = motion.current
      m.dragging = false
      m.pointer = null
    },
    onDoubleClick: settle,
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      const m = motion.current
      const base = m.target ?? { x: m.x, y: m.y }
      const steps: Record<string, [number, number]> = {
        ArrowLeft: [0, -30],
        ArrowRight: [0, 30],
        ArrowUp: [20, 0],
        ArrowDown: [-20, 0],
      }
      if (event.key === "Home") {
        event.preventDefault()
        settle()
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        m.touched = true
        m.vx = m.vy = 0
        m.target = { x: REST.x, y: Math.round(base.y / 180) * 180 + 180 }
      } else if (steps[event.key]) {
        event.preventDefault()
        const [sx, sy] = steps[event.key]
        m.touched = true
        m.vx = m.vy = 0
        m.target = { x: clamp(base.x + sx, -70, 70), y: base.y + sy }
      }
    },
  }

  return { motion, handlers }
}
