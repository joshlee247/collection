"use client"

// Canvas drawings for the 3D slabs: the printed label inserts and TAG's insert (front and back),
// a card back, a stipple for plain frosted cases, and the card itself (an image, a card cut out of
// a photo of a slab, or a placeholder). Everything is drawn at print-like resolution.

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

// ---------------------------------------------------------------------------------------------
// Replica artwork. Positions are measured in pixels on photos of real slabs (PSA: the 2073×3499
// Celebrations Charizard photo; TAG: the 504×832 Ascended Heroes Pikachu photo) and drawn at a
// multiple of that scale, in the typefaces the graders print with (Open Sans for PSA, a geometric
// bold for TAG, a slab serif for the TAG plate).

const FONTS: [family: string, weight: string, url: string][] = [
  ["Open Sans", "400", "/fonts/open-sans-latin-400-normal.woff2"],
  ["Open Sans", "600", "/fonts/open-sans-latin-600-normal.woff2"],
  ["Jost", "600", "/fonts/jost-latin-600-normal.woff2"],
  ["Jost", "700", "/fonts/jost-latin-700-normal.woff2"],
  ["Roboto Slab", "800", "/fonts/roboto-slab-latin-800-normal.woff2"],
]
let fontsReady: Promise<void> | null = null
export function loadSlabFonts() {
  fontsReady ??= Promise.all(
    FONTS.map(async ([family, weight, url]) => {
      const face = new FontFace(family, `url(${url})`, { weight })
      await face.load()
      document.fonts.add(face)
    })
  ).then(
    () => undefined,
    () => undefined
  )
  return fontsReady
}

// PSA prints names in capitals but keeps a trailing "ex" lower case ("MEW ex").
function psaName(name: string) {
  const match = /^(.*?)(\s+ex)$/i.exec(name.trim())
  return match ? `${match[1].toUpperCase()} ex` : name.toUpperCase()
}

// The PSA label insert, frame and all: 1713×492 photo pixels, drawn at 1.2×.
export const PSA_LABEL_PX = { x0: 180, y0: 138, x1: 1893, y1: 630 }
export function psaLabelReplica(item: VisualItem) {
  const k = 1.2
  const w = PSA_LABEL_PX.x1 - PSA_LABEL_PX.x0
  const h = PSA_LABEL_PX.y1 - PSA_LABEL_PX.y0
  const [el, ctx] = canvas(w * k, h * k)
  ctx.scale(k, k)
  ctx.fillStyle = "#d8402a"
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = "#f3f3f0"
  ctx.fillRect(42, 54, w - 84, h - 106)
  ctx.fillStyle = "#121212"
  ctx.textBaseline = "alphabetic"
  ctx.font = `600 79px "Open Sans", ${SANS}`
  const right = 1648
  const left = 96
  const rightLines = [cardNumber(item), gradeName(item.grader, item.grade).toUpperCase(), item.grade]
  ctx.textAlign = "right"
  const rightWidth = Math.max(0, ...rightLines.map((line) => ctx.measureText(line).width))
  const baselines = [160, 244, 324]
  rightLines.forEach((line, i) => line && ctx.fillText(line, right, baselines[i]))
  ctx.textAlign = "left"
  const lines = [`POKEMON ${item.set.toUpperCase()}`.trim(), psaName(item.name)]
  const room = right - rightWidth - left - 40
  lines.forEach((line, i) => ctx.fillText(line, left, baselines[i], room))
  barcode(ctx, seedOf(item), left + 4, 352, 430, 63, 4.6)
  grain(ctx, el.width, el.height, 5)
  return el
}

