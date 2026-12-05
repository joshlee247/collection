"use client"

// Canvas drawings for the 3D slab: the printed label inserts (front and back), a card back, the
// stippled texture of a PSA case's inner frame, and the card itself (an image, a card cropped out
// of a photo of a slab, or a placeholder). Everything is drawn at print-like resolution.

import QRCode from "qrcode"
import { gradeName, hashBits, type VisualItem } from "./slab-parts"

export type SlabKind = "psa" | "tag" | "clear"

type Canvas = HTMLCanvasElement
type Ctx = CanvasRenderingContext2D

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif'

function canvas(width: number, height: number): [Canvas, Ctx] {
  const el = document.createElement("canvas")
  el.width = Math.round(width)
  el.height = Math.round(height)
  return [el, el.getContext("2d")!]
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

const seedOf = (item: VisualItem) => item.certNumber || `${item.name}${item.set}${item.number}`
const cardNumber = (item: VisualItem) => (item.number ? `#${item.number.split("/")[0]}` : "")

function barcode(ctx: Ctx, seed: string, x: number, y: number, maxWidth: number, height: number, unit: number) {
  let cursor = x
  for (const bits of hashBits(seed, 60)) {
    const bar = unit * (1 + bits)
    if (cursor + bar > x + maxWidth) break
    ctx.fillRect(cursor, y, bar, height)
    cursor += bar + unit * (1 + ((bits + 1) % 3))
  }
}

// Paper grain, so a label reads as printed card stock rather than a flat fill.
function grain(ctx: Ctx, width: number, height: number, amount: number) {
  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data
  let h = 9
  for (let i = 0; i < data.length; i += 4) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) + i
    const n = (((h >>> 8) & 255) / 255 - 0.5) * amount
    data[i] += n
    data[i + 1] += n
    data[i + 2] += n
  }
  ctx.putImageData(image, 0, 0)
}

// PSA: a red frame around a white panel, set and name on the left, number, grade name and grade
// on the right, a barcode underneath. The PSA logo sticker is its own (holographic) piece.
export function psaLabel(item: VisualItem, size: { w: number; h: number }) {
  const W = 2048
  const H = (W * size.h) / size.w
  const [el, ctx] = canvas(W, H)
  ctx.fillStyle = "#d33a25"
  ctx.fillRect(0, 0, W, H)
  const bx = W * 0.0245
  const top = H * 0.11
  const bottom = H * 0.106
  ctx.fillStyle = "#f4f4f1"
  ctx.fillRect(bx, top, W - bx * 2, H - top - bottom)

  ctx.fillStyle = "#151515"
  ctx.textBaseline = "alphabetic"
  const font = H * 0.168
  ctx.font = `400 ${font}px ${SANS}`
  const right = W - W * 0.04
  const left = W * 0.06
  const lines = [`Pokemon ${item.set}`.trim(), item.name].map((line) => line.toUpperCase())
  const rightLines = [cardNumber(item), gradeName(item.grader, item.grade).toUpperCase(), item.grade]
  ctx.textAlign = "right"
  const rightWidth = Math.max(...rightLines.map((line) => ctx.measureText(line).width))
  rightLines.forEach((line, i) => line && ctx.fillText(line, right, H * (0.33 + i * 0.17)))
  ctx.textAlign = "left"
  lines.forEach((line, i) => ctx.fillText(line, left, H * (0.33 + i * 0.17), right - rightWidth - left - W * 0.03))

  barcode(ctx, seedOf(item), left, H * 0.69, W * 0.27, H * 0.14, W * 0.0021)
  if (item.certNumber) {
    ctx.textAlign = "right"
    ctx.font = `400 ${H * 0.07}px ${SANS}`
    ctx.fillText(item.certNumber, right, H * 0.85)
  }
  grain(ctx, el.width, el.height, 6)
  return el
}

