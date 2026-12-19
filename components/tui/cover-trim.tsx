import { useId } from "react"

// The cover in SVG units: 100 wide, at the cover's 0.74 aspect.
const H = 135.14
const TEETH = 198

// One open run round the top, right and bottom edges, starting and ending by the spine. Insets
// and radii are offsets of the same rounded rectangle, so parallel runs stay parallel round the
// corners.
const track = (inset: number, r: number, x0 = 10.4) =>
  `M${x0} ${inset}H${100 - inset - r}A${r} ${r} 0 0 1 ${100 - inset} ${inset + r}` +
  `V${H - inset - r}A${r} ${r} 0 0 1 ${100 - inset - r} ${H - inset}H${x0}`

const CHAIN = 2.1
const CHAIN_R = 3.3
const along = (offset: number) => track(CHAIN + offset, CHAIN_R - offset)

const ZIP_STITCH = `M11.6 5.6H${94.4 - 2.4}A2.4 2.4 0 0 1 94.4 8V${H - 8}A2.4 2.4 0 0 1 ${94.4 - 2.4} ${H - 5.6}H11.6`
const STRAP_STITCH = `M11 3.4H${96.6 - 2.6}A2.6 2.6 0 0 1 96.6 6V${H - 6}A2.6 2.6 0 0 1 ${96.6 - 2.6} ${H - 3.4}H11`
const PANEL_EDGE = `M9.4 3.8H${96.2 - 3.4}A3.4 3.4 0 0 1 96.2 ${3.8 + 3.4}V${H - 3.8 - 3.4}A3.4 3.4 0 0 1 ${96.2 - 3.4} ${H - 3.8}H9.4`

// Each tooth is a dash. pathLength makes both rows count the same teeth whatever their length, so
// the two halves interlock all the way round, corners included.
function TeethRow({ d, offset }: { d: string; offset: number }) {
  const dash = { pathLength: TEETH * 2, fill: "none" }
  return (
    <>
      <path d={d} {...dash} stroke="#1c1d20" strokeWidth="1.08" strokeDasharray="0.98 1.02" strokeDashoffset={offset} transform="translate(0.1 0.14)" />
      <path d={d} {...dash} stroke="#8b8d94" strokeWidth="1" strokeDasharray="0.9 1.1" strokeDashoffset={offset} />
      <path d={d} {...dash} stroke="#eceef2" strokeWidth="0.34" strokeDasharray="0.62 1.38" strokeDashoffset={offset - 0.1} transform="translate(-0.1 -0.13)" />
    </>
  )
}

function Stitches({ d }: { d: string }) {
  const thread = { fill: "none", strokeDasharray: "1.0 0.8", strokeLinecap: "round" as const }
  return (
    <g className="cover-stitches">
      <path d={d} fill="none" stroke="rgb(0 0 0 / .30)" strokeWidth="0.95" />
      <path d={d} fill="none" stroke="rgb(255 255 255 / .07)" strokeWidth="0.5" transform="translate(0.1 0.2)" />
      <path d={d} {...thread} stroke="rgb(0 0 0 / .6)" strokeWidth="0.4" transform="translate(0.07 0.13)" />
      <path d={d} {...thread} style={{ stroke: "var(--thread)" }} strokeWidth="0.36" />
      <path d={d} {...thread} stroke="rgb(255 255 255 / .38)" strokeWidth="0.12" transform="translate(-0.04 -0.07)" />
    </g>
  )
}

