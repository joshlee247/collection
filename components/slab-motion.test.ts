import { expect, test } from "vitest"
import {
  CAMERA_Z,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_REST,
  cameraDistance,
  clampZoom,
  stepZoom,
  zoomFromPinch,
  zoomFromWheel,
  zoomPercent,
} from "./slab-motion"

test("zoom stays inside the inspectable range", () => {
  expect(clampZoom(0.1)).toBe(ZOOM_MIN)
  expect(clampZoom(9)).toBe(ZOOM_MAX)
  expect(clampZoom(ZOOM_REST)).toBe(ZOOM_REST)
})

test("zoom steps in and out without leaving the bounds", () => {
  expect(stepZoom(ZOOM_REST, 1)).toBeGreaterThan(ZOOM_REST)
  expect(stepZoom(ZOOM_REST, -1)).toBeLessThan(ZOOM_REST)
  expect(stepZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX)
  expect(stepZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN)
})

test("wheel and pinch zoom stay clamped", () => {
  expect(zoomFromWheel(ZOOM_REST, -80)).toBeGreaterThan(ZOOM_REST)
  expect(zoomFromWheel(ZOOM_REST, 80)).toBeLessThan(ZOOM_REST)
  expect(zoomFromWheel(ZOOM_MAX, -400)).toBe(ZOOM_MAX)
  expect(zoomFromPinch(ZOOM_REST, 100, 180)).toBeGreaterThan(ZOOM_REST)
  expect(zoomFromPinch(ZOOM_REST, 100, 40)).toBeLessThan(ZOOM_REST)
  expect(zoomFromPinch(ZOOM_MAX, 10, 80)).toBe(ZOOM_MAX)
})

test("camera distance follows zoom and never clips the near plane", () => {
  expect(cameraDistance(ZOOM_REST)).toBe(CAMERA_Z)
  expect(cameraDistance(ZOOM_MAX)).toBeGreaterThan(1)
  expect(cameraDistance(ZOOM_MIN)).toBeGreaterThan(cameraDistance(ZOOM_REST))
  expect(zoomPercent(1.184)).toBe(118)
})
