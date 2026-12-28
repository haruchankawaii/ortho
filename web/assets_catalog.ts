import type { Fixture, PlanDoc, PtMm, RoomFace } from "./wasm_bridge"
import type { AssetInstance3D } from "./viewer3d"

export interface AssetCatalogItem {
  id: string
  fixtureKind: string
  name: string
  category: string
  width_mm: number
  depth_mm: number
  height_mm: number
  mount: "floor" | "wall" | "ceiling"
  mount_z_mm: number
  wall_snap: boolean
  stretchable: boolean
  model_url: string
  accent: string
  isCustom?: boolean
}

export const DEFAULT_ASSET_CATALOG: AssetCatalogItem[] = [
  { id: "bed_king", fixtureKind: "BedKing", name: "Kasur King 180x200", category: "Kamar Tidur", width_mm: 1800, depth_mm: 2000, height_mm: 1030, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_king.glb", accent: "#445349" },
  { id: "bed_queen", fixtureKind: "BedQueen", name: "Kasur Queen 160x200", category: "Kamar Tidur", width_mm: 1600, depth_mm: 2000, height_mm: 1000, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_queen.glb", accent: "#4A5664" },
  { id: "bed_single", fixtureKind: "BedSingle", name: "Kasur Single 100x200", category: "Kamar Tidur", width_mm: 1000, depth_mm: 2000, height_mm: 940, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_single.glb", accent: "#5A6D63" },
  { id: "wardrobe", fixtureKind: "Wardrobe", name: "Lemari Pakaian 3 Pintu", category: "Kamar Tidur", width_mm: 1600, depth_mm: 600, height_mm: 2200, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/wardrobe.glb", accent: "#8D6A43" },
  { id: "work_desk", fixtureKind: "WorkDesk", name: "Meja Kerja & Kursi", category: "Kamar Tidur", width_mm: 1300, depth_mm: 650, height_mm: 1200, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/work_desk.glb", accent: "#6B5439" },
  { id: "sofa_3seat", fixtureKind: "Sofa3Seat", name: "Sofa 3-Seater Tropis", category: "Ruang Tamu", width_mm: 2100, depth_mm: 850, height_mm: 820, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/sofa_3seat.glb", accent: "#B36A4C" },
  { id: "tv_console", fixtureKind: "TvConsole", name: "Credenza & TV 55\"", category: "Ruang Tamu", width_mm: 1800, depth_mm: 450, height_mm: 1350, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/tv_console.glb", accent: "#3B281B" },
  { id: "dining_table_4", fixtureKind: "DiningTable4", name: "Meja Makan + 4 Kursi", category: "Ruang Tamu", width_mm: 1200, depth_mm: 800, height_mm: 930, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/dining_table_4.glb", accent: "#9A7448" },
  { id: "indoor_plant", fixtureKind: "IndoorPlant", name: "Tanaman Pot Indoor", category: "Ruang Tamu", width_mm: 500, depth_mm: 500, height_mm: 1370, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/indoor_plant.glb", accent: "#2E6A30" },
  { id: "kitchen_stove", fixtureKind: "KitchenStove", name: "Kitchen Set Kompor", category: "Dapur", width_mm: 750, depth_mm: 550, height_mm: 2260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/kitchen_stove.glb", accent: "#493322" },
  { id: "kitchen_sink", fixtureKind: "KitchenSink", name: "Kitchen Set Sink", category: "Dapur", width_mm: 800, depth_mm: 550, height_mm: 2260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/kitchen_sink.glb", accent: "#5A4230" },
  { id: "fridge_double", fixtureKind: "FridgeDouble", name: "Kulkas 2 Pintu", category: "Dapur", width_mm: 780, depth_mm: 700, height_mm: 1800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/fridge_double.glb", accent: "#6E767E" },
  { id: "toilet_seated", fixtureKind: "ToiletSeated", name: "Kloset Duduk Modern", category: "Kamar Mandi", width_mm: 450, depth_mm: 700, height_mm: 800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/toilet_seated.glb", accent: "#5E7B8C" },
  { id: "washbasin", fixtureKind: "Washbasin", name: "Wastafel & Cermin", category: "Kamar Mandi", width_mm: 550, depth_mm: 450, height_mm: 1800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/washbasin.glb", accent: "#745434" },
  { id: "shower_tray", fixtureKind: "ShowerTray", name: "Shower Kaca Rainfall", category: "Kamar Mandi", width_mm: 900, depth_mm: 900, height_mm: 2100, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/shower_tray.glb", accent: "#436B78" },
  { id: "ac_split", fixtureKind: "AcSplit", name: "AC Split (+2.35m)", category: "Elektronik", width_mm: 900, depth_mm: 220, height_mm: 290, mount: "wall", mount_z_mm: 2350, wall_snap: true, stretchable: false, model_url: "/assets/models/ac_split.glb", accent: "#3A4958" },
  { id: "pendant_lamp", fixtureKind: "PendantLamp", name: "Lampu Gantung Plafon", category: "Elektronik", width_mm: 420, depth_mm: 420, height_mm: 620, mount: "ceiling", mount_z_mm: 2380, wall_snap: false, stretchable: false, model_url: "/assets/models/pendant_lamp.glb", accent: "#C99846" },
  { id: "carport_car", fixtureKind: "CarportCar", name: "Mobil SUV (1:1)", category: "Eksterior", width_mm: 1800, depth_mm: 4200, height_mm: 1480, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/carport_car.glb", accent: "#5A6572" },
]

export async function fetchAssetCatalog(): Promise<AssetCatalogItem[]> {
  try {
    const resp = await fetch("/assets/catalog.json")
    if (resp.ok) {
      const data = await resp.json()
      if (Array.isArray(data) && data.length > 0) return data as AssetCatalogItem[]
    }
  } catch {
    // Fallback to built-in manifest when offline
  }
  return [...DEFAULT_ASSET_CATALOG]
}

/** Read real-world 1:1 dimensions (in mm) directly from a custom uploaded `.GLB` file header. */
export function inspectGlbDimensionsMm(glb: Uint8Array): { width_mm: number; depth_mm: number; height_mm: number } {
  try {
    if (glb.length < 28) return { width_mm: 1000, depth_mm: 1000, height_mm: 1000 }
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
    const jsonLen = dv.getUint32(12, true)
    const gltf = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)))
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const m of gltf.meshes ?? []) {
      for (const p of m.primitives ?? []) {
        const acc = gltf.accessors?.[p.attributes?.POSITION]
        if (acc?.min && acc?.max) {
          minX = Math.min(minX, acc.min[0]); maxX = Math.max(maxX, acc.max[0])
          minY = Math.min(minY, acc.min[1]); maxY = Math.max(maxY, acc.max[1])
          minZ = Math.min(minZ, acc.min[2]); maxZ = Math.max(maxZ, acc.max[2])
        }
      }
    }
    if (Number.isFinite(minX)) {
      return {
        width_mm: Math.max(200, Math.round((maxX - minX) * 1000)),
        depth_mm: Math.max(200, Math.round((maxZ - minZ) * 1000)),
        height_mm: Math.max(150, Math.round((maxY - minY) * 1000)),
      }
    }
  } catch {
    // Ignore malformed custom header
  }
  return { width_mm: 1000, depth_mm: 1000, height_mm: 1000 }
}

/** Crisp Swiss architectural isometric-style SVG glyph for each catalog asset card. */
export function assetSvgPreview(item: AssetCatalogItem): string {
  const c = item.accent || "#4A4A46"
  const k = item.fixtureKind
  if (k === "BedKing" || k === "BedQueen" || k === "BedSingle") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="6" width="44" height="30" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/>
      <rect x="10" y="6" width="44" height="5" fill="${c}" fill-opacity="0.45"/>
      <rect x="14" y="13" width="${k === "BedSingle" ? 36 : 16}" height="8" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>
      ${k === "BedSingle" ? "" : `<rect x="34" y="13" width="16" height="8" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>`}
      <line x1="10" y1="24" x2="54" y2="24" stroke="${c}" stroke-width="1.6"/>
    </svg>`
  }
  if (k === "Sofa3Seat") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="10" width="48" height="22" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <rect x="8" y="10" width="7" height="22" fill="${c}" fill-opacity="0.35"/>
      <rect x="49" y="10" width="7" height="22" fill="${c}" fill-opacity="0.35"/>
      <rect x="15" y="10" width="34" height="7" fill="${c}" fill-opacity="0.45"/>
      <line x1="26" y1="17" x2="26" y2="32" stroke="currentColor" stroke-width="1.1"/>
      <line x1="38" y1="17" x2="38" y2="32" stroke="currentColor" stroke-width="1.1"/>
    </svg>`
  }
  if (k === "DiningTable4") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="16" y="13" width="32" height="16" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <rect x="20" y="6" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="35" y="6" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="20" y="31" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="35" y="31" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
    </svg>`
  }
  if (k === "Wardrobe" || k === "TvConsole") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="12" width="44" height="18" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <line x1="25" y1="12" x2="25" y2="30" stroke="currentColor" stroke-width="1.1"/>
      <line x1="39" y1="12" x2="39" y2="30" stroke="currentColor" stroke-width="1.1"/>
      ${k === "TvConsole" ? `<rect x="18" y="8" width="28" height="3" fill="currentColor"/>` : `<line x1="10" y1="12" x2="25" y2="30" stroke="currentColor" stroke-width="0.9"/>`}
    </svg>`
  }
  if (k === "WorkDesk") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="12" y="10" width="40" height="16" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <rect x="22" y="12" width="16" height="4" fill="currentColor"/>
      <circle cx="30" cy="31" r="5" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.25"/>
    </svg>`
  }
  if (k === "KitchenStove" || k === "KitchenSink" || k === "FridgeDouble") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="16" y="8" width="32" height="26" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      ${k === "KitchenStove"
        ? `<circle cx="26" cy="21" r="5" stroke="currentColor" stroke-width="1.3"/><circle cx="39" cy="21" r="4" stroke="currentColor" stroke-width="1.3"/>`
        : k === "KitchenSink"
        ? `<rect x="22" y="13" width="20" height="15" stroke="currentColor" stroke-width="1.2"/><circle cx="32" cy="11" r="2" fill="currentColor"/>`
        : `<line x1="16" y1="28" x2="48" y2="28" stroke="currentColor" stroke-width="1.4"/><line x1="32" y1="28" x2="32" y2="34" stroke="currentColor" stroke-width="1.4"/>`}
    </svg>`
  }
  if (k === "ToiletSeated" || k === "Washbasin" || k === "ShowerTray") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      ${k === "ToiletSeated"
        ? `<rect x="23" y="6" width="18" height="9" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.2"/><ellipse cx="32" cy="25" rx="8" ry="11" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.12"/>`
        : k === "Washbasin"
        ? `<rect x="18" y="10" width="28" height="22" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.16"/><ellipse cx="32" cy="22" rx="9" ry="7" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>`
        : `<rect x="18" y="7" width="28" height="28" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/><line x1="18" y1="7" x2="46" y2="35" stroke="currentColor" stroke-width="0.9"/><line x1="46" y1="7" x2="18" y2="35" stroke="currentColor" stroke-width="0.9"/>`}
    </svg>`
  }
  if (k === "AcSplit") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="12" width="44" height="12" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <line x1="14" y1="21" x2="50" y2="21" stroke="currentColor" stroke-width="1.5"/>
      <path d="M20 27v6M32 27v7M44 27v6" stroke="${c}" stroke-width="1.4" stroke-dasharray="2 2"/>
    </svg>`
  }
  if (k === "PendantLamp") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <line x1="32" y1="4" x2="32" y2="16" stroke="currentColor" stroke-width="1.5"/>
      <path d="M20 28L32 15L44 28Z" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.28"/>
      <circle cx="32" cy="29" r="3.5" fill="${c}"/>
    </svg>`
  }
  if (k === "IndoorPlant") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <circle cx="32" cy="21" r="11" stroke="${c}" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <circle cx="32" cy="21" r="5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M32 8v26M19 21h26M23 12l18 18M41 12L23 30" stroke="${c}" stroke-width="1.2"/>
    </svg>`
  }
  return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
    <rect x="10" y="11" width="44" height="20" rx="4" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.2"/>
    <rect x="20" y="14" width="22" height="14" stroke="currentColor" stroke-width="1.2"/>
  </svg>`
}

/**
 * Smart 1:1 Architectural Wall-Alignment & Floor Snapping:
 * When dropping a wall-snapped asset near a structural wall (<= 850mm), automatically
 * rotates its back (+Y local) flush against the wall and offsets cleanly inside the room.
 */
export function snapAssetToArchitecture(
  doc: PlanDoc,
  rawPt: PtMm,
  item: AssetCatalogItem,
  fallbackRotDeg: number,
): { pos: PtMm; rot_deg: number; snappedWall: boolean } {
  const q = (v: number) => Math.round(v / 50) * 50
  if (!item.wall_snap) {
    return { pos: { x: q(rawPt.x), y: q(rawPt.y) }, rot_deg: fallbackRotDeg, snappedWall: false }
  }

  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  let bestDist = 850
  let bestPos: PtMm | null = null
  let bestRot = fallbackRotDeg

  for (const w of doc.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const dx = b.x - a.x, dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 300) continue
    const ux = dx / len, uy = dy / len
    const t = Math.max(0.08, Math.min(0.92, ((rawPt.x - a.x) * dx + (rawPt.y - a.y) * dy) / (len * len)))
    const px = a.x + dx * t
    const py = a.y + dy * t
    const dist = Math.hypot(rawPt.x - px, rawPt.y - py)
    if (dist < bestDist) {
      bestDist = dist
      // Normal pointing from wall toward the drop side (room interior)
      let nx = -uy, ny = ux
      const side = (rawPt.x - px) * nx + (rawPt.y - py) * ny
      if (side < 0) { nx = -nx; ny = -ny }
      // Place center cleanly away from wall face so asset back (+Y local) sits flush against wall!
      const clearance = w.thickness_mm * 0.5 + item.depth_mm * 0.5 + (item.mount === "wall" ? 8 : 25)
      bestPos = { x: q(px + nx * clearance), y: q(py + ny * clearance) }
      // Local +Y (back) should point into the wall (-nx, -ny), so local -Y (front) points into room (+nx, +ny):
      // Under CCW rotation by rot: local (0, 1) -> (-sin, cos) == (-nx, -ny) => sin = nx, cos = -ny
      const rad = Math.atan2(nx, -ny)
      const deg = Math.round(((rad * 180) / Math.PI) / 15) * 15
      bestRot = ((deg % 360) + 360) % 360
    }
  }

  if (bestPos) {
    return { pos: bestPos, rot_deg: bestRot, snappedWall: true }
  }
  return { pos: { x: q(rawPt.x), y: q(rawPt.y) }, rot_deg: fallbackRotDeg, snappedWall: false }
}

function pointInPoly(pt: PtMm, poly: PtMm[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y
    const xj = poly[j].x, yj = poly[j].y
    const intersect = (yi > pt.y) !== (yj > pt.y) && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/** Build all real-scale 1:1 Multi-GLB AssetInstance3D transforms across all stories of a PlanDoc. */
export function buildAssetInstances3D(
  doc: PlanDoc,
  activeRooms: RoomFace[],
  catalog: AssetCatalogItem[],
): AssetInstance3D[] {
  const byId = new Map(catalog.map(c => [c.id, c]))
  const byKind = new Map(catalog.map(c => [c.fixtureKind, c]))
  const out: AssetInstance3D[] = []

  const processFloor = (fixtures: Fixture[], floorElevMm: number, floorHeightMm: number, rooms: RoomFace[]) => {
    for (const f of fixtures) {
      const item = (f.asset_id && byId.get(f.asset_id)) || byKind.get(f.kind)
      if (!item) continue
      // Respect room split-level elevation_mm (#044)
      let roomSplitMm = 0
      for (const rm of rooms) {
        if ((rm.elevation_mm || 0) !== 0 && rm.polygon.length >= 3 && pointInPoly(f.pos, rm.polygon)) {
          roomSplitMm = rm.elevation_mm || 0
          break
        }
      }
      let zMm = floorElevMm + roomSplitMm + item.mount_z_mm
      if (item.mount === "ceiling") {
        zMm = floorElevMm + Math.max(2400, floorHeightMm) - 155 - item.height_mm
      }
      const sx = item.stretchable && item.width_mm > 0 ? Math.max(0.5, Math.min(2.4, f.width_mm / item.width_mm)) : 1.0
      const sz = item.stretchable && item.depth_mm > 0 ? Math.max(0.5, Math.min(2.4, f.depth_mm / item.depth_mm)) : 1.0
      out.push({
        fixtureId: f.id,
        assetId: item.id,
        url: item.model_url,
        x_m: f.pos.x * 0.001,
        y_m: zMm * 0.001,
        z_m: -f.pos.y * 0.001,
        rot_rad: (f.rot_deg * Math.PI) / 180,
        sx,
        sy: 1.0,
        sz,
      })
    }
  }

  if (doc.floors && doc.floors.length > 1) {
    doc.floors.forEach((fl, idx) => {
      const fList = idx === doc.active_floor ? doc.fixtures : fl.fixtures
      const rms = idx === doc.active_floor ? activeRooms : []
      processFloor(fList, fl.elevation_mm, fl.floor_height_mm || 3200, rms)
    })
  } else {
    processFloor(doc.fixtures, doc.floor_elevation_mm || 0, 3200, activeRooms)
  }

  return out
}