// The back of the PSA label, from a photo of one (x 169–743, y 122–297 on a 960×1262 photo of the
// back of a slab): a black band with the PSA mark pressed into it, a white QR code on the right and,
// under it all, a white strip with a barcode and the cert number. The silver shield tab at the top
// is its own (foil) mesh. Drawn in those photo pixels, stretched to the label's size.
export const PSA_BACK_PX = { x0: 169, y0: 122, x1: 743, y1: 297 }
export function psaLabelReplicaBack(item: VisualItem, mark: HTMLImageElement | null) {
  const k = 1.2
  const w = PSA_LABEL_PX.x1 - PSA_LABEL_PX.x0
  const h = PSA_LABEL_PX.y1 - PSA_LABEL_PX.y0
  const { x0, y0, x1, y1 } = PSA_BACK_PX
  const [el, ctx] = canvas(w * k, h * k)
  ctx.scale((k * w) / (x1 - x0), (k * h) / (y1 - y0))
  ctx.translate(-x0, -y0)
  ctx.fillStyle = "#030208"
  ctx.fillRect(x0, y0, x1 - x0, 260 - y0)
  ctx.fillStyle = "#f6f8f7"
  ctx.fillRect(x0, 260, x1 - x0, y1 - 260)

  if (mark) {
    // The mark, tinted: drawn through a scratch canvas so its alpha shapes the colour.
    const tinted = (colour: string) => {
      const [m, mctx] = canvas(mark.width, mark.height)
      mctx.drawImage(mark, 0, 0)
      mctx.globalCompositeOperation = "source-in"
      mctx.fillStyle = colour
      mctx.fillRect(0, 0, m.width, m.height)
      return m
    }
    // Pressed into the band: dark on dark, with a fine lit edge where it catches the light.
    const edge = tinted("rgba(185,186,205,0.6)")
    const body = tinted("#060510")
    ctx.drawImage(edge, 204, 169, 155, 53)
    ctx.drawImage(body, 203, 168, 155, 53)
    // Small marks in rows above and below it, in a deep blue.
    const small = tinted("rgba(40,36,110,0.4)")
    for (const y of [147, 229]) for (const x of [225, 262, 300]) ctx.drawImage(small, x, y, 25, 8)
  }

  // The QR code: black on a white rounded square.
  const code = QRCode.create(item.certNumber ? `https://www.psacard.com/cert/${item.certNumber}` : `${item.name} ${item.set}`, {
    errorCorrectionLevel: "M",
  })
  ctx.fillStyle = "#fbfbfb"
  ctx.beginPath()
  ctx.roundRect(582, 140, 108, 108, 7)
  ctx.fill()
  const n = code.modules.size
  const cell = 94 / n
  ctx.fillStyle = "#0b0b0d"
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++)
      if (code.modules.get(col, row)) ctx.fillRect(589 + col * cell, 147 + row * cell, cell + 0.03, cell + 0.03)

  // The strip: a barcode with tiny digits under it, and the cert number on the right.
  ctx.fillStyle = "#141414"
  barcode(ctx, `${seedOf(item)}back`, 202, 264, 148, 24.5, 1.05)
  ctx.fillStyle = "#555"
  ctx.font = `400 4.4px "Open Sans", ${SANS}`
  ctx.textAlign = "left"
  ctx.fillText((item.certNumber || seedOf(item)).replace(/\s+/g, "").slice(0, 24).split("").join(" "), 203, 294.5, 146)
  ctx.fillStyle = "#2b2b2b"
  ctx.font = `400 23.6px "Open Sans", ${SANS}`
  ctx.textAlign = "right"
  ctx.fillText(item.certNumber || "", 708, 285, 300)
  grain(ctx, el.width, el.height, 4)
  return el
}

// The silver tab at the top of the label's back, as a shape in those photo pixels: straight sides
// down from under the case's frame, then a point.
export const PSA_SHIELD_PX = [
  [400.5, 126],
  [513.5, 126],
  [513.5, 202],
  [457, 221.5],
  [400.5, 202],
] as const

