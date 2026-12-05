"use client"

// A slab modelled in 3D: a clear acrylic case (refraction, thick polished edges, reflections of a
// studio's softboxes), the printed label insert and the card sealed inside it. The card's foil
// shifts through the rainbow and glints as it turns toward the light. Measurements are in
// centimetres, taken from photos of real PSA and TAG slabs.

import { Environment, Lightformer, MeshTransmissionMaterial, RoundedBox } from "@react-three/drei"
import { Canvas, useFrame } from "@react-three/fiber"
import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import type { Motion } from "./slab-motion"
import type { VisualItem } from "./slab-parts"
import {
  cardBack,
  cardFace,
  clearLabel,
  loadImage,
  psaLabel,
  psaLabelBack,
  stipple,
  tagLabel,
  tagLabelBack,
  type SlabKind,
} from "./slab-textures"

type Size = { w: number; h: number }
type Spec = {
  case: Size & { d: number; r: number }
  label: Size & { y: number }
  card: Size & { y: number }
  labelWell: Size
  cardWell: Size
}

const CARD = { w: 6.35, h: 8.86 }

export const SPECS: Record<SlabKind, Spec> = {
  psa: {
    case: { w: 8.4, h: 14.18, d: 0.66, r: 0.3 },
    label: { w: 6.94, h: 1.99, y: 5.53 },
    labelWell: { w: 7.3, h: 2.36 },
    card: { ...CARD, y: -1.33 },
    cardWell: { w: 7.0, h: 9.55 },
  },
  tag: {
    case: { w: 8.3, h: 13.7, d: 0.72, r: 0.42 },
    label: { w: 6.4, h: 2.2, y: 4.72 },
    labelWell: { w: 6.4, h: 2.2 },
    card: { ...CARD, y: -1.22 },
    cardWell: { w: 6.6, h: 9.1 },
  },
  clear: {
    case: { w: 8.4, h: 13.9, d: 0.7, r: 0.32 },
    label: { w: 7.0, h: 2.1, y: 5.3 },
    labelWell: { w: 7.3, h: 2.4 },
    card: { ...CARD, y: -1.3 },
    cardWell: { w: 6.95, h: 9.45 },
  },
}

// Where the card sits in a photo of a whole slab (percent of the photo), to cut it out.
export const PHOTO_CARD_BOX: Partial<Record<SlabKind, [number, number, number, number]>> = {
  psa: [11.626, 27.636, 76.845, 63.532],
  tag: [11.22, 26.523, 77.559, 64.994],
}

const DEG = Math.PI / 180
// The key light's direction in the studio: high, front and a little right. The foil answers to it.
const KEY = new THREE.Vector3(0.35, 0.75, 0.9).normalize()
const RIM = new THREE.Vector3(-0.8, 0.2, 0.55).normalize()

function roundedRect(w: number, h: number, r: number) {
  const path = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  path.moveTo(x + r, y)
  path.lineTo(x + w - r, y)
  path.quadraticCurveTo(x + w, y, x + w, y + r)
  path.lineTo(x + w, y + h - r)
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  path.lineTo(x + r, y + h)
  path.quadraticCurveTo(x, y + h, x, y + h - r)
  path.lineTo(x, y + r)
  path.quadraticCurveTo(x, y, x + r, y)
  return path
}

function holePath(w: number, h: number, r: number, cy: number) {
  const path = new THREE.Path()
  const x = -w / 2
  const y = cy - h / 2
  path.moveTo(x + r, y)
  path.quadraticCurveTo(x, y, x, y + r)
  path.lineTo(x, y + h - r)
  path.quadraticCurveTo(x, y + h, x + r, y + h)
  path.lineTo(x + w - r, y + h)
  path.quadraticCurveTo(x + w, y + h, x + w, y + h - r)
  path.lineTo(x + w, y + r)
  path.quadraticCurveTo(x + w, y, x + w - r, y)
  path.lineTo(x + r, y)
  return path
}

