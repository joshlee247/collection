"use client"

// Replicas of real PSA and TAG slabs, modelled from photos of the real things.
//
// Sizes are the holders' outside dimensions (PSA 81.5 × 137.6 × 6.3 mm; TAG 79.4 × 133.4 ×
// 7.25 mm, TAG's own figure for width and height), and every part is placed where it sits on a
// straight-on photo of a real slab, measured in that photo's pixels:
//
// - The case is solid clear acrylic with flat sides and rounded edges: it refracts what's inside,
//   and its faces and edges reflect a photo studio's softboxes.
// - PSA: the case's front and back surfaces carry the plastic as photographed (the stippled
//   frame, stepped grooves, the clear sleeve that holds the card), taken from the photo's alpha
//   channel, which records how much light the plastic scatters at each point. A height map from
//   the stipple makes the texture glint as the light moves over it.
// - TAG: the clear rim (its polished ridges from the photo) around the black insert, which is
//   drawn as vector artwork: the label, its plate, the QR code, the grade, the moulded slots and
//   the TAG mark.
// - The label (PSA's red-framed insert with its holographic logo sticker) and the card sit in the
//   middle of the case, a few millimetres behind the front surface, so they shift against the
//   frame as you turn it. The card's foil runs through the rainbow and glints toward the light.
// - The backs are photographed too: PSA's label back (a black band with the PSA mark pressed into
//   it, a silver foil shield tab, a QR code and a white strip with a barcode and the cert number),
//   TAG's label seen mirrored through its clear film (the QR sticker's grey back in place of the
//   code), and the real Pokémon card back.
//
// Units are centimetres.

import { Environment, Lightformer, MeshTransmissionMaterial } from "@react-three/drei"
import { Canvas, useFrame } from "@react-three/fiber"
import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js"
import { cameraDistance, type Motion } from "./slab-motion"
import type { VisualItem } from "./slab-parts"
import {
  cardBack,
  cardFace,
  clearLabel,
  loadImage,
  loadSlabFonts,
  PSA_BACK_PX,
  PSA_LABEL_PX,
  PSA_SHIELD_PX,
  psaLabelReplica,
  psaLabelReplicaBack,
  stipple,
  TAG_CARD_PX,
  TAG_INSERT_PX,
  tagInsertReplica,
  type SlabKind,
} from "./slab-textures"

type Rect = { cx: number; cy: number; w: number; h: number }

// A photo's pixel grid mapped onto the case: centimetres per pixel, and the photo pixel at the
// case's centre.
function pixelSpace(cmPerPx: number, centerX: number, centerY: number) {
  return (x0: number, y0: number, x1: number, y1: number): Rect => ({
    cx: ((x0 + x1) / 2 - centerX) * cmPerPx,
    cy: -((y0 + y1) / 2 - centerY) * cmPerPx,
    w: (x1 - x0) * cmPerPx,
    h: (y1 - y0) * cmPerPx,
  })
}

// PSA: the photo is 2073×3499 px and is the whole case, so the case's centre is the photo's.
const PSA_PX = 8.15 / 2073
const psaPx = pixelSpace(PSA_PX, 2073 / 2, 3499 / 2)
const PSA = {
  w: 8.15,
  h: 3499 * PSA_PX,
  d: 0.63,
  corner: 70 * PSA_PX,
  edge: 0.085,
  label: psaPx(PSA_LABEL_PX.x0, PSA_LABEL_PX.y0, PSA_LABEL_PX.x1, PSA_LABEL_PX.y1),
  logo: psaPx(918, 482, 1166, 628),
  card: psaPx(241, 967, 1834, 3190),
}

