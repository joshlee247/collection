import { useId } from "react"

// The cover in SVG units: 100 wide, at the cover's 0.74 aspect.
const H = 135.14

// The front board: inset from the cover's box by the zip's lip, with the outer corner radius R.
const BOARD = { zip: { t: 0.3, r: 1.5, b: 1.7, R: 6.8 }, strap: { t: 0, r: 0, b: 0, R: 5 } }
// The stitch's inset from the board's edge.
const S = 1.9
// Where the cover is creased round the spine.
const SPINE = 5.6

// Round the top, right and bottom, crossing the spine at both ends as a Vault X's does.
function perimeter(zip: boolean) {
  const { t, r, b, R } = zip ? BOARD.zip : BOARD.strap
  const q = R - S
  const x = 100 - r - S
  return `M0.7 ${t + S}H${x - q}A${q} ${q} 0 0 1 ${x} ${t + S + q}V${H - b - S - q}A${q} ${q} 0 0 1 ${x - q} ${H - b - S}H0.7`
}

function hingeRow(zip: boolean, x: number) {
  const { t, b } = zip ? BOARD.zip : BOARD.strap
  return `M${x} ${t + S + 1}V${H - b - S - 1}`
}

function Stitches({ d, opacity }: { d: string; opacity?: number }) {
  const thread = { fill: "none", strokeDasharray: "0.85 0.8", strokeLinecap: "round" as const }
  return (
    <g className="cover-stitches" opacity={opacity}>
      <path d={d} fill="none" stroke="rgb(0 0 0 / .05)" strokeWidth="1.7" />
      <path d={d} fill="none" stroke="rgb(0 0 0 / .11)" strokeWidth="0.62" />
      <path d={d} fill="none" stroke="rgb(255 255 255 / .08)" strokeWidth="0.2" transform="translate(0.15 0.24)" />
      <path d={d} {...thread} stroke="rgb(0 0 0 / .5)" strokeWidth="0.36" transform="translate(0.05 0.09)" />
      <path d={d} {...thread} style={{ stroke: "var(--thread)" }} strokeWidth="0.28" />
      <path d={d} {...thread} stroke="rgb(255 255 255 / .26)" strokeWidth="0.09" transform="translate(-0.03 -0.05)" />
    </g>
  )
}

// The perimeter stitch and the double row beside the spine crease.
export function CoverTrim({ zip }: { zip: boolean }) {
  return (
    <svg className="cover-trim" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <Stitches d={perimeter(zip)} />
      <Stitches d={hingeRow(zip, SPINE - 1.0)} opacity={0.45} />
      <Stitches d={hingeRow(zip, SPINE + 1.1)} />
    </svg>
  )
}

const COIL_R = 8 - 0.95
const COIL = `M${SPINE} 0.95H${100 - 8}A${COIL_R} ${COIL_R} 0 0 1 ${100 - 0.95} 8V${H - 8}A${COIL_R} ${COIL_R} 0 0 1 ${100 - 8} ${H - 0.95}H${SPINE}`

// The black coil, 0.95 in from the cover's edge. The board lies over it and hides all but the run
// down the right and along the bottom.
export function ZipCoil() {
  return (
    <svg className="cover-coil" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={COIL} fill="none" stroke="#040405" strokeWidth="0.78" />
      <path d={COIL} fill="none" stroke="#34353a" strokeWidth="0.6" strokeDasharray="0.3 0.3" />
      <path d={COIL} fill="none" stroke="rgb(255 255 255 / .28)" strokeWidth="0.16" strokeDasharray="0.16 0.44" transform="translate(-0.05 -0.08)" />
    </svg>
  )
}