// The back of a PSA label: the same frame, the logo, a barcode and the cert.
export function psaLabelBack(item: VisualItem, size: { w: number; h: number }, logo: HTMLImageElement | null) {
  const W = 2048
  const H = (W * size.h) / size.w
  const [el, ctx] = canvas(W, H)
  ctx.fillStyle = "#d33a25"
  ctx.fillRect(0, 0, W, H)
  const bx = W * 0.0245
  ctx.fillStyle = "#f4f4f1"
  ctx.fillRect(bx, H * 0.11, W - bx * 2, H * 0.784)
  if (logo) {
    const lh = H * 0.5
    ctx.drawImage(logo, W * 0.06, (H - lh) / 2, (lh * logo.width) / logo.height, lh)
  }
  ctx.fillStyle = "#151515"
  barcode(ctx, `${seedOf(item)}back`, W * 0.36, H * 0.3, W * 0.36, H * 0.26, W * 0.0024)
  ctx.font = `400 ${H * 0.12}px ${SANS}`
  ctx.fillText(item.certNumber ? `CERT # ${item.certNumber}` : "PSA", W * 0.36, H * 0.74)
  grain(ctx, el.width, el.height, 6)
  return el
}

function qr(ctx: Ctx, text: string, x: number, y: number, size: number) {
  const code = QRCode.create(text, { errorCorrectionLevel: "M" })
  const n = code.modules.size
  const quiet = 1.5
  const cell = size / (n + quiet * 2)
  ctx.fillStyle = "#fff"
  ctx.fillRect(x, y, size, size)
  ctx.fillStyle = "#000"
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++)
      if (code.modules.get(col, row)) ctx.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.5, cell + 0.5)
}

function tagPlate(ctx: Ctx, cx: number, cy: number, w: number, h: number) {
  ctx.fillStyle = "#f2f2f2"
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h * 0.18)
  ctx.fill()
  ctx.fillStyle = "#111"
  ctx.font = `900 ${h * 0.78}px Georgia, "Times New Roman", serif`
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("TAG", cx, cy + h * 0.04)
}