// TAG: the case spans x 8–496, y 10–830 on the 504×832 photo.
const TAG_PX = 7.94 / 488
const tagPx = pixelSpace(TAG_PX, (8 + 496) / 2, (10 + 830) / 2)
const TAG = {
  w: 7.94,
  h: 820 * TAG_PX,
  d: 0.725,
  corner: 24 * TAG_PX,
  edge: 0.1,
  insert: tagPx(TAG_INSERT_PX.x0, TAG_INSERT_PX.y0, TAG_INSERT_PX.x1, TAG_INSERT_PX.y1),
  card: tagPx(TAG_CARD_PX.x0, TAG_CARD_PX.y0, TAG_CARD_PX.x1, TAG_CARD_PX.y1),
}

// Any other grader: a clear case of PSA's size with a plain frosted frame.
const CLEAR = { w: 8.15, h: 13.76, d: 0.66, corner: 0.28, edge: 0.09 }

const CARD = { w: 6.3, h: 8.8, r: 0.31, t: 0.032 }

// Where the card sits in a photo of a whole slab (percent of the photo), to cut it out.
export const PHOTO_CARD_BOX: Partial<Record<SlabKind, [number, number, number, number]>> = {
  psa: [11.626, 27.636, 76.845, 63.532],
  tag: [11.22, 26.523, 77.559, 64.994],
}

const DEG = Math.PI / 180
// The key light's direction in the studio: high, front and a little right. The foil answers to it.
const KEY = new THREE.Vector3(0.35, 0.75, 0.9).normalize()
const RIM = new THREE.Vector3(-0.8, 0.2, 0.55).normalize()

function roundedRect(w: number, h: number, r: number, cx = 0, cy = 0, path: THREE.Path = new THREE.Shape()) {
  const x = cx - w / 2
  const y = cy - h / 2
  path.moveTo(x + r, y)
  path.lineTo(x + w - r, y)
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  path.lineTo(x + w, y + h - r)
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  path.lineTo(x + r, y + h)
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  path.lineTo(x, y + r)
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return path as THREE.Shape
}

// The case: a rounded rectangle with flat sides and a rounded edge all round its faces.
function caseGeometry(w: number, h: number, d: number, corner: number, edge: number) {
  const shape = roundedRect(w - edge * 2, h - edge * 2, Math.max(0.02, corner - edge))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d - edge * 2,
    bevelEnabled: true,
    bevelThickness: edge,
    bevelSize: edge,
    bevelSegments: 6,
    curveSegments: 24,
  })
  geometry.translate(0, 0, -(d - edge * 2) / 2)
  const smooth = toCreasedNormals(geometry, Math.PI / 5)
  geometry.dispose()
  return smooth
}

// A flat shape whose UVs run 0–1 across `box`.
function flatShape(shape: THREE.Shape, box: Rect) {
  const geometry = new THREE.ShapeGeometry(shape, 24)
  const uv = geometry.attributes.uv
  const pos = geometry.attributes.position
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (pos.getX(i) - box.cx) / box.w + 0.5, (pos.getY(i) - box.cy) / box.h + 0.5)
  return geometry
}