// A flat rounded rectangle whose UVs run 0–1 across it (ShapeGeometry's UVs are in shape units).
function cardGeometry(w: number, h: number, r: number) {
  const geometry = new THREE.ShapeGeometry(roundedRect(w, h, r), 12)
  const uv = geometry.attributes.uv
  const pos = geometry.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5)
  return geometry
}

// A frame (a rounded rectangle with a rounded hole), extruded with a small polished bevel: the
// raised steps around a slab's label and card wells.
function frameGeometry(outer: Size, inner: Size, depth: number, bevel: number) {
  const shape = roundedRect(outer.w, outer.h, Math.min(0.35, outer.h / 4))
  shape.holes.push(holePath(inner.w, inner.h, Math.min(0.28, inner.h / 5), 0))
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  })
}

// A plate filling the case with holes for the label and the card.
function plateGeometry(spec: Spec, inset: number, depth: number) {
  const shape = roundedRect(spec.case.w - inset * 2, spec.case.h - inset * 2, Math.max(0.05, spec.case.r - inset / 2))
  shape.holes.push(holePath(spec.labelWell.w, spec.labelWell.h, 0.12, spec.label.y))
  shape.holes.push(holePath(spec.cardWell.w, spec.cardWell.h, 0.3, spec.card.y))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 })
  geometry.translate(0, 0, -depth / 2)
  return geometry
}

function texture(source: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(source)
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
    // Foil shows most through light inks and least through dark ones.
    float foil = 0.3 + 0.7 * smoothstep(0.2, 0.85, lum);
    float a = dot(V, vTx);
    float b = dot(V, vTy);
    float phase = vUv.x * 1.2 + vUv.y * 1.7 + a * 2.8 - b * 2.2;
    vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
    float key = pow(max(dot(R, uKey), 0.0), 5.0);
    float rim = pow(max(dot(R, uRim), 0.0), 5.0);
    float light = 0.1 + key + 0.6 * rim;
    // Glitter: one flake in a few, each tilted its own way, flashing when it lines up with the key.
    vec2 cell = floor(vUv * vec2(150.0, 210.0));
    float h = hash(cell);
    vec3 tilt = normalize(vec3(hash(cell + 1.7) - 0.5, hash(cell + 3.1) - 0.5, 1.2));
    vec3 flakeN = normalize(mat3(vTx, vTy, N) * tilt);
    float glint = step(0.9, h) * pow(max(dot(reflect(-V, flakeN), uKey), 0.0), 80.0);
    vec3 color = rainbow * foil * light * uStrength + vec3(1.0, 0.97, 0.92) * glint * (0.4 + foil);
    gl_FragColor = vec4(color, 1.0);
  }