// TAG: bold white type on black inside a thin white outline, the TAG plate on top, a QR code,
// the cert on its side and a large grade.
export function tagLabel(item: VisualItem, size: { w: number; h: number }) {
  const W = 2048
  const H = (W * size.h) / size.w
  const [el, ctx] = canvas(W, H)
  ctx.fillStyle = "#0b0b0b"
  ctx.fillRect(0, 0, W, H)
  const inset = H * 0.07
  ctx.strokeStyle = "#e9e9e9"
  ctx.lineWidth = H * 0.016
  roundRect(ctx, inset, inset, W - inset * 2, H - inset * 2, H * 0.025)
  ctx.stroke()
  tagPlate(ctx, W / 2, inset, W * 0.26, H * 0.15)

  ctx.fillStyle = "#fff"
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.font = `700 ${H * 0.085}px ${SANS}`
  const lines = [
    item.name,
    "Pokémon TCG",
    [item.set, item.number && `#${item.number}`].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .map((line) => line.toUpperCase())
  const textWidth = W * 0.5
  lines.forEach((line, i) => ctx.fillText(line, W * 0.075, H * (0.4 + i * 0.13), textWidth))

  const qrSize = H * 0.5
  const qrX = W * 0.6
  const qrY = H * 0.29
  qr(ctx, item.certNumber ? `TAG ${item.certNumber}` : `${item.name} ${item.set}`, qrX, qrY, qrSize)
  if (item.certNumber) {
    ctx.save()
    ctx.translate(qrX + qrSize + H * 0.07, qrY + qrSize / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillStyle = "#ddd"
    ctx.textAlign = "center"
    ctx.font = `600 ${H * 0.055}px ${SANS}`
    ctx.fillText(item.certNumber, 0, 0)
    ctx.restore()
  }
  ctx.fillStyle = "#fff"
  ctx.textAlign = "center"
  const gx = W * 0.865
  ctx.font = `700 ${H * 0.4}px ${SANS}`
  ctx.fillText(item.grade || "—", gx, H * 0.66, W * 0.13)
  ctx.font = `700 ${H * 0.065}px ${SANS}`
  ctx.fillText(gradeName(item.grader, item.grade).toUpperCase(), gx, H * 0.8, W * 0.13)
  return el
}

export function tagLabelBack(item: VisualItem, size: { w: number; h: number }) {
  const W = 2048
  const H = (W * size.h) / size.w
  const [el, ctx] = canvas(W, H)
  ctx.fillStyle = "#0b0b0b"
  ctx.fillRect(0, 0, W, H)
  const inset = H * 0.07
  ctx.strokeStyle = "#e9e9e9"
  ctx.lineWidth = H * 0.016
  roundRect(ctx, inset, inset, W - inset * 2, H - inset * 2, H * 0.025)
  ctx.stroke()
  tagPlate(ctx, W / 2, inset, W * 0.26, H * 0.15)
  ctx.fillStyle = "#fff"
  barcode(ctx, `${seedOf(item)}back`, W * 0.08, H * 0.36, W * 0.4, H * 0.22, W * 0.0024)
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.font = `600 ${H * 0.08}px ${SANS}`
  ctx.fillText(item.certNumber ? `CERT ${item.certNumber}` : "TAG", W * 0.08, H * 0.76)
  return el
}

// Any other grader: a light label with the grader's name in a box.
export function clearLabel(item: VisualItem, size: { w: number; h: number }, back = false) {
  const W = 2048
  const H = (W * size.h) / size.w
  const [el, ctx] = canvas(W, H)
  ctx.fillStyle = "#d9dadc"
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "#f7f7f5"
  ctx.fillRect(W * 0.02, H * 0.08, W * 0.96, H * 0.84)
  ctx.fillStyle = "#151515"
  ctx.textBaseline = "alphabetic"
  const grader = item.grader && item.grader !== "Other" ? item.grader : "GRADED"
  if (back) {
    barcode(ctx, `${seedOf(item)}back`, W * 0.06, H * 0.3, W * 0.4, H * 0.25, W * 0.0024)
    ctx.font = `700 ${H * 0.2}px ${SANS}`
    ctx.textAlign = "right"
    ctx.fillText(grader, W * 0.94, H * 0.5)
    ctx.font = `400 ${H * 0.1}px ${SANS}`
    if (item.certNumber) ctx.fillText(`CERT ${item.certNumber}`, W * 0.94, H * 0.75)
  } else {
    ctx.font = `600 ${H * 0.13}px ${SANS}`
    const lines = [`Pokémon ${item.set}`.trim(), item.name].map((line) => line.toUpperCase())
    lines.forEach((line, i) => ctx.fillText(line, W * 0.05, H * (0.3 + i * 0.17), W * 0.62))
    barcode(ctx, seedOf(item), W * 0.05, H * 0.64, W * 0.35, H * 0.14, W * 0.002)
    ctx.textAlign = "right"
    ctx.fillText(cardNumber(item), W * 0.78, H * 0.3)
    ctx.fillText(gradeName(item.grader, item.grade).toUpperCase(), W * 0.78, H * 0.47)
    ctx.font = `700 ${H * 0.34}px ${SANS}`
    ctx.fillText(item.grade || "—", W * 0.78, H * 0.84)
    ctx.fillStyle = "#151515"
    ctx.fillRect(W * 0.81, H * 0.2, W * 0.15, H * 0.6)
    ctx.fillStyle = "#fff"
    ctx.textAlign = "center"
    ctx.font = `800 ${H * 0.17}px ${SANS}`
    ctx.fillText(grader.slice(0, 4), W * 0.885, H * 0.56, W * 0.13)
  }
  grain(ctx, el.width, el.height, 5)
  return el
}

// A generic card back (deep blue, rays and a ring), seen through the back of the slab.
export function cardBack() {
  const W = 1024
  const H = (W * 88) / 63
  const [el, ctx] = canvas(W, H)
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, H * 0.7)
  g.addColorStop(0, "#3d6cc4")
  g.addColorStop(0.55, "#1d3c86")
  g.addColorStop(1, "#0f2257")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W / 2, H * 0.45)
  ctx.fillStyle = "rgba(255,255,255,0.05)"
  for (let i = 0; i < 30; i++) {
    ctx.rotate((Math.PI * 2) / 30)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(H, -H * 0.05)
    ctx.lineTo(H, H * 0.05)
    ctx.fill()
  }
  ctx.restore()
  ctx.strokeStyle = "#2c5296"
  ctx.lineWidth = W * 0.06
  ctx.strokeRect(W * 0.03, W * 0.03, W * 0.94, H - W * 0.06)
  const r = W * 0.23
  const ring = ctx.createRadialGradient(W / 2 - r * 0.3, H * 0.45 - r * 0.4, 0, W / 2, H * 0.45, r)
  ring.addColorStop(0, "#9cc0f0")
  ring.addColorStop(1, "#2a56a8")
  ctx.fillStyle = ring
  ctx.beginPath()
  ctx.arc(W / 2, H * 0.45, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = "rgba(220,235,255,0.75)"
  ctx.lineWidth = W * 0.022
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(W / 2, H * 0.45, r * 0.55, 0, Math.PI * 2)
  ctx.stroke()
  return el
}

// A card with no image: a dark card with its name, so the slab still holds something.
export function placeholderCard(item: VisualItem) {
  const W = 1024
  const H = (W * 88) / 63
  const [el, ctx] = canvas(W, H)
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, "#2b3443")
  g.addColorStop(1, "#11151c")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "#f2f4f7"
  ctx.font = `600 ${W * 0.075}px ${SANS}`
  ctx.fillText(item.name, W * 0.08, W * 0.16, W * 0.84)
  const ring = ctx.createConicGradient(0, W / 2, H / 2)
  ;["#d68ac2", "#e2cf74", "#7fcfb2", "#7c9ddf", "#d68ac2"].forEach((c, i) => ring.addColorStop(i / 4, c))
  ctx.globalAlpha = 0.55
  ctx.fillStyle = ring
  ctx.beginPath()
  ctx.arc(W / 2, H / 2, W * 0.24, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = "#9aa3b2"
  ctx.font = `400 ${W * 0.045}px ${SANS}`
  ctx.fillText([item.set, item.number && `#${item.number}`].filter(Boolean).join(" · "), W * 0.08, H - W * 0.09, W * 0.84)
  return el
}

// The textured plastic of a PSA case's inner frame: a fine random stipple, used as a bump map.
export function stipple() {
  const [el, ctx] = canvas(512, 512)
  ctx.fillStyle = "#808080"
  ctx.fillRect(0, 0, 512, 512)
  let h = 7
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9
    return ((h >>> 0) % 100000) / 100000
  }
  for (let i = 0; i < 9000; i++) {
    const x = rand() * 512
    const y = rand() * 512
    const r = 1.5 + rand() * 3.5
    const light = rand() > 0.5
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, light ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)")
    g.addColorStop(1, "rgba(128,128,128,0)")
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  return el
}

// A cross-origin image already shown in an <img> sits in the cache without CORS headers, and a
// canvas can't read it; a distinct URL makes the browser fetch a CORS copy.
function corsUrl(src: string) {
  if (!/^https?:/.test(src) || src.startsWith(window.location.origin)) return src
  return `${src}${src.includes("?") ? "&" : "?"}cors=1`
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.decoding = "async"
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Couldn't load ${src}`))
    image.src = corsUrl(src)
  })
}

// The card's face. From a photo of a whole slab, the card is cut out of the photo's card window
// (`box` in percent of the photo); otherwise the image is the card.
export async function cardFace(item: VisualItem, box: [number, number, number, number] | null) {
  if (!item.imageUrl) return placeholderCard(item)
  const image = await loadImage(item.imageUrl)
  const [sx, sy, sw, sh] = box
    ? [box[0], box[1], box[2], box[3]].map((v, i) => (v / 100) * (i % 2 === 0 ? image.naturalWidth : image.naturalHeight))
    : [0, 0, image.naturalWidth, image.naturalHeight]
  const W = Math.min(1400, Math.round(sw))
  const H = (W * 88) / 63
  const [el, ctx] = canvas(W, H)
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, W, H)
  return el
}