function texture(source: HTMLImageElement | HTMLCanvasElement, srgb = true) {
  const t = new THREE.Texture(source)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

// The foil: an additive layer over the card. Its colour runs through the rainbow with the angle you
// see it at, it lights up when it catches the key light, and scattered flakes glint.
const holoVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vTx;
  varying vec3 vTy;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPos = world.xyz;
    mat3 m = mat3(modelMatrix);
    vN = normalize(m * normal);
    vTx = normalize(m * vec3(1.0, 0.0, 0.0));
    vTy = normalize(m * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
const holoFragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uKey;
  uniform vec3 uRim;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vTx;
  varying vec3 vTy;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 V = normalize(cameraPosition - vPos);
    vec3 N = normalize(vN);
    vec3 R = reflect(-V, N);
    vec4 tex = texture2D(map, vUv);
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float foil = 0.3 + 0.7 * smoothstep(0.2, 0.85, lum);
    float a = dot(V, vTx);
    float b = dot(V, vTy);
    float phase = vUv.x * 1.2 + vUv.y * 1.7 + a * 2.8 - b * 2.2;
    vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
    float key = pow(max(dot(R, uKey), 0.0), 14.0);
    float rim = pow(max(dot(R, uRim), 0.0), 10.0);
    float light = 0.012 + 1.4 * key + 0.8 * rim;
    vec2 cell = floor(vUv * vec2(150.0, 210.0));
    float h = hash(cell);
    vec3 tilt = normalize(vec3(hash(cell + 1.7) - 0.5, hash(cell + 3.1) - 0.5, 1.2));
    vec3 flakeN = normalize(mat3(vTx, vTy, N) * tilt);
    float glint = step(0.965, h) * pow(max(dot(reflect(-V, flakeN), uKey), 0.0), 140.0);
    vec3 color = rainbow * foil * light * uStrength + vec3(1.0, 0.97, 0.92) * glint * 0.8 * foil;
    gl_FragColor = vec4(color, 1.0);
  }
`

function HoloLayer({ map, geometry, z }: { map: THREE.Texture; geometry: THREE.BufferGeometry; z: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: holoVertex,
        fragmentShader: holoFragment,
        uniforms: { map: { value: map }, uKey: { value: KEY }, uRim: { value: RIM }, uStrength: { value: 0.5 } },
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [map]
  )
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} position-z={z} />
}

// Loads (or draws) a texture, disposing of it when it's replaced or unmounted.
function useTexture(make: () => Promise<THREE.Texture | null>, deps: unknown[]) {
  const [value, setValue] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let active = true
    let made: THREE.Texture | null = null
    make().then(
      (t) => {
        made = t
        if (active) setValue(t)
        else t?.dispose()
      },
      () => {}
    )
    return () => {
      active = false
      made?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}

const image = (src: string, srgb = true) => async () => texture(await loadImage(src), srgb)

// The card: its printed face with foil over it, its back, and a thin white core between them.
function Card({ item, kind, photo, x = 0, y = 0 }: { item: VisualItem; kind: SlabKind; photo: boolean; x?: number; y?: number }) {
  const face = useTexture(
    async () =>
      texture(
        await cardFace(item, photo ? (PHOTO_CARD_BOX[kind] ?? null) : null).catch(() => cardFace({ ...item, imageUrl: "" }, null))
      ),
    [item, kind, photo]
  )
  // The real card back (cut out of a photo of a slab's back); a drawn one until it loads.
  const photoBack = useTexture(image("/images/slab-models/card-back.webp"), [])
  const drawnBack = useMemo(() => texture(cardBack()), [])
  useEffect(() => () => drawnBack.dispose(), [drawnBack])
  const back = photoBack ?? drawnBack
  const geo = useMemo(() => {
    const core = new THREE.ExtrudeGeometry(roundedRect(CARD.w - 0.006, CARD.h - 0.006, CARD.r), {
      depth: CARD.t - 0.006,
      bevelEnabled: false,
      curveSegments: 16,
    })
    core.translate(0, 0, -(CARD.t - 0.006) / 2)
    return { face: flatShape(roundedRect(CARD.w, CARD.h, CARD.r), { cx: 0, cy: 0, w: CARD.w, h: CARD.h }), core }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])
  const z = CARD.t / 2
  return (
    <group position={[x, y, 0]}>
      {face && (
        <>
          <mesh geometry={geo.face} position-z={z}>
            <meshPhysicalMaterial map={face} roughness={0.4} clearcoat={0.7} clearcoatRoughness={0.08} envMapIntensity={0.55} />
          </mesh>
          <HoloLayer map={face} geometry={geo.face} z={z + 0.0015} />
        </>
      )}
      <mesh geometry={geo.face} position-z={-z} rotation-y={Math.PI}>
        <meshPhysicalMaterial
          map={back}
          roughness={0.45}
          clearcoat={0.6}
          clearcoatRoughness={0.12}
          envMapIntensity={0.4}
          emissiveMap={back}
          emissive="#ffffff"
          emissiveIntensity={0.3}
        />
      </mesh>
      <mesh geometry={geo.core}>
        <meshStandardMaterial color="#ebe8e1" roughness={0.85} />
      </mesh>
    </group>
  )
}

// The acrylic: refracts and slightly disperses everything behind it, reflects the studio.
function Acrylic({ d, lite }: { d: number; lite: boolean }) {
  const background = useMemo(() => new THREE.Color("#0b0c10"), [])
  return (
    <MeshTransmissionMaterial
      transmission={1}
      thickness={d * 1.5}
      roughness={0}
      ior={1.49}
      chromaticAberration={0.008}
      anisotropicBlur={0}
      distortion={0}
      distortionScale={0.25}
      temporalDistortion={0}
      backside
      backsideThickness={d * 0.6}
      samples={lite ? 4 : 6}
      backsideResolution={lite ? 384 : 768}
      color="#f7fbfc"
      attenuationColor="#e9f3f3"
      attenuationDistance={5}
      envMapIntensity={1.35}
      background={background}
    />
  )
}

// A surface as photographed: its colour and translucency are shown as captured (the photo already
// holds the light it scatters), and a clear glossy layer over it adds the reflections and glints
// that move as the slab turns; its bump map is the plastic's stipple.
function PhotoSurface({
  geometry,
  map,
  bump,
  z,
  back,
}: {
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  bump?: THREE.Texture | null
  z: number
  back: boolean
}) {
  // Each copy faces out of its own face only (three.js keeps a mirrored mesh's facing), so the
  // back moulding isn't added on top of the front one, whose photo already includes it.
  const side = THREE.FrontSide
  return (
    <group position-z={z} rotation-y={back ? Math.PI : 0} scale-x={back ? -1 : 1}>
      <mesh geometry={geometry} renderOrder={1}>
        <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} side={side} />
      </mesh>
      <mesh geometry={geometry} renderOrder={2}>
        <meshPhysicalMaterial
          map={map}
          color="#000000"
          transparent
          depthWrite={false}
          roughness={0.16}
          bumpMap={bump ?? undefined}
          bumpScale={3}
          clearcoat={1}
          clearcoatRoughness={0.1}
          envMapIntensity={0.8}
          side={side}
        />
      </mesh>
    </group>
  )
}

const iridescent = { iridescence: 1, iridescenceIOR: 1.75, iridescenceThicknessMinimum: 160, iridescenceThicknessMaximum: 860 }

// A point on the photo of the label's back, in the label's own centimetres (centred on it).
function psaBackPoint(x: number, y: number): [number, number] {
  const { x0, y0, x1, y1 } = PSA_BACK_PX
  return [((x - x0) / (x1 - x0) - 0.5) * PSA.label.w, (0.5 - (y - y0) / (y1 - y0)) * PSA.label.h]
}

// The shield tab's outline, its texture (cut out of the photo at x 398–516, y 126–224) spread over it.
function shieldGeometry() {
  const shape = new THREE.Shape()
  PSA_SHIELD_PX.forEach(([x, y], i) => (i ? shape.lineTo(...psaBackPoint(x, y)) : shape.moveTo(...psaBackPoint(x, y))))
  const [ax, ay] = psaBackPoint(398, 126)
  const [bx, by] = psaBackPoint(516, 224)
  return flatShape(shape, { cx: (ax + bx) / 2, cy: (ay + by) / 2, w: bx - ax, h: ay - by })
}

function PsaSlab({ item, photo, lite }: { item: VisualItem; photo: boolean; lite: boolean }) {
  const skin = useTexture(image("/images/slab-models/psa-skin.webp"), [])
  const height = useTexture(image("/images/slab-models/psa-height.webp", false), [])
  const logo = useTexture(image("/images/slab-templates/psa-logo.webp"), [])
  const label = useTexture(async () => {
    await loadSlabFonts()
    return texture(psaLabelReplica(item))
  }, [item])
  const labelBack = useTexture(async () => {
    await loadSlabFonts()
    const mark = await loadImage("/images/slab-models/psa-mark.webp").catch(() => null)
    return texture(psaLabelReplicaBack(item, mark))
  }, [item])
  const shield = useTexture(image("/images/slab-models/psa-shield.webp"), [])
  const geo = useMemo(
    () => ({
      shell: caseGeometry(PSA.w, PSA.h, PSA.d, PSA.corner, PSA.edge),
      skin: new THREE.PlaneGeometry(PSA.w - 0.02, PSA.h - 0.02),
      label: new THREE.PlaneGeometry(PSA.label.w, PSA.label.h),
      logo: new THREE.PlaneGeometry(PSA.logo.w, PSA.logo.h),
      shield: shieldGeometry(),
    }),
    []
  )
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])
  const skinZ = PSA.d / 2 - 0.03

  return (
    <group>
      <mesh geometry={geo.shell}>
        <Acrylic d={PSA.d} lite={lite} />
      </mesh>
      {skin &&
        [1, -1].map((side) => (
          // The moulded surface, front and back (the back is the same moulding seen from behind).
          <PhotoSurface key={side} geometry={geo.skin} map={skin} bump={height} z={side * skinZ} back={side < 0} />
        ))}
      {label && (
        <mesh geometry={geo.label} position={[PSA.label.cx, PSA.label.cy, 0.05]}>
          <meshStandardMaterial map={label} roughness={0.6} emissiveMap={label} emissive="#ffffff" emissiveIntensity={0.28} />
        </mesh>
      )}
      {/* The label's back, turned to face the back of the case. */}
      <group position={[PSA.label.cx, PSA.label.cy, -0.05]} rotation-y={Math.PI}>
        {labelBack && (
          <mesh geometry={geo.label}>
            <meshPhysicalMaterial
              map={labelBack}
              roughness={0.38}
              clearcoat={0.6}
              clearcoatRoughness={0.2}
              emissiveMap={labelBack}
              emissive="#ffffff"
              emissiveIntensity={0.28}
            />
          </mesh>
        )}
        {shield && (
          // The silver shield tab: a holographic foil sticker.
          <mesh geometry={geo.shield} position-z={0.006}>
            <meshPhysicalMaterial
              map={shield}
              transparent
              alphaTest={0.4}
              metalness={0.5}
              roughness={0.28}
              emissiveMap={shield}
              emissive="#ffffff"
              emissiveIntensity={0.18}
              envMapIntensity={1.5}
              {...iridescent}
            />
          </mesh>
        )}
      </group>
      {logo && (
        // The logo is a holographic foil sticker on the label.
        <mesh geometry={geo.logo} position={[PSA.logo.cx, PSA.logo.cy, 0.056]}>
          <meshPhysicalMaterial map={logo} metalness={0.55} roughness={0.26} envMapIntensity={1.6} {...iridescent} />
        </mesh>
      )}
      <Card item={item} kind="psa" photo={photo} x={PSA.card.cx} y={PSA.card.cy} />
    </group>
  )
}

function TagSlab({ item, photo, lite }: { item: VisualItem; photo: boolean; lite: boolean }) {
  const rim = useTexture(image("/images/slab-models/tag-rim.webp"), [])
  const front = useTexture(async () => {
    await loadSlabFonts()
    return texture(tagInsertReplica(item, "front"))
  }, [item])
  const back = useTexture(async () => {
    await loadSlabFonts()
    return texture(tagInsertReplica(item, "back"))
  }, [item])
  const geo = useMemo(() => {
    const { insert, card } = TAG
    const withHole = () => {
      const shape = roundedRect(insert.w, insert.h, 12 * TAG_PX, insert.cx, insert.cy)
      shape.holes.push(
        roundedRect(card.w + 5 * TAG_PX, card.h + 5 * TAG_PX, (TAG_CARD_PX.r + 2.5) * TAG_PX, card.cx, card.cy, new THREE.Path())
      )
      return shape
    }
    const depth = TAG.d - 0.2
    const block = new THREE.ExtrudeGeometry(withHole(), { depth, bevelEnabled: false, curveSegments: 20 })
    block.translate(0, 0, -depth / 2)
    return {
      shell: caseGeometry(TAG.w, TAG.h, TAG.d, TAG.corner, TAG.edge),
      rim: new THREE.PlaneGeometry(TAG.w - 0.02, TAG.h - 0.02),
      face: flatShape(withHole(), insert),
      block,
      depth,
    }
  }, [])
  useEffect(
    () => () => {
      for (const g of [geo.shell, geo.rim, geo.face, geo.block]) g.dispose()
    },
    [geo]
  )
  const rimZ = TAG.d / 2 - 0.03
  const faceZ = geo.depth / 2 + 0.001
  return (
    <group>
      <mesh geometry={geo.shell}>
        <Acrylic d={TAG.d} lite={lite} />
      </mesh>
      {rim &&
        [1, -1].map((side) => (
          <PhotoSurface key={side} geometry={geo.rim} map={rim} z={side * rimZ} back={side < 0} />
        ))}
      {/* The black insert: a moulded block with a pocket for the card, glossy where it's lit. */}
      <mesh geometry={geo.block}>
        <meshPhysicalMaterial color="#060606" roughness={0.35} clearcoat={0.5} clearcoatRoughness={0.25} />
      </mesh>
      {front && (
        <mesh geometry={geo.face} position-z={faceZ}>
          <meshPhysicalMaterial map={front} roughness={0.42} clearcoat={0.35} clearcoatRoughness={0.3} emissiveMap={front} emissive="#ffffff" emissiveIntensity={0.3} />
        </mesh>
      )}
      {back && (
        // Turned to face the back; the artwork itself is drawn mirrored, as the print reads from behind.
        <mesh geometry={geo.face} position-z={-faceZ} rotation-y={Math.PI}>
          <meshPhysicalMaterial map={back} roughness={0.42} clearcoat={0.35} clearcoatRoughness={0.3} emissiveMap={back} emissive="#ffffff" emissiveIntensity={0.3} />
        </mesh>
      )}
      <Card item={item} kind="tag" photo={photo} x={TAG.card.cx} y={TAG.card.cy} />
    </group>
  )
}

const CLEAR_LABEL = { w: 7.0, h: 2.1 }

// Other graders: a clear case with a frosted frame and a plain label.
function ClearSlab({ item, lite }: { item: VisualItem; lite: boolean }) {
  const label = useMemo(() => texture(clearLabel(item, CLEAR_LABEL)), [item])
  const labelBack = useMemo(() => texture(clearLabel(item, CLEAR_LABEL, true)), [item])
  const frost = useMemo(() => {
    const t = texture(stipple(), false)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }, [])
  useEffect(() => () => [label, labelBack, frost].forEach((t) => t.dispose()), [label, labelBack, frost])
  const geo = useMemo(() => {
    const plate = roundedRect(CLEAR.w - 0.44, CLEAR.h - 0.44, 0.2)
    plate.holes.push(roundedRect(7.3, 2.4, 0.12, 0, 5.3, new THREE.Path()))
    plate.holes.push(roundedRect(6.9, 9.4, 0.3, 0, -1.3, new THREE.Path()))
    return {
      shell: caseGeometry(CLEAR.w, CLEAR.h, CLEAR.d, CLEAR.corner, CLEAR.edge),
      plate: new THREE.ShapeGeometry(plate, 16),
      label: new THREE.PlaneGeometry(CLEAR_LABEL.w, CLEAR_LABEL.h),
    }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])
  return (
    <group>
      <mesh geometry={geo.shell}>
        <Acrylic d={CLEAR.d} lite={lite} />
      </mesh>
      {[1, -1].map((side) => (
        <mesh key={side} geometry={geo.plate} position-z={side * (CLEAR.d / 2 - 0.03)} rotation-y={side < 0 ? Math.PI : 0}>
          <meshPhysicalMaterial color="#d7dade" transparent opacity={0.22} roughness={0.4} bumpMap={frost} bumpScale={2} depthWrite={false} />
        </mesh>
      ))}
      <mesh geometry={geo.label} position={[0, 5.3, 0.05]}>
        <meshStandardMaterial map={label} roughness={0.6} />
      </mesh>
      <mesh geometry={geo.label} position={[0, 5.3, -0.05]} rotation-y={Math.PI}>
        <meshStandardMaterial map={labelBack} roughness={0.6} />
      </mesh>
      <Card item={item} kind="clear" photo={false} y={-1.3} />
    </group>
  )
}

function Slab({
  item,
  kind,
  photo,
  motion,
  lite,
}: {
  item: VisualItem
  kind: SlabKind
  photo: boolean
  motion: React.RefObject<Motion>
  lite: boolean
}) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    const m = motion.current
    if (!group.current || !m) return
    group.current.rotation.set(-m.x * DEG, m.y * DEG, 0, "XYZ")
    const distance = cameraDistance(m.zoom)
    if (Math.abs(camera.position.z - distance) > 0.001) {
      camera.position.z = distance
      camera.updateProjectionMatrix()
    }
  })
  return (
    <group ref={group}>
      {kind === "psa" ? (
        <PsaSlab item={item} photo={photo} lite={lite} />
      ) : kind === "tag" ? (
        <TagSlab item={item} photo={photo} lite={lite} />
      ) : (
        <ClearSlab item={item} lite={lite} />
      )}
    </group>
  )
}

// The studio: softboxes above and to the sides, a strip behind for a rim, a large soft panel by
// the camera, all reflected in the acrylic. No image files: the light comes from these shapes.
function Studio() {
  return (
    <Environment resolution={512} frames={1}>
      <color attach="background" args={["#050608"]} />
      <Lightformer form="rect" intensity={3.2} position={[2, 9, 6]} rotation-x={-Math.PI / 2.6} scale={[14, 5, 1]} />
      <Lightformer form="rect" intensity={2.2} position={[-9, 1, 4]} rotation-y={Math.PI / 2.2} scale={[2.5, 16, 1]} />
      <Lightformer form="rect" intensity={2.6} position={[9, 0, 3]} rotation-y={-Math.PI / 2.2} scale={[2, 16, 1]} />
      <Lightformer form="rect" intensity={1.4} position={[0, 4, -10]} rotation-y={Math.PI} scale={[16, 3, 1]} />
      <Lightformer form="ring" intensity={1.2} position={[-4, 6, 8]} scale={2.5} />
      <Lightformer form="rect" intensity={0.3} position={[-7, 7, 30]} scale={[9, 12, 1]} target={[0, 0, 0]} />
    </Environment>
  )
}

export default function SlabCanvas({
  item,
  kind,
  photo,
  motion,
}: {
  item: VisualItem
  kind: SlabKind
  photo: boolean
  motion: React.RefObject<Motion>
}) {
  // Phones and tablets get a lighter refraction pass.
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 22, position: [0, 0, 41.5], near: 1, far: 200 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <directionalLight position={[4, 9, 10]} intensity={0.55} />
      <directionalLight position={[-8, 2, 5]} intensity={0.2} color="#dfe8ff" />
      {/* The same pair behind it, so the back is lit like the front when it's turned over. */}
      <directionalLight position={[-4, 9, -10]} intensity={0.55} />
      <directionalLight position={[8, 2, -5]} intensity={0.2} color="#dfe8ff" />
      <Suspense fallback={null}>
        <Studio />
        <Slab item={item} kind={kind} photo={photo} motion={motion} lite={coarse} />
      </Suspense>
    </Canvas>
  )
}