`

function HoloLayer({ map, geometry, z, strength }: { map: THREE.Texture; geometry: THREE.BufferGeometry; z: number; strength: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: holoVertex,
        fragmentShader: holoFragment,
        uniforms: {
          map: { value: map },
          uKey: { value: KEY },
          uRim: { value: RIM },
          uStrength: { value: strength },
        },
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [map, strength]
  )
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} position-z={z} />
}

type Textures = {
  face: THREE.Texture | null
  back: THREE.Texture
  labelFront: THREE.Texture
  labelBack: THREE.Texture
  logo: THREE.Texture | null
  stipple: THREE.Texture
}

function useTextures(item: VisualItem, kind: SlabKind, photo: boolean): Textures {
  const spec = SPECS[kind]
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null)
  const [face, setFace] = useState<THREE.Texture | null>(null)

  useEffect(() => {
    if (kind !== "psa") return
    let active = true
    loadImage("/images/slab-templates/psa-logo.webp").then((image) => active && setLogoImage(image), () => {})
    return () => {
      active = false
    }
  }, [kind])

  useEffect(() => {
    let active = true
    let made: THREE.Texture | null = null
    cardFace(item, photo ? (PHOTO_CARD_BOX[kind] ?? null) : null)
      .catch(() => cardFace({ ...item, imageUrl: "" }, null))
      .then((source) => {
        if (!active) return
        made = texture(source)
        setFace(made)
      })
    return () => {
      active = false
      made?.dispose()
    }
  }, [item, kind, photo])

  const fixed = useMemo(() => {
    const labelFront = kind === "psa" ? psaLabel(item, spec.label) : kind === "tag" ? tagLabel(item, spec.label) : clearLabel(item, spec.label)
    const labelBack =
      kind === "psa"
        ? psaLabelBack(item, spec.label, logoImage)
        : kind === "tag"
          ? tagLabelBack(item, spec.label)
          : clearLabel(item, spec.label, true)
    const s = texture(stipple(), false)
    s.wrapS = s.wrapT = THREE.RepeatWrapping
    s.repeat.set(0.9, 0.9)
    return {
      back: texture(cardBack()),
      labelFront: texture(labelFront),
      labelBack: texture(labelBack),
      logo: logoImage ? texture(logoImage as unknown as HTMLCanvasElement) : null,
      stipple: s,
    }
  }, [item, kind, spec, logoImage])

  useEffect(
    () => () => {
      for (const t of [fixed.back, fixed.labelFront, fixed.labelBack, fixed.logo, fixed.stipple]) t?.dispose()
    },
    [fixed]
  )

  return { ...fixed, face }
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
  const spec = SPECS[kind]
  const group = useRef<THREE.Group>(null)
  const textures = useTextures(item, kind, photo)

  const geo = useMemo(() => {
    const d = spec.case.d
    return {
      card: cardGeometry(spec.card.w, spec.card.h, 0.3),
      label: new THREE.PlaneGeometry(spec.label.w, spec.label.h),
      plate: plateGeometry(spec, kind === "tag" ? 0.32 : 0.22, kind === "tag" ? 0.12 : 0.05),
      labelStep: frameGeometry(
        { w: spec.labelWell.w + 0.34, h: spec.labelWell.h + 0.34 },
        spec.labelWell,
        d * 0.22,
        0.03
      ),
      cardStep: frameGeometry({ w: spec.cardWell.w + 0.36, h: spec.cardWell.h + 0.36 }, spec.cardWell, d * 0.22, 0.03),
      cardRing: frameGeometry({ w: spec.card.w + 0.2, h: spec.card.h + 0.2 }, { w: spec.card.w + 0.04, h: spec.card.h + 0.04 }, 0.05, 0.012),
      seal: new THREE.CircleGeometry(0.42, 48),
      logo: new THREE.PlaneGeometry(1.0, 0.59),
      plaque: new THREE.PlaneGeometry(1.5, 0.42),
    }
  }, [spec, kind])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])

  const tagLogo = useMemo(() => {
    if (kind !== "tag") return null
    const el = document.createElement("canvas")
    el.width = 512
    el.height = 144
    const ctx = el.getContext("2d")!
    ctx.strokeStyle = "rgba(200,200,200,0.55)"
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.roundRect(4, 4, 504, 136, 24)
    ctx.stroke()
    ctx.fillStyle = "rgba(205,205,205,0.6)"
    ctx.font = '900 110px Georgia, "Times New Roman", serif'
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("TAG", 256, 78)
    return texture(el)
  }, [kind])
  useEffect(() => () => tagLogo?.dispose(), [tagLogo])

  useFrame(() => {
    const m = motion.current
    if (!group.current || !m) return
    group.current.rotation.set(-m.x * DEG, m.y * DEG, 0, "XYZ")
  })

  const d = spec.case.d
  const cardZ = 0.016
  const plateColor = kind === "tag" ? "#060606" : kind === "psa" ? "#c9ccd1" : "#e4e6ea"
  // The case's frame and steps are clear plastic; their bevels catch the light.
  const stepMaterial = (
    <meshPhysicalMaterial
      color="#eef3f6"
      transparent
      opacity={kind === "tag" ? 0.16 : 0.18}
      roughness={0.06}
      metalness={0}
      clearcoat={1}
      clearcoatRoughness={0.04}
      envMapIntensity={2.2}
      depthWrite={false}
    />
  )

  return (
    <group ref={group}>
      {/* The acrylic case. */}
      <RoundedBox args={[spec.case.w, spec.case.h, d]} radius={spec.case.r} smoothness={8} bevelSegments={6} creaseAngle={0.5}>
        <MeshTransmissionMaterial
          transmission={1}
          thickness={d * 1.6}
          roughness={0}
          ior={1.49}
          chromaticAberration={0.03}
          anisotropicBlur={0.01}
          distortion={0.02}
          distortionScale={0.25}
          temporalDistortion={0}
          backside
          backsideThickness={d * 0.6}
          // Everything inside is seen through this buffer, so it renders at the canvas's own size.
          samples={lite ? 4 : 6}
          backsideResolution={lite ? 384 : 768}
          clearcoat={1}
          clearcoatRoughness={0.03}
          color="#f6fafc"
          attenuationColor="#e6f1f2"
          attenuationDistance={4}
          envMapIntensity={1.4}
          background={new THREE.Color("#0b0c10")}
        />
      </RoundedBox>

      {/* The inner frame: stippled, frosted plastic on a PSA case, a black insert in a TAG one. */}
      <mesh geometry={geo.plate}>
        {kind === "tag" ? (
          <meshPhysicalMaterial color={plateColor} roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.2} />
        ) : (
          <meshPhysicalMaterial
            color={plateColor}
            roughness={0.3}
            transparent
            opacity={0.09}
            bumpMap={textures.stipple}
            bumpScale={2.2}
            clearcoat={0.6}
            clearcoatRoughness={0.25}
            envMapIntensity={2.4}
            depthWrite={false}
          />
        )}
      </mesh>

      {/* Raised steps around the label and card wells, front and back. */}
      {kind !== "tag" && (
        <>
          <mesh geometry={geo.labelStep} position={[0, spec.label.y, 0.03]}>
            {stepMaterial}
          </mesh>
          <mesh geometry={geo.labelStep} position={[0, spec.label.y, -0.03]} rotation-y={Math.PI}>
            {stepMaterial}
          </mesh>
          <mesh geometry={geo.cardStep} position={[0, spec.card.y, 0.03]}>
            {stepMaterial}
          </mesh>
          <mesh geometry={geo.cardStep} position={[0, spec.card.y, -0.03]} rotation-y={Math.PI}>
            {stepMaterial}
          </mesh>
        </>
      )}
      {kind === "tag" && (
        <>
          {/* TAG's thin raised ring around the card, and its logo pressed into the insert. */}
          <mesh geometry={geo.cardRing} position={[0, spec.card.y, 0.06]}>
            <meshPhysicalMaterial color="#cfd2d6" metalness={0.6} roughness={0.25} clearcoat={1} />
          </mesh>
          {tagLogo && (
            <mesh geometry={geo.plaque} position={[0, -spec.case.h / 2 + 0.62, 0.07]}>
              <meshStandardMaterial map={tagLogo} transparent roughness={0.4} metalness={0.3} depthWrite={false} />
            </mesh>
          )}
        </>
      )}

      {/* The label insert: printed front and back. */}
      <mesh geometry={geo.label} position={[0, spec.label.y, 0.022]}>
        <meshStandardMaterial map={textures.labelFront} roughness={0.62} />
      </mesh>
      <mesh geometry={geo.label} position={[0, spec.label.y, -0.022]} rotation-y={Math.PI}>
        <meshStandardMaterial map={textures.labelBack} roughness={0.62} />
      </mesh>
      {kind === "psa" && textures.logo && (
        // The PSA logo is a holographic foil sticker on the label.
        <mesh
          geometry={geo.logo}
          position={[
            -spec.label.w / 2 + spec.label.w * 0.505,
            spec.label.y - spec.label.h / 2 + 0.28,
            0.027,
          ]}
        >
          <meshPhysicalMaterial
            map={textures.logo}
            metalness={0.55}
            roughness={0.26}
            iridescence={1}
            iridescenceIOR={1.7}
            iridescenceThicknessMinimum={180}
            iridescenceThicknessMaximum={820}
            envMapIntensity={1.6}
          />
        </mesh>
      )}
      {/* A holographic seal on the back of the label. */}
      <mesh geometry={geo.seal} position={[-(spec.label.w / 2 - 0.75), spec.label.y, -0.027]} rotation-y={Math.PI}>
        <meshPhysicalMaterial
          color="#d9dde2"
          metalness={0.9}
          roughness={0.22}
          iridescence={1}
          iridescenceIOR={1.8}
          iridescenceThicknessMinimum={150}
            iridescenceThicknessMaximum={900}
          envMapIntensity={2}
        />
      </mesh>

      {/* The card: a glossy printed face with holographic foil, and its back. */}
      <group position-y={spec.card.y}>
        {textures.face && (
          <>
            <mesh geometry={geo.card} position-z={cardZ}>
              <meshPhysicalMaterial
                map={textures.face}
                roughness={0.38}
                metalness={0.05}
                clearcoat={0.9}
                clearcoatRoughness={0.1}
                envMapIntensity={0.9}
              />
            </mesh>
            <HoloLayer map={textures.face} geometry={geo.card} z={cardZ + 0.002} strength={0.55} />
          </>
        )}
        <mesh geometry={geo.card} position-z={-cardZ} rotation-y={Math.PI}>
          <meshPhysicalMaterial map={textures.back} roughness={0.45} clearcoat={0.6} clearcoatRoughness={0.15} />
        </mesh>
        {/* The card's edge: a thin white core between the faces. */}
        <mesh position-z={-cardZ + 0.002}>
          <extrudeGeometry
            args={[roundedRect(spec.card.w - 0.004, spec.card.h - 0.004, 0.3), { depth: cardZ * 2 - 0.004, bevelEnabled: false, curveSegments: 12 }]}
          />
          <meshStandardMaterial color="#e9e6df" roughness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

// The studio: softboxes above and to the sides, a strip behind for a rim, all reflected in the
// acrylic. No image files: the environment is lit by these shapes alone.
function Studio() {
  return (
    <Environment resolution={512} frames={1}>
      <color attach="background" args={["#050608"]} />
      <Lightformer form="rect" intensity={3.2} position={[2, 9, 6]} rotation-x={-Math.PI / 2.6} scale={[14, 5, 1]} />
      <Lightformer form="rect" intensity={2.2} position={[-9, 1, 4]} rotation-y={Math.PI / 2.2} scale={[2.5, 16, 1]} />
      <Lightformer form="rect" intensity={2.6} position={[9, 0, 3]} rotation-y={-Math.PI / 2.2} scale={[2, 16, 1]} />
      <Lightformer form="rect" intensity={0.7} position={[0, -2, 12]} scale={[6, 4, 1]} />
      <Lightformer form="rect" intensity={1.4} position={[0, 4, -10]} rotation-y={Math.PI} scale={[16, 3, 1]} />
      <Lightformer form="ring" intensity={1.2} position={[-4, 6, 8]} scale={2.5} />
      {/* A large soft panel just off the camera's axis: the gentle sheen across the case's face. */}
      <Lightformer form="rect" intensity={0.9} position={[-7, 7, 30]} scale={[9, 12, 1]} target={[0, 0, 0]} />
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
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <ambientLight intensity={0.15} />
      <directionalLight position={[4, 9, 10]} intensity={1.1} />
      <directionalLight position={[-8, 2, 5]} intensity={0.4} color="#dfe8ff" />
      <Suspense fallback={null}>
        <Studio />
        <Slab item={item} kind={kind} photo={photo} motion={motion} lite={coarse} />
      </Suspense>
    </Canvas>
  )
}