// The TAG insert: the black moulding inside the clear rim, with the label printed on it.
// 428×762 photo pixels (x 38–466, y 40–802 on the photo), drawn at 4×.
export const TAG_INSERT_PX = { x0: 38, y0: 40, x1: 466, y1: 802 }
export const TAG_CARD_PX = { x0: 58, y0: 223, x1: 446, y1: 763, r: 13 }
export function tagInsertReplica(item: VisualItem, side: "front" | "back") {
  const k = 4
  const { x0, y0, x1, y1 } = TAG_INSERT_PX
  const [el, ctx] = canvas((x1 - x0) * k, (y1 - y0) * k)
  ctx.scale(k, k)
  ctx.translate(-x0, -y0)
  // From behind, the printing reads mirrored (it's seen through the clear film it's printed on).
  if (side === "back") {
    ctx.translate(x0 + x1, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = "#070707"
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  const white = "#ececec"
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }

  // The label outline, broken at the top for the plate.
  ctx.strokeStyle = white
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.moveTo(203.5, 62.5)
  ctx.lineTo(56.5, 62.5)
  ctx.lineTo(56.5, 195)
  ctx.lineTo(447, 195)
  ctx.lineTo(447, 62.5)
  ctx.lineTo(299.5, 62.5)
  ctx.stroke()
  // The plate: white, a fine black rule inside, TAG in a heavy slab serif. From behind it's the
  // back of the print: black inside a white border, with the letters white.
  ctx.fillStyle = white
  ctx.fillRect(212, 49, 80, 28)
  if (side === "front") {
    ctx.strokeStyle = "#0a0a0a"
    ctx.lineWidth = 0.9
    ctx.strokeRect(214.2, 51.2, 75.6, 23.6)
    ctx.fillStyle = "#0a0a0a"
  } else {
    ctx.fillStyle = "#070707"
    ctx.fillRect(213.8, 50.8, 76.4, 24.4)
    ctx.fillStyle = white
  }
  ctx.font = `800 22px "Roboto Slab", Georgia, serif`
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  ctx.save()
  ctx.translate(252, 71.5)
  ctx.scale(1.28, 1)
  ctx.fillText("TAG", 0, 0)
  ctx.restore()

  ctx.fillStyle = white
  ctx.textAlign = "left"
  ctx.font = `700 12.6px Jost, ${SANS}`
  const lines = [item.name, "Pokémon TCG", [item.set, item.number && `#${item.number}`].filter(Boolean).join(" ")]
    .filter(Boolean)
    .map((line) => line.toUpperCase())
  lines.forEach((line, i) => ctx.fillText(line, 81, 110 + i * 17, 212))
  if (side === "front") {
    // The QR code, printed white on black, with three digits of the cert in its middle.
    const code = QRCode.create(item.certNumber ? `TAG ${item.certNumber}` : `${item.name} ${item.set}`, {
      errorCorrectionLevel: "H",
    })
    const n = code.modules.size
    const size = 52
    const cell = size / n
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++)
        if (code.modules.get(col, row)) ctx.fillRect(301 + col * cell, 105 + row * cell, cell + 0.05, cell + 0.05)
    const digits = (item.certNumber || "").replace(/\D/g, "").slice(-3)
    if (digits) {
      ctx.fillStyle = "#070707"
      ctx.fillRect(313, 124, 28, 14)
      ctx.fillStyle = white
      ctx.font = `700 13px Jost, ${SANS}`
      ctx.textAlign = "center"
      ctx.fillText(digits, 327, 136)
    }
  } else {
    // Behind the QR code: the back of its sticker, a grey speckled square in a light border with
    // a small cross in the middle.
    ctx.fillStyle = "#d4d4d4"
    ctx.fillRect(300, 104, 54, 54)
    ctx.fillStyle = "#8d8d8d"
    ctx.fillRect(302.4, 106.4, 49.2, 49.2)
    let h = 7
    for (let i = 0; i < 1400; i++) {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0
      const x = 302.4 + ((h >>> 8) % 4920) / 100
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0
      const y = 106.4 + ((h >>> 8) % 4920) / 100
      ctx.fillStyle = h & 1 ? "rgba(200,200,200,0.55)" : "rgba(70,70,70,0.5)"
      ctx.fillRect(x, y, 0.6, 0.6)
    }
    ctx.strokeStyle = "rgba(235,235,235,0.75)"
    ctx.lineWidth = 0.6
    ctx.beginPath()
    ctx.moveTo(324, 131)
    ctx.lineTo(330, 131)
    ctx.moveTo(327, 128)
    ctx.lineTo(327, 134)
    ctx.stroke()
  }
  ctx.fillStyle = white
  if (item.certNumber) {
    ctx.save()
    ctx.translate(369.5, 131)
    ctx.rotate(-Math.PI / 2)
    ctx.font = `600 7.6px Jost, ${SANS}`
    ctx.textAlign = "center"
    ctx.fillText(item.certNumber, 0, 0, 54)
    ctx.restore()
  }
  ctx.textAlign = "center"
  ctx.font = `700 57px Jost, ${SANS}`
  ctx.fillText(item.grade || "—", 401.5, 145, 56)
  ctx.font = `700 9.8px Jost, ${SANS}`
  ctx.fillText(gradeName(item.grader, item.grade).toUpperCase(), 401.5, 157, 56)

  // Moulded details: slots above and below the card, rails beside it, the card window's rim and
  // the TAG mark pressed into the bottom. Each is a dark groove with a lit upper edge.
  const groove = (x: number, y: number, w: number, h: number) => {
    rr(x, y, w, h, Math.min(w, h) / 2)
    ctx.fillStyle = "#020202"
    ctx.fill()
    ctx.strokeStyle = "rgba(255,255,255,0.22)"
    ctx.lineWidth = 0.7
    ctx.stroke()
  }
  groove(86, 211, 332, 6.5)
  groove(82, 765, 340, 5)
  groove(44.5, 250, 4.5, 480)
  groove(455, 250, 4.5, 480)
  const { x0: cx0, y0: cy0, x1: cx1, y1: cy1, r } = TAG_CARD_PX
  rr(cx0 - 2.5, cy0 - 2.5, cx1 - cx0 + 5, cy1 - cy0 + 5, r + 2.5)
  ctx.strokeStyle = "rgba(255,255,255,0.32)"
  ctx.lineWidth = 1
  ctx.stroke()
  rr(211, 774, 82, 28, 4)
  ctx.strokeStyle = "rgba(220,220,220,0.32)"
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.save()
  ctx.translate(252, 797)
  ctx.scale(1.3, 1)
  ctx.font = `800 21px "Roboto Slab", Georgia, serif`
  ctx.textAlign = "center"
  ctx.lineWidth = 0.8
  ctx.strokeStyle = "rgba(225,225,225,0.42)"
  ctx.strokeText("TAG", 0, 0)
  ctx.fillStyle = "rgba(255,255,255,0.05)"
  ctx.fillText("TAG", 0, 0)
  ctx.restore()

  // Matte black plastic: a faint grain.
  grain(ctx, el.width, el.height, 4)
  return el
}
