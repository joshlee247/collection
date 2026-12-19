"use client"

import { useEffect, useRef, useState } from "react"

export const REST = { x: -6, y: 0 }
export const ZOOM_MIN = 0.72
export const ZOOM_MAX = 2.6
export const ZOOM_REST = 1
export const CAMERA_Z = 41.5

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function clampZoom(value: number) {
  return clamp(value, ZOOM_MIN, ZOOM_MAX)
}

export function stepZoom(current: number, direction: 1 | -1) {
  return clampZoom(current * (direction > 0 ? 1.18 : 1 / 1.18))
}

export function zoomFromWheel(current: number, deltaY: number) {
  return clampZoom(current * Math.exp(-deltaY * 0.0011))
}

export function zoomFromPinch(startZoom: number, startDistance: number, distance: number) {
  if (startDistance <= 0) return clampZoom(startZoom)
  return clampZoom(startZoom * (distance / startDistance))
}

export function cameraDistance(zoom: number) {
  return CAMERA_Z / clampZoom(zoom)
}

export function zoomPercent(zoom: number) {
  return Math.round(clampZoom(zoom) * 100)
}

// Rotation in degrees: x tilts it toward or away from you, y turns it around.
export type Motion = {
  x: number
  y: number
  vx: number
  vy: number
  zoom: number
  zoomTarget: number
  dragging: boolean
  pinching: boolean
  touched: boolean
  engaged: boolean
  target: { x: number; y: number } | null
  pointer: { x: number; y: number } | null
}

type Point = { x: number; y: number }

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// How a slab you can turn over moves: drag (or use the arrow keys) to rotate it, flick it to spin
// it, double-click or press Home to set it straight. Untouched, it sways gently. Zoom with the
// buttons, pinch, wheel (when the viewer is active), or + / - / 0. `onFrame` runs after every step.
export function useSlabMotion(
  onFrame?: (motion: Motion) => void,
  options?: { wheel?: "always" | "engaged" },
) {
  const wheelMode = options?.wheel ?? "always"
  const motion = useRef<Motion>({
    x: REST.x,
    y: -18,
    vx: 0,
    vy: 0,
    zoom: ZOOM_REST,
    zoomTarget: ZOOM_REST,
    dragging: false,
    pinching: false,
    touched: false,
    engaged: false,
    target: null,
    pointer: null,
  })
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef({ distance: 0, zoom: ZOOM_REST })
  const frameRef = useRef(onFrame)
  const [zoomLabel, setZoomLabel] = useState(zoomPercent(ZOOM_REST))
  const slabRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    frameRef.current = onFrame
  })

  function publishZoom(zoom: number) {
    const next = zoomPercent(zoom)
    setZoomLabel((current) => (current === next ? current : next))
  }

  function setZoomTarget(value: number) {
    const m = motion.current
    m.engaged = true
    m.zoomTarget = clampZoom(value)
    publishZoom(m.zoomTarget)
  }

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
      if (Math.abs(m.zoomTarget - m.zoom) > 0.001) {
        m.zoom += (m.zoomTarget - m.zoom) * (reduce ? 1 : 0.18)
        if (Math.abs(m.zoomTarget - m.zoom) < 0.002) m.zoom = m.zoomTarget
        publishZoom(m.zoomTarget)
      }
      frameRef.current?.(m)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    const node = slabRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      const m = motion.current
      if (wheelMode === "engaged" && !m.engaged && document.activeElement !== node) return
      event.preventDefault()
      setZoomTarget(zoomFromWheel(m.zoomTarget, event.deltaY))
    }
    node.addEventListener("wheel", onWheel, { passive: false })
    return () => node.removeEventListener("wheel", onWheel)
  }, [wheelMode])

  function settle() {
    const m = motion.current
    m.touched = true
    m.engaged = true
    m.vx = m.vy = 0
    m.target = { x: REST.x, y: Math.round(m.y / 360) * 360 }
  }

  function beginPinch() {
    const points = [...pointers.current.values()]
    if (points.length < 2) return
    const m = motion.current
    m.pinching = true
    m.dragging = false
    m.pointer = null
    m.vx = m.vy = 0
    pinch.current = { distance: distance(points[0], points[1]), zoom: m.zoomTarget }
  }

  const handlers = {
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      if (event.button !== 0 && event.pointerType === "mouse") return
      const m = motion.current
      event.currentTarget.setPointerCapture(event.pointerId)
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      m.engaged = true
      m.touched = true
      m.target = null
      if (pointers.current.size >= 2) {
        beginPinch()
        return
      }
      m.dragging = true
      m.pinching = false
      m.vx = m.vy = 0
      m.pointer = { x: event.clientX, y: event.clientY }
    },
    onPointerMove(event: React.PointerEvent<HTMLElement>) {
      if (!pointers.current.has(event.pointerId)) return
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const m = motion.current
      if (pointers.current.size >= 2) {
        const points = [...pointers.current.values()]
        setZoomTarget(zoomFromPinch(pinch.current.zoom, pinch.current.distance, distance(points[0], points[1])))
        return
      }
      if (!m.dragging || !m.pointer) return
      const dx = (event.clientX - m.pointer.x) * 0.6
      const dy = (event.clientY - m.pointer.y) * 0.6
      m.pointer = { x: event.clientX, y: event.clientY }
      m.y += dx
      m.x = clamp(m.x - dy, -70, 70)
      m.vy = dx
      m.vx = -dy
    },
    onPointerUp(event: React.PointerEvent<HTMLElement>) {
      pointers.current.delete(event.pointerId)
      const m = motion.current
      if (pointers.current.size >= 2) {
        beginPinch()
        return
      }
      m.pinching = false
      if (pointers.current.size === 1) {
        const remaining = [...pointers.current.values()][0]
        m.dragging = true
        m.pointer = remaining
        return
      }
      m.dragging = false
      m.pointer = null
    },
    onPointerCancel(event: React.PointerEvent<HTMLElement>) {
      pointers.current.delete(event.pointerId)
      const m = motion.current
      m.pinching = pointers.current.size >= 2
      m.dragging = pointers.current.size === 1
      if (!m.dragging) m.pointer = null
    },
    onFocus() {
      motion.current.engaged = true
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
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault()
        setZoomTarget(stepZoom(m.zoomTarget, 1))
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault()
        setZoomTarget(stepZoom(m.zoomTarget, -1))
      } else if (event.key === "0") {
        event.preventDefault()
        setZoomTarget(ZOOM_REST)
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

  return {
    motion,
    handlers,
    slabRef,
    zoomLabel,
    zoomIn: () => setZoomTarget(stepZoom(motion.current.zoomTarget, 1)),
    zoomOut: () => setZoomTarget(stepZoom(motion.current.zoomTarget, -1)),
    resetZoom: () => setZoomTarget(ZOOM_REST),
  }
}