export function CoverTrim({ zip }: { zip: boolean }) {
  return (
    <svg className="cover-trim" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {zip ? (
        <>
          {[1.55, 1.2, 0.85].flatMap((o) => [-o, o]).map((o) => (
            <path key={o} d={along(o)} fill="none" stroke="rgb(255 255 255 / .07)" strokeWidth="0.12" />
          ))}
          <path d={along(-1.38)} fill="none" stroke="rgb(0 0 0 / .45)" strokeWidth="0.16" strokeDasharray="0.5 0.35" />
          <path d={along(0)} fill="none" stroke="#050506" strokeWidth="1.7" />
          <TeethRow d={along(-0.4)} offset={0} />
          <TeethRow d={along(0.4)} offset={1} />
          {[CHAIN, H - CHAIN].map((y) => (
            <g key={y}>
              <rect x="9.7" y={y - 1.05} width="1.5" height="2.1" rx="0.3" fill="#8b8d94" stroke="#1c1d20" strokeWidth="0.12" />
              <rect x="9.85" y={y - 0.9} width="1.2" height="0.5" rx="0.2" fill="#eceef2" opacity="0.8" />
            </g>
          ))}
          <path d={PANEL_EDGE} fill="none" stroke="rgb(0 0 0 / .5)" strokeWidth="0.5" transform="translate(0.14 0.22)" />
          <path d={PANEL_EDGE} fill="none" style={{ stroke: "var(--welt)" }} strokeWidth="0.8" />
          <path d={PANEL_EDGE} fill="none" stroke="rgb(255 255 255 / .26)" strokeWidth="0.2" transform="translate(-0.12 -0.18)" />
          <Stitches d={ZIP_STITCH} />
        </>
      ) : (
        <Stitches d={STRAP_STITCH} />
      )}
    </svg>
  )
}

// The slider, parked at the closed end of the chain by the spine, with its rubber pull lying on
// the cover. An HTML box round its own SVG, so a CSS drop shadow can fall from it.
export function ZipperPull() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const nickel = `nk${id}`
  const rubber = `rb${id}`
  return (
    <span className="cover-zip-pull" aria-hidden="true">
      <svg viewBox="0 0 6 13">
        <defs>
          <linearGradient id={nickel} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6f7f9" />
            <stop offset=".45" stopColor="#a7a9b0" />
            <stop offset="1" stopColor="#585a61" />
          </linearGradient>
          <linearGradient id={rubber} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2c2d30" />
            <stop offset=".5" stopColor="#17181a" />
            <stop offset="1" stopColor="#0b0b0c" />
          </linearGradient>
        </defs>
        <path d="M1.2 0.6h3.6a0.5 0.5 0 0 1 .5.5v1.3l-.55 1.2h-3.5L.7 2.4V1.1a.5.5 0 0 1 .5-.5z" fill={`url(#${nickel})`} stroke="#1b1c1f" strokeWidth="0.12" />
        <path d="M1.3 0.85h3.4" stroke="#fff" strokeOpacity=".8" strokeWidth="0.14" strokeLinecap="round" />
        <rect x="2.2" y="1.2" width="1.6" height="1.5" rx="0.35" fill={`url(#${nickel})`} stroke="#1b1c1f" strokeWidth="0.1" />
        <g transform="rotate(14 3 2.2)">
          <rect x="2.05" y="1.75" width="1.9" height="2.6" rx="0.9" fill="none" stroke="#1b1c1f" strokeWidth="0.6" />
          <rect x="2.05" y="1.75" width="1.9" height="2.6" rx="0.9" fill="none" stroke={`url(#${nickel})`} strokeWidth="0.4" />
          <rect x="1.55" y="3.7" width="2.9" height="8.4" rx="1.25" fill={`url(#${rubber})`} stroke="#000" strokeOpacity=".7" strokeWidth="0.1" />
          <rect x="1.68" y="3.83" width="2.64" height="8.14" rx="1.12" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="0.1" />
          {[7.2, 8.2, 9.2].map((y) => (
            <g key={y}>
              <path d={`M2.2 ${y}h1.6`} stroke="#000" strokeOpacity=".75" strokeWidth="0.26" strokeLinecap="round" />
              <path d={`M2.2 ${y + 0.2}h1.6`} stroke="#fff" strokeOpacity=".13" strokeWidth="0.1" strokeLinecap="round" />
            </g>
          ))}
          <circle cx="3" cy="5.2" r="0.55" fill="#050506" />
          <path d="M2.6 5.55a.55.55 0 0 0 .8 0" stroke="#fff" strokeOpacity=".2" strokeWidth="0.08" fill="none" />
        </g>
      </svg>
    </span>
  )
}