// The colour-matched rubber pull (fill var(--pull)). Shut, the slider and its wire bail sit under
// the cover's lip, so only the tab shows; `bail` draws them, for the open binder.
export function ZipperPull({ bail = false }: { bail?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const y0 = bail ? 4.2 : 0
  const body = { x: 0.15, y: y0 + 0.15, width: 4.3, height: 10.7, rx: 1.35 }
  const mark = bail ? y0 + 7.1 : 1.35
  return (
    <svg viewBox={`0 0 4.6 ${bail ? 15 : 11}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".1" />
          <stop offset=".22" stopColor="#fff" stopOpacity=".3" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".3" />
        </linearGradient>
        <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" />
          <stop offset=".14" stopColor="#fff" stopOpacity="0" />
          <stop offset=".86" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".28" />
        </linearGradient>
        {bail && (
          <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4a4c52" />
            <stop offset=".5" stopColor="#202124" />
            <stop offset="1" stopColor="#0c0c0d" />
          </linearGradient>
        )}
      </defs>
      {bail && (
        <>
          <rect x="1.05" y="0.2" width="2.5" height="2.9" rx="0.7" fill={`url(#${id}m)`} stroke="#050506" strokeWidth="0.12" />
          <path d="M1.3 0.6h2" stroke="rgb(255 255 255 / .35)" strokeWidth="0.14" strokeLinecap="round" />
          <path d="M1.5 2.3V4.7M3.1 2.3V4.7" stroke="#0b0b0c" strokeWidth="0.5" strokeLinecap="round" />
          <path d="M1.4 2.3V4.7M3 2.3V4.7" stroke="#55575d" strokeWidth="0.2" strokeLinecap="round" />
        </>
      )}
      <rect {...body} style={{ fill: "var(--pull)" }} />
      <rect {...body} fill={`url(#${id}r)`} />
      <rect {...body} fill={`url(#${id}e)`} />
      <rect {...body} fill="none" stroke="rgb(0 0 0 / .35)" strokeWidth="0.1" />
      <rect x="1.27" y={mark + 0.09} width="2.2" height="2.2" rx="0.6" fill="none" stroke="rgb(255 255 255 / .3)" strokeWidth="0.22" />
      <rect x="1.2" y={mark} width="2.2" height="2.2" rx="0.6" fill="none" stroke="rgb(0 0 0 / .34)" strokeWidth="0.26" />
      <circle cx="2.3" cy={mark + 1.1} r="0.34" fill="rgb(0 0 0 / .34)" />
    </svg>
  )
}

const FRAME_R = 7
const run = (inset: number) => {
  const q = FRAME_R - inset
  return `M0 ${inset}H${100 - FRAME_R}A${q} ${q} 0 0 1 ${100 - inset} ${FRAME_R}V${H - FRAME_R}A${q} ${q} 0 0 1 ${100 - FRAME_R} ${H - inset}H0`
}

// An open zip binder's board: the tape and coil round its edge, the cover's piping outermost.
// Drawn for the right-hand board; CSS mirrors it for the left.
export function ZipFrame() {
  return (
    <svg className="binder-zip-frame" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={run(1.85)} fill="none" stroke="#0a0a0b" strokeWidth="2.6" />
      <path d={run(1.85)} fill="none" stroke="rgb(255 255 255 / .05)" strokeWidth="2.6" strokeDasharray="0.12 0.2" />
      <path d={run(3.3)} fill="none" stroke="rgb(0 0 0 / .55)" strokeWidth="0.5" />
      <path d={run(3.05)} fill="none" stroke="rgb(255 255 255 / .07)" strokeWidth="0.14" />
      <path d={run(1.8)} fill="none" stroke="#030304" strokeWidth="0.95" />
      <path d={run(1.8)} fill="none" stroke="#35363b" strokeWidth="0.7" strokeDasharray="0.32 0.3" />
      <path d={run(1.8)} fill="none" stroke="rgb(255 255 255 / .26)" strokeWidth="0.18" strokeDasharray="0.18 0.44" transform="translate(-0.06 -0.09)" />
      <path d={run(0.28)} fill="none" style={{ stroke: "color-mix(in oklab, var(--cover) 86%, #000)" }} strokeWidth="0.56" />
      <path d={run(0.12)} fill="none" stroke="rgb(255 255 255 / .22)" strokeWidth="0.12" />
    </svg>
  )
}
