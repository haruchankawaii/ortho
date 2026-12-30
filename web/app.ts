import { OrthoEngine, PlanDoc, EvalSnapshot, PtMm, SnapResult, GeneratedVariantOut, CustomSolid, CustomSolidKind, Millwork, MillworkKind, MillworkFinish } from "./wasm_bridge"
import { OrthoViewer3D, FootprintOverlay3D, FlyTourWaypoint, InteractiveDoor3D, StairRamp3D, WalkWallCollider3D } from "./viewer3d"
import { CopilotPlanResult, formatCopilotDelta, simulateCopilotAutoFix, simulateCopilotPrompt } from "./copilot"
import { ico, hydrateIcons, categoryIcon } from "./icons"
import { packOrthoZip, unpackOrthoZip } from "./zip_bundle"
import { Lang, getLang, bi, applyLanguageToDom, translateRabCategory, translateFloorSku, translateCeilingStyle, translateDiagMsg } from "./i18n"
import {
  AssetCatalogItem,
  AutoFurnishStyle,
  CollisionCheckResult,
  DEFAULT_ASSET_CATALOG,
  FootprintBox,
  assetSvgPreview,
  autoFurnishRoom,
  autoFurnishWholeHouse,
  buildAssetInstances3D,
  checkInteriorPlacement,
  computeInteriorBoq,
  effectiveFootprintMm,
  fetchAssetCatalog,
  findFixtureOverlapInDoc,
  inspectGlbDimensionsMm,
  obbCornersMm,
  resolveCatalogForFixture,
  snapAlignWithFurniture,
  snapAssetToArchitecture,
} from "./assets_catalog"

type Tool =
  | "select"
  | "wall"
  | "rect"
  | "door"
  | "window"
  | "vent"
  | "fixture"
  | "column"
  | "mep"
  | "dim"
  | "note"
  | "offset"
  | "fillet"
  | "mirror"
  | "measure"
  | "trace"
  | "delete"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const FIXTURE_DEFAULTS: Record<string, [number, number]> = {
  BedSingle: [1000, 2000],
  BedQueen: [1600, 2000],
  BedKing: [1800, 2000],
  Sofa3Seat: [2100, 850],
  DiningTable4: [1200, 800],
  KitchenStove: [750, 550],
  KitchenSink: [800, 550],
  ToiletSeated: [450, 700],
  ShowerTray: [900, 900],
  Washbasin: [550, 450],
  CarportCar: [1800, 4200],
  StairsStraight: [1000, 2800],
  StairsL: [1800, 2400],
  StairsU: [2000, 2600],
  CanopyCarport: [3000, 4800],
  BalconyRailing: [2400, 120],
  RosterWall: [1600, 200],
  SwimmingPool: [5000, 2400],
  SlidingGate: [3000, 160],
  Wardrobe: [1600, 600],
  TvConsole: [1800, 450],
  WorkDesk: [1300, 650],
  FridgeDouble: [780, 700],
  AcSplit: [900, 220],
  PendantLamp: [420, 420],
  IndoorPlant: [500, 500],
}

let engine: OrthoEngine
let doc: PlanDoc
let snap: EvalSnapshot
const undoStack: PlanDoc[] = []
const redoStack: PlanDoc[] = []

// Camera: screenX = camX + worldX * zoom, screenY = camY - worldY * zoom (+Y up)
let camX = 160
let camY = 640
let zoom = 0.055

// Drafting state & layers
let tool: Tool = "select"
let lastUsedDrawTool: Tool = "wall"
let themeMode: "light" | "dark" = "light"
let viewMode: "2d" | "elev" | "iso" | "3d" | "split" = "2d"
let splitRatioPct = 52
let quality3DMode: "high" | "balanced" | "fast" = "balanced"
try {
  const savedSp = Number(localStorage.getItem("ortho_split_pct_v1"))
  if (savedSp >= 28 && savedSp <= 72) splitRatioPct = savedSp
  const savedQ = localStorage.getItem("ortho_3d_quality_v1")
  if (savedQ === "high" || savedQ === "balanced" || savedQ === "fast") quality3DMode = savedQ
} catch {}
const is2DVisible = () => viewMode === "2d" || viewMode === "split"
const is3DVisible = () => viewMode === "3d" || viewMode === "split"
let viewer3d: OrthoViewer3D | null = null
let glbDirtyRev = -1
let glbShellFingerprint = ""
let active3DCamPreset = "exterior"
let gablePresetKey = "white"
let gableCustomHex = "#EFECE6"
const GABLE_PRESETS: Record<string, { label: string; style: "paint" | "concrete" | "brick" | "wood" | "stone"; color: [number, number, number]; hex: string }> = {
  white:    { label: "Putih",    style: "paint",    color: [0.94, 0.92, 0.89], hex: "#EFECE6" },
  cream:    { label: "Cream",    style: "paint",    color: [0.91, 0.85, 0.76], hex: "#E8D9C2" },
  concrete: { label: "Beton",    style: "concrete", color: [0.56, 0.58, 0.60], hex: "#8F9499" },
  charcoal: { label: "Abu Tua",  style: "paint",    color: [0.24, 0.25, 0.27], hex: "#3D4045" },
  brick:    { label: "Bata",     style: "brick",    color: [0.60, 0.31, 0.22], hex: "#994F38" },
  wood:     { label: "Kayu",     style: "wood",     color: [0.50, 0.31, 0.18], hex: "#804F2E" },
  stone:    { label: "Andesit",  style: "stone",    color: [0.34, 0.36, 0.39], hex: "#575C63" },
}
function hexToRgb01(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  if (h.length !== 6) return [0.94, 0.92, 0.89]
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}
const FRAME_PAL_3D: Record<string, [number, number, number] | null> = {
  charcoal: null,
  white: [0.92, 0.92, 0.90],
  teak: [0.46, 0.28, 0.16],
  bronze: [0.28, 0.22, 0.18],
}
function rgbU32ToHex(rgb?: number): string {
  if (!rgb || rgb <= 0) return "#EFECE6"
  return `#${(rgb & 0xFFFFFF).toString(16).padStart(6, "0").toUpperCase()}`
}
function hexToRgbU32(hex: string): number {
  const h = hex.replace("#", "")
  if (h.length !== 6) return 0
  return (0x01000000 | (parseInt(h, 16) & 0xFFFFFF)) >>> 0
}
function applyDocArchStylesToViewer() {
  if (!viewer3d || !doc) return
  gablePresetKey = doc.gable_style || "white"
  gableCustomHex = doc.gable_color_hex || GABLE_PRESETS[gablePresetKey]?.hex || "#EFECE6"
  if (gablePresetKey === "custom") {
    viewer3d.gableStyle = "paint"
    viewer3d.gableColor = hexToRgb01(gableCustomHex)
  } else {
    const p = GABLE_PRESETS[gablePresetKey] || GABLE_PRESETS.white
    viewer3d.gableStyle = p.style
    viewer3d.gableColor = p.color
  }
  const fKey = doc.frame_color || "charcoal"
  viewer3d.frameColor = FRAME_PAL_3D[fKey] ?? null
  const cSty = doc.ceiling_style || "drop_cove"
  viewer3d.ceilingStyle = (cSty === "wood" || cSty === "flat") ? cSty : "drop_cove"
}
function applyGableStyleToViewer() {
  if (!viewer3d) return
  if (gablePresetKey === "custom") {
    viewer3d.gableStyle = "paint"
    viewer3d.gableColor = hexToRgb01(gableCustomHex)
  } else {
    const p = GABLE_PRESETS[gablePresetKey] || GABLE_PRESETS.white
    viewer3d.gableStyle = p.style
    viewer3d.gableColor = p.color
  }
  viewer3d.render()
}
let splitCompare3DSnapA: string | null = null
let splitCompare3DActive = false
let presentMode3D = false
let blueprintViewMode = false
let brush3DMode = false
let brush3DEyedropper = false
let brush3DTarget: "wall" | "floor" = "wall"
let brush3DWallFinish = "AndesiteStone"
let brush3DWallHex = ""
let brush3DFloorSku = "floor_parket_oak"
let lastGalleryShots: { title: string; slug: string; dataUrl: string }[] = []
let bpModalSheet = "plan"
let bpModalStyle: "cyanotype" | "mono" = "cyanotype"
let bpModalFloorScope = "all"

const BP_SHEET_LABELS: Record<string, string> = {
  plan: "BP-01 Denah Arsitektur 2D",
  iso3d: "BP-02 Isometrik Garis 3D",
  elevations: "BP-03 Tampak & Potongan",
  structure: "BP-04 Fondasi & Atap",
  mep: "BP-05 Instalasi MEP",
  renovation: "BP-06 Denah Renovasi",
  details: "BP-07 Detail Struktur 1:20",
}

function getSelectedBpSheets(): string[] {
  const out: string[] = []
  document.querySelectorAll<HTMLInputElement>("#bp-sheet-list .bp-sheet-chk").forEach(chk => {
    if (chk.checked) out.push(chk.value)
  })
  return out
}

function getBpPreviewDoc(): PlanDoc {
  if (bpModalFloorScope.startsWith("floor:")) {
    const idx = Number(bpModalFloorScope.slice(6))
    if (!Number.isNaN(idx) && doc.floors && idx >= 0 && idx < doc.floors.length && idx !== doc.active_floor) {
      const sw = engine.apply(doc, { SwitchFloor: { floor_index: idx } })
      if (sw.ok) return normalizeDoc(sw.doc)
    }
  }
  return doc
}

function syncBpFloorsSelect() {
  const sel = document.getElementById("bp-floors-select") as HTMLSelectElement | null
  if (!sel) return
  const floors = doc.floors && doc.floors.length > 0 ? doc.floors : []
  const multi = floors.length > 1
  const prev = bpModalFloorScope
  sel.innerHTML = ""
  if (multi) {
    const optAll = document.createElement("option")
    optAll.value = "all"
    optAll.textContent = `Semua Lantai (${floors.length} Lantai -> BP-01A..)`
    sel.appendChild(optAll)
  }
  const optAct = document.createElement("option")
  optAct.value = "active"
  optAct.textContent = `Lantai Aktif (${doc.floor_name || "Lantai 1"})`
  sel.appendChild(optAct)
  if (multi) {
    floors.forEach((fl, i) => {
      const opt = document.createElement("option")
      opt.value = `floor:${i}`
      opt.textContent = `Pratinjau & Cetak: ${fl.name}`
      sel.appendChild(opt)
    })
  }
  const validVals = Array.from(sel.options).map(o => o.value)
  if (validVals.includes(prev)) sel.value = prev
  else {
    bpModalFloorScope = multi ? "all" : "active"
    sel.value = bpModalFloorScope
  }
}

function effectiveBpStyle(): "cyanotype" | "mono" | "cyanotype_en" | "mono_en" {
  return getLang() === "en" ? `${bpModalStyle}_en` : bpModalStyle
}

function renderBlueprintModalPreview() {
  const frame = document.getElementById("bp-preview-frame")
  if (!frame) return
  const previewDoc = getBpPreviewDoc()
  const svgStr = engine.exportBlueprintSvg(previewDoc, bpModalSheet, effectiveBpStyle())
  frame.style.background = bpModalStyle === "cyanotype" ? "#0A3678" : "#FFFFFF"
  frame.innerHTML = svgStr

  $("btn-bp-style-cyan").classList.toggle("active", bpModalStyle === "cyanotype")
  $("btn-bp-style-mono").classList.toggle("active", bpModalStyle === "mono")
  document.querySelectorAll<HTMLElement>("#bp-sheet-list .bp-sheet-row").forEach(row => {
    row.classList.toggle("active", row.dataset.bpRow === bpModalSheet)
  })
  const sel = getSelectedBpSheets()
  const extraFloors = bpModalFloorScope === "all" && sel.includes("plan") && doc.floors.length > 1 ? doc.floors.length - 1 : 0
  const totalPages = sel.length + extraFloors
  const meta = document.getElementById("bp-selected-meta")
  if (meta) {
    meta.textContent = extraFloors > 0
      ? `${sel.length}/7 jenis (${totalPages} halaman multi-lantai) · 0 perabotan lepas`
      : `${sel.length}/7 lembar dipilih · 0 perabotan lepas`
  }
  const hintEl = document.getElementById("bp-foot-hint")
  if (hintEl) {
    const styTxt = bpModalStyle === "cyanotype" ? "Biru Cyanotype" : "Hitam-Putih Teknis"
    const flTxt = previewDoc.floor_name ? ` · ${previewDoc.floor_name}` : ""
    hintEl.textContent = `Lembar aktif: ${BP_SHEET_LABELS[bpModalSheet] || bpModalSheet}${flTxt} · ${styTxt}`
  }
}

function openBlueprintModal(initialSheet?: string) {
  closeAllPopovers()
  if (initialSheet) bpModalSheet = initialSheet
  else if (viewMode === "3d" || viewMode === "iso") bpModalSheet = "iso3d"
  else if (viewMode === "elev") bpModalSheet = "elevations"
  else bpModalSheet = "plan"
  syncBpFloorsSelect()
  $("blueprint-modal").classList.remove("hidden")
  renderBlueprintModalPreview()
}

function closeBlueprintModal() {
  $("blueprint-modal").classList.add("hidden")
}

async function exportBlueprintCurrentPng() {
  const previewDoc = getBpPreviewDoc()
  const svgStr = engine.exportBlueprintSvg(previewDoc, bpModalSheet, effectiveBpStyle())
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error("Gagal memuat vektor SVG Blueprint"))
      img.src = url
    })
    const cw = 2376
    const ch = 1680
    const off = document.createElement("canvas")
    off.width = cw
    off.height = ch
    const octx = off.getContext("2d")
    if (!octx) return
    octx.fillStyle = bpModalStyle === "cyanotype" ? "#0A3678" : "#FFFFFF"
    octx.fillRect(0, 0, cw, ch)
    octx.drawImage(img, 0, 0, cw, ch)
    const pngBlob = await new Promise<Blob | null>(res => off.toBlob(res, "image/png"))
    if (pngBlob) {
      downloadBlob(pngBlob, `ortho-blueprint-${bpModalSheet}-${bpModalStyle}.png`, "image/png")
      setFeedback(`Blueprint PNG HD (${BP_SHEET_LABELS[bpModalSheet] || bpModalSheet}) siap diunduh.`)
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

let savedBpLayers: {
  sgrid: boolean
  fond: boolean
  roof: boolean
  cols: boolean
  dims: boolean
  notes: boolean
  hatch: boolean
} | null = null

function syncXrayForViewer3D() {
  if (!viewer3d) return
  const nextFp = computeXrayFingerprint(doc)
  if (glbXrayFingerprint !== nextFp) {
    viewer3d.loadXrayGlb(engine.exportGlbXray(doc))
    glbXrayFingerprint = nextFp
  }
}

function setBlueprintViewMode(next: boolean) {
  blueprintViewMode = next
  const btn = document.getElementById("btn-blueprint-view")
  if (btn) {
    btn.classList.toggle("active", next)
    btn.setAttribute("aria-pressed", String(next))
  }
  const prevBar = document.getElementById("btn-bp-preview-bar")
  if (prevBar) prevBar.classList.toggle("hidden", !next)

  if (next) {
    if (!savedBpLayers) {
      savedBpLayers = {
        sgrid: showStructGrid,
        fond: showFoundation,
        roof: showRoofPlan,
        cols: showCols,
        dims: showDims,
        notes: showNotes,
        hatch: showHatch,
      }
    }
    showStructGrid = true
    showFoundation = true
    showRoofPlan = true
    showCols = true
    showDims = true
    showNotes = true
    showHatch = true
    syncStatusChips()
  } else if (savedBpLayers) {
    showStructGrid = savedBpLayers.sgrid
    showFoundation = savedBpLayers.fond
    showRoofPlan = savedBpLayers.roof
    showCols = savedBpLayers.cols
    showDims = savedBpLayers.dims
    showNotes = savedBpLayers.notes
    showHatch = savedBpLayers.hatch
    savedBpLayers = null
    syncStatusChips()
  }

  if (viewer3d) {
    viewer3d.blueprintMode = next
    if (next) {
      viewer3d.xrayMode = false
      viewer3d.clayMode = false
      picked3DTarget = null
      render3DMatBar()
      syncXrayForViewer3D()
    }
    if (is3DVisible()) viewer3d.render()
  }
  renderToolOptions()
  renderCanvas()
  setFeedback(
    next
      ? "Mode Blueprint ISO 128/5456 aktif: tembus struktur & MEP, proyeksi ortografik, grid teknis, 0 perabotan lepas."
      : "Mode Blueprint dimatikan (kembali ke tampilan standar).",
  )
}

function focusRoomCamera3D(rm: { id: number; name: string; polygon: PtMm[]; centroid: PtMm; elevation_mm?: number }) {
  if (!viewer3d || rm.polygon.length < 3) return
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of rm.polygon) {
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y
  }
  const baseZ = ((doc.floor_elevation_mm || 0) + (rm.elevation_mm || 0)) * 0.001
  const ex = (x0 + Math.min(420, (x1 - x0) * 0.22)) * 0.001
  const ez = -(y0 + Math.min(420, (y1 - y0) * 0.22)) * 0.001
  const lx = rm.centroid.x * 0.001
  const lz = -rm.centroid.y * 0.001
  viewer3d.focusRoomInterior(ex, baseZ + 1.55, ez, lx, baseZ + 1.25, lz)
}

function buildFlyTourWaypoints(): FlyTourWaypoint[] {
  if (!viewer3d) return []
  const wps: FlyTourWaypoint[] = [
    viewer3d.getOrbitPresetWaypoint("exterior", "Fasad Hero"),
    viewer3d.getOrbitPresetWaypoint("angle34", "Sudut 3/4 Eksterior"),
    viewer3d.getOrbitPresetWaypoint("birdeye", "Bird-Eye Massa"),
  ]
  const validRooms = (snap?.rooms || []).filter(r => r.floor_sku !== "floor_void" && r.area_mm2 >= 2_000_000 && r.polygon.length >= 3)
  for (const rm of validRooms.slice(0, 6)) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of rm.polygon) {
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x
      if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y
    }
    const baseZ = ((doc.floor_elevation_mm || 0) + (rm.elevation_mm || 0)) * 0.001
    const ex = (x0 + Math.min(420, (x1 - x0) * 0.22)) * 0.001
    const ez = -(y0 + Math.min(420, (y1 - y0) * 0.22)) * 0.001
    wps.push({
      label: `Interior: ${rm.name}`,
      eye: [ex, baseZ + 1.55, ez],
      lookAt: [rm.centroid.x * 0.001, baseZ + 1.25, -rm.centroid.y * 0.001],
    })
  }
  wps.push(viewer3d.getOrbitPresetWaypoint("rear", "Tampak Belakang"))
  return wps
}

function updatePresentHud(stopLabel?: string) {
  const hud = document.getElementById("v3d-present-hud")
  if (!hud) return
  hud.classList.toggle("hidden", !(presentMode3D && viewMode === "3d"))
  if (!presentMode3D) return

  const titleEl = document.getElementById("present-title")
  const metaEl = document.getElementById("present-meta")
  const rabEl = document.getElementById("present-rab")
  const stopEl = document.getElementById("present-stop-lbl")
  const tourBtn = document.getElementById("btn-present-tour")
  const camStrip = document.getElementById("present-cam-strip")

  if (titleEl) titleEl.textContent = doc.title || "Desain Rumah Ortho"
  if (metaEl) {
    const m2 = (snap.rab.total_floor_m2_x100 / 100).toFixed(2)
    const lt = snap.rab.floor_count || 1
    metaEl.textContent = `${m2} m2 (${lt} Lantai)${doc.client_name ? ` | ${doc.client_name}` : ""}`
  }
  if (rabEl) {
    const intBoq = computeInteriorBoq(doc, assetCatalog, interiorPriceOverrides)
    const tot = includeInteriorRab ? snap.rab.total_idr + intBoq.totalIdr : snap.rab.total_idr
    rabEl.textContent = `Rp ${tot.toLocaleString("id-ID")}${includeInteriorRab ? " (+Interior)" : ""}`
  }
  if (stopEl && stopLabel) {
    stopEl.textContent = `Sudut: ${stopLabel}`
  }
  if (tourBtn) {
    const touring = Boolean(viewer3d?.isFlyTourActive())
    tourBtn.textContent = touring ? "Berhenti Tur" : "Tur Otomatis"
  }

  hud.querySelectorAll<HTMLButtonElement>("[data-present-sun]").forEach(btn => {
    const h = Number(btn.dataset.presentSun)
    btn.classList.toggle("active", Math.abs(isoSunHour - h) < 0.8)
    btn.onclick = () => {
      isoSunHour = h
      if (viewer3d) {
        viewer3d.sunHour = h
        viewer3d.invalidateShadows()
        viewer3d.render()
      }
      updatePresentHud()
    }
  })

  if (camStrip) {
    const rooms = (snap?.rooms || []).filter(r => r.floor_sku !== "floor_void" && r.area_mm2 >= 1_500_000)
    const basePresets: [string, string][] = [
      ["exterior", "Fasad"],
      ["angle34", "Sudut 3/4"],
      ["birdeye", "Bird-Eye"],
      ["rear", "Belakang"],
    ]
    camStrip.innerHTML = [
      ...basePresets.map(([k, lbl]) =>
        `<button type="button" class="present-btn mono ${active3DCamPreset === k ? "active" : ""}" data-pcam="${k}">${lbl}</button>`
      ),
      ...rooms.map(rm =>
        `<button type="button" class="present-btn mono ${active3DCamPreset === `room:${rm.id}` ? "active" : ""}" data-pcam="room:${rm.id}">${rm.name}</button>`
      ),
      ...(doc.camera_bookmarks || []).map(bm =>
        `<button type="button" class="present-btn mono ${active3DCamPreset === `bmk:${bm.id}` ? "active" : ""}" data-pcam="bmk:${bm.id}">${bm.name}</button>`
      ),
    ].join("")

    camStrip.querySelectorAll<HTMLButtonElement>("[data-pcam]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        viewer3d.stopFlyTour()
        const key = btn.dataset.pcam!
        active3DCamPreset = key
        if (key.startsWith("room:")) {
          const rid = Number(key.slice(5))
          const rm = snap.rooms.find(r => r.id === rid)
          if (rm) {
            focusRoomCamera3D(rm)
            updatePresentHud(`Interior: ${rm.name}`)
          }
        } else if (key.startsWith("bmk:")) {
          const bid = Number(key.slice(4))
          const bm = (doc.camera_bookmarks || []).find(b => b.id === bid)
          if (bm) {
            applyCameraBookmark3D(bm)
            updatePresentHud(`Bookmark: ${bm.name}`)
          }
        } else {
          viewer3d.setCameraPreset(key as any)
          updatePresentHud(btn.textContent || key)
        }
      }
    })
  }
}

function toggleFlyTour3D() {
  if (!viewer3d) return
  if (viewer3d.isFlyTourActive()) {
    viewer3d.stopFlyTour()
    updatePresentHud("Tur dihentikan (kendali manual aktif)")
    return
  }
  const wps = buildFlyTourWaypoints()
  if (wps.length < 2) return
  viewer3d.startFlyTour(
    wps,
    (label, idx, total) => {
      const stopEl = document.getElementById("present-stop-lbl")
      if (stopEl) stopEl.textContent = `Tur (${idx + 1}/${total}): ${label}`
    },
    () => {
      const tourBtn = document.getElementById("btn-present-tour")
      if (tourBtn) tourBtn.textContent = "Tur Otomatis"
    },
  )
  updatePresentHud(`Tur (1/${wps.length}): ${wps[0].label}`)
}

function setPresentMode3D(active: boolean) {
  if (active && viewMode !== "3d") {
    setViewMode("3d")
  }
  presentMode3D = active
  document.body.classList.toggle("present-mode", active)
  if (!active) {
    viewer3d?.stopFlyTour()
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    }
  } else {
    closeAllPopovers()
    picked3DTarget = null
    render3DMatBar()
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {})
    }
  }
  updatePresentHud(active ? "Fasad Hero" : undefined)
  requestAnimationFrame(() => viewer3d?.render())
  setTimeout(() => viewer3d?.render(), 80)
}
let draggingCatalogAssetId: string | null = null
let drag2DAssetPreview: { item: AssetCatalogItem; pos: PtMm; rot_deg: number; check: CollisionCheckResult; guideX?: number | null; guideY?: number | null } | null = null
let dragFixturePreviewPos: PtMm | null = null
let dragFixtureRotDeg = 0
let dragFixtureGuides: { x: number | null; y: number | null } = { x: null, y: null }
let dragFixtureCheck: CollisionCheckResult | null = null
let drag3DState: {
  fixtureId: number
  floorIdx: number
  floorElevMm: number
  item?: AssetCatalogItem
  width_mm: number
  depth_mm: number
  height_mm: number
  mount_z_mm: number
  mount: "floor" | "wall" | "ceiling"
  rot_deg: number
  label: string
  origPos: PtMm
  curPos: PtMm
  check: CollisionCheckResult
} | null = null
let elevSubMode: "both" | "4sides" | "sections" | "front" | "back" | "left" | "right" | "section" | "section_bb" | "interior" = "both"
let elevInteriorRoomId: number | null = null
let finSimState = (() => {
  try {
    const raw = localStorage.getItem("ortho_fin_sim_v1")
    if (raw) {
      const p = JSON.parse(raw)
      return {
        targetJuta: Number(p.targetJuta) > 0 ? Number(p.targetJuta) : 300,
        dpPct: Number(p.dpPct) >= 5 ? Number(p.dpPct) : 20,
        tenorYr: Number(p.tenorYr) >= 1 ? Number(p.tenorYr) : 15,
        ratePct: Number(p.ratePct) > 0 ? Number(p.ratePct) : 8.5,
        feePct: Number.isFinite(Number(p.feePct)) ? Number(p.feePct) : 10,
        contPct: Number.isFinite(Number(p.contPct)) ? Number(p.contPct) : 5,
        ppnPct: Number.isFinite(Number(p.ppnPct)) ? Number(p.ppnPct) : 11,
      }
    }
  } catch {}
  return { targetJuta: 300, dpPct: 20, tenorYr: 15, ratePct: 8.5, feePct: 10, contPct: 5, ppnPct: 11 }
})()

function saveFinSimState() {
  try { localStorage.setItem("ortho_fin_sim_v1", JSON.stringify(finSimState)) } catch {}
}

function computeProposalTerms(baseSubIdr: number) {
  const feePct = Math.max(0, Math.min(30, Math.round(finSimState.feePct)))
  const contPct = Math.max(0, Math.min(20, Math.round(finSimState.contPct)))
  const ppnPct = Math.max(0, Math.min(15, Math.round(finSimState.ppnPct)))
  const feeIdr = Math.round((baseSubIdr * feePct) / 100)
  const contIdr = Math.round((baseSubIdr * contPct) / 100)
  const taxable = baseSubIdr + feeIdr + contIdr
  const ppnIdr = Math.round((taxable * ppnPct) / 100)
  const grandTotalIdr = taxable + ppnIdr
  const t1 = Math.round((grandTotalIdr * 30) / 100)
  const t2 = Math.round((grandTotalIdr * 30) / 100)
  const t3 = Math.round((grandTotalIdr * 25) / 100)
  const t4 = Math.round((grandTotalIdr * 10) / 100)
  const t5 = grandTotalIdr - t1 - t2 - t3 - t4
  const stages = [
    { no: 1, pct: 30, amountIdr: t1, title: bi("Termin 1 (DP / Mobilisasi)", "Stage 1 (Down Payment / Mobilization)"), desc: bi("Penandatanganan SPK & persiapan lahan", "Contract signing & site preparation") },
    { no: 2, pct: 30, amountIdr: t2, title: bi("Termin 2 (Pondasi & Struktur)", "Stage 2 (Foundation & Structure)"), desc: bi("Selesai sloof, kolom, ring balok & dak", "Completion of tie beams, columns & slabs") },
    { no: 3, pct: 25, amountIdr: t3, title: bi("Termin 3 (Atap, Dinding & MEP)", "Stage 3 (Roof, Walls & MEP)"), desc: bi("Selesai dinding, rangka atap & instalasi MEP", "Completion of masonry, roof truss & MEP") },
    { no: 4, pct: 10, amountIdr: t4, title: bi("Termin 4 (Finishing & BAST 1)", "Stage 4 (Finishing & Handover)"), desc: bi("Serah terima kunci & checklist akhir", "Key handover & final snag inspection") },
    { no: 5, pct: 5, amountIdr: t5, title: bi("Termin 5 (Retensi 90 Hari)", "Stage 5 (90-Day Retention)"), desc: bi("Masa pemeliharaan bebas cacat konstruksi", "Defect liability maintenance period") },
  ]
  return { baseSubIdr, feePct, feeIdr, contPct, contIdr, ppnPct, ppnIdr, grandTotalIdr, stages }
}

function exportCommercialProposalHtml() {
  const intBoq = computeInteriorBoq(doc, assetCatalog, interiorPriceOverrides)
  const baseSubIdr = includeInteriorRab ? snap.rab.total_idr + intBoq.totalIdr : snap.rab.total_idr
  const prop = computeProposalTerms(baseSubIdr)
  const floorM2 = (snap.rab.total_floor_m2_x100 / 100).toFixed(2)
  const dateStr = new Date().toLocaleDateString(getLang() === "en" ? "en-US" : "id-ID", { year: "numeric", month: "long", day: "numeric" })
  const fmt = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`
  const rowsHtml = snap.rab.lines.map((l, idx) =>
    `<tr><td class="mono">${idx + 1}</td><td>${l.category}</td><td>${l.label}</td><td class="num mono">${l.qty_display} ${l.unit}</td><td class="num mono">${fmt(l.unit_price_idr)}</td><td class="num mono">${fmt(l.subtotal_idr)}</td></tr>`
  ).join("")
  const terminRows = prop.stages.map(s =>
    `<tr><td class="mono">0${s.no}</td><td><strong>${s.title}</strong><div class="sub">${s.desc}</div></td><td class="num mono">${s.pct}%</td><td class="num mono"><strong>${fmt(s.amountIdr)}</strong></td></tr>`
  ).join("")
  const hvacNote = snap.hvac_water
    ? `${bi("Total AC", "Total AC")}: ${(snap.hvac_water.total_ac_pk_x10 / 10).toFixed(1)} PK (${snap.hvac_water.total_ac_watt} W) | ${bi("Toren Air", "Water Tank")}: ${snap.hvac_water.water_tank_liters} L | Water Heater: ${snap.hvac_water.water_heater_liters} L`
    : ""
  const html = `<!DOCTYPE html>
<html lang="${getLang()}">
<head>
<meta charset="UTF-8" />
<title>${bi("Proposal Penawaran Konstruksi", "Construction Commercial Proposal")} - ${doc.title}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Inter", "Segoe UI", system-ui, sans-serif; color: #111; background: #fff; margin: 0; padding: 32px; line-height: 1.45; }
  .sheet { max-width: 900px; margin: 0 auto; border: 2px solid #111; padding: 28px 32px; }
  .mono { font-family: "JetBrains Mono", "Consolas", monospace; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #111; padding-bottom: 14px; margin-bottom: 18px; }
  .eyebrow { font-size: 11px; letter-spacing: 0.14em; color: #C92A0E; font-weight: 700; text-transform: uppercase; }
  h1 { margin: 4px 0 0; font-size: 26px; letter-spacing: -0.02em; }
  .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; border: 1px solid #111; padding: 12px; background: #F7F7F4; }
  .meta-k { font-size: 10px; color: #555; text-transform: uppercase; letter-spacing: 0.08em; }
  .meta-v { font-size: 13px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1.5px solid #111; padding-bottom: 5px; margin: 22px 0 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #D4D4CE; padding: 7px 8px; text-align: left; vertical-align: top; }
  th { background: #111; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; }
  .num { text-align: right; white-space: nowrap; }
  .sub { font-size: 11px; color: #555; margin-top: 2px; }
  .summary-box { margin-top: 14px; margin-left: auto; width: 380px; border: 1.5px solid #111; }
  .sum-row { display: flex; justify-content: space-between; padding: 7px 12px; border-bottom: 1px solid #DDD; font-size: 12.5px; }
  .sum-row.grand { background: #111; color: #fff; font-size: 15px; font-weight: 700; border-bottom: none; }
  .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 34px; }
  .sig-box { border-top: 1px solid #111; padding-top: 8px; text-align: center; font-size: 12px; margin-top: 56px; }
  .print-btn { position: fixed; top: 16px; right: 16px; padding: 10px 16px; background: #C92A0E; color: #fff; border: none; font-weight: 700; cursor: pointer; }
  @media print { .print-btn { display: none; } body { padding: 0; } .sheet { border: none; padding: 12px; } }
</style>
</head>
<body>
<button class="print-btn mono" onclick="window.print()">${bi("CETAK / SIMPAN PDF", "PRINT / SAVE PDF")}</button>
<div class="sheet">
  <div class="head">
    <div>
      <div class="eyebrow mono">ORTHO STUDIO · ${bi("PROPOSAL PENAWARAN KOMERSIAL", "COMMERCIAL CONSTRUCTION QUOTATION")}</div>
      <h1>${doc.title}</h1>
    </div>
    <div class="mono" style="text-align:right;font-size:11.5px">
      <div>${dateStr}</div>
      <div>${bi("Wilayah Harga", "Pricing Zone")}: <strong>${snap.rab.zone_label}</strong></div>
    </div>
  </div>
  <div class="meta-grid">
    <div><div class="meta-k mono">${bi("KLIEN", "CLIENT")}</div><div class="meta-v">${doc.client_name || "-"}</div></div>
    <div><div class="meta-k mono">${bi("ARSITEK / KONTRAKTOR", "ARCHITECT / CONTRACTOR")}</div><div class="meta-v">${doc.architect_name || "Ortho Studio"}</div></div>
    <div><div class="meta-k mono">${bi("LUAS BANGUNAN", "FLOOR AREA")}</div><div class="meta-v mono">${floorM2} m2 (${snap.rab.floor_count} ${bi("Lt", "Fl")})</div></div>
    <div><div class="meta-k mono">${bi("NILAI KONTRAK TOTAL", "GRAND CONTRACT TOTAL")}</div><div class="meta-v mono" style="color:#C92A0E">${fmt(prop.grandTotalIdr)}</div></div>
  </div>
  ${hvacNote ? `<div class="mono" style="font-size:11px;padding:8px 10px;border:1px solid #D4D4CE;margin-bottom:12px">${hvacNote}</div>` : ""}
  <h2>1. ${bi("Rincian Anggaran Biaya (RAB SNI)", "Bill of Quantities (BOQ Breakdown)")}</h2>
  <table>
    <thead><tr><th>No</th><th>${bi("Kategori", "Category")}</th><th>${bi("Uraian Pekerjaan", "Item Description")}</th><th class="num">${bi("Volume", "Qty")}</th><th class="num">${bi("Harga Satuan", "Unit Price")}</th><th class="num">${bi("Subtotal", "Subtotal")}</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="summary-box">
    <div class="sum-row"><span>${bi("Subtotal RAB Konstruksi", "Construction BOQ Subtotal")}</span><span class="mono">${fmt(prop.baseSubIdr)}</span></div>
    <div class="sum-row"><span>${bi("Fee Kontraktor", "Contractor Fee")} (${prop.feePct}%)</span><span class="mono">${fmt(prop.feeIdr)}</span></div>
    <div class="sum-row"><span>${bi("Biaya Tak Terduga (Contingency)", "Contingency Reserve")} (${prop.contPct}%)</span><span class="mono">${fmt(prop.contIdr)}</span></div>
    <div class="sum-row"><span>${bi("PPN", "VAT / Tax")} (${prop.ppnPct}%)</span><span class="mono">${fmt(prop.ppnIdr)}</span></div>
    <div class="sum-row grand"><span>${bi("TOTAL NILAI PENAWARAN", "GRAND TOTAL QUOTATION")}</span><span class="mono">${fmt(prop.grandTotalIdr)}</span></div>
  </div>
  <h2>2. ${bi("Jadwal Pembayaran Termin (5 Tahap)", "5-Stage Termin Payment Schedule")}</h2>
  <table>
    <thead><tr><th>No</th><th>${bi("Tahap & Pencapaian Lapangan", "Stage & Site Milestone")}</th><th class="num">${bi("Bobot", "Share")}</th><th class="num">${bi("Nilai Pembayaran", "Amount")}</th></tr></thead>
    <tbody>${terminRows}</tbody>
  </table>
  <div class="sig-grid">
    <div><div class="mono" style="font-size:11px;text-align:center">${bi("Disetujui oleh Klien", "Approved by Client")}</div><div class="sig-box">${doc.client_name || bi("Pemilik Proyek", "Project Owner")}</div></div>
    <div><div class="mono" style="font-size:11px;text-align:center">${bi("Diajukan oleh Kontraktor / Arsitek", "Submitted by Contractor / Architect")}</div><div class="sig-box">${doc.architect_name || "Ortho Studio"}</div></div>
  </div>
</div>
</body>
</html>`
  const slug = (doc.title || "ortho-proposal").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ortho-proposal"
  downloadBlob(html, `${slug}-proposal.html`, "text/html;charset=utf-8")
  setFeedback(bi(`Proposal Penawaran & Termin '${slug}-proposal.html' siap diunduh.`, `Commercial Proposal '${slug}-proposal.html' ready to download.`))
}

function renderFinSimulator(
  displayTotalIdr: number,
  rab: EvalSnapshot["rab"],
  intBoq: ReturnType<typeof computeInteriorBoq>,
) {
  const statusEl = document.getElementById("fin-budget-status")
  const savEl = document.getElementById("fin-savings-list")
  const kprEl = document.getElementById("fin-kpr-result")
  const stgEl = document.getElementById("fin-stages-box")
  const targetInp = document.getElementById("fin-target-juta") as HTMLInputElement | null
  const dpInp = document.getElementById("fin-dp-pct") as HTMLInputElement | null
  const tenInp = document.getElementById("fin-tenor-yr") as HTMLInputElement | null
  const rateInp = document.getElementById("fin-rate-pct") as HTMLInputElement | null
  if (!statusEl || !savEl || !kprEl || !stgEl) return

  if (targetInp && document.activeElement !== targetInp) targetInp.value = String(finSimState.targetJuta)
  if (dpInp && document.activeElement !== dpInp) dpInp.value = String(finSimState.dpPct)
  if (tenInp && document.activeElement !== tenInp) tenInp.value = String(finSimState.tenorYr)
  if (rateInp && document.activeElement !== rateInp) rateInp.value = String(finSimState.ratePct)

  const targetIdr = Math.max(10_000_000, Math.round(finSimState.targetJuta * 1_000_000))
  const diff = displayTotalIdr - targetIdr
  const pct = Math.round((displayTotalIdr / targetIdr) * 100)
  statusEl.classList.remove("ok", "over")
  if (diff <= 0) {
    statusEl.classList.add("ok")
    statusEl.innerHTML = `<strong>AMAN (${pct}% dari target)</strong><br/>Sisa cadangan dana: <strong>Rp ${Math.abs(diff).toLocaleString("id-ID")}</strong>`
  } else {
    statusEl.classList.add("over")
    statusEl.innerHTML = `<strong>MELEBIHI TARGET (${pct}%)</strong><br/>Selisih di atas target: <strong>+Rp ${diff.toLocaleString("id-ID")}</strong>`
  }

  // Real data-driven SNI material savings suggestions derived from actual rab.lines
  const tips: { title: string; saveIdr: number; detail: string }[] = []
  for (const l of rab.lines) {
    if (l.sku === "floor_granit_60" || l.sku === "floor_travertine" || l.sku === "floor_terrazzo") {
      const save = Math.round(l.subtotal_idr * 0.36)
      if (save >= 500_000) tips.push({ title: `Ganti ${l.label} ke Keramik 40x40`, saveIdr: save, detail: `Hemat ~36% dari Rp ${l.subtotal_idr.toLocaleString("id-ID")}` })
    } else if (l.sku === "floor_parket_oak") {
      const save = Math.round(l.subtotal_idr * 0.32)
      if (save >= 500_000) tips.push({ title: "Ganti Parket Oak Solid ke Vinyl SPC 5mm", saveIdr: save, detail: `Tampilan kayu tetap hangat, hemat ~32%` })
    } else if (l.sku === "wall_finish_wood" || l.sku === "wall_finish_stone" || l.sku === "wall_finish_fluted") {
      const save = Math.round(l.subtotal_idr * 0.60)
      if (save >= 400_000) tips.push({ title: `Kurangi aksen ${l.label} ke cat plester`, saveIdr: save, detail: "Fokuskan aksen hanya di fasad depan" })
    }
  }
  if (includeInteriorRab && intBoq.totalIdr > 0) {
    tips.push({
      title: `Tunda Paket Interior 1:1 (${intBoq.totalUnits} unit) ke Tahap 2`,
      saveIdr: intBoq.totalIdr,
      detail: "Prioritaskan bangunan siap huni lebih dulu",
    })
  }
  tips.sort((a, b) => b.saveIdr - a.saveIdr)
  savEl.innerHTML = tips.length === 0
    ? `<div class="rab-row"><span class="rab-lbl">Spesifikasi saat ini sudah efisien secara biaya material SNI.</span></div>`
    : tips.slice(0, 4).map(t => `
        <div class="rab-row">
          <div class="rab-row-top">
            <span class="rab-lbl">${t.title}</span>
            <span class="shop-qty-badge mono">-Rp ${t.saveIdr.toLocaleString("id-ID")}</span>
          </div>
          <div class="mono" style="font-size:10px;color:var(--muted);margin-top:2px">${t.detail}</div>
        </div>
      `).join("")

  // Real Bank KPR Annuity Formula: M = P * [r(1+r)^n] / [(1+r)^n - 1]
  const dpPct = Math.max(5, Math.min(80, finSimState.dpPct))
  const tenorYr = Math.max(1, Math.min(30, finSimState.tenorYr))
  const ratePct = Math.max(0.5, Math.min(25, finSimState.ratePct))
  const dpIdr = Math.round(displayTotalIdr * (dpPct / 100))
  const principal = Math.max(0, displayTotalIdr - dpIdr)
  const rMonth = (ratePct / 100) / 12
  const nMonths = tenorYr * 12
  const pow = Math.pow(1 + rMonth, nMonths)
  const monthly = principal > 0 ? Math.round(principal * ((rMonth * pow) / (pow - 1))) : 0
  const minIncome = monthly * 3

  kprEl.innerHTML = `
    <div class="fin-kpi-cell">
      <span class="k">UANG MUKA (DP ${dpPct}%)</span>
      <span class="v">Rp ${dpIdr.toLocaleString("id-ID")}</span>
    </div>
    <div class="fin-kpi-cell">
      <span class="k">PLAFON PINJAMAN</span>
      <span class="v">Rp ${principal.toLocaleString("id-ID")}</span>
    </div>
    <div class="fin-kpi-cell highlight">
      <span class="k">CICILAN / BULAN (${tenorYr} THN)</span>
      <span class="v">Rp ${monthly.toLocaleString("id-ID")}</span>
    </div>
    <div class="fin-kpi-cell">
      <span class="k">GAJI AMAN MIN (DSR 33%)</span>
      <span class="v">Rp ${minIncome.toLocaleString("id-ID")}</span>
    </div>
  `

  // 2-Stage Growth House Breakdown (Rumah Tumbuh) from real SNI RAB categories
  let stage1Idr = 0
  let stage2BldgIdr = 0
  for (const l of rab.lines) {
    const cat = (l.category || "").toLowerCase()
    const isCore = cat.includes("struktur") || cat.includes("fondasi") || cat.includes("dinding") || cat.includes("atap") || cat.includes("bukaan") || cat.includes("mep")
    if (isCore) stage1Idr += l.subtotal_idr
    else stage2BldgIdr += l.subtotal_idr
  }
  const stage2TotalIdr = stage2BldgIdr + intBoq.totalIdr
  const s1Pct = rab.total_idr > 0 ? Math.round((stage1Idr / rab.total_idr) * 100) : 70
  stgEl.innerHTML = `
    <div class="rab-row">
      <div class="rab-row-top">
        <span class="rab-cat mono">${bi("TAHAP 1", "STAGE 1")} (${s1Pct}% ${bi("BANGUNAN", "BUILDING")})</span>
        <strong class="mono">Rp ${stage1Idr.toLocaleString("id-ID")}</strong>
      </div>
      <div class="rab-lbl">${bi("Struktur, Fondasi, Dinding, Atap, Bukaan Utama & MEP Dasar (Siap Huni)", "Structure, Foundation, Walls, Roof, Openings & Core MEP (Habitable)")}</div>
    </div>
    <div class="rab-row">
      <div class="rab-row-top">
        <span class="rab-cat mono">${bi("TAHAP 2 (FINISHING + INTERIOR)", "STAGE 2 (FINISHING + INTERIOR)")}</span>
        <strong class="mono">Rp ${stage2TotalIdr.toLocaleString("id-ID")}</strong>
      </div>
      <div class="rab-lbl">${bi("Lantai/Cat/Eksterior", "Floor/Paint/Exterior")} (Rp ${stage2BldgIdr.toLocaleString("id-ID")}) + Interior 1:1 (${intBoq.totalUnits} unit: Rp ${intBoq.totalIdr.toLocaleString("id-ID")})</div>
    </div>
  `

  // Commercial Proposal Quotation & 5-Stage Termin Payment Schedule (#113)
  const feeInp = document.getElementById("fin-fee-pct") as HTMLInputElement | null
  const contInp = document.getElementById("fin-cont-pct") as HTMLInputElement | null
  const ppnSel = document.getElementById("fin-ppn-pct") as HTMLSelectElement | null
  if (feeInp && document.activeElement !== feeInp) feeInp.value = String(finSimState.feePct)
  if (contInp && document.activeElement !== contInp) contInp.value = String(finSimState.contPct)
  if (ppnSel && document.activeElement !== ppnSel) ppnSel.value = String(finSimState.ppnPct)
  const propEl = document.getElementById("fin-proposal-box")
  if (propEl) {
    const prop = computeProposalTerms(displayTotalIdr)
    propEl.innerHTML = `
      <div class="rab-row" style="border-left:3px solid var(--accent);padding-left:8px">
        <div class="rab-row-top">
          <span class="rab-cat mono">${bi("TOTAL PENAWARAN KONTRAKTOR", "CONTRACTOR QUOTATION TOTAL")}</span>
          <strong class="mono">Rp ${prop.grandTotalIdr.toLocaleString("id-ID")}</strong>
        </div>
        <div class="mono" style="font-size:10px;color:var(--muted);margin-top:2px">
          RAB Rp ${prop.baseSubIdr.toLocaleString("id-ID")} + Fee ${prop.feePct}% (Rp ${prop.feeIdr.toLocaleString("id-ID")}) + Cont ${prop.contPct}% + PPN ${prop.ppnPct}%
        </div>
      </div>
      ${prop.stages.map(s => `
        <div class="rab-row">
          <div class="rab-row-top">
            <span class="rab-lbl"><strong>${s.pct}%</strong> · ${s.title}</span>
            <strong class="mono">Rp ${s.amountIdr.toLocaleString("id-ID")}</strong>
          </div>
          <div class="mono" style="font-size:9.5px;color:var(--muted)">${s.desc}</div>
        </div>
      `).join("")}
    `
  }
}
let isoYawDeg = -38
let isoPitchDeg = 32
let isoCutaway = true
let isoSunHour = 9.5
let isoNorthDeg = 0
let isoShowShadows = true
let isoZoom = 0.046
let isoPanX = 0
let isoPanY = 0
let isoOrbiting = false
let orthoLock = true
let polarLock = false
let polarSnappedDeg: number | null = null
let osnapEnabled = true
let showGrid = true
let showStructGrid = true
let showFoundation = false
let showRoofPlan = false
let showRcp = false
let showCols = true
let showMep = true
let showFurn = true
let showDims = true
let showNotes = true
let showHatch = true
let showClimate = false
let showAudit = true

let wallKind = "Hebel100"
let wallThickMm = 150
let wallArcMode = false
let wallArcRadiusMm = 2000
let wallArcSpanDeg = 180
let doorType: "single" | "double" | "sliding" | "bifold" | "pivot" | "archway" = "single"
let winType: "standard" | "corner" = "standard"
let ventType: "boven" | "louver" = "boven"
let doorWidthMm = 800
let doorSwingLeft = false
let doorSwingOut = false
let winWidthMm = 1200
let ventWidthMm = 600
let fixtureKind = "BedQueen"
let fixtureRotDeg = 0
let assetCatalog: AssetCatalogItem[] = [...DEFAULT_ASSET_CATALOG]
let activeAssetCategory = "Semua"
let armedAssetId: string | null = null
const customGlbBuffers = new Map<string, Uint8Array>()
let columnKind: "Praktis150" | "Struktur200" | "Struktur250" = "Praktis150"
let mepToolItem = "LightPoint" // MepNodeKind OR "run:Wire" | "run:CleanWater" | "run:WasteWater"
let mepRunStart: PtMm | null = null
let noteKind: "Elevation" | "Text" = "Elevation"
let noteText = "+/-0.00"
let offsetDistMm = 3000

// Interactive workflow state
let wallAnchor: PtMm | null = null
let rectStart: PtMm | null = null
let dimStart: PtMm | null = null
let filletFirstWallId: number | null = null
let filletRadiusMm = 0
let dynamicInput = ""
let measureStart: PtMm | null = null
let offsetSourceWallId: number | null = null
let draggingVertexId: number | null = null
let draggingLotVertexIdx: number | null = null
let draggingFixtureId: number | null = null
let draggingWallId: number | null = null
let dragWallLastWorld: PtMm = { x: 0, y: 0 }
let draggingOpeningId: number | null = null
let draggingOpeningHandle: "slide" | "start" | "end" | null = null
let draggingSectionCut: "aa" | "bb" | null = null
let dragInitialDoc: PlanDoc | null = null
let dragMoved = false

// AutoCAD-style Marquee Box Multi-Selection & Batch Transform
let marqueeStartScreen: { x: number; y: number } | null = null
let marqueeCurScreen: { x: number; y: number } | null = null
const multiWalls = new Set<number>()
const multiFixtures = new Set<number>()
const multiColumns = new Set<number>()
const multiNotes = new Set<number>()
const multiMepNodes = new Set<number>()
let multiDxCm = 100
let multiDyCm = 0
let panning = false
let panLast = { x: 0, y: 0 }
let panPointerId: number | null = null
let panButton = -1
let panMovedPx = 0
let lastRightDragPanMs = 0
let spaceHeld = false

// Image Tracing Reference Underlay (2-point millimeter scale calibration)
let traceImg: HTMLImageElement | null = null
let traceOriginWorld: PtMm = { x: 0, y: 0 }
let traceMmPerPx = 12
let traceOpacity = 0.45
let traceCalibMode = false
let traceCalibA: PtMm | null = null
let traceCalibB: PtMm | null = null
let traceCalibCm = 300
let traceDragging = false
let traceDragLastWorld: PtMm = { x: 0, y: 0 }

// Selection state (mutually exclusive entity focus)
let selectedWallId: number | null = null

// RAB A/B Comparison Baseline (persisted in localStorage)
interface RabBaseline {
  label: string
  total_idr: number
  lines: Record<string, number>
}
interface SavedProject {
  id: string
  name: string
  updatedAt: string
  floorCount: number
  areaM2: string
  rabFormatted: string
  doc: PlanDoc
}
interface ProjectRevision {
  id: string
  projectTitle: string
  label: string
  createdAt: string
  rabIdr: number
  rabFormatted: string
  doc: PlanDoc
}
interface CustomBlock {
  id: string
  name: string
  walls: { a: PtMm; b: PtMm; thickness_mm: number; height_mm: number; kind: string; finish?: string }[]
  fixtures: { pos: PtMm; width_mm: number; depth_mm: number; rot_deg: number; label: string; kind: string }[]
  columns: { pos: PtMm; width_mm: number; depth_mm: number; height_mm: number; kind: string }[]
  mep_nodes: { pos: PtMm; kind: string; circuit: string }[]
}
let customBlocks: CustomBlock[] = []
let rabBaseline: RabBaseline | null = null
let includeInteriorRab = false
let interiorPriceOverrides: Record<string, number> = (() => {
  try { return JSON.parse(localStorage.getItem("ortho_interior_prices_v1") || "{}") || {} } catch { return {} }
})()
let lastGeneratedVariants: GeneratedVariantOut[] = []
let readOnlyShareMode = false

const ROOM_MODULE_SIZES: Record<string, [number, number, string]> = {
  "mod:bathroom_15x20": [1500, 2000, "MODUL KM 1.5x2m"],
  "mod:kitchen_25x20": [2500, 2000, "MODUL DAPUR 2.5x2m"],
  "mod:bedroom_30x30": [3000, 3000, "MODUL KT 3x3m"],
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ""
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlToBytes(b64: string): Uint8Array {
  const std = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)
  const bin = atob(std)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

interface ReviewPin {
  id: number
  floor: number
  pos: PtMm
  author: string
  text: string
  resolved: boolean
  createdAt: string
}
let reviewPins: ReviewPin[] = []
let reviewPinMode = false
let pendingPinPos: PtMm | null = null

function saveReviewPinsLocal() {
  if (readOnlyShareMode) return
  try { localStorage.setItem("ortho_review_pins_v1", JSON.stringify(reviewPins)) } catch {}
}

function loadReviewPinsLocal(): ReviewPin[] {
  try {
    const raw = localStorage.getItem("ortho_review_pins_v1")
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch { return [] }
}

function setReviewPinMode(active: boolean) {
  reviewPinMode = active
  const btn = document.getElementById("btn-pin-mode")
  if (btn) btn.classList.toggle("active", active)
  canvas.style.cursor = active ? "crosshair" : ""
  if (active) {
    if (viewMode !== "2d") setViewMode("2d")
    setFeedback("Mode Pin Review aktif: klik titik mana saja di denah 2D untuk menempelkan komentar.")
  } else {
    $("review-pin-popover").classList.add("hidden")
    pendingPinPos = null
  }
  updatePanels()
}

async function encodeShareHash(d: PlanDoc, pins: ReviewPin[] = reviewPins): Promise<string> {
  const payloadObj = pins.length > 0 ? { v: 2, doc: d, pins } : d
  const raw = new TextEncoder().encode(JSON.stringify(payloadObj))
  if (typeof CompressionStream !== "undefined") {
    const cs = new CompressionStream("gzip")
    const writer = cs.writable.getWriter()
    writer.write(raw)
    writer.close()
    const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer())
    return `#share=gz:${bytesToBase64Url(buf)}`
  }
  return `#share=raw:${bytesToBase64Url(raw)}`
}

async function decodeShareHash(hash: string): Promise<{ doc: PlanDoc; pins: ReviewPin[] } | null> {
  if (!hash.startsWith("#share=")) return null
  const payload = hash.slice(7)
  try {
    let txt = ""
    if (payload.startsWith("gz:") && typeof DecompressionStream !== "undefined") {
      const bytes = base64UrlToBytes(payload.slice(3))
      const ds = new DecompressionStream("gzip")
      const writer = ds.writable.getWriter()
      writer.write(bytes)
      writer.close()
      txt = await new Response(ds.readable).text()
    } else if (payload.startsWith("raw:")) {
      const bytes = base64UrlToBytes(payload.slice(4))
      txt = new TextDecoder().decode(bytes)
    } else {
      return null
    }
    const parsed = JSON.parse(txt)
    if (parsed && parsed.v === 2 && parsed.doc) {
      return {
        doc: normalizeDoc(parsed.doc as PlanDoc),
        pins: Array.isArray(parsed.pins) ? (parsed.pins as ReviewPin[]) : [],
      }
    }
    return { doc: normalizeDoc(parsed as PlanDoc), pins: [] }
  } catch {
    return null
  }
}

function buildClientShowcaseHtml(): string {
  const en = getLang() === "en"
  const tx = (idS: string, enS: string) => (en ? enS : idS)
  const esc = (s: string) => s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
  const svgFloor = engine.exportSvg(doc)
  const intBoq = computeInteriorBoq(doc, assetCatalog, interiorPriceOverrides)
  const bldgIdr = snap.rab.total_idr
  const comboIdr = bldgIdr + intBoq.totalIdr
  const areaM2 = (snap.rab.total_floor_m2_x100 / 100).toFixed(2)
  const stories = snap.rab.floor_count || 1
  const pbg = snap.pbg
  const sched = snap.schedule
  const hv = snap.hvac_water
  const lt = snap.lighting
  let hero3dDataUrl = ""
  let pano360DataUrl = ""
  let galleryShots: { title: string; slug: string; dataUrl: string }[] = []
  try {
    ensureViewer3dSynced(false)
    if (viewer3d) {
      galleryShots = captureGallery4Angles(960, 540)
      hero3dDataUrl = galleryShots[0]?.dataUrl || viewer3d.capturePhotoPng(1280, 720)
      pano360DataUrl = viewer3d.capturePanorama360Png(1200, 600)
    }
  } catch {}
  const galleryHtml = galleryShots.length >= 2
    ? `<section class="grid-2"><div class="card"><h2 class="mono">${tx("Galeri Render 4 Sudut Arsitektur", "4-Angle Architectural Render Gallery")}</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px">${galleryShots.map(g =>
        `<figure style="margin:0;border:1px solid var(--rule);background:var(--paper)"><img src="${g.dataUrl}" alt="${esc(g.title)}" style="width:100%;display:block;aspect-ratio:16/9;object-fit:cover" /><figcaption class="mono" style="padding:6px 8px;font-size:11px;font-weight:700">${esc(g.title)}</figcaption></figure>`
      ).join("")}</div></div></section>`
    : ""
  const bmkList = (doc.camera_bookmarks || []).map(b => esc(b.name)).join(" · ")
  const roomSpecs = snap.rooms.filter(r => !r.is_exterior).map(rm => {
    const hInfo = hv?.rooms?.find(h => h.room_id === rm.id || h.room_name === rm.name)
    const lInfo = lt?.rooms?.find(l => l.room_id === rm.id || l.room_name === rm.name)
    return {
      name: rm.name,
      area: `${((rm.area_mm2 || 0) / 1e6).toFixed(2)} m2`,
      floor: translateFloorSku(rm.floor_sku),
      ceil: translateCeilingStyle(rm.ceiling_style || doc.ceiling_style || "drop_cove"),
      elev: rm.elevation_mm ? `${(rm.elevation_mm / 10).toFixed(0)} cm` : "0 cm",
      ac: hInfo ? `${hInfo.recommended_pk} (${hInfo.btu_needed.toLocaleString("id-ID")} BTU/h)` : tx("Non-AC / Alami", "Natural Vent"),
      lux: lInfo ? `${lInfo.estimated_lux} Lux (${lInfo.lamp_count} ${tx("lampu", "lights")})` : "-",
    }
  })
  const roomHotspotsHtml = roomSpecs.length > 0
    ? `<section class="grid-2"><div class="card">
        <h2 class="mono">${tx("Hotspot Spesifikasi Ruangan Interaktif (Klik Ruang)", "Interactive Room Specification Hotspots (Click Room)")}</h2>
        <div id="hs-pills" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${roomSpecs.map((rs, idx) =>
          `<button type="button" class="hs-pill ${idx === 0 ? "active" : ""}" onclick="selectRoomHotspot(${idx})">${esc(rs.name)} · ${esc(rs.area)}</button>`
        ).join("")}</div>
        <div id="hs-detail" class="hs-detail mono"></div>
        ${hv ? `<div class="meta mono" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--rule)">${tx("Utilitas Atap & MEP", "Roof Utilities & MEP")}: ${tx("Toren Air", "Roof Tank")} ${hv.water_tank_liters} L | Water Heater ${hv.water_heater_liters} L | AC Total ${(hv.total_ac_pk_x10 / 10).toFixed(1)} PK (${hv.total_btu.toLocaleString("id-ID")} BTU/h)</div>` : ""}
      </div></section>`
    : ""
  const roomRows = snap.rooms.map(rm => `
    <tr>
      <td><strong>${esc(rm.name)}</strong></td>
      <td class="mono">${((rm.area_mm2 || 0) / 1e6).toFixed(2)} m2</td>
      <td class="mono">${esc(translateFloorSku(rm.floor_sku))}</td>
      <td class="mono">${rm.elevation_mm ? `${(rm.elevation_mm / 10).toFixed(0)} cm` : "0 cm"}</td>
    </tr>
  `).join("")
  const rabRows = snap.rab.lines.map(l => `
    <tr>
      <td class="mono">${esc(translateRabCategory(l.category))}</td>
      <td>${esc(l.label)}</td>
      <td class="mono r">${esc(l.qty_display)} ${esc(l.unit)}</td>
      <td class="mono r">Rp ${l.subtotal_idr.toLocaleString("id-ID")}</td>
    </tr>
  `).join("")
  const intRows = intBoq.lines.length > 0
    ? intBoq.lines.map(it => `
      <tr>
        <td>${esc(it.name)}</td>
        <td class="mono">${esc(it.category)}</td>
        <td class="mono r">${it.count} ${tx("unit", "pcs")}</td>
        <td class="mono r">Rp ${it.subtotalIdr.toLocaleString("id-ID")}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="4">${tx("Belum ada aset interior 1:1 terpasang pada proyek ini.", "No 1:1 interior furniture assets placed yet.")}</td></tr>`
  const studioBadge = doc.studio_badge || doc.architect_name || "Ortho Architectural Studio"
  const clientName = doc.client_name || "-"
  return `<!DOCTYPE html>
<html lang="${en ? "en" : "id"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(doc.title)} | Ortho Client Showcase</title>
<style>
  :root{--paper:#F5F5F2;--surface:#FFFFFF;--ink:#111111;--muted:#4A4A46;--rule:#DFDFD8;--strong:#111111;--accent:#C92A0E;--accent-fg:#A8210A;--ok:#145937;--ok-bg:#E7F4ED}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font:14px/1.55 "Inter","Segoe UI",system-ui,sans-serif}
  .mono{font-family:"IBM Plex Mono",Consolas,ui-monospace,monospace}
  .r{text-align:right}
  .wrap{max-width:1120px;margin:0 auto;padding:28px 20px 64px}
  header{background:var(--surface);border:1px solid var(--strong);padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}
  .eyebrow{font-size:11px;letter-spacing:.08em;color:var(--muted)}
  h1{margin:4px 0 6px;font-size:26px;line-height:1.18}
  .meta{font-size:12px;color:var(--muted)}
  .hdr-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  button{cursor:pointer;font:600 12px/1 "IBM Plex Mono",Consolas,monospace;padding:9px 14px;border:1px solid var(--strong);background:var(--surface);color:var(--ink)}
  button:hover{background:var(--ink);color:var(--surface)}
  button.primary{background:var(--accent);border-color:var(--accent);color:#FFFFFF}
  button.primary:hover{background:#A92109}
  button.active{background:var(--ink);color:var(--surface)}
  .hs-detail{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;background:var(--paper);border:1px solid var(--rule);padding:12px 14px;font-size:12px}
  .hs-detail .k{font-size:10px;color:var(--muted);letter-spacing:.05em}
  .hs-detail .v{font-weight:700;margin-top:2px}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:16px}
  .kpi{background:var(--surface);border:1px solid var(--strong);padding:14px 16px}
  .kpi .k{font-size:10.5px;letter-spacing:.06em;color:var(--muted)}
  .kpi .v{font-size:20px;font-weight:700;margin-top:4px}
  .kpi .sub{font-size:11.5px;color:var(--muted);margin-top:3px}
  .kpi.ok .v{color:var(--ok)}
  .grid-2{display:grid;grid-template-columns:1fr;gap:16px;margin-top:20px}
  @media(min-width:860px){.grid-2.split{grid-template-columns:1.15fr 1fr}}
  .card{background:var(--surface);border:1px solid var(--strong);padding:18px 20px}
  .card h2{margin:0 0 12px;font-size:13px;letter-spacing:.06em;border-bottom:1px solid var(--rule);padding-bottom:8px}
  .svg-frame{width:100%;overflow:auto;background:#FFFFFF;border:1px solid var(--rule);padding:8px}
  .svg-frame svg{width:100%;height:auto;display:block}
  .hero-img{width:100%;height:auto;display:block;border:1px solid var(--rule)}
  .pano-stage{position:relative;width:100%;height:360px;overflow:hidden;border:1px solid var(--strong);background:#111318;cursor:grab;touch-action:none;user-select:none}
  .pano-stage:active{cursor:grabbing}
  .pano-stage canvas{width:100%;height:100%;display:block}
  .pano-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11px;color:var(--muted)}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th,td{padding:7px 8px;border-bottom:1px solid var(--rule);text-align:left;vertical-align:top}
  th{background:var(--paper);font:700 10.5px "IBM Plex Mono",Consolas,monospace;letter-spacing:.04em}
  footer{margin-top:28px;font-size:11.5px;color:var(--muted);border-top:1px solid var(--rule);padding-top:14px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
  @media print{button,.hdr-actions{display:none!important}body{background:#FFFFFF}.wrap{padding:0}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="eyebrow mono">${esc(studioBadge)} | ${tx("PROPOSAL KLIEN MANDIRI", "STANDALONE CLIENT SHOWCASE")}</div>
      <h1>${esc(doc.title)}</h1>
      <div class="meta mono">${tx("Klien", "Client")}: ${esc(clientName)} | ${tx("Lahan", "Lot")}: ${(doc.lot_width_mm / 1000).toFixed(1)} x ${(doc.lot_depth_mm / 1000).toFixed(1)} m | ${tx("Zona Harga", "Pricing Zone")}: ${esc(snap.rab.zone_label)}</div>
    </div>
    <div class="hdr-actions">
      <button type="button" id="btn-bldg" class="active" onclick="setMode(false)">${tx("Bangunan Saja", "Building Only")}</button>
      <button type="button" id="btn-full" onclick="setMode(true)">${tx("+ Paket Interior 1:1", "+ 1:1 Interior Package")}</button>
      <button type="button" class="primary" onclick="window.print()">${tx("Cetak / Simpan PDF", "Print / Save PDF")}</button>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi">
      <div class="k mono">${tx("ESTIMASI TOTAL RAB", "ESTIMATED TOTAL COST")}</div>
      <div id="kpi-rab" class="v mono">Rp ${bldgIdr.toLocaleString("id-ID")}</div>
      <div id="kpi-rab-sub" class="sub mono">${tx("Bangunan Saja", "Building Only")} (${esc(snap.rab.cost_per_m2_formatted)}/m2)</div>
    </div>
    <div class="kpi">
      <div class="k mono">${tx("LUAS BANGUNAN", "FLOOR AREA")}</div>
      <div class="v mono">${areaM2} m2</div>
      <div class="sub mono">${stories} ${tx("Lantai", "Stories")} | ${snap.rooms.length} ${tx("Ruang Terdeteksi", "Detected Rooms")}</div>
    </div>
    <div class="kpi">
      <div class="k mono">${tx("ESTIMASI DURASI", "EST. DURATION")}</div>
      <div class="v mono">${sched ? `${sched.total_weeks} ${tx("Minggu", "Weeks")}` : "-"}</div>
      <div class="sub mono">${sched ? esc(sched.recommended_crew) : tx("Standar Residensial", "Standard Residential")}</div>
    </div>
    <div class="kpi ${pbg?.passed ? "ok" : ""}">
      <div class="k mono">${tx("AUDIT TATA RUANG PBG", "ZONING COMPLIANCE")}</div>
      <div class="v mono">${pbg?.passed ? tx("LULUS PBG", "PASS") : `${tx("PERLU CEK", "REVIEW")} (${pbg?.issues?.length ?? 0})`}</div>
      <div class="sub mono">${pbg ? `KDB ${(pbg.kdb_pct_x10 / 10).toFixed(1)}% | KLB ${(pbg.klb_x100 / 100).toFixed(2)} | KDH ${(pbg.kdh_pct_x10 / 10).toFixed(1)}%` : "-"}</div>
    </div>
  </section>

  ${hero3dDataUrl ? `
  <section class="grid-2">
    <div class="card">
      <h2 class="mono">${tx("Pratinjau 3D Arsitektur", "3D Architectural Preview")}${bmkList ? ` (${bmkList})` : ""}</h2>
      <img class="hero-img" src="${hero3dDataUrl}" alt="Render 3D ${esc(doc.title)}" />
    </div>
  </section>` : ""}

  ${roomHotspotsHtml}
  ${galleryHtml}
  ${pano360DataUrl ? `
  <section class="grid-2">
    <div class="card">
      <h2 class="mono">${tx("Tur Panorama 360° Interaktif", "Interactive 360° Panorama Tour")}</h2>
      <div id="pano-stage" class="pano-stage" aria-label="Viewer Panorama 360 derajat interaktif">
        <canvas id="pano-canvas"></canvas>
      </div>
      <div class="pano-bar mono">
        <span>${tx("Geser kursor / jari untuk menengok 360° (offline penuh)", "Drag pointer or finger to look around 360° (100% offline)")}</span>
        <button type="button" id="btn-pano-spin" onclick="togglePanoSpin()">${tx("Putar Otomatis", "Auto Rotate")}</button>
      </div>
    </div>
  </section>` : ""}

  <section class="grid-2 split">
    <div class="card">
      <h2 class="mono">${tx("Denah Vektor Presisi", "Precision Vector Floor Plan")}</h2>
      <div class="svg-frame">${svgFloor}</div>
    </div>
    <div class="card">
      <h2 class="mono">${tx("Daftar Ruangan & Material Lantai", "Room Schedule & Floor Finishes")}</h2>
      <table>
        <thead><tr><th>${tx("Ruang", "Room")}</th><th>${tx("Luas", "Area")}</th><th>${tx("Lantai", "Floor Finish")}</th><th>${tx("Elevasi", "Elevation")}</th></tr></thead>
        <tbody>${roomRows}</tbody>
      </table>
    </div>
  </section>

  <section class="grid-2 split">
    <div class="card">
      <h2 class="mono">${tx("Rincian RAB Bangunan (SNI)", "Building BOQ Cost Breakdown")}</h2>
      <table>
        <thead><tr><th>${tx("Kategori", "Category")}</th><th>${tx("Uraian", "Item")}</th><th class="r">${tx("Volume", "Qty")}</th><th class="r">Subtotal</th></tr></thead>
        <tbody>${rabRows}</tbody>
      </table>
    </div>
    <div class="card">
      <h2 class="mono">${tx("BOQ Paket Interior 1:1", "1:1 Interior Furniture BOQ")} (${intBoq.totalUnits} ${tx("Unit", "Pcs")})</h2>
      <table>
        <thead><tr><th>${tx("Aset 1:1", "1:1 Asset")}</th><th>${tx("Kategori", "Category")}</th><th class="r">Qty</th><th class="r">Subtotal</th></tr></thead>
        <tbody>${intRows}</tbody>
      </table>
    </div>
  </section>

  <footer class="mono">
    <span>${tx("Dihasilkan offline oleh Ortho v4.6.0 (Blood 0.0.26 Architectural Kernel)", "Generated offline by Ortho v4.6.0 (Blood 0.0.26 Architectural Kernel)")}</span>
    <span>${tx("Dokumen presentasi klien mandiri (tanpa koneksi internet)", "Standalone offline client presentation")}</span>
  </footer>
</div>
<script>
  var ROOMS_HS = ${JSON.stringify(roomSpecs)};
  function selectRoomHotspot(idx){
    var r = ROOMS_HS[idx];
    if(!r) return;
    document.querySelectorAll("#hs-pills .hs-pill").forEach(function(b, i){ b.classList.toggle("active", i === idx); });
    var el = document.getElementById("hs-detail");
    if(!el) return;
    el.innerHTML =
      '<div><div class="k">${tx("RUANG", "ROOM")}</div><div class="v">' + r.name + '</div></div>' +
      '<div><div class="k">${tx("LUAS & ELEVASI", "AREA & ELEV")}</div><div class="v">' + r.area + ' / ' + r.elev + '</div></div>' +
      '<div><div class="k">${tx("LANTAI", "FLOOR FINISH")}</div><div class="v">' + r.floor + '</div></div>' +
      '<div><div class="k">${tx("PLAFON", "CEILING")}</div><div class="v">' + r.ceil + '</div></div>' +
      '<div><div class="k">${tx("KAPASITAS AC", "AC COOLING")}</div><div class="v">' + r.ac + '</div></div>' +
      '<div><div class="k">${tx("PENCAHAYAAN", "LIGHTING")}</div><div class="v">' + r.lux + '</div></div>';
  }
  if(ROOMS_HS.length > 0) selectRoomHotspot(0);
  var BLDG = ${bldgIdr};
  var COMBO = ${comboIdr};
  var INT_UNITS = ${intBoq.totalUnits};
  var AREA = Math.max(1, ${Number(areaM2)});
  function fmt(n){ return "Rp " + Math.round(n).toLocaleString("id-ID"); }
  function setMode(withInt){
    document.getElementById("btn-bldg").classList.toggle("active", !withInt);
    document.getElementById("btn-full").classList.toggle("active", withInt);
    var v = withInt ? COMBO : BLDG;
    document.getElementById("kpi-rab").textContent = fmt(v);
    document.getElementById("kpi-rab-sub").textContent = withInt
      ? "${tx("Bangunan", "Building")} + " + INT_UNITS + " ${tx("Aset Interior 1:1", "1:1 Interior Assets")} (" + fmt(v / AREA) + "/m2)"
      : "${tx("Bangunan Saja", "Building Only")} (" + fmt(v / AREA) + "/m2)";
  }
  var panoYaw = 0, panoPitch = 0, panoSpin = false, panoImg = null;
  function drawPano(){
    var c = document.getElementById("pano-canvas");
    if(!c || !panoImg || !panoImg.complete) return;
    var r = c.getBoundingClientRect();
    var w = Math.max(320, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
    if(c.width !== w || c.height !== h){ c.width = w; c.height = h; }
    var ctx = c.getContext("2d");
    var iw = panoImg.naturalWidth, ih = panoImg.naturalHeight;
    var viewW = iw * 0.42;
    var viewH = Math.min(ih, ih * 0.62);
    var u = ((panoYaw % 360) + 360) % 360 / 360 * iw;
    var cy = Math.max(viewH * 0.5, Math.min(ih - viewH * 0.5, ih * (0.5 - panoPitch / 180)));
    var sy = cy - viewH * 0.5;
    var firstW = Math.min(viewW, iw - u);
    ctx.drawImage(panoImg, u, sy, firstW, viewH, 0, 0, (firstW / viewW) * w, h);
    if(firstW < viewW){
      var rem = viewW - firstW;
      ctx.drawImage(panoImg, 0, sy, rem, viewH, (firstW / viewW) * w, 0, (rem / viewW) * w, h);
    }
  }
  function togglePanoSpin(){
    panoSpin = !panoSpin;
    var b = document.getElementById("btn-pano-spin");
    if(b) b.textContent = panoSpin ? "Hentikan Putar" : "Putar Otomatis";
  }
  (function(){
    var pUrl = ${JSON.stringify(pano360DataUrl)};
    var stage = document.getElementById("pano-stage");
    if(!pUrl || !stage) return;
    panoImg = new Image();
    panoImg.onload = function(){ drawPano(); };
    panoImg.src = pUrl;
    var down = false, lx = 0, ly = 0;
    stage.addEventListener("pointerdown", function(e){ down = true; lx = e.clientX; ly = e.clientY; panoSpin = false; });
    window.addEventListener("pointerup", function(){ down = false; });
    window.addEventListener("pointermove", function(e){
      if(!down) return;
      panoYaw -= (e.clientX - lx) * 0.35;
      panoPitch = Math.max(-28, Math.min(28, panoPitch + (e.clientY - ly) * 0.22));
      lx = e.clientX; ly = e.clientY;
      drawPano();
    });
    window.addEventListener("resize", drawPano);
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(!reduced){
      setInterval(function(){ if(panoSpin){ panoYaw = (panoYaw + 0.45) % 360; drawPano(); } }, 33);
    }
  })();
</script>
</body>
</html>`
}

function setReadOnlyMode(enabled: boolean) {
  readOnlyShareMode = enabled
  $("readonly-banner").classList.toggle("hidden", !enabled)
}
let selectedOpeningId: number | null = null
let selectedFixtureId: number | null = null
let selectedColumnId: number | null = null
let selectedNoteId: number | null = null
let selectedManualDimId: number | null = null
let selectedMepNodeId: number | null = null
let selectedMepRunId: number | null = null
let selectedRoomId: number | null = null
let selectedCustomSolidId: number | null = null
let draggingCustomSolidId: number | null = null
let placingCustomSolidMode = false
let measure3DMode = false
let measure3DPtA: [number, number, number] | null = null
let measure3DPtB: [number, number, number] | null = null

function applyCameraBookmark3D(bm: { mode: string; yaw_mrad: number; pitch_mrad: number; dist_mm: number; tx_mm: number; ty_mm: number; tz_mm: number }) {
  if (!viewer3d) return
  viewer3d.setCameraState({
    mode: bm.mode === "walk" ? "walk" : "orbit",
    yaw: bm.yaw_mrad * 0.001,
    pitch: bm.pitch_mrad * 0.001,
    dist: bm.dist_mm * 0.001,
    target: [bm.tx_mm * 0.001, bm.ty_mm * 0.001, bm.tz_mm * 0.001],
  })
}

function saveCurrentCameraBookmark3D(customName = "") {
  if (!viewer3d || readOnlyShareMode) {
    setFeedback("Tidak dapat menyimpan bookmark kamera pada mode Read-Only.", true)
    return
  }
  const st = viewer3d.getCameraState()
  const isWalk = st.mode === "walk"
  const pos = isWalk ? st.walkPos : st.target
  const yaw = isWalk ? st.walkYaw : st.yaw
  const pitch = isWalk ? st.walkPitch : st.pitch
  const name = customName.trim() || `Sudut ${(doc.camera_bookmarks?.length || 0) + 1} (${isWalk ? "Walk" : "Orbit"})`
  if (runCmd({
    SaveCameraBookmark: {
      name,
      mode: st.mode,
      yaw_mrad: Math.round(yaw * 1000),
      pitch_mrad: Math.round(pitch * 1000),
      dist_mm: Math.round(st.dist * 1000),
      tx_mm: Math.round(pos[0] * 1000),
      ty_mm: Math.round(pos[1] * 1000),
      tz_mm: Math.round(pos[2] * 1000),
    },
  })) {
    renderToolOptions()
  }
}

const CUSTOM_SOLID_TEMPLATES: Record<string, { label: string; kind: CustomSolidKind; mat: string; w: number; d: number; h: number; z: number; rot: number }> = {
  canopy: { label: "Kanopi Beton Custom", kind: "Box", mat: "concrete", w: 220, d: 90, h: 16, z: 240, rot: 0 },
  slats: { label: "Kisi Fasad Kayu", kind: "Slats", mat: "wood", w: 160, d: 12, h: 240, z: 30, rot: 0 },
  bar: { label: "Meja Bar Beton Cor", kind: "Box", mat: "concrete", w: 180, d: 55, h: 105, z: 0, rot: 0 },
  pillar: { label: "Pilar Bulat Tropis", kind: "Cylinder", mat: "stone", w: 30, d: 30, h: 300, z: 0, rot: 0 },
  arch: { label: "Portal Lengkungan Arch", kind: "Arch", mat: "plaster", w: 180, d: 24, h: 250, z: 0, rot: 0 },
  skylight: { label: "Skylight Atap Kaca", kind: "Skylight", mat: "glass", w: 160, d: 120, h: 14, z: 315, rot: 0 },
  niche: { label: "Relung Display LED", kind: "WallNiche", mat: "cream", w: 120, d: 24, h: 140, z: 90, rot: 0 },
}

function readCustomSolidForm(): Omit<CustomSolid, "id" | "pos"> {
  const label = ($<HTMLInputElement>("cs-label")?.value || "Objek Custom").trim() || "Objek Custom"
  const kind = ($<HTMLSelectElement>("cs-kind")?.value || "Box") as CustomSolidKind
  const material = $<HTMLSelectElement>("cs-mat")?.value || "concrete"
  const width_mm = Math.max(40, Math.round((Number($<HTMLInputElement>("cs-w")?.value) || 120) * 10))
  const depth_mm = Math.max(40, Math.round((Number($<HTMLInputElement>("cs-d")?.value) || 40) * 10))
  const height_mm = Math.max(30, Math.round((Number($<HTMLInputElement>("cs-h")?.value) || 30) * 10))
  const z_mm = Math.round((Number($<HTMLInputElement>("cs-z")?.value) || 0) * 10)
  const rot_deg = Math.round(Number($<HTMLInputElement>("cs-rot")?.value) || 0)
  const useRgb = Boolean($<HTMLInputElement>("cs-use-rgb")?.checked)
  const color_rgb = useRgb ? hexToRgbU32($<HTMLInputElement>("cs-rgb")?.value || "#c86446") : 0
  return { label, kind, material, width_mm, depth_mm, height_mm, z_mm, rot_deg, color_rgb }
}

function placeCustomSolidAt(pos: PtMm) {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: tidak bisa menambahkan objek custom.", true)
    return
  }
  const spec = readCustomSolidForm()
  if (runCmd({ PlaceCustomSolid: { pos, ...spec } })) {
    const arr = doc.custom_solids || []
    const last = arr[arr.length - 1]
    placingCustomSolidMode = false
    const modeBtn = document.getElementById("btn-cs-place-mode")
    if (modeBtn) modeBtn.textContent = "Klik Titik di Kanvas 2D"
    if (last) selectEntity("custom_solid", last.id, false)
    renderCustomSolidsList()
  }
}

function renderCustomSolidsList() {
  const listEl = document.getElementById("cs-installed-list")
  if (!listEl) return
  const arr = doc.custom_solids || []
  if (arr.length === 0) {
    listEl.innerHTML = `<div class="rab-row"><span class="rab-lbl">Belum ada objek custom 3D di lantai ini. Pilih template di atas lalu klik Pasang.</span></div>`
    return
  }
  listEl.innerHTML = arr.map(cs => `
    <div class="rab-row ${cs.id === selectedCustomSolidId ? "selected" : ""}">
      <div class="rab-row-top">
        <span class="rab-lbl"><strong>${cs.label}</strong></span>
        <span class="shop-qty-badge mono">${cs.kind}</span>
      </div>
      <div class="mono" style="font-size:10px;color:var(--muted);margin-top:2px">
        ${Math.round(cs.width_mm / 10)}x${Math.round(cs.depth_mm / 10)}x${Math.round(cs.height_mm / 10)} cm @ Z=${Math.round(cs.z_mm / 10)} cm · ${cs.color_rgb > 0 ? rgbU32ToHex(cs.color_rgb) : cs.material}
      </div>
      <div class="prop-row-2" style="margin-top:5px">
        <button type="button" class="btn-outline mono" data-cs-sel="${cs.id}" style="padding:3px 6px;font-size:10px">Edit</button>
        <button type="button" class="btn-outline mono" data-cs-del="${cs.id}" style="padding:3px 6px;font-size:10px">Hapus</button>
      </div>
    </div>
  `).join("")
  listEl.querySelectorAll<HTMLButtonElement>("[data-cs-sel]").forEach(btn => {
    btn.onclick = () => selectEntity("custom_solid", Number(btn.dataset.csSel), true)
  })
  listEl.querySelectorAll<HTMLButtonElement>("[data-cs-del]").forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.dataset.csDel)
      if (selectedCustomSolidId === id) selectedCustomSolidId = null
      runCmd({ DeleteCustomSolid: { solid_id: id } })
      renderCustomSolidsList()
    }
  })
}

interface CustomSolidAssemblyItem {
  dx: number
  dy: number
  width_mm: number
  depth_mm: number
  height_mm: number
  z_mm: number
  rot_deg: number
  kind: CustomSolidKind
  material: string
  color_rgb: number
  label: string
}

interface CustomSolidAssembly {
  id: string
  name: string
  createdAt: string
  items: CustomSolidAssemblyItem[]
}

const CUSTOM_SOLID_LIB_KEY = "ortho_custom_lib_v1"

function loadCustomSolidLib(): CustomSolidAssembly[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SOLID_LIB_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(x => x && Array.isArray(x.items) && x.items.length > 0) : []
  } catch {
    return []
  }
}

function saveCustomSolidLib(items: CustomSolidAssembly[]) {
  try { localStorage.setItem(CUSTOM_SOLID_LIB_KEY, JSON.stringify(items)) } catch {}
}

function stampCustomSolidAssembly(asm: CustomSolidAssembly) {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: tidak bisa memasang rakitan custom.", true)
    return
  }
  const cx = Math.round(((snap.bounds.min_x + snap.bounds.max_x) * 0.5) / 50) * 50 || 3000
  const cy = Math.round(((snap.bounds.min_y + snap.bounds.max_y) * 0.5) / 50) * 50 || 4000
  let cur = normalizeDoc(structuredClone(doc))
  let count = 0
  for (const it of asm.items) {
    const res = engine.apply(cur, {
      PlaceCustomSolid: {
        pos: { x: Math.round(cx + it.dx), y: Math.round(cy + it.dy) },
        width_mm: Math.max(40, Math.round(it.width_mm || 1000)),
        depth_mm: Math.max(40, Math.round(it.depth_mm || 300)),
        height_mm: Math.max(30, Math.round(it.height_mm || 300)),
        z_mm: Math.round(it.z_mm || 0),
        rot_deg: Math.round(it.rot_deg || 0),
        kind: (it.kind || "Box") as CustomSolidKind,
        material: it.material || "concrete",
        color_rgb: Number(it.color_rgb) || 0,
        label: String(it.label || "Objek Custom"),
      },
    })
    if (res.ok) {
      cur = normalizeDoc(res.doc)
      count++
    }
  }
  if (count > 0) {
    commitDoc(cur, `Rakitan '${asm.name}' (${count} objek custom 3D) dipasang dalam 1 langkah Undo.`)
    renderCustomSolidsList()
  }
}

function renderCustomSolidLibrary() {
  const listEl = document.getElementById("cs-lib-list")
  if (!listEl) return
  const lib = loadCustomSolidLib()
  if (lib.length === 0) {
    listEl.innerHTML = `<div class="rab-row"><span class="rab-lbl">Library pribadi kosong. Buat objek custom lalu simpan sebagai rakitan agar bisa dipakai ulang di proyek lain.</span></div>`
    return
  }
  listEl.innerHTML = lib.map(asm => `
    <div class="rab-row">
      <div class="rab-row-top">
        <span class="rab-lbl"><strong>${asm.name}</strong></span>
        <span class="shop-qty-badge mono">${asm.items.length} objek</span>
      </div>
      <div class="mono" style="font-size:10px;color:var(--muted);margin-top:2px">
        ${asm.items.slice(0, 3).map(x => x.label).join(", ")}${asm.items.length > 3 ? ` (+${asm.items.length - 3})` : ""}
      </div>
      <div class="prop-row-2" style="margin-top:5px">
        <button type="button" class="btn-vermilion mono" data-cslib-stamp="${asm.id}" style="padding:3px 6px;font-size:10px">Pasang 1-Klik</button>
        <button type="button" class="btn-outline mono" data-cslib-del="${asm.id}" style="padding:3px 6px;font-size:10px">Hapus</button>
      </div>
    </div>
  `).join("")
  listEl.querySelectorAll<HTMLButtonElement>("[data-cslib-stamp]").forEach(btn => {
    btn.onclick = () => {
      const target = loadCustomSolidLib().find(x => x.id === btn.dataset.cslibStamp)
      if (target) stampCustomSolidAssembly(target)
    }
  })
  listEl.querySelectorAll<HTMLButtonElement>("[data-cslib-del]").forEach(btn => {
    btn.onclick = () => {
      const next = loadCustomSolidLib().filter(x => x.id !== btn.dataset.cslibDel)
      saveCustomSolidLib(next)
      renderCustomSolidLibrary()
      setFeedback("Rakitan custom dihapus dari library pribadi.")
    }
  })
}

interface ClickableDimHit {
  wallId: number
  cx: number
  cy: number
  hw: number
  hh: number
  lenMm: number
  label: string
}
let clickableDimHits: ClickableDimHit[] = []
let hoveredDimWallId: number | null = null
let editingDimWallId: number | null = null

function closeDimInlineEditor() {
  editingDimWallId = null
  const el = document.getElementById("dim-inline-editor")
  if (el) el.classList.add("hidden")
}

function openDimInlineEditor(hit: ClickableDimHit) {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: tidak bisa mengubah panjang dinding.", true)
    return
  }
  editingDimWallId = hit.wallId
  const el = document.getElementById("dim-inline-editor")
  const titleEl = document.getElementById("dim-inline-title")
  const inp = document.getElementById("dim-inline-cm") as HTMLInputElement | null
  if (!el || !inp) return
  if (titleEl) titleEl.textContent = `DINDING #${hit.wallId}`
  inp.value = String(Math.round(hit.lenMm / 10))
  const stage = el.parentElement
  const sw = stage ? stage.clientWidth : 900
  const sh = stage ? stage.clientHeight : 600
  const clampedX = Math.max(130, Math.min(sw - 130, hit.cx))
  const clampedY = Math.max(60, Math.min(sh - 30, hit.cy))
  el.style.left = `${clampedX}px`
  el.style.top = `${clampedY}px`
  el.classList.remove("hidden")
  setTimeout(() => { inp.focus(); inp.select() }, 10)
}

function applyDimInlineEdit() {
  if (editingDimWallId == null) return
  const inp = document.getElementById("dim-inline-cm") as HTMLInputElement | null
  if (!inp) return
  const cm = Number(inp.value)
  if (!Number.isFinite(cm) || cm < 30 || cm > 3000) {
    setFeedback("Masukkan panjang dinding antara 30 cm hingga 3000 cm.", true)
    return
  }
  const w = doc.walls.find(x => x.id === editingDimWallId)
  if (!w) { closeDimInlineEditor(); return }
  const va = doc.vertices.find(v => v.id === w.a)
  const vb = doc.vertices.find(v => v.id === w.b)
  if (!va || !vb) { closeDimInlineEditor(); return }
  const dx = vb.pos.x - va.pos.x
  const dy = vb.pos.y - va.pos.y
  const curLen = Math.hypot(dx, dy)
  if (curLen < 1) { closeDimInlineEditor(); return }
  const newLenMm = Math.round(cm * 10)
  const ux = dx / curLen
  const uy = dy / curLen
  const newB: PtMm = {
    x: Math.round(va.pos.x + ux * newLenMm),
    y: Math.round(va.pos.y + uy * newLenMm),
  }
  closeDimInlineEditor()
  if (runCmd({ MoveVertex: { vertex_id: w.b, pos: newB } })) {
    setFeedback(`Panjang Dinding #${w.id} diubah menjadi ${(newLenMm / 1000).toFixed(2)} m (${cm} cm).`)
  }
}

function findWallMatchingAutoDim(dm: { ext_a: PtMm; ext_b: PtMm; is_horizontal: boolean }): { wallId: number; lenMm: number } | null {
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  const targetLen = Math.hypot(dm.ext_b.x - dm.ext_a.x, dm.ext_b.y - dm.ext_a.y)
  if (targetLen < 300) return null
  let bestId: number | null = null
  let bestErr = 220
  let bestLen = targetLen
  for (const w of doc.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y)
    if (dm.is_horizontal && dy > 60) continue
    if (!dm.is_horizontal && dx > 60) continue
    const wLen = Math.hypot(b.x - a.x, b.y - a.y)
    if (Math.abs(wLen - targetLen) > 120) continue
    const wMin = dm.is_horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y)
    const dMin = dm.is_horizontal ? Math.min(dm.ext_a.x, dm.ext_b.x) : Math.min(dm.ext_a.y, dm.ext_b.y)
    const spanErr = Math.abs(wMin - dMin)
    if (spanErr > 120) continue
    const perpDist = dm.is_horizontal
      ? Math.abs(a.y - dm.ext_a.y)
      : Math.abs(a.x - dm.ext_a.x)
    const score = spanErr + perpDist * 0.08
    if (score < bestErr) {
      bestErr = score
      bestId = w.id
      bestLen = wLen
    }
  }
  return bestId != null ? { wallId: bestId, lenMm: bestLen } : null
}

function findWallsBoundingRoom(
  d: PlanDoc,
  room: { polygon: PtMm[] },
): { wallId: number; lenMm: number }[] {
  if (!room.polygon || room.polygon.length < 3) return []
  const vMap = new Map(d.vertices.map(v => [v.id, v.pos]))
  const hits: { wallId: number; lenMm: number }[] = []
  for (const w of d.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const wdx = b.x - a.x, wdy = b.y - a.y
    const wLen = Math.hypot(wdx, wdy)
    if (wLen < 300) continue
    const wux = wdx / wLen, wuy = wdy / wLen
    let matched = false
    for (let i = 0; i < room.polygon.length; i++) {
      const p0 = room.polygon[i]
      const p1 = room.polygon[(i + 1) % room.polygon.length]
      const edx = p1.x - p0.x, edy = p1.y - p0.y
      const eLen = Math.hypot(edx, edy)
      if (eLen < 200) continue
      const eux = edx / eLen, euy = edy / eLen
      if (Math.abs(wux * eux + wuy * euy) < 0.96) continue
      // Perpendicular distance from polygon edge midpoint to wall line
      const mx = (p0.x + p1.x) * 0.5, my = (p0.y + p1.y) * 0.5
      const perp = Math.abs((mx - a.x) * (-wuy) + (my - a.y) * wux)
      if (perp > 200) continue
      // Check longitudinal span overlap
      const t0 = (p0.x - a.x) * wux + (p0.y - a.y) * wuy
      const t1 = (p1.x - a.x) * wux + (p1.y - a.y) * wuy
      const lo = Math.max(0, Math.min(t0, t1))
      const hi = Math.min(wLen, Math.max(t0, t1))
      if (hi - lo >= 280) {
        matched = true
        break
      }
    }
    if (matched) hits.push({ wallId: w.id, lenMm: wLen })
  }
  hits.sort((x, y) => y.lenMm - x.lenMm)
  return hits
}

function applyRoomWallsPaintOrAccent(
  room: { id: number; name: string; polygon: PtMm[] },
  mode: "paint_all" | "accent_fluted" | "accent_wood",
  hexColor?: string,
) {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: tidak bisa mengubah dinding ruang.", true)
    return
  }
  const bWalls = findWallsBoundingRoom(doc, room)
  if (bWalls.length === 0) {
    setFeedback(`Tidak ditemukan dinding struktural di sekitar '${room.name}'.`, true)
    return
  }
  let cur = structuredClone(doc)
  if (mode === "paint_all") {
    const rgb = hexToRgbU32(hexColor || "#e9e2d6")
    for (const bw of bWalls) {
      const r = engine.apply(cur, { SetWallPaint: { wall_id: bw.wallId, paint_rgb: rgb } })
      if (r.ok) cur = normalizeDoc(r.doc)
    }
    commitDoc(cur, `Cat ruang '${room.name}' (${hexColor || "#e9e2d6"}) diterapkan ke ${bWalls.length} dinding dalam 1 Undo.`)
  } else {
    const targetWall = bWalls[0]
    const fin = mode === "accent_fluted" ? "FlutedPanel" : "WoodSlats"
    const r = engine.apply(cur, { SetWallFinish: { wall_id: targetWall.wallId, finish: fin } })
    if (r.ok) {
      cur = normalizeDoc(r.doc)
      commitDoc(
        cur,
        `Accent Wall ${mode === "accent_fluted" ? "Fluted Panel" : "Kisi Kayu Jati"} dipasang pada dinding utama '${room.name}' (#${targetWall.wallId}).`,
      )
    }
  }
}

function runAutoFurnishForRoom(room: { id: number; name: string; polygon: PtMm[]; centroid: PtMm; area_m2_x100: number; floor_sku: string; elevation_mm?: number }) {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: tidak bisa menambahkan furnitur otomatis.", true)
    return
  }
  const styleSel = document.getElementById("autofurnish-style-select") as HTMLSelectElement | null
  const afStyle = ((styleSel?.value || "japandi") as AutoFurnishStyle)
  const res = autoFurnishRoom(doc, room, assetCatalog, (cur, cmd) => {
    const applied = engine.apply(cur, cmd)
    return applied.ok ? { ok: true, doc: normalizeDoc(applied.doc) } : { ok: false }
  }, afStyle)
  if (res.placed.length > 0) {
    commitDoc(
      res.doc,
      `Auto-Furnish '${room.name}' (${res.roomCategory}): +${res.placed.length} aset 1:1 (${res.placed.join(", ")}) tanpa tabrakan.`,
    )
  } else {
    setFeedback(
      `Auto-Furnish '${room.name}': ruang sudah terisi lengkap atau terlalu rapat untuk menambah aset baru tanpa memblokir pintu/Area Merah.`,
    )
  }
}

function runAutoFurnishWholeHouse() {
  if (readOnlyShareMode) {
    setFeedback("Mode Read-Only aktif: klik Duplikat & Edit untuk mengisi rumah.", true)
    return
  }
  const styleSel = document.getElementById("autofurnish-style-select") as HTMLSelectElement | null
  const afStyle = ((styleSel?.value || "japandi") as AutoFurnishStyle)
  const res = autoFurnishWholeHouse(doc, snap.rooms, assetCatalog, (cur, cmd) => {
    const applied = engine.apply(cur, cmd)
    return applied.ok ? { ok: true, doc: normalizeDoc(applied.doc) } : { ok: false }
  }, afStyle)
  if (res.totalPlaced > 0) {
    commitDoc(
      res.doc,
      `Auto-Furnish Pro (${afStyle}): +${res.totalPlaced} aset 1:1 di ${res.roomsFurnished} ruangan (${res.summary.join(", ")}) bebas tabrakan.`,
    )
  } else {
    setFeedback("Semua ruangan pada lantai aktif sudah terisi penuh tanpa slot kosong tambahan.", true)
  }
}

let pointerWorld: PtMm = { x: 0, y: 0 }
let currentSnap: SnapResult = { pos: { x: 0, y: 0 }, kind: "Grid", wall_id: null, vertex_id: null, offset_on_wall_mm: null }
let highlightPoint: PtMm | null = null

const canvas = $<HTMLCanvasElement>("cad-canvas")
const ctx = canvas.getContext("2d")!

function worldToScreen(p: PtMm): { x: number; y: number } {
  return { x: camX + p.x * zoom, y: camY - p.y * zoom }
}

function screenToWorld(sx: number, sy: number): PtMm {
  return { x: Math.round((sx - camX) / zoom), y: Math.round((camY - sy) / zoom) }
}

let activeFileHandle: any = null
let activeFileName = ""

async function saveProjectToDisk(forceSaveAs = false) {
  const json = JSON.stringify(doc, null, 2)
  const wAny = window as any
  try {
    if (activeFileHandle && !forceSaveAs) {
      const writable = await activeFileHandle.createWritable()
      await writable.write(json)
      await writable.close()
      setFeedback(`Tersimpan langsung ke disk: ${activeFileName || activeFileHandle.name}`)
      return
    }
    if (typeof wAny.showSaveFilePicker === "function") {
      const slug = (doc.title || "proyek").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proyek"
      const handle = await wAny.showSaveFilePicker({
        suggestedName: `${slug}.ortho.json`,
        types: [{ description: "Ortho Floor Plan (.ortho.json)", accept: { "application/json": [".ortho.json", ".json"] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(json)
      await writable.close()
      activeFileHandle = handle
      activeFileName = handle.name || `${slug}.ortho.json`
      setFeedback(`Tersimpan langsung ke disk: ${activeFileName} (tekan Ctrl+S untuk timpa langsung).`)
      return
    }
  } catch (err: any) {
    if (err && err.name === "AbortError") return
  }
  downloadBlob(json, activeFileName || "proyek.ortho.json", "application/json")
  setFeedback(`Diunduh ke ${activeFileName || "proyek.ortho.json"}`)
}

async function openProjectFromDisk() {
  const wAny = window as any
  if (typeof wAny.showOpenFilePicker === "function") {
    try {
      const [handle] = await wAny.showOpenFilePicker({
        multiple: false,
        types: [{
          description: "Ortho Plan (.ortho.json) / AutoCAD DXF (.dxf)",
          accept: { "application/json": [".ortho.json", ".json"], "text/plain": [".dxf"] },
        }],
      })
      const file: File = await handle.getFile()
      const txt = await file.text()
      if (file.name.toLowerCase().endsWith(".dxf")) {
        activeFileHandle = null
        activeFileName = ""
        const imported = normalizeDoc(engine.importDxf(txt))
        clearSelection()
        commitDoc(imported, `Impor DXF '${file.name}' berhasil (${imported.walls.length} dinding).`)
        fitToView()
      } else {
        const parsed = normalizeDoc(JSON.parse(txt) as PlanDoc)
        activeFileHandle = handle
        activeFileName = file.name
        clearSelection()
        commitDoc(parsed, `Membuka ${file.name} (Ctrl+S aktif untuk simpan langsung ke file ini).`)
        fitToView()
      }
      return
    } catch (err: any) {
      if (err && err.name === "AbortError") return
    }
  }
  $("file-open-input").click()
}

function setFeedback(msg: string, isErr = false) {
  const el = $("cmd-feedback")
  el.textContent = msg
  el.style.color = isErr ? "#E63312" : "#5C5C57"
}

function pushUndoSnapshot(prev: PlanDoc) {
  undoStack.push(prev)
  if (undoStack.length > 60) undoStack.shift()
  redoStack.length = 0
}

function commitDoc(next: PlanDoc, message?: string) {
  if (readOnlyShareMode) {
    setFeedback("Mode Pratinjau Klien (Read-Only): klik 'Duplikat & Edit' untuk mengubah denah.", true)
    return
  }
  pushUndoSnapshot(structuredClone(doc))
  doc = next
  recomputeAndRender()
  if (message) setFeedback(message)
}

function runCmd(cmd: any): boolean {
  if (readOnlyShareMode) {
    setFeedback("Mode Pratinjau Klien (Read-Only): klik 'Duplikat & Edit' terlebih dahulu.", true)
    return false
  }
  const res = engine.apply(doc, cmd)
  if (!res.ok) {
    setFeedback(res.message, true)
    return false
  }
  commitDoc(res.doc, res.message)
  return true
}

function normalizeDoc(raw: PlanDoc): PlanDoc {
  if (!Array.isArray(raw.columns)) raw.columns = []
  if (!Array.isArray(raw.manual_dims)) raw.manual_dims = []
  if (!Array.isArray(raw.notes)) raw.notes = []
  if (!Array.isArray(raw.price_overrides)) raw.price_overrides = []
  if (!Array.isArray(raw.mep_nodes)) raw.mep_nodes = []
  if (!Array.isArray(raw.mep_runs)) raw.mep_runs = []
  if (!Array.isArray(raw.custom_solids)) raw.custom_solids = []
  if (!Array.isArray(raw.floors)) raw.floors = []
  for (const fl of raw.floors) {
    if (!Array.isArray(fl.custom_solids)) fl.custom_solids = []
  }
  if (!Array.isArray(raw.lot_polygon)) raw.lot_polygon = []
  if (typeof raw.active_floor !== "number") raw.active_floor = 0
  if (!raw.floor_name) raw.floor_name = "Lantai 1"
  if (typeof raw.floor_elevation_mm !== "number") raw.floor_elevation_mm = 0
  if (!raw.roof_style) raw.roof_style = "pelana"
  if (!raw.roof_finish) raw.roof_finish = "terracotta"
  return raw
}

function loadSavedProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem("ortho_workspace_projects_v1")
    return raw ? (JSON.parse(raw) as SavedProject[]) : []
  } catch { return [] }
}
function saveSavedProjects(list: SavedProject[]) {
  try { localStorage.setItem("ortho_workspace_projects_v1", JSON.stringify(list)) } catch {}
}
function loadRevisions(): ProjectRevision[] {
  try {
    const raw = localStorage.getItem("ortho_revisions_v1")
    return raw ? (JSON.parse(raw) as ProjectRevision[]) : []
  } catch { return [] }
}
function saveRevisions(list: ProjectRevision[]) {
  try { localStorage.setItem("ortho_revisions_v1", JSON.stringify(list)) } catch {}
}
function loadCustomBlocks(): CustomBlock[] {
  try {
    const raw = localStorage.getItem("ortho_custom_blocks_v1")
    return raw ? (JSON.parse(raw) as CustomBlock[]) : []
  } catch { return [] }
}
function saveCustomBlocks(list: CustomBlock[]) {
  try { localStorage.setItem("ortho_custom_blocks_v1", JSON.stringify(list)) } catch {}
}

function renderCustomBlocksPanel() {
  const el = document.getElementById("custom-blocks-list")
  if (!el) return
  if (customBlocks.length === 0) {
    el.innerHTML = ""
    return
  }
  el.innerHTML = customBlocks.map(b => `
    <span class="custom-block-chip mono">
      <button type="button" class="cb-stamp" data-cbid="${b.id}" title="Tempelkan modul kustom '${b.name}'">+ ${b.name}</button>
      <button type="button" class="cb-del" data-cbdel="${b.id}" title="Hapus modul kustom">x</button>
    </span>
  `).join("")
  el.querySelectorAll<HTMLButtonElement>(".cb-stamp").forEach(btn => {
    btn.onclick = () => {
      fixtureKind = `custom:${btn.dataset.cbid}`
      setViewMode("2d")
      setTool("fixture")
      setFeedback(`Klik di kanvas untuk menempelkan ${btn.textContent?.trim()}.`)
    }
  })
  el.querySelectorAll<HTMLButtonElement>(".cb-del").forEach(btn => {
    btn.onclick = () => {
      customBlocks = customBlocks.filter(x => x.id !== btn.dataset.cbdel)
      saveCustomBlocks(customBlocks)
      renderCustomBlocksPanel()
    }
  })
}

function saveSelectionAsCustomBlock() {
  if (multiCount() === 0) return
  const pts: PtMm[] = []
  const selWalls: CustomBlock["walls"] = []
  const selFix: CustomBlock["fixtures"] = []
  const selCols: CustomBlock["columns"] = []
  const selMep: CustomBlock["mep_nodes"] = []

  for (const wid of multiWalls) {
    const w = doc.walls.find(x => x.id === wid)
    const va = w && doc.vertices.find(v => v.id === w.a)
    const vb = w && doc.vertices.find(v => v.id === w.b)
    if (w && va && vb) {
      pts.push(va.pos, vb.pos)
      selWalls.push({ a: { ...va.pos }, b: { ...vb.pos }, thickness_mm: w.thickness_mm, height_mm: w.height_mm, kind: w.kind, finish: w.finish })
    }
  }
  for (const fid of multiFixtures) {
    const f = doc.fixtures.find(x => x.id === fid)
    if (f) {
      pts.push(f.pos)
      selFix.push({ pos: { ...f.pos }, width_mm: f.width_mm, depth_mm: f.depth_mm, rot_deg: f.rot_deg, label: f.label, kind: f.kind })
    }
  }
  for (const cid of multiColumns) {
    const c = doc.columns.find(x => x.id === cid)
    if (c) {
      pts.push(c.pos)
      selCols.push({ pos: { ...c.pos }, width_mm: c.width_mm, depth_mm: c.depth_mm, height_mm: c.height_mm, kind: c.kind })
    }
  }
  for (const mid of multiMepNodes) {
    const m = doc.mep_nodes.find(x => x.id === mid)
    if (m) {
      pts.push(m.pos)
      selMep.push({ pos: { ...m.pos }, kind: m.kind, circuit: m.circuit })
    }
  }
  if (pts.length === 0) return
  const minX = Math.min(...pts.map(p => p.x))
  const minY = Math.min(...pts.map(p => p.y))
  const block: CustomBlock = {
    id: `cb_${Date.now()}`,
    name: `Blok ${customBlocks.length + 1}`,
    walls: selWalls.map(w => ({ ...w, a: { x: w.a.x - minX, y: w.a.y - minY }, b: { x: w.b.x - minX, y: w.b.y - minY } })),
    fixtures: selFix.map(f => ({ ...f, pos: { x: f.pos.x - minX, y: f.pos.y - minY } })),
    columns: selCols.map(c => ({ ...c, pos: { x: c.pos.x - minX, y: c.pos.y - minY } })),
    mep_nodes: selMep.map(m => ({ ...m, pos: { x: m.pos.x - minX, y: m.pos.y - minY } })),
  }
  customBlocks.push(block)
  saveCustomBlocks(customBlocks)
  renderCustomBlocksPanel()
  switchTab("props")
  setFeedback(`Modul kustom '${block.name}' disimpan (${selWalls.length} dinding, ${selFix.length} furnitur, ${selCols.length} kolom, ${selMep.length} MEP).`)
}

function stampCustomBlock(block: CustomBlock, origin: PtMm) {
  if (readOnlyShareMode) {
    setFeedback("Mode Pratinjau Read-Only: klik 'Duplikat & Edit' untuk mengubah denah.", true)
    return
  }
  let cur = structuredClone(doc)
  let okAny = false
  for (const w of block.walls) {
    const res = engine.apply(cur, {
      AddWall: {
        a: { x: origin.x + w.a.x, y: origin.y + w.a.y },
        b: { x: origin.x + w.b.x, y: origin.y + w.b.y },
        thickness_mm: w.thickness_mm,
        height_mm: w.height_mm,
        kind: w.kind,
      },
    })
    if (res.ok) { cur = normalizeDoc(res.doc); okAny = true }
  }
  for (const f of block.fixtures) {
    const fPos = { x: origin.x + f.pos.x, y: origin.y + f.pos.y }
    const cat = resolveCatalogForFixture(f as any, assetCatalog)
    const chk = checkInteriorPlacement(cur, assetCatalog, {
      x_mm: fPos.x,
      y_mm: fPos.y,
      width_mm: f.width_mm || cat?.width_mm || 800,
      depth_mm: f.depth_mm || cat?.depth_mm || 600,
      height_mm: cat?.height_mm || 1000,
      mount_z_mm: cat?.mount_z_mm || 0,
      rot_deg: f.rot_deg,
      mount: cat?.mount ?? "floor",
      label: f.label || f.kind,
    })
    if (!chk.ok) {
      setFeedback(`AREA MERAH: Modul '${block.name}' dibatalkan karena '${f.label}' bertabrakan dengan ${chk.collidedLabel}.`, true)
      return
    }
    const prevMax = cur.fixtures.reduce((m, x) => Math.max(m, x.id), 0)
    const res = engine.apply(cur, {
      PlaceFixture: {
        pos: fPos,
        width_mm: f.width_mm,
        depth_mm: f.depth_mm,
        rot_deg: f.rot_deg,
        label: f.label,
        kind: f.kind,
      },
    })
    if (res.ok) {
      cur = normalizeDoc(res.doc)
      if ((f as any).asset_id) {
        const added = cur.fixtures.find(x => x.id > prevMax)
        if (added) {
          const ar = engine.apply(cur, { SetFixtureAsset: { fixture_id: added.id, asset_id: (f as any).asset_id } })
          if (ar.ok) cur = normalizeDoc(ar.doc)
        }
      }
      okAny = true
    }
  }
  for (const c of block.columns) {
    const res = engine.apply(cur, {
      PlaceColumn: { pos: { x: origin.x + c.pos.x, y: origin.y + c.pos.y }, kind: c.kind },
    })
    if (res.ok) { cur = normalizeDoc(res.doc); okAny = true }
  }
  for (const m of block.mep_nodes) {
    const res = engine.apply(cur, {
      PlaceMepNode: { pos: { x: origin.x + m.pos.x, y: origin.y + m.pos.y }, kind: m.kind, circuit: m.circuit },
    })
    if (res.ok) { cur = normalizeDoc(res.doc); okAny = true }
  }
  if (okAny) {
    commitDoc(cur, `Modul kustom '${block.name}' ditempelkan.`)
  }
}

function multiCount(): number {
  return multiWalls.size + multiFixtures.size + multiColumns.size + multiNotes.size + multiMepNodes.size
}

function clearMultiSelection() {
  multiWalls.clear()
  multiFixtures.clear()
  multiColumns.clear()
  multiNotes.clear()
  multiMepNodes.clear()
}

function runMultiTransform(mode: "move" | "copy" | "rotate" | "array" | "delete", rotDeg = 0, count = 1) {
  if (multiCount() === 0) return
  const cmd = {
    TransformSelection: {
      wall_ids: Array.from(multiWalls),
      fixture_ids: Array.from(multiFixtures),
      column_ids: Array.from(multiColumns),
      note_ids: Array.from(multiNotes),
      mep_node_ids: Array.from(multiMepNodes),
      mode,
      dx: Math.round(multiDxCm * 10),
      dy: Math.round(multiDyCm * 10),
      rot_deg: rotDeg,
      count,
    },
  }
  if (mode !== "delete" && multiFixtures.size > 0) {
    const prevIds = new Set(doc.fixtures.map(f => f.id))
    const preview = engine.apply(doc, cmd)
    if (preview.ok) {
      const nd = normalizeDoc(preview.doc)
      const checkIds = new Set<number>(Array.from(multiFixtures))
      for (const f of nd.fixtures) if (!prevIds.has(f.id)) checkIds.add(f.id)
      const err = findFixtureOverlapInDoc(nd, assetCatalog, checkIds)
      if (err) {
        setFeedback(`AREA MERAH: Transformasi dibatalkan (${err}).`, true)
        return
      }
    }
  }
  const ok = runCmd(cmd)
  if (ok && mode === "delete") {
    clearMultiSelection()
  }
  renderToolOptions()
  renderCanvas()
}

function clearSelection() {
  selectedWallId = null
  selectedOpeningId = null
  selectedFixtureId = null
  selectedColumnId = null
  selectedNoteId = null
  selectedManualDimId = null
  selectedMepNodeId = null
  selectedMepRunId = null
  selectedRoomId = null
  selectedCustomSolidId = null
  clearMultiSelection()
  syncEntityEditors()
  renderToolOptions()
}

function selectEntity(kind: "wall" | "opening" | "fixture" | "room" | "column" | "note" | "dim" | "mep_node" | "mep_run" | "custom_solid", id: number, openPropsTab = true) {
  selectedWallId = kind === "wall" ? id : null
  selectedOpeningId = kind === "opening" ? id : null
  selectedFixtureId = kind === "fixture" ? id : null
  selectedColumnId = kind === "column" ? id : null
  selectedNoteId = kind === "note" ? id : null
  selectedManualDimId = kind === "dim" ? id : null
  selectedMepNodeId = kind === "mep_node" ? id : null
  selectedMepRunId = kind === "mep_run" ? id : null
  selectedRoomId = kind === "room" ? id : null
  selectedCustomSolidId = kind === "custom_solid" ? id : null
  syncEntityEditors()
  if (openPropsTab && (kind === "wall" || kind === "opening" || kind === "fixture" || kind === "room" || kind === "custom_solid")) switchTab("props")
  renderCanvas()
}

function fitToView() {
  const rect = canvas.getBoundingClientRect()
  const b = snap.bounds
  const wMm = Math.max(2000, b.max_x - b.min_x + 3600)
  const hMm = Math.max(2000, b.max_y - b.min_y + 3600)
  zoom = Math.min(rect.width / wMm, rect.height / hMm) * 0.88
  const midX = (b.min_x + b.max_x) * 0.5
  const midY = (b.min_y + b.max_y) * 0.5
  camX = rect.width * 0.5 - midX * zoom
  camY = rect.height * 0.5 + midY * zoom
  renderCanvas()
}

function runMultiAlignDistribute(mode: "left" | "centerX" | "right" | "top" | "centerY" | "bottom" | "distX" | "distY") {
  type Movable = { kind: "fixture" | "column"; id: number; x: number; y: number }
  const items: Movable[] = []
  for (const fid of multiFixtures) {
    const f = doc.fixtures.find(x => x.id === fid)
    if (f) items.push({ kind: "fixture", id: fid, x: f.pos.x, y: f.pos.y })
  }
  for (const cid of multiColumns) {
    const c = doc.columns.find(x => x.id === cid)
    if (c) items.push({ kind: "column", id: cid, x: c.pos.x, y: c.pos.y })
  }
  if (items.length < 2) {
    setFeedback("Pilih minimal 2 furnitur/kolom untuk meratakan (Align).", true)
    return
  }
  if ((mode === "distX" || mode === "distY") && items.length < 3) {
    setFeedback("Pilih minimal 3 furnitur/kolom untuk sebar merata (Distribute).", true)
    return
  }
  const minX = Math.min(...items.map(i => i.x))
  const maxX = Math.max(...items.map(i => i.x))
  const minY = Math.min(...items.map(i => i.y))
  const maxY = Math.max(...items.map(i => i.y))
  const midX = Math.round((minX + maxX) * 0.5)
  const midY = Math.round((minY + maxY) * 0.5)

  const targets = new Map<string, { x: number; y: number }>()
  if (mode === "distX") {
    const sorted = [...items].sort((a, b) => a.x - b.x)
    const step = (sorted[sorted.length - 1].x - sorted[0].x) / (sorted.length - 1)
    sorted.forEach((it, idx) => targets.set(`${it.kind}:${it.id}`, { x: Math.round(sorted[0].x + idx * step), y: it.y }))
  } else if (mode === "distY") {
    const sorted = [...items].sort((a, b) => a.y - b.y)
    const step = (sorted[sorted.length - 1].y - sorted[0].y) / (sorted.length - 1)
    sorted.forEach((it, idx) => targets.set(`${it.kind}:${it.id}`, { x: it.x, y: Math.round(sorted[0].y + idx * step) }))
  } else {
    for (const it of items) {
      let nx = it.x, ny = it.y
      if (mode === "left") nx = minX
      else if (mode === "centerX") nx = midX
      else if (mode === "right") nx = maxX
      else if (mode === "top") ny = maxY
      else if (mode === "centerY") ny = midY
      else if (mode === "bottom") ny = minY
      targets.set(`${it.kind}:${it.id}`, { x: nx, y: ny })
    }
  }

  let nextDoc = structuredClone(doc)
  for (const it of items) {
    const t = targets.get(`${it.kind}:${it.id}`)
    if (!t) continue
    if (it.kind === "fixture") {
      const f = nextDoc.fixtures.find(x => x.id === it.id)
      if (!f) continue
      const r = engine.apply(nextDoc, { MoveFixture: { fixture_id: f.id, to: { x: t.x, y: t.y }, rot_deg: f.rot_deg } })
      if (r.ok) nextDoc = normalizeDoc(r.doc)
    } else {
      const c = nextDoc.columns.find(x => x.id === it.id)
      if (c) {
        c.pos = { x: t.x, y: t.y }
        nextDoc.rev += 1
      }
    }
  }
  const labels: Record<string, string> = {
    left: "Rata Kiri", centerX: "Rata Tengah X", right: "Rata Kanan",
    top: "Rata Atas", centerY: "Rata Tengah Y", bottom: "Rata Bawah",
    distX: "Sebar Merata X", distY: "Sebar Merata Y",
  }
  commitDoc(nextDoc, `${labels[mode]} diterapkan ke ${items.length} elemen (bisa Undo Ctrl+Z).`)
}

function setTool(next: Tool) {
  if (next !== "select") lastUsedDrawTool = next
  tool = next
  wallAnchor = null
  rectStart = null
  dimStart = null
  mepRunStart = null
  filletFirstWallId = null
  dynamicInput = ""
  measureStart = null
  offsetSourceWallId = null
  draggingVertexId = null
  draggingLotVertexIdx = null
  draggingFixtureId = null
  dragInitialDoc = null
  if (next !== "select") clearSelection()
  document.querySelectorAll<HTMLButtonElement>(".tool-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tool === next)
  })
  renderToolOptions()
  renderCanvas()
}

function cycleDoorSwing() {
  if (!doorSwingLeft && !doorSwingOut) doorSwingLeft = true
  else if (doorSwingLeft && !doorSwingOut) { doorSwingLeft = false; doorSwingOut = true }
  else if (!doorSwingLeft && doorSwingOut) doorSwingLeft = true
  else { doorSwingLeft = false; doorSwingOut = false }
  renderCanvas()
}

function setViewMode(next: "2d" | "elev" | "iso" | "3d" | "split") {
  const prev = viewMode
  viewMode = next
  $("view-2d").classList.toggle("active", viewMode === "2d")
  $("view-elev").classList.toggle("active", viewMode === "elev")
  $("view-iso").classList.toggle("active", viewMode === "iso")
  $("view-3d").classList.toggle("active", viewMode === "3d")
  document.getElementById("view-split")?.classList.toggle("active", viewMode === "split")
  $("layer-vis-strip").classList.toggle("hidden", !is2DVisible())
  const stage = document.getElementById("viewport-stage")
  const resizer = document.getElementById("split-resizer")
  const c2d = $("cad-canvas")
  const c3d = $("cad-canvas-3d")
  stage?.classList.toggle("split-active", viewMode === "split")
  if (stage && viewMode === "split") stage.style.setProperty("--split-pct", `${splitRatioPct}%`)
  resizer?.classList.toggle("hidden", viewMode !== "split")

  if (viewMode === "3d") {
    c2d.classList.add("hidden")
    c3d.classList.remove("hidden")
    ensureViewer3dSynced()
    if (viewer3d) {
      viewer3d.blueprintMode = blueprintViewMode
      if (blueprintViewMode) syncXrayForViewer3D()
      viewer3d.render()
    }
  } else if (viewMode === "split") {
    c2d.classList.remove("hidden")
    c3d.classList.remove("hidden")
    ensureViewer3dSynced()
    if (viewer3d) {
      viewer3d.blueprintMode = blueprintViewMode
      if (blueprintViewMode) syncXrayForViewer3D()
      viewer3d.render()
    }
  } else {
    c3d.classList.add("hidden")
    document.getElementById("cad-canvas-3d-hud")?.classList.add("hidden")
    document.getElementById("walk-minimap-wrap")?.classList.add("hidden")
    document.body.classList.remove("walk-minimap-open")
    c2d.classList.remove("hidden")
    $("v3d-mat-bar").classList.add("hidden")
    viewer3d?.stopLoop()
  }
  if (viewMode === "iso") {
    isoPanX = 0
    isoPanY = 0
  }
  syncSplitCompareOverlay()
  renderToolOptions()
  if (viewMode === "split" && prev !== "split") {
    fitToView()
    setFeedback("Mode Layar Belah 2D+3D aktif: gambar di kiri (2D), lihat perubahan 3D PBR/Blueprint langsung di kanan.")
  } else {
    renderCanvas()
  }
}

function syncSplitCompareOverlay() {
  const ov = document.getElementById("v3d-split-overlay")
  const clip = document.getElementById("v3d-split-clip")
  const imgA = document.getElementById("v3d-split-img-a") as HTMLImageElement | null
  const divider = document.getElementById("v3d-split-divider")
  const range = document.getElementById("v3d-split-range") as HTMLInputElement | null
  if (!ov || !clip || !imgA || !divider || !range) return
  const show = viewMode === "3d" && splitCompare3DActive && !!splitCompare3DSnapA
  ov.classList.toggle("hidden", !show)
  if (!show) return
  if (imgA.src !== splitCompare3DSnapA) imgA.src = splitCompare3DSnapA!
  const pct = Math.max(5, Math.min(95, Number(range.value) || 50))
  clip.style.width = `${pct}%`
  imgA.style.width = `${(10000 / pct).toFixed(2)}%`
  divider.style.left = `${pct}%`
}

let picked3DTarget:
  | { kind: "wall"; wallId: number; floorIdx: number; floorName: string; finish: string }
  | { kind: "fixture"; fixtureId: number; floorIdx: number; floorName: string; label: string; rotDeg: number }
  | { kind: "custom_solid"; solidId: number; floorIdx: number; floorName: string; label: string }
  | { kind: "room"; roomId: number; roomName: string; floorSku: string; centroid: PtMm; floorIdx: number }
  | { kind: "roof" }
  | null = null

function intersectRayBox(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  minX: number, maxX: number,
  minY: number, maxY: number,
  minZ: number, maxZ: number,
): number | null {
  let tmin = 0.05
  let tmax = 200.0
  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ]
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-7) {
      if (o < lo || o > hi) return null
    } else {
      let t1 = (lo - o) / d
      let t2 = (hi - o) / d
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
      tmin = Math.max(tmin, t1)
      tmax = Math.min(tmax, t2)
      if (tmin > tmax) return null
    }
  }
  return tmin
}

function handlePick3DRay(origin: [number, number, number], dir: [number, number, number]) {
  // Interactive 3D Door Open/Close Toggle when clicking a door in 3D PBR / Walk View (#103)
  if (viewer3d && !brush3DMode && !measure3DMode && !viewer3d.blueprintMode && !viewer3d.xrayMode) {
    const toggled = viewer3d.tryToggleDoorByRay(origin, dir)
    if (toggled) {
      setFeedback(`Pintu ${toggled.code} ${toggled.open ? "dibuka" : "ditutup"} (klik lagi untuk ubah).`)
      return
    }
  }
  const [ox, oy, oz] = origin
  const [dx, dy, dz] = dir
  let bestT = Infinity
  let bestHit: typeof picked3DTarget = null

  const floors = doc.floors && doc.floors.length > 1
    ? doc.floors.map((fl, idx) => idx === doc.active_floor
      ? { name: doc.floor_name, elev: doc.floor_elevation_mm, walls: doc.walls, vertices: doc.vertices, fixtures: doc.fixtures, custom_solids: doc.custom_solids || [], idx }
      : { name: fl.name, elev: fl.elevation_mm, walls: fl.walls, vertices: fl.vertices, fixtures: fl.fixtures, custom_solids: fl.custom_solids || [], idx })
    : [{ name: doc.floor_name || "Lantai 1", elev: doc.floor_elevation_mm || 0, walls: doc.walls, vertices: doc.vertices, fixtures: doc.fixtures, custom_solids: doc.custom_solids || [], idx: 0 }]

  let roofMinX = Infinity, roofMaxX = -Infinity, roofMinZ = Infinity, roofMaxZ = -Infinity, roofTopY = 3.2

  for (const fl of floors) {
    const z0 = fl.elev * 0.001
    // Test Custom 3D Solids first so user-crafted canopies/pillars/arches/slats/niches can be picked & edited directly in 3D (#076)
    for (const cs of fl.custom_solids) {
      const hw = Math.max(0.16, cs.width_mm * 0.0005)
      const hd = Math.max(0.16, cs.depth_mm * 0.0005)
      const ch = Math.max(0.12, cs.height_mm * 0.001)
      const cy0 = z0 + cs.z_mm * 0.001
      const cx = cs.pos.x * 0.001, cz = -cs.pos.y * 0.001
      const rad = (cs.rot_deg * Math.PI) / 180
      const c = Math.cos(rad), s = Math.sin(rad)
      const rx = ox - cx, rz = oz - cz
      const lx = rx * c - rz * s, lz = rx * s + rz * c
      const ldx = dx * c - dz * s, ldz = dx * s + dz * c
      const csHit = intersectRayBox(lx, oy, lz, ldx, dy, ldz, -hw, hw, cy0, cy0 + ch, -hd, hd)
      if (csHit !== null && csHit < bestT) {
        bestT = csHit
        bestHit = { kind: "custom_solid", solidId: cs.id, floorIdx: fl.idx, floorName: fl.name, label: cs.label }
      }
    }
    // Test 1:1 3D Fixtures first (click sofa/bed/kitchen/car directly in 3D to rotate/nudge/delete!)
    for (const f of fl.fixtures) {
      const cat = resolveCatalogForFixture(f, assetCatalog)
      const eff = effectiveFootprintMm(f, cat)
      const hw = Math.max(0.22, eff.width_mm * 0.0005)
      const hd = Math.max(0.22, eff.depth_mm * 0.0005)
      const fh = Math.max(0.55, (cat?.height_mm || 1100) * 0.001)
      const fy0 = z0 + ((cat?.mount_z_mm || 0) * 0.001)
      const fx = f.pos.x * 0.001, fz = -f.pos.y * 0.001
      const rad = (f.rot_deg * Math.PI) / 180
      const c = Math.cos(rad), s = Math.sin(rad)
      const rx = ox - fx, rz = oz - fz
      const lx = rx * c - rz * s, lz = rx * s + rz * c
      const ldx = dx * c - dz * s, ldz = dx * s + dz * c
      const fHit = intersectRayBox(lx, oy, lz, ldx, dy, ldz, -hw, hw, fy0, fy0 + fh, -hd, hd)
      if (fHit !== null && fHit < bestT) {
        bestT = fHit
        bestHit = { kind: "fixture", fixtureId: f.id, floorIdx: fl.idx, floorName: fl.name, label: f.label || f.kind, rotDeg: f.rot_deg }
      }
    }
    for (const w of fl.walls) {
      if (w.kind === "SiteBoundary") continue
      const va = fl.vertices.find(v => v.id === w.a)
      const vb = fl.vertices.find(v => v.id === w.b)
      if (!va || !vb) continue
      const ax = va.pos.x * 0.001, az = -va.pos.y * 0.001
      const bx = vb.pos.x * 0.001, bz = -vb.pos.y * 0.001
      roofMinX = Math.min(roofMinX, ax, bx); roofMaxX = Math.max(roofMaxX, ax, bx)
      roofMinZ = Math.min(roofMinZ, az, bz); roofMaxZ = Math.max(roofMaxZ, az, bz)
      const wh = (w.height_mm >= 1000 ? w.height_mm : 3200) * 0.001
      roofTopY = Math.max(roofTopY, z0 + wh)

      const vx = bx - ax, vz = bz - az
      const len = Math.hypot(vx, vz)
      if (len < 0.05) continue
      const tx = vx / len, tz = vz / len
      const nx = -tz, nz = tx
      const ht = Math.max(0.08, (w.thickness_mm || 150) * 0.0005 + 0.04)

      const rx = ox - ax, rz = oz - az
      const ou = rx * tx + rz * tz
      const ov = rx * nx + rz * nz
      const du = dx * tx + dz * tz
      const dv = dx * nx + dz * nz
      const hitT = intersectRayBox(ou, oy, ov, du, dy, dv, 0, len, z0, z0 + wh, -ht, ht)
      if (hitT !== null && hitT < bestT) {
        bestT = hitT
        bestHit = { kind: "wall", wallId: w.id, floorIdx: fl.idx, floorName: fl.name, finish: w.finish || "PlasterWhite" }
      }
    }
  }

  // Test roof prism if roof is visible
  if (viewer3d?.showRoof && (viewer3d?.cutawayLevel ?? 0) === 0 && Number.isFinite(roofMinX)) {
    const rT = intersectRayBox(
      ox, oy, oz, dx, dy, dz,
      roofMinX - 0.8, roofMaxX + 0.8,
      roofTopY - 0.1, roofTopY + 2.4,
      roofMinZ - 0.8, roofMaxZ + 0.8,
    )
    if (rT !== null && rT < bestT) {
      bestT = rT
      bestHit = { kind: "roof" }
    }
  }

  // Test room floor plane on active floor so user can click ANY room floor in 3D to swap floor material freely (#063)!
  if (dy < -1e-4) {
    const floorY = (doc.floor_elevation_mm || 0) * 0.001 + 0.015
    const ft = (floorY - oy) / dy
    if (ft > 0.05 && ft < bestT) {
      const wx = (ox + dx * ft) * 1000
      const wy = -(oz + dz * ft) * 1000
      const hitRoom = snap.rooms.find(r => r.polygon.length >= 3 && pointInPoly({ x: wx, y: wy }, r.polygon))
      if (hitRoom) {
        bestT = ft
        bestHit = {
          kind: "room",
          roomId: hitRoom.id,
          roomName: hitRoom.name,
          floorSku: hitRoom.floor_sku,
          centroid: hitRoom.centroid,
          floorIdx: doc.active_floor,
        }
      }
    }
  }

  // Interactive 3D Laser Measure Tool (#081): click point A -> click point B anywhere in 3D!
  if (measure3DMode) {
    let t = bestT
    if (!Number.isFinite(t) && Math.abs(dy) > 1e-4) {
      const floorY = (doc.floor_elevation_mm || 0) * 0.001
      const ft = (floorY - oy) / dy
      if (ft > 0.05 && ft < 140) t = ft
    }
    if (!Number.isFinite(t)) {
      setFeedback("UKUR 3D: Klik permukaan dinding, lantai, atap, atau furnitur untuk menentukan titik.", true)
      return
    }
    const hitPt: [number, number, number] = [ox + dx * t, oy + dy * t, oz + dz * t]
    if (!measure3DPtA || measure3DPtB) {
      measure3DPtA = hitPt
      measure3DPtB = null
      viewer3d?.setMeasureLine3D(measure3DPtA, null)
      setFeedback(`UKUR 3D Titik A: (${hitPt[0].toFixed(2)}m, ${(-hitPt[2]).toFixed(2)}m, Z=${hitPt[1].toFixed(2)}m). Klik titik B...`)
    } else {
      measure3DPtB = hitPt
      viewer3d?.setMeasureLine3D(measure3DPtA, measure3DPtB)
      const dxM = measure3DPtB[0] - measure3DPtA[0]
      const dyM = measure3DPtB[1] - measure3DPtA[1]
      const dzM = measure3DPtB[2] - measure3DPtA[2]
      const dist3d = Math.hypot(dxM, dyM, dzM)
      const distHoriz = Math.hypot(dxM, dzM)
      setFeedback(`HASIL UKUR 3D: Jarak ${dist3d.toFixed(2)} m (${Math.round(dist3d * 100)} cm) · Datar ${distHoriz.toFixed(2)} m · Beda Tinggi ΔZ ${Math.abs(dyM).toFixed(2)} m (Esc tutup).`)
    }
    return
  }

  // Interactive 3D Material Paint Brush & Eyedropper (#094): click walls/floors rapidly in 3D!
  if (brush3DMode) {
    if (!bestHit) {
      setFeedback("KUAS 3D: Arahkan dan klik langsung pada dinding atau lantai ruang di 3D.", true)
      return
    }
    if (brush3DEyedropper) {
      if (bestHit.kind === "wall") {
        const hasFl = doc.floors && doc.floors.length > 1 && bestHit.floorIdx !== doc.active_floor
        const flWalls = hasFl ? doc.floors[bestHit.floorIdx].walls : doc.walls
        const wObj = flWalls.find(x => x.id === bestHit!.wallId)
        brush3DTarget = "wall"
        brush3DWallFinish = wObj?.finish || bestHit.finish || "PlasterWhite"
        brush3DWallHex = wObj?.paint_rgb && wObj.paint_rgb > 0 ? rgbU32ToHex(wObj.paint_rgb) : ""
        brush3DEyedropper = false
        render3DMatBar()
        setFeedback(`Eyedropper: mengambil material Dinding #${bestHit.wallId} (${brush3DWallHex || brush3DWallFinish}).`)
      } else if (bestHit.kind === "room") {
        brush3DTarget = "floor"
        brush3DFloorSku = bestHit.floorSku || "floor_granit_60"
        brush3DEyedropper = false
        render3DMatBar()
        setFeedback(`Eyedropper: mengambil material lantai ${bestHit.roomName} (${brush3DFloorSku}).`)
      } else {
        setFeedback("Eyedropper: klik dinding atau lantai ruang untuk mengambil sampel material.", true)
      }
      return
    }
    if (bestHit.kind === "wall" && brush3DTarget === "wall") {
      const prevFloor = doc.active_floor
      let cur = structuredClone(doc)
      if (bestHit.floorIdx !== prevFloor && cur.floors.length > bestHit.floorIdx) {
        const sw1 = engine.apply(cur, { SwitchFloor: { floor_index: bestHit.floorIdx } })
        if (sw1.ok) cur = normalizeDoc(sw1.doc)
      }
      const cmd = brush3DWallHex
        ? { SetWallPaint: { wall_id: bestHit.wallId, paint_rgb: hexToRgbU32(brush3DWallHex) } }
        : { SetWallFinish: { wall_id: bestHit.wallId, finish: brush3DWallFinish } }
      const res = engine.apply(cur, cmd)
      if (res.ok) {
        cur = normalizeDoc(res.doc)
        if (bestHit.floorIdx !== prevFloor && cur.floors.length > prevFloor) {
          const sw2 = engine.apply(cur, { SwitchFloor: { floor_index: prevFloor } })
          if (sw2.ok) cur = normalizeDoc(sw2.doc)
        }
        commitDoc(cur, `Kuas 3D: Dinding #${bestHit.wallId} dicat ke ${brush3DWallHex || brush3DWallFinish} (3D + 2D + RAB sinkron).`)
        render3DMatBar()
      }
      return
    }
    if (bestHit.kind === "room" && brush3DTarget === "floor") {
      const rm = snap.rooms.find(r => r.id === bestHit!.roomId) || snap.rooms.find(r => r.name === bestHit!.roomName)
      if (rm) {
        runCmd({ SetRoomMeta: { point: rm.centroid, name: rm.name, floor_sku: brush3DFloorSku } })
        setFeedback(`Kuas 3D: Lantai ${rm.name} diubah ke ${brush3DFloorSku} (bebas kolisi, 3D + RAB sinkron).`)
        render3DMatBar()
      }
      return
    }
    setFeedback(
      brush3DTarget === "wall"
        ? "KUAS 3D (Dinding): klik dinding 3D untuk mengecat, atau ganti mode ke Lantai."
        : "KUAS 3D (Lantai): klik lantai ruang di 3D untuk mengganti material lantai.",
      true,
    )
    return
  }

  picked3DTarget = bestHit
  sync3DSelectedOverlay()
  render3DMatBar()
}

/** Capture 4 standard architectural client presentation angles in one automated pass (#094). */
function captureGallery4Angles(w = 960, h = 540): { title: string; slug: string; dataUrl: string }[] {
  ensureViewer3dSynced(false)
  if (!viewer3d) return []
  const prevState = viewer3d.getCameraState()
  const prevBp = viewer3d.blueprintMode
  const prevXray = viewer3d.xrayMode
  const prevCut = viewer3d.cutawayLevel
  const prevRoof = viewer3d.showRoof
  viewer3d.blueprintMode = false
  viewer3d.xrayMode = false
  viewer3d.cutawayLevel = 0
  viewer3d.showRoof = true

  const shots: { title: string; slug: string; dataUrl: string }[] = []
  try {
    const extPresets: [string, string, "exterior" | "angle34" | "birdeye"][] = [
      ["Fasad Hero", "fasad-hero", "exterior"],
      ["Sudut 3/4 Eksterior", "sudut-34", "angle34"],
      ["Bird-Eye Massa", "birdeye", "birdeye"],
    ]
    for (const [title, slug, key] of extPresets) {
      viewer3d.setCameraPreset(key)
      shots.push({ title, slug, dataUrl: viewer3d.capturePhotoPng(w, h) })
    }
    const livingRoom = (snap?.rooms || [])
      .filter(r => r.floor_sku !== "floor_void" && r.polygon.length >= 3 && r.area_mm2 >= 2_500_000)
      .sort((a, b) => b.area_mm2 - a.area_mm2)[0]
    if (livingRoom) {
      focusRoomCamera3D(livingRoom)
      shots.push({ title: `Interior: ${livingRoom.name}`, slug: "interior-utama", dataUrl: viewer3d.capturePhotoPng(w, h) })
    } else {
      viewer3d.setCameraPreset("rear")
      shots.push({ title: "Tampak Belakang", slug: "belakang", dataUrl: viewer3d.capturePhotoPng(w, h) })
    }
  } finally {
    viewer3d.blueprintMode = prevBp
    viewer3d.xrayMode = prevXray
    viewer3d.cutawayLevel = prevCut
    viewer3d.showRoof = prevRoof
    viewer3d.setCameraState({
      mode: prevState.mode,
      yaw: prevState.mode === "walk" ? prevState.walkYaw : prevState.yaw,
      pitch: prevState.mode === "walk" ? prevState.walkPitch : prevState.pitch,
      dist: prevState.dist,
      target: (prevState.mode === "walk" ? prevState.walkPos : prevState.target) as [number, number, number],
    })
  }
  return shots
}

function openGallery4Modal() {
  closeAllPopovers()
  lastGalleryShots = captureGallery4Angles(960, 540)
  const grid = document.getElementById("gallery-grid")
  if (!grid) return
  if (lastGalleryShots.length === 0) {
    setFeedback("WebGL 3D belum siap untuk merender galeri 4 sudut.", true)
    return
  }
  grid.innerHTML = lastGalleryShots.map((g, idx) => `
    <div class="gallery-card">
      <img src="${g.dataUrl}" alt="${g.title}" />
      <div class="gallery-card-foot mono">
        <span>${g.title}</span>
        <button type="button" class="btn-outline" data-gal-dl="${idx}">Unduh PNG</button>
      </div>
    </div>
  `).join("")
  grid.querySelectorAll<HTMLButtonElement>("[data-gal-dl]").forEach(btn => {
    btn.onclick = () => {
      const s = lastGalleryShots[Number(btn.dataset.galDl)]
      if (!s) return
      fetch(s.dataUrl).then(r => r.blob()).then(b => {
        downloadBlob(b, `ortho-render-${s.slug}.png`, "image/png")
      })
    }
  })
  $("gallery-modal").classList.remove("hidden")
  setFeedback("Galeri Render 4 Sudut selesai dibuat otomatis.")
}

async function exportGalleryContactSheetPng() {
  if (lastGalleryShots.length === 0) return
  const cw = 1920
  const ch = 1080
  const off = document.createElement("canvas")
  off.width = cw
  off.height = ch
  const octx = off.getContext("2d")
  if (!octx) return
  octx.fillStyle = "#F4F4F0"
  octx.fillRect(0, 0, cw, ch)
  const pad = 28
  const footH = 68
  const cellW = (cw - pad * 3) * 0.5
  const cellH = (ch - pad * 3 - footH) * 0.5

  for (let i = 0; i < Math.min(4, lastGalleryShots.length); i++) {
    const img = new Image()
    await new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); img.src = lastGalleryShots[i].dataUrl })
    const col = i % 2
    const row = Math.floor(i / 2)
    const x = pad + col * (cellW + pad)
    const y = pad + row * (cellH + pad)
    octx.drawImage(img, x, y, cellW, cellH)
    octx.strokeStyle = "#111111"
    octx.lineWidth = 2
    octx.strokeRect(x, y, cellW, cellH)
    octx.fillStyle = "rgba(17,17,17,0.86)"
    octx.fillRect(x, y + cellH - 30, 230, 30)
    octx.fillStyle = "#FFFFFF"
    octx.font = '700 13px "IBM Plex Mono", Consolas, monospace'
    octx.fillText(lastGalleryShots[i].title.toUpperCase(), x + 12, y + cellH - 10)
  }
  octx.fillStyle = "#111111"
  octx.fillRect(pad, ch - footH - 8, cw - pad * 2, footH - 6)
  octx.fillStyle = "#FFFFFF"
  octx.font = '700 18px "Inter", "Segoe UI", sans-serif'
  octx.fillText(`${doc.title}  |  ${(snap.rab.total_floor_m2_x100 / 100).toFixed(2)} m2  |  RAB ${snap.rab.total_formatted}`, pad + 18, ch - footH + 28)
  octx.fillStyle = "#D4D4CE"
  octx.font = '600 13px "IBM Plex Mono", Consolas, monospace'
  octx.textAlign = "right"
  octx.fillText("ORTHO STUDIO 3D PBR", cw - pad - 18, ch - footH + 28)

  const blob = await new Promise<Blob | null>(res => off.toBlob(res, "image/png"))
  if (blob) {
    downloadBlob(blob, "ortho-galeri-4-sudut-hd.png", "image/png")
    setFeedback("Lembar Kontak Galeri 4 Sudut HD (1920x1080 PNG) siap diunduh.")
  }
}

function sync3DSelectedOverlay() {
  if (!viewer3d || !is3DVisible()) return
  if (drag3DState) return
  if (picked3DTarget && picked3DTarget.kind === "fixture") {
    const fl = doc.floors && doc.floors.length > 1 && picked3DTarget.floorIdx !== doc.active_floor
      ? doc.floors[picked3DTarget.floorIdx]
      : { elevation_mm: doc.floor_elevation_mm || 0, fixtures: doc.fixtures }
    const f = fl.fixtures.find(x => x.id === picked3DTarget!.fixtureId)
    if (f) {
      const cat = resolveCatalogForFixture(f, assetCatalog)
      const eff = effectiveFootprintMm(f, cat)
      viewer3d.setFootprintOverlays([{
        x_m: f.pos.x * 0.001,
        y_m: ((fl.elevation_mm || 0) + (cat?.mount_z_mm || 0)) * 0.001,
        z_m: -f.pos.y * 0.001,
        w_m: eff.width_mm * 0.001,
        d_m: eff.depth_mm * 0.001,
        h_m: (cat?.height_mm || 950) * 0.001,
        rot_rad: (f.rot_deg * Math.PI) / 180,
        state: "selected",
      }])
      return
    }
  }
  viewer3d.setFootprintOverlays([])
}

function pushFootprintOverlays3D(cand: FootprintBox, check: CollisionCheckResult, floorElevMm: number) {
  if (!viewer3d) return
  const boxes: FootprintOverlay3D[] = check.occupied.map(occ => ({
    x_m: occ.x_mm * 0.001,
    y_m: (floorElevMm + occ.mount_z_mm) * 0.001,
    z_m: -occ.y_mm * 0.001,
    w_m: occ.width_mm * 0.001,
    d_m: occ.depth_mm * 0.001,
    h_m: Math.max(0.25, occ.height_mm * 0.001),
    rot_rad: (occ.rot_deg * Math.PI) / 180,
    state: "occupied",
  }))
  boxes.push({
    x_m: cand.x_mm * 0.001,
    y_m: (floorElevMm + cand.mount_z_mm) * 0.001,
    z_m: -cand.y_mm * 0.001,
    w_m: cand.width_mm * 0.001,
    d_m: cand.depth_mm * 0.001,
    h_m: Math.max(0.25, cand.height_mm * 0.001),
    rot_rad: (cand.rot_deg * Math.PI) / 180,
    state: check.ok ? "valid" : "blocked",
  })
  viewer3d.setFootprintOverlays(boxes)
}

function handleTryStart3DDrag(origin: [number, number, number], dir: [number, number, number]): boolean {
  if (readOnlyShareMode || !is3DVisible() || !picked3DTarget || picked3DTarget.kind !== "fixture") return false
  if (picked3DTarget.floorIdx !== doc.active_floor) return false
  const f = doc.fixtures.find(x => x.id === picked3DTarget!.fixtureId)
  if (!f) return false
  const cat = resolveCatalogForFixture(f, assetCatalog)
  const z0 = (doc.floor_elevation_mm || 0) * 0.001
  const hw = Math.max(0.25, (f.width_mm || 800) * 0.00055)
  const hd = Math.max(0.25, (f.depth_mm || 600) * 0.00055)
  const fh = Math.max(0.55, (cat?.height_mm || 1100) * 0.001)
  const fy0 = z0 + ((cat?.mount_z_mm || 0) * 0.001)
  const fx = f.pos.x * 0.001, fz = -f.pos.y * 0.001
  const rad = (f.rot_deg * Math.PI) / 180
  const c = Math.cos(rad), s = Math.sin(rad)
  const rx = origin[0] - fx, rz = origin[2] - fz
  const lx = rx * c - rz * s, lz = rx * s + rz * c
  const ldx = dir[0] * c - dir[2] * s, ldz = dir[0] * s + dir[2] * c
  const hit = intersectRayBox(lx, origin[1], lz, ldx, dir[1], ldz, -hw, hw, fy0, fy0 + fh, -hd, hd)
  if (hit === null) return false

  const mount = cat?.mount ?? "floor"
  const eff = effectiveFootprintMm(f, cat)
  const cand: FootprintBox = {
    x_mm: f.pos.x,
    y_mm: f.pos.y,
    width_mm: eff.width_mm,
    depth_mm: eff.depth_mm,
    height_mm: cat?.height_mm || 1000,
    mount_z_mm: cat?.mount_z_mm || 0,
    rot_deg: f.rot_deg,
    mount,
    label: f.label || cat?.name || f.kind,
    fixtureId: f.id,
  }
  const check = checkInteriorPlacement(doc, assetCatalog, cand, f.id)
  drag3DState = {
    fixtureId: f.id,
    floorIdx: doc.active_floor,
    floorElevMm: doc.floor_elevation_mm || 0,
    item: cat,
    width_mm: cand.width_mm,
    depth_mm: cand.depth_mm,
    height_mm: cand.height_mm,
    mount_z_mm: cand.mount_z_mm,
    mount,
    rot_deg: f.rot_deg,
    label: cand.label,
    origPos: { ...f.pos },
    curPos: { ...f.pos },
    check,
  }
  pushFootprintOverlays3D(cand, check, doc.floor_elevation_mm || 0)
  setFeedback(`Menggeser '${cand.label}' di 3D: Area Hijau = Kosong, Area Merah = Terisi.`)
  return true
}

function handleDrag3DMove(clientX: number, clientY: number) {
  if (!drag3DState || !viewer3d) return
  const floorY_m = (drag3DState.floorElevMm + drag3DState.mount_z_mm) * 0.001
  const hit = viewer3d.screenToWorldFloor(clientX, clientY, floorY_m)
  if (!hit) return
  let pos: PtMm = { x: Math.round(hit.x_mm / 50) * 50, y: Math.round(hit.y_mm / 50) * 50 }
  let rotDeg = drag3DState.rot_deg
  if (drag3DState.item?.wall_snap) {
    const snapped = snapAssetToArchitecture(doc, pos, drag3DState.item, rotDeg)
    if (snapped.snappedWall) {
      pos = snapped.pos
      rotDeg = snapped.rot_deg
    }
  } else {
    const aligned = snapAlignWithFurniture(doc, pos, drag3DState.fixtureId)
    pos = aligned.pos
  }
  const cand: FootprintBox = {
    x_mm: pos.x,
    y_mm: pos.y,
    width_mm: drag3DState.width_mm,
    depth_mm: drag3DState.depth_mm,
    height_mm: drag3DState.height_mm,
    mount_z_mm: drag3DState.mount_z_mm,
    rot_deg: rotDeg,
    mount: drag3DState.mount,
    label: drag3DState.label,
    fixtureId: drag3DState.fixtureId,
  }
  const check = checkInteriorPlacement(doc, assetCatalog, cand, drag3DState.fixtureId)
  drag3DState.curPos = pos
  drag3DState.rot_deg = rotDeg
  drag3DState.check = check
  viewer3d.setDragAssetOverride(drag3DState.fixtureId, {
    x_m: pos.x * 0.001,
    y_m: (drag3DState.floorElevMm + drag3DState.mount_z_mm) * 0.001,
    z_m: -pos.y * 0.001,
    rot_rad: (rotDeg * Math.PI) / 180,
  })
  pushFootprintOverlays3D(cand, check, drag3DState.floorElevMm)
  setFeedback(check.ok
    ? `AREA HIJAU${check.doorWarning ? ` (${check.doorWarning})` : " (Kosong)"}: lepas untuk memindahkan '${drag3DState.label}' (tekan R putar 90°, Shift+R 15°).`
    : `AREA MERAH: ${check.reason} (geser ke area hijau atau tekan R).`, !check.ok)
}

function handleDrag3DEnd() {
  if (!drag3DState || !viewer3d) return
  const st = drag3DState
  drag3DState = null
  viewer3d.setDragAssetOverride(null)
  viewer3d.setFootprintOverlays([])
  const movedDist = Math.hypot(st.curPos.x - st.origPos.x, st.curPos.y - st.origPos.y)
  if (movedDist < 20) {
    sync3DSelectedOverlay()
    return
  }
  if (!st.check.ok) {
    sync3DSelectedOverlay()
    setFeedback(`Dibatalkan (Area Merah): '${st.label}' tidak boleh menyatu dengan ${st.check.collidedLabel}.`, true)
    return
  }
  const res = engine.apply(doc, { MoveFixture: { fixture_id: st.fixtureId, to: st.curPos, rot_deg: st.rot_deg } })
  if (res.ok) {
    if (picked3DTarget && picked3DTarget.kind === "fixture" && picked3DTarget.fixtureId === st.fixtureId) {
      picked3DTarget = { ...picked3DTarget, rotDeg: st.rot_deg }
    }
    commitDoc(normalizeDoc(res.doc), `${st.label} dipindahkan di 3D (Area Hijau aman, 2D + 3D sinkron).`)
    sync3DSelectedOverlay()
    render3DMatBar()
  }
}

function render3DMatBar() {
  const bar = $("v3d-mat-bar")
  if (!is3DVisible() || (!picked3DTarget && !brush3DMode)) {
    bar.classList.add("hidden")
    return
  }
  bar.classList.remove("hidden")
  if (brush3DMode) {
    const wallFinishes: [string, string][] = [
      ["PlasterWhite", "Putih"],
      ["WarmCream", "Cream"],
      ["ExposedConcrete", "Beton"],
      ["TerracottaBrick", "Bata"],
      ["WoodSlats", "Kayu"],
      ["FlutedPanel", "Fluted"],
      ["AndesiteStone", "Andesit"],
    ]
    const floorOpts: [string, string][] = [
      ["floor_granit_60", "Granit 60"],
      ["floor_parket_oak", "Parket Oak"],
      ["floor_vinyl_spc", "Vinyl SPC"],
      ["floor_terrazzo", "Terrazzo"],
      ["floor_travertine", "Travertine"],
      ["floor_keramik_km_30", "Keramik KM"],
      ["floor_teras_batu", "Batu Teras"],
    ]
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span class="btn-with-ico">${ico("brush3d", 13)} <span>KUAS MATERIAL 3D · ${brush3DEyedropper ? "EYEDROPPER (KLIK SAMPEL)" : `KLIK ${brush3DTarget === "wall" ? "DINDING" : "LANTAI"} BERUNTUN`}</span></span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup Kuas 3D" title="Tutup Kuas 3D (Esc)">×</button>
      </div>
      <div class="v3d-mat-row mono">
        <button id="v3d-brush-wall" type="button" class="v3d-fin-btn btn-with-ico ${brush3DTarget === "wall" ? "active" : ""}">${ico("building", 12)} <span>Cat Dinding</span></button>
        <button id="v3d-brush-floor" type="button" class="v3d-fin-btn btn-with-ico ${brush3DTarget === "floor" ? "active" : ""}">${ico("layerGrid", 12)} <span>Ganti Lantai</span></button>
        <button id="v3d-brush-eye" type="button" class="v3d-fin-btn btn-with-ico ${brush3DEyedropper ? "active" : ""}" title="Ambil material dari dinding atau lantai yang diklik">${ico("eyedropper", 12)} <span>Ambil</span></button>
      </div>
      ${brush3DTarget === "wall" ? `
        <div class="v3d-mat-row mono" style="margin-top:2px">
          ${wallFinishes.map(([k, lbl]) => `<button type="button" class="v3d-fin-btn ${!brush3DWallHex && brush3DWallFinish === k ? "active" : ""}" data-brush-wfin="${k}">${lbl}</button>`).join("")}
          <label class="v3d-fin-btn ${brush3DWallHex ? "active" : ""}" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer" title="Cat warna bebas untuk Kuas 3D">
            <span>RGB</span>
            <input id="v3d-brush-color" type="color" value="${brush3DWallHex || "#E8D9C2"}" style="width:18px;height:14px;border:0;padding:0;background:none;cursor:pointer" aria-label="Warna cat kuas 3D" />
          </label>
        </div>
      ` : `
        <div class="v3d-mat-row mono" style="margin-top:2px">
          ${floorOpts.map(([sku, lbl]) => `<button type="button" class="v3d-fin-btn ${brush3DFloorSku === sku ? "active" : ""}" data-brush-fsku="${sku}">${lbl}</button>`).join("")}
        </div>
      `}
    `
    $("v3d-brush-wall").onclick = () => { brush3DTarget = "wall"; brush3DEyedropper = false; render3DMatBar() }
    $("v3d-brush-floor").onclick = () => { brush3DTarget = "floor"; brush3DEyedropper = false; render3DMatBar() }
    $("v3d-brush-eye").onclick = () => {
      brush3DEyedropper = !brush3DEyedropper
      render3DMatBar()
      setFeedback(brush3DEyedropper ? "Eyedropper aktif: klik dinding atau lantai di 3D untuk mengambil sampel." : "Eyedropper ditutup.")
    }
    bar.querySelectorAll<HTMLButtonElement>("[data-brush-wfin]").forEach(b => {
      b.onclick = () => { brush3DWallFinish = b.dataset.brushWfin!; brush3DWallHex = ""; brush3DEyedropper = false; render3DMatBar() }
    })
    const cInp = document.getElementById("v3d-brush-color") as HTMLInputElement | null
    if (cInp) cInp.onchange = () => { brush3DWallHex = cInp.value.toUpperCase(); brush3DEyedropper = false; render3DMatBar() }
    bar.querySelectorAll<HTMLButtonElement>("[data-brush-fsku]").forEach(b => {
      b.onclick = () => { brush3DFloorSku = b.dataset.brushFsku!; brush3DEyedropper = false; render3DMatBar() }
    })
    $("v3d-mat-close").onclick = () => { brush3DMode = false; brush3DEyedropper = false; renderToolOptions(); render3DMatBar() }
    return
  }
  if (picked3DTarget.kind === "fixture") {
    const target = picked3DTarget
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span>3D ASET 1:1 · ${target.label} (${target.rotDeg}°)</span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup" title="Tutup (Esc)">×</button>
      </div>
      <div class="mono" style="font-size:9.5px;color:var(--muted)">Seret langsung objek di lantai 3D (Hijau = Kosong, Merah = Terisi)</div>
      <div class="v3d-mat-row mono">
        <button id="v3d-fix-rot15" type="button" class="v3d-fin-btn">+15°</button>
        <button id="v3d-fix-rot45" type="button" class="v3d-fin-btn">+45°</button>
        <button id="v3d-fix-rot" type="button" class="v3d-fin-btn">+90°</button>
        <button id="v3d-fix-l" type="button" class="v3d-fin-btn" title="Geser Kiri 25cm">Kiri</button>
        <button id="v3d-fix-r" type="button" class="v3d-fin-btn" title="Geser Kanan 25cm">Kanan</button>
        <button id="v3d-fix-u" type="button" class="v3d-fin-btn" title="Geser Atas 25cm">Atas</button>
        <button id="v3d-fix-d" type="button" class="v3d-fin-btn" title="Geser Bawah 25cm">Bawah</button>
        <button id="v3d-fix-dup" type="button" class="v3d-fin-btn">Duplikat</button>
        <button id="v3d-fix-del" type="button" class="v3d-fin-btn" style="color:var(--accent-fg)">Hapus</button>
      </div>
    `
    const runOnFixtureFloor = (fn: (cur: PlanDoc) => PlanDoc | null, msg: string) => {
      const prevFloor = doc.active_floor
      let cur = structuredClone(doc)
      if (target.floorIdx !== prevFloor && cur.floors.length > target.floorIdx) {
        const sw = engine.apply(cur, { SwitchFloor: { floor_index: target.floorIdx } })
        if (sw.ok) cur = normalizeDoc(sw.doc)
      }
      const next = fn(cur)
      if (!next) return
      cur = next
      if (target.floorIdx !== prevFloor && cur.floors.length > prevFloor) {
        const sw2 = engine.apply(cur, { SwitchFloor: { floor_index: prevFloor } })
        if (sw2.ok) cur = normalizeDoc(sw2.doc)
      }
      commitDoc(cur, msg)
      sync3DSelectedOverlay()
      render3DMatBar()
    }
    const nudge = (dxMm: number, dyMm: number, dRot: number, lbl: string) => {
      runOnFixtureFloor(cur => {
        const f = cur.fixtures.find(x => x.id === target.fixtureId)
        if (!f) return null
        const nRot = ((f.rot_deg + dRot) % 360 + 360) % 360
        const nextPos = { x: f.pos.x + dxMm, y: f.pos.y + dyMm }
        const cat = resolveCatalogForFixture(f, assetCatalog)
        const eff = effectiveFootprintMm(f, cat)
        const chk = checkInteriorPlacement(cur, assetCatalog, {
          x_mm: nextPos.x,
          y_mm: nextPos.y,
          width_mm: eff.width_mm,
          depth_mm: eff.depth_mm,
          height_mm: cat?.height_mm || 1000,
          mount_z_mm: cat?.mount_z_mm || 0,
          rot_deg: nRot,
          mount: cat?.mount ?? "floor",
          label: f.label || target.label,
          fixtureId: f.id,
        }, f.id)
        if (!chk.ok) {
          setFeedback(`AREA MERAH: Tidak bisa ${lbl}, bertabrakan dengan ${chk.collidedLabel}.`, true)
          return null
        }
        const r = engine.apply(cur, { MoveFixture: { fixture_id: f.id, to: nextPos, rot_deg: nRot } })
        if (r.ok) {
          picked3DTarget = { ...target, rotDeg: nRot }
          return normalizeDoc(r.doc)
        }
        return null
      }, `${target.label}: ${lbl} (3D + 2D sinkron).`)
    }
    $("v3d-fix-rot15").onclick = () => nudge(0, 0, 15, "diputar 15 derajat")
    $("v3d-fix-rot45").onclick = () => nudge(0, 0, 45, "diputar 45 derajat")
    $("v3d-fix-rot").onclick = () => nudge(0, 0, 90, "diputar 90 derajat")
    $("v3d-fix-l").onclick = () => nudge(-250, 0, 0, "digeser kiri 25cm")
    $("v3d-fix-r").onclick = () => nudge(250, 0, 0, "digeser kanan 25cm")
    $("v3d-fix-u").onclick = () => nudge(0, 250, 0, "digeser atas 25cm")
    $("v3d-fix-d").onclick = () => nudge(0, -250, 0, "digeser bawah 25cm")
    $("v3d-fix-dup").onclick = () => {
      runOnFixtureFloor(cur => {
        const f = cur.fixtures.find(x => x.id === target.fixtureId)
        if (!f) return null
        const cat = resolveCatalogForFixture(f, assetCatalog)
        const eff = effectiveFootprintMm(f, cat)
        const stepX = Math.max(600, eff.width_mm + 120)
        const stepY = Math.max(600, eff.depth_mm + 120)
        const candidates: PtMm[] = [
          { x: f.pos.x + stepX, y: f.pos.y },
          { x: f.pos.x - stepX, y: f.pos.y },
          { x: f.pos.x, y: f.pos.y + stepY },
          { x: f.pos.x, y: f.pos.y - stepY },
        ]
        let chosenPos: PtMm | null = null
        let lastCol = "objek di sekitar"
        for (const pt of candidates) {
          const chk = checkInteriorPlacement(cur, assetCatalog, {
            x_mm: pt.x,
            y_mm: pt.y,
            width_mm: eff.width_mm,
            depth_mm: eff.depth_mm,
            height_mm: cat?.height_mm || 1000,
            mount_z_mm: cat?.mount_z_mm || 0,
            rot_deg: f.rot_deg,
            mount: cat?.mount ?? "floor",
            label: f.label || target.label,
          })
          if (chk.ok) { chosenPos = pt; break }
          if (chk.collidedLabel) lastCol = chk.collidedLabel
        }
        if (!chosenPos) {
          setFeedback(`AREA MERAH: Tidak ada ruang kosong di sekitar '${f.label}' untuk duplikasi (terhalang ${lastCol}).`, true)
          return null
        }
        const prevMax = cur.fixtures.reduce((m, x) => Math.max(m, x.id), 0)
        const r = engine.apply(cur, {
          PlaceFixture: { pos: chosenPos, width_mm: f.width_mm, depth_mm: f.depth_mm, rot_deg: f.rot_deg, label: f.label, kind: f.kind },
        })
        if (!r.ok) return null
        let nd = normalizeDoc(r.doc)
        if (f.asset_id) {
          const added = nd.fixtures.find(x => x.id > prevMax)
          if (added) {
            const ar = engine.apply(nd, { SetFixtureAsset: { fixture_id: added.id, asset_id: f.asset_id } })
            if (ar.ok) nd = normalizeDoc(ar.doc)
          }
        }
        return nd
      }, `AREA HIJAU: ${target.label} diduplikasi 1:1 di ruang kosong.`)
    }
    $("v3d-fix-del").onclick = () => {
      runOnFixtureFloor(cur => {
        const r = engine.apply(cur, { DeleteFixture: { fixture_id: target.fixtureId } })
        if (r.ok) {
          picked3DTarget = null
          viewer3d?.setFootprintOverlays([])
          return normalizeDoc(r.doc)
        }
        return null
      }, `${target.label} dihapus dari 3D & 2D.`)
    }
    $("v3d-mat-close").onclick = () => { picked3DTarget = null; viewer3d?.setFootprintOverlays([]); render3DMatBar() }
    return
  }
  if (picked3DTarget.kind === "custom_solid") {
    const target = picked3DTarget
    const flSolids = doc.floors && doc.floors.length > 1 && target.floorIdx !== doc.active_floor
      ? (doc.floors[target.floorIdx].custom_solids || [])
      : (doc.custom_solids || [])
    const cs = flSolids.find(x => x.id === target.solidId)
    if (!cs) { picked3DTarget = null; render3DMatBar(); return }
    const mats: [string, string][] = [
      ["concrete", "Beton"],
      ["wood", "Kayu"],
      ["stone", "Batu"],
      ["plaster", "Putih"],
      ["frame", "Besi"],
      ["glass", "Kaca"],
    ]
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span>3D CUSTOM · ${cs.label} (${cs.kind}, Z=${Math.round(cs.z_mm / 10)}cm)</span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup" title="Tutup (Esc)">×</button>
      </div>
      <div class="v3d-mat-row mono">
        <button id="v3d-cs-rot15" type="button" class="v3d-fin-btn">+15°</button>
        <button id="v3d-cs-rot90" type="button" class="v3d-fin-btn">+90°</button>
        <button id="v3d-cs-zup" type="button" class="v3d-fin-btn">Z +10cm</button>
        <button id="v3d-cs-zdn" type="button" class="v3d-fin-btn">Z -10cm</button>
        <button id="v3d-cs-l" type="button" class="v3d-fin-btn">Kiri</button>
        <button id="v3d-cs-r" type="button" class="v3d-fin-btn">Kanan</button>
        <button id="v3d-cs-u" type="button" class="v3d-fin-btn">Atas</button>
        <button id="v3d-cs-d" type="button" class="v3d-fin-btn">Bawah</button>
      </div>
      <div class="v3d-mat-row mono">
        ${mats.map(([mk, ml]) => `<button type="button" class="v3d-fin-btn ${cs.color_rgb === 0 && cs.material === mk ? "active" : ""}" data-cs-mat="${mk}">${ml}</button>`).join("")}
        <label class="v3d-fin-btn ${cs.color_rgb > 0 ? "active" : ""}" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
          <span>Cat</span>
          <input id="v3d-cs-rgb" type="color" value="${rgbU32ToHex(cs.color_rgb)}" style="width:18px;height:14px;border:0;padding:0;background:none;cursor:pointer" aria-label="Pilih cat objek custom" />
        </label>
        <button id="v3d-cs-dup" type="button" class="v3d-fin-btn">Duplikat</button>
        <button id="v3d-cs-del" type="button" class="v3d-fin-btn" style="color:var(--accent-fg)">Hapus</button>
      </div>
      <div class="v3d-mat-row mono" style="margin-top:2px">
        <span style="font-size:9.5px;color:var(--muted);align-self:center;margin-right:2px">FASE:</span>
        ${([["New", "Baru"], ["Existing", "Eksisting"], ["Demolish", "Bongkar"]] as [string, string][]).map(([pk, pl]) =>
          `<button type="button" class="v3d-fin-btn ${(cs.phase || "New") === pk ? "active" : ""}" data-cs-phase="${pk}">${pl}</button>`
        ).join("")}
      </div>
    `
    const updateCs = (patch: Partial<CustomSolid>, msg: string) => {
      const next = { ...cs, ...patch }
      if (runCmd({
        UpdateCustomSolid: {
          solid_id: cs.id,
          pos: next.pos,
          width_mm: next.width_mm,
          depth_mm: next.depth_mm,
          height_mm: next.height_mm,
          z_mm: next.z_mm,
          rot_deg: next.rot_deg,
          kind: next.kind,
          material: next.material,
          color_rgb: next.color_rgb,
          label: next.label,
        },
      })) {
        setFeedback(msg)
        render3DMatBar()
      }
    }
    $("v3d-cs-rot15").onclick = () => updateCs({ rot_deg: (cs.rot_deg + 15) % 360 }, `${cs.label} diputar +15 derajat.`)
    $("v3d-cs-rot90").onclick = () => updateCs({ rot_deg: (cs.rot_deg + 90) % 360 }, `${cs.label} diputar +90 derajat.`)
    $("v3d-cs-zup").onclick = () => updateCs({ z_mm: cs.z_mm + 100 }, `${cs.label} dinaikkan ke Z=${Math.round((cs.z_mm + 100) / 10)} cm.`)
    $("v3d-cs-zdn").onclick = () => updateCs({ z_mm: Math.max(-200, cs.z_mm - 100) }, `${cs.label} diturunkan ke Z=${Math.round(Math.max(-200, cs.z_mm - 100) / 10)} cm.`)
    $("v3d-cs-l").onclick = () => updateCs({ pos: { x: cs.pos.x - 200, y: cs.pos.y } }, `${cs.label} digeser kiri 20cm.`)
    $("v3d-cs-r").onclick = () => updateCs({ pos: { x: cs.pos.x + 200, y: cs.pos.y } }, `${cs.label} digeser kanan 20cm.`)
    $("v3d-cs-u").onclick = () => updateCs({ pos: { x: cs.pos.x, y: cs.pos.y + 200 } }, `${cs.label} digeser atas 20cm.`)
    $("v3d-cs-d").onclick = () => updateCs({ pos: { x: cs.pos.x, y: cs.pos.y - 200 } }, `${cs.label} digeser bawah 20cm.`)
    bar.querySelectorAll<HTMLButtonElement>("[data-cs-mat]").forEach(btn => {
      btn.onclick = () => updateCs({ material: btn.dataset.csMat!, color_rgb: 0 }, `Material '${cs.label}' diubah ke ${btn.textContent}.`)
    })
    bar.querySelectorAll<HTMLButtonElement>("[data-cs-phase]").forEach(btn => {
      btn.onclick = () => {
        const phase = btn.dataset.csPhase!
        if (runCmd({ SetEntityPhase: { target_kind: "custom_solid", entity_id: cs.id, phase } })) {
          render3DMatBar()
        }
      }
    })
    const rgbEl = document.getElementById("v3d-cs-rgb") as HTMLInputElement | null
    if (rgbEl) rgbEl.onchange = () => updateCs({ color_rgb: hexToRgbU32(rgbEl.value) }, `Warna '${cs.label}' diubah ke ${rgbEl.value}.`)
    $("v3d-cs-dup").onclick = () => {
      if (runCmd({
        PlaceCustomSolid: {
          pos: { x: cs.pos.x + Math.max(400, cs.width_mm + 150), y: cs.pos.y },
          width_mm: cs.width_mm,
          depth_mm: cs.depth_mm,
          height_mm: cs.height_mm,
          z_mm: cs.z_mm,
          rot_deg: cs.rot_deg,
          kind: cs.kind,
          material: cs.material,
          color_rgb: cs.color_rgb,
          label: `${cs.label} Copy`,
        },
      })) {
        renderCustomSolidsList()
      }
    }
    $("v3d-cs-del").onclick = () => {
      picked3DTarget = null
      selectedCustomSolidId = null
      runCmd({ DeleteCustomSolid: { solid_id: cs.id } })
      render3DMatBar()
      renderCustomSolidsList()
    }
    $("v3d-mat-close").onclick = () => { picked3DTarget = null; render3DMatBar() }
    return
  }
  if (picked3DTarget.kind === "room") {
    const target = picked3DTarget
    const floorOpts: [string, string][] = [
      ["floor_granit_60", "Granit 60"],
      ["floor_parket_oak", "Parket Oak"],
      ["floor_vinyl_spc", "Vinyl SPC"],
      ["floor_terrazzo", "Terrazzo"],
      ["floor_travertine", "Travertine"],
      ["floor_keramik_km_30", "Keramik 30"],
      ["floor_teras_batu", "Batu Teras"],
      ["floor_paving", "Paving"],
      ["floor_rumput", "Rumput"],
    ]
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span>3D LANTAI · ${target.roomName}</span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup" title="Tutup (Esc)">×</button>
      </div>
      <div class="mono" style="font-size:9.5px;color:var(--muted)">Ganti lantai bebas 100% tanpa bergantung Area Merah/Hijau</div>
      <div class="v3d-mat-row mono">
        ${floorOpts.map(([sku, lbl]) => `<button type="button" class="v3d-fin-btn ${target.floorSku === sku ? "active" : ""}" data-fl-sku="${sku}">${lbl}</button>`).join("")}
      </div>
      <div class="v3d-mat-row mono" style="margin-top:2px">
        <button id="v3d-room-autofurnish" type="button" class="btn-ink mono" style="font-size:10px;padding:4px 8px;width:100%">Isi Ruang Otomatis (Auto-Furnish 1:1)</button>
      </div>
      <div class="v3d-mat-row mono" style="margin-top:2px">
        <label class="v3d-fin-btn" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer" title="Cat semua dinding ruangan ini sekaligus">
          <span>Cat Ruang</span>
          <input id="v3d-room-paint-all" type="color" value="#e9e2d6" style="width:18px;height:14px;border:0;padding:0;background:none;cursor:pointer" aria-label="Pilih cat seluruh dinding ruang" />
        </label>
        <button id="v3d-room-acc-fluted" type="button" class="v3d-fin-btn">Accent Fluted</button>
        <button id="v3d-room-acc-wood" type="button" class="v3d-fin-btn">Accent Kayu</button>
      </div>
    `
    bar.querySelectorAll<HTMLButtonElement>("[data-fl-sku]").forEach(btn => {
      btn.onclick = () => {
        const sku = btn.dataset.flSku!
        if (runCmd({ SetRoomMeta: { anchor: target.centroid, name: target.roomName, floor_sku: sku } })) {
          picked3DTarget = { ...target, floorSku: sku }
          setFeedback(`Material lantai '${target.roomName}' diubah ke ${btn.textContent} (bebas kolisi, 3D + 2D + RAB sinkron).`)
          render3DMatBar()
        }
      }
    })
    const resolvePickedRoom = () =>
      snap.rooms.find(r => r.name === target.roomName && Math.hypot(r.centroid.x - target.centroid.x, r.centroid.y - target.centroid.y) < 300)
      || snap.rooms.find(r => Math.hypot(r.centroid.x - target.centroid.x, r.centroid.y - target.centroid.y) < 500)
    const btnAf = document.getElementById("v3d-room-autofurnish")
    if (btnAf) {
      btnAf.onclick = () => {
        const rm = resolvePickedRoom()
        if (rm) runAutoFurnishForRoom(rm)
      }
    }
    const paintAllInp = document.getElementById("v3d-room-paint-all") as HTMLInputElement | null
    if (paintAllInp) {
      paintAllInp.onchange = () => {
        const rm = resolvePickedRoom()
        if (rm) applyRoomWallsPaintOrAccent(rm, "paint_all", paintAllInp.value)
      }
    }
    const btnAccFl = document.getElementById("v3d-room-acc-fluted")
    if (btnAccFl) btnAccFl.onclick = () => { const rm = resolvePickedRoom(); if (rm) applyRoomWallsPaintOrAccent(rm, "accent_fluted") }
    const btnAccWd = document.getElementById("v3d-room-acc-wood")
    if (btnAccWd) btnAccWd.onclick = () => { const rm = resolvePickedRoom(); if (rm) applyRoomWallsPaintOrAccent(rm, "accent_wood") }
    $("v3d-mat-close").onclick = () => { picked3DTarget = null; render3DMatBar() }
    return
  }
  if (picked3DTarget.kind === "wall") {
    const target = picked3DTarget
    const hasFl = doc.floors && doc.floors.length > 1 && target.floorIdx !== doc.active_floor
    const flWalls = hasFl ? doc.floors[target.floorIdx].walls : doc.walls
    const flVerts = hasFl ? doc.floors[target.floorIdx].vertices : doc.vertices
    const flOpenings = hasFl ? doc.floors[target.floorIdx].openings : doc.openings
    const wObj = flWalls.find(x => x.id === target.wallId)
    const va = wObj ? flVerts.find(v => v.id === wObj.start) : null
    const vb = wObj ? flVerts.find(v => v.id === wObj.end) : null
    const wallLenMm = va && vb ? Math.round(Math.hypot(vb.pos.x - va.pos.x, vb.pos.y - va.pos.y)) : 0
    const wallHMm = wObj?.height_mm || 3000
    const hostedOps = flOpenings.filter(o => o.wall_id === target.wallId).sort((a, b) => a.offset_mm - b.offset_mm)
    const curPaintHex = rgbU32ToHex(wObj?.paint_rgb)
    const hasCustomPaint = Boolean(wObj?.paint_rgb && wObj.paint_rgb > 0)
    const finishes: [string, string][] = [
      ["PlasterWhite", "Putih"],
      ["WarmCream", "Cream"],
      ["ExposedConcrete", "Beton"],
      ["TerracottaBrick", "Bata"],
      ["WoodSlats", "Kayu"],
      ["FlutedPanel", "Fluted"],
      ["AndesiteStone", "Andesit"],
    ]
    const curWallPhase = wObj?.phase || "New"
    const opRowsHtml = hostedOps.map(o => {
      const ph = o.phase || "New"
      const phLbl = ph === "Existing" ? "Eks" : ph === "Demolish" ? "Bongkar" : "Baru"
      return `
        <div class="v3d-op-row mono">
          <span><strong>${o.code}</strong> ${Math.round(o.width_mm / 10)}x${Math.round(o.height_mm / 10)}cm</span>
          <div style="display:flex;gap:3px">
            <button type="button" class="v3d-fin-btn ${o.arch_top ? "active" : ""}" data-3d-op-arch="${o.id}" title="Toggle lengkung Arch Top">Arch</button>
            <button type="button" class="v3d-fin-btn" data-3d-op-phase="${o.id}" data-cur-phase="${ph}" title="Ganti fase renovasi (Baru / Eksisting / Bongkar)">${phLbl}</button>
            <button type="button" class="v3d-fin-btn" data-3d-op-del="${o.id}" style="color:var(--accent-fg)" aria-label="Hapus ${o.code}" title="Hapus bukaan ${o.code}">×</button>
          </div>
        </div>
      `
    }).join("")
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span>3D DINDING #${target.wallId} · ${(wallLenMm / 1000).toFixed(2)}m x ${(wallHMm / 1000).toFixed(2)}m (${target.floorName})</span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup" title="Tutup (Esc)">×</button>
      </div>
      <div class="v3d-mat-row mono">
        ${finishes.map(([k, lbl]) => `<button type="button" class="v3d-fin-btn ${!hasCustomPaint && target.finish === k ? "active" : ""}" data-fin="${k}">${lbl}</button>`).join("")}
        <label class="v3d-fin-btn ${hasCustomPaint ? "active" : ""}" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer" title="Pilih warna cat kustom apa saja untuk dinding ini (tersimpan di file proyek)">
          <span>Cat</span>
          <input id="v3d-wall-paint" type="color" value="${curPaintHex}" style="width:18px;height:14px;border:0;padding:0;background:none;cursor:pointer" aria-label="Pilih warna cat dinding" />
        </label>
      </div>
      <div class="v3d-mat-row mono" style="margin-top:2px">
        <span style="font-size:9.5px;color:var(--muted);align-self:center;margin-right:2px">FASE:</span>
        ${([["New", "Baru"], ["Existing", "Eksisting"], ["Demolish", "Bongkar"]] as [string, string][]).map(([pk, pl]) =>
          `<button type="button" class="v3d-fin-btn ${curWallPhase === pk ? "active" : ""}" data-wall-phase="${pk}">${pl}</button>`
        ).join("")}
        <span style="font-size:9.5px;color:var(--muted);align-self:center;margin-left:6px;margin-right:2px">BUKAAN:</span>
        <button id="v3d-wall-add-door" type="button" class="v3d-fin-btn" title="Pasang Pintu 80x210cm langsung di dinding ini">+ Pintu</button>
        <button id="v3d-wall-add-bifold" type="button" class="v3d-fin-btn" title="Pasang Pintu Lipat Taman Bi-Fold 240x230cm">+ Lipat</button>
        <button id="v3d-wall-add-pivot" type="button" class="v3d-fin-btn" title="Pasang Pintu Pivot Kayu + Sidelight 150x230cm">+ Pivot</button>
        <button id="v3d-wall-add-win" type="button" class="v3d-fin-btn" title="Pasang Jendela 120x120cm langsung di dinding ini">+ Jendela</button>
        <button id="v3d-wall-add-louver" type="button" class="v3d-fin-btn" title="Pasang Bukaan Jalusi Kisi Tropis 90x100cm">+ Jalusi</button>
        <button id="v3d-wall-add-arch" type="button" class="v3d-fin-btn" title="Pasang Portal Arch Top 100x220cm langsung di dinding ini">+ Arch</button>
      </div>
      ${opRowsHtml ? `<div class="v3d-op-list">${opRowsHtml}</div>` : ""}
    `
    const applyWallCmdsOnFloor = (cmds: any[], msg: string, nextFin?: string) => {
      const prevFloor = doc.active_floor
      let cur = structuredClone(doc)
      if (target.floorIdx !== prevFloor && cur.floors.length > target.floorIdx) {
        const sw1 = engine.apply(cur, { SwitchFloor: { floor_index: target.floorIdx } })
        if (sw1.ok) cur = normalizeDoc(sw1.doc)
      }
      let okAll = true
      for (const cmd of cmds) {
        const res = engine.apply(cur, cmd)
        if (!res.ok) { okAll = false; setFeedback(res.error || "Gagal menerapkan edit 3D dinding.", true); break }
        cur = normalizeDoc(res.doc)
      }
      if (okAll) {
        if (target.floorIdx !== prevFloor && cur.floors.length > prevFloor) {
          const sw2 = engine.apply(cur, { SwitchFloor: { floor_index: prevFloor } })
          if (sw2.ok) cur = normalizeDoc(sw2.doc)
        }
        if (nextFin) picked3DTarget = { ...target, finish: nextFin }
        commitDoc(cur, msg)
        render3DMatBar()
      }
    }
    const findFreeWallOffset = (widthMm: number): number | null => {
      const margin = 180
      if (wallLenMm < widthMm + margin * 2) return null
      const intervals: [number, number][] = []
      let cursor = margin
      for (const op of hostedOps) {
        const s = Math.max(margin, op.offset_mm - 120)
        const e = Math.min(wallLenMm - margin, op.offset_mm + op.width_mm + 120)
        if (s > cursor) intervals.push([cursor, s])
        cursor = Math.max(cursor, e)
      }
      if (wallLenMm - margin > cursor) intervals.push([cursor, wallLenMm - margin])
      let bestGap: [number, number] | null = null
      for (const g of intervals) {
        if (g[1] - g[0] >= widthMm && (!bestGap || (g[1] - g[0]) > (bestGap[1] - bestGap[0]))) bestGap = g
      }
      if (!bestGap) return null
      return Math.round((bestGap[0] + bestGap[1] - widthMm) * 0.5)
    }
    bar.querySelectorAll<HTMLButtonElement>("[data-fin]").forEach(btn => {
      btn.onclick = () => {
        const fin = btn.dataset.fin!
        applyWallCmdsOnFloor(
          [{ SetWallFinish: { wall_id: target.wallId, finish: fin } }],
          `Material Dinding #${target.wallId} diubah ke ${btn.textContent} (3D + RAB sinkron).`,
          fin,
        )
      }
    })
    bar.querySelectorAll<HTMLButtonElement>("[data-wall-phase]").forEach(btn => {
      btn.onclick = () => {
        const phase = btn.dataset.wallPhase!
        applyWallCmdsOnFloor(
          [{ SetEntityPhase: { target_kind: "wall", entity_id: target.wallId, phase } }],
          `Status renovasi Dinding #${target.wallId} diubah ke ${btn.textContent} (2D + 3D + RAB sinkron).`,
        )
      }
    })
    const addOpening3D = (kind: any, widthMm: number, heightMm: number, lbl: string, makeArch = false) => {
      const off = findFreeWallOffset(widthMm)
      if (off === null) {
        setFeedback(`Dinding #${target.wallId} terlalu sempit untuk memasang ${lbl} (${Math.round(widthMm / 10)} cm).`, true)
        return
      }
      const prevFloor = doc.active_floor
      let cur = structuredClone(doc)
      if (target.floorIdx !== prevFloor && cur.floors.length > target.floorIdx) {
        const sw1 = engine.apply(cur, { SwitchFloor: { floor_index: target.floorIdx } })
        if (sw1.ok) cur = normalizeDoc(sw1.doc)
      }
      const prevMaxId = cur.openings.reduce((m, o) => Math.max(m, o.id), 0)
      const res = engine.apply(cur, {
        PlaceOpening: { wall_id: target.wallId, offset_mm: off, width_mm: widthMm, height_mm: heightMm, kind },
      })
      if (!res.ok) {
        setFeedback(res.error || `Gagal memasang ${lbl} di Dinding #${target.wallId}.`, true)
        return
      }
      cur = normalizeDoc(res.doc)
      if (makeArch) {
        const added = cur.openings.find(o => o.id > prevMaxId)
        if (added) {
          const ar = engine.apply(cur, { SetOpeningArchTop: { opening_id: added.id, arch_top: true } })
          if (ar.ok) cur = normalizeDoc(ar.doc)
        }
      }
      if (target.floorIdx !== prevFloor && cur.floors.length > prevFloor) {
        const sw2 = engine.apply(cur, { SwitchFloor: { floor_index: prevFloor } })
        if (sw2.ok) cur = normalizeDoc(sw2.doc)
      }
      commitDoc(cur, `${lbl} dipasang langsung di 3D pada Dinding #${target.wallId} (2D + 3D + RAB sinkron).`)
      render3DMatBar()
    }
    const addDoorBtn = document.getElementById("v3d-wall-add-door")
    if (addDoorBtn) addDoorBtn.onclick = () => addOpening3D({ DoorSingle: { swing_left: false, swing_out: false } }, 800, 2100, "Pintu 80x210cm")
    const addBiBtn = document.getElementById("v3d-wall-add-bifold")
    if (addBiBtn) addBiBtn.onclick = () => addOpening3D("DoorBifold", 2200, 2300, "Pintu Lipat Bi-Fold 220x230cm")
    const addPivBtn = document.getElementById("v3d-wall-add-pivot")
    if (addPivBtn) addPivBtn.onclick = () => addOpening3D({ DoorPivot: { swing_out: false } }, 1500, 2300, "Pintu Pivot + Sidelight 150x230cm")
    const addWinBtn = document.getElementById("v3d-wall-add-win")
    if (addWinBtn) addWinBtn.onclick = () => addOpening3D({ Window: { sill_mm: 900 } }, 1200, 1200, "Jendela 120x120cm")
    const addLuvBtn = document.getElementById("v3d-wall-add-louver")
    if (addLuvBtn) addLuvBtn.onclick = () => addOpening3D({ LouverVent: { sill_mm: 1400 } }, 900, 1000, "Jalusi Kisi Tropis 90x100cm")
    const addArchBtn = document.getElementById("v3d-wall-add-arch")
    if (addArchBtn) addArchBtn.onclick = () => addOpening3D("Archway", 1000, 2200, "Portal Arch Top 100x220cm", true)

    bar.querySelectorAll<HTMLButtonElement>("[data-3d-op-arch]").forEach(btn => {
      btn.onclick = () => {
        const oid = Number(btn.dataset["3dOpArch"])
        const curOp = hostedOps.find(o => o.id === oid)
        const nextArch = !(curOp?.arch_top)
        applyWallCmdsOnFloor(
          [{ SetOpeningArchTop: { opening_id: oid, arch_top: nextArch } }],
          `Bukaan ${curOp?.code || oid}: Arch Top ${nextArch ? "AKTIF" : "NONAKTIF"} (3D + Tampak sinkron).`,
        )
      }
    })
    bar.querySelectorAll<HTMLButtonElement>("[data-3d-op-phase]").forEach(btn => {
      btn.onclick = () => {
        const oid = Number(btn.dataset["3dOpPhase"])
        const curP = btn.dataset.curPhase || "New"
        const nextP = curP === "New" ? "Existing" : curP === "Existing" ? "Demolish" : "New"
        const nextLbl = nextP === "Existing" ? "Eksisting" : nextP === "Demolish" ? "Bongkar" : "Baru"
        applyWallCmdsOnFloor(
          [{ SetEntityPhase: { target_kind: "opening", entity_id: oid, phase: nextP } }],
          `Fase bukaan #${oid} diubah ke ${nextLbl} (2D + 3D + RAB sinkron).`,
        )
      }
    })
    bar.querySelectorAll<HTMLButtonElement>("[data-3d-op-del]").forEach(btn => {
      btn.onclick = () => {
        const oid = Number(btn.dataset["3dOpDel"])
        applyWallCmdsOnFloor(
          [{ DeleteOpening: { opening_id: oid } }],
          `Bukaan #${oid} dihapus langsung dari Dinding #${target.wallId}.`,
        )
      }
    })
    const wallPaintInp = document.getElementById("v3d-wall-paint") as HTMLInputElement | null
    if (wallPaintInp) {
      wallPaintInp.onchange = () => {
        const hex = wallPaintInp.value.toUpperCase()
        applyWallCmdsOnFloor(
          [{ SetWallPaint: { wall_id: target.wallId, paint_rgb: hexToRgbU32(hex) } }],
          `Cat Dinding #${target.wallId} diubah ke ${hex} (tersimpan di dokumen & 3D).`,
          "PlasterWhite",
        )
      }
    }
  } else {
    const rFin = doc.roof_finish || "terracotta"
    const rSty = doc.roof_style || "pelana"
    bar.innerHTML = `
      <div class="v3d-mat-head mono">
        <span>3D SOPIE-SOPIE (SEGITIGA ATAP) &amp; ATAP</span>
        <button id="v3d-mat-close" type="button" class="btn-close-x compact" aria-label="Tutup" title="Tutup (Esc)">×</button>
      </div>
      <div class="mono" style="font-size:9.5px;color:var(--muted)">SOPIE-SOPIE / DINDING SEGITIGA ATAP (TERPISAH DARI GENTENG)</div>
      <div class="v3d-mat-row mono">
        ${Object.entries(GABLE_PRESETS).map(([k, p]) =>
          `<button type="button" class="v3d-gbl-btn v3d-fin-btn ${gablePresetKey === k ? "active" : ""}" data-gbl="${k}">${p.label}</button>`
        ).join("")}
        <label class="v3d-fin-btn ${gablePresetKey === "custom" ? "active" : ""}" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer" title="Pilih warna cat custom apa saja untuk segitiga atap">
          <span>Warna</span>
          <input id="v3d-gbl-color" type="color" value="${gableCustomHex}" style="width:18px;height:14px;border:0;padding:0;background:none;cursor:pointer" aria-label="Pilih warna cat sopie-sopie" />
        </label>
      </div>
      <div class="mono" style="font-size:9.5px;color:var(--muted);margin-top:4px">WARNA GENTENG &amp; BENTUK ATAP (${rSty.toUpperCase()})</div>
      <div class="v3d-mat-row mono">
        ${[["terracotta", "Terracotta"], ["charcoal", "Charcoal"], ["slate", "Slate"]].map(([k, lbl]) =>
          `<button type="button" class="v3d-rfin-btn ${rFin === k ? "active" : ""}" data-rfin="${k}">${lbl}</button>`
        ).join("")}
      </div>
      <div class="v3d-mat-row mono">
        ${[["pelana", "Pelana"], ["limasan", "Limasan"], ["miring", "Mono-Pitch"], ["datar", "Datar"]].map(([k, lbl]) =>
          `<button type="button" class="v3d-rsty-btn ${rSty === k ? "active" : ""}" data-rsty="${k}">${lbl}</button>`
        ).join("")}
      </div>
      <div class="mono" style="font-size:9.5px;color:var(--muted);margin-top:4px">KEMIRINGAN, OVERSTEK &amp; COURTYARD ATAP (3D + RAB)</div>
      <div class="v3d-mat-row mono">
        ${[15, 22, 30, 38].map(deg =>
          `<button type="button" class="v3d-rpitch-btn ${(doc.roof_pitch_deg || 30) === deg ? "active" : ""}" data-rpitch="${deg}">${deg}°</button>`
        ).join("")}
        ${[500, 850, 1200].map(ov =>
          `<button type="button" class="v3d-rov-btn ${(doc.roof_overhang_mm || 850) === ov ? "active" : ""}" data-rov="${ov}">Ov ${ov / 10}cm</button>`
        ).join("")}
        <button type="button" class="v3d-rcy-btn ${doc.roof_courtyard_cut ? "active" : ""}" id="v3d-rcy-toggle">${doc.roof_courtyard_cut ? "Courtyard: ON" : "Courtyard: OFF"}</button>
      </div>
    `
    bar.querySelectorAll<HTMLButtonElement>(".v3d-gbl-btn").forEach(btn => {
      btn.onclick = () => {
        gablePresetKey = btn.dataset.gbl!
        gableCustomHex = GABLE_PRESETS[gablePresetKey]?.hex || gableCustomHex
        applyGableStyleToViewer()
        runCmd({ SetArchStyle: { gable_style: gablePresetKey, gable_color_hex: gableCustomHex, frame_color: "", ceiling_style: "" } })
        setFeedback(`Sopie-sopie (segitiga atap) diubah ke ${btn.textContent} dan tersimpan di proyek.`)
        render3DMatBar()
      }
    })
    const gblColorInp = document.getElementById("v3d-gbl-color") as HTMLInputElement | null
    if (gblColorInp) {
      gblColorInp.oninput = () => {
        gablePresetKey = "custom"
        gableCustomHex = gblColorInp.value.toUpperCase()
        applyGableStyleToViewer()
      }
      gblColorInp.onchange = () => {
        gablePresetKey = "custom"
        gableCustomHex = gblColorInp.value.toUpperCase()
        runCmd({ SetArchStyle: { gable_style: "custom", gable_color_hex: gableCustomHex, frame_color: "", ceiling_style: "" } })
        setFeedback(`Warna sopie-sopie (segitiga atap) ${gableCustomHex} tersimpan di proyek.`)
        render3DMatBar()
      }
    }
    bar.querySelectorAll<HTMLButtonElement>(".v3d-rfin-btn").forEach(btn => {
      btn.onclick = () => { runCmd({ SetRoofFinish: { finish: btn.dataset.rfin! } }); render3DMatBar() }
    })
    bar.querySelectorAll<HTMLButtonElement>(".v3d-rsty-btn").forEach(btn => {
      btn.onclick = () => { runCmd({ SetRoofStyle: { style: btn.dataset.rsty! } }); render3DMatBar() }
    })
    bar.querySelectorAll<HTMLButtonElement>(".v3d-rpitch-btn").forEach(btn => {
      btn.onclick = () => {
        runCmd({ SetRoofConfig: { pitch_deg: Number(btn.dataset.rpitch), overhang_mm: doc.roof_overhang_mm || 0, courtyard_cut: Boolean(doc.roof_courtyard_cut) } })
        render3DMatBar()
      }
    })
    bar.querySelectorAll<HTMLButtonElement>(".v3d-rov-btn").forEach(btn => {
      btn.onclick = () => {
        runCmd({ SetRoofConfig: { pitch_deg: doc.roof_pitch_deg || 0, overhang_mm: Number(btn.dataset.rov), courtyard_cut: Boolean(doc.roof_courtyard_cut) } })
        render3DMatBar()
      }
    })
    const cyBtn = document.getElementById("v3d-rcy-toggle")
    if (cyBtn) {
      cyBtn.onclick = () => {
        runCmd({ SetRoofConfig: { pitch_deg: doc.roof_pitch_deg || 0, overhang_mm: doc.roof_overhang_mm || 0, courtyard_cut: !doc.roof_courtyard_cut } })
        render3DMatBar()
      }
    }
  }
  $("v3d-mat-close").onclick = () => { picked3DTarget = null; render3DMatBar() }
}

/** Fast structural shell fingerprint: changes ONLY when building geometry/materials/floors/non-GLB fixtures change.
 * Moving, rotating, or dropping any of the 30 curated 1:1 GLB furniture assets skips GLB shell re-export completely (0ms lag)! (#066) */
function computeShellFingerprint(d: PlanDoc): string {
  const isParametricShellFixture = (f: { kind: string; asset_id?: string }) => {
    if (f.asset_id) return false
    return (
      f.kind === "StairsStraight" ||
      f.kind === "StairsL" ||
      f.kind === "StairsU" ||
      f.kind === "CanopyCarport" ||
      f.kind === "BalconyRailing" ||
      f.kind === "RosterWall" ||
      f.kind === "SlidingGate" ||
      f.kind === "SwimmingPool"
    )
  }
  const floorHash = (fl: {
    elevation_mm?: number
    floor_height_mm?: number
    vertices: any[]
    walls: any[]
    openings: any[]
    columns: any[]
    room_metas?: any[]
    mep_nodes: any[]
    fixtures: any[]
    custom_solids?: any[]
  }) => ({
    e: fl.elevation_mm || 0,
    h: fl.floor_height_mm || 3200,
    v: fl.vertices,
    w: fl.walls,
    o: fl.openings,
    c: fl.columns,
    r: fl.room_metas || [],
    cs: fl.custom_solids || [],
    l: fl.mep_nodes.filter(m => m.kind === "LightPoint").map(m => [m.pos.x, m.pos.y]),
    pf: fl.fixtures.filter(isParametricShellFixture),
  })
  const payload = {
    lw: d.lot_width_mm,
    ld: d.lot_depth_mm,
    lp: d.lot_polygon || [],
    rs: d.roof_style || "pelana",
    rf: d.roof_finish || "terracotta",
    rp: d.roof_pitch_deg || 0,
    ro: d.roof_overhang_mm || 0,
    rcy: Boolean(d.roof_courtyard_cut),
    fn: d.fence_style || "wood_slats",
    dv: d.driveway_style || "stone",
    st: d.stair_style || "concrete",
    rv: d.reno_view || "after",
    road: d.road_side || "front",
    slope: d.slope_front_back_mm || 0,
    fl: d.floors && d.floors.length > 1
      ? d.floors.map((fl, idx) => idx === d.active_floor ? floorHash(d) : floorHash(fl))
      : [floorHash(d)],
  }
  return JSON.stringify(payload)
}

function computeXrayFingerprint(d: PlanDoc): string {
  const flHash = (fl: {
    elevation_mm?: number
    floor_height_mm?: number
    vertices: any[]
    walls: any[]
    columns: any[]
    mep_nodes: any[]
    mep_runs: any[]
  }) => ({
    e: fl.elevation_mm || 0,
    h: fl.floor_height_mm || 3200,
    v: fl.vertices,
    w: fl.walls.map(w => [w.id, w.a, w.b, w.kind, w.phase || "New"]),
    c: fl.columns,
    mn: fl.mep_nodes,
    mr: fl.mep_runs,
  })
  return JSON.stringify({
    rs: d.roof_style || "pelana",
    rp: d.roof_pitch_deg || 0,
    ro: d.roof_overhang_mm || 0,
    rv: d.reno_view || "after",
    fl: d.floors && d.floors.length > 1
      ? d.floors.map((fl, idx) => idx === d.active_floor ? flHash(d) : flHash(fl))
      : [flHash(d)],
  })
}

let glbXrayFingerprint = ""

let walkMinimapBounds = { minX: 0, maxX: 6000, minY: 0, maxY: 12000, ox: 10, oy: 10, sc: 0.01 }

function buildInteractiveDoors3D(d: PlanDoc): InteractiveDoor3D[] {
  const out: InteractiveDoor3D[] = []
  const elevsM = getFloorElevationsM(d)
  const floors = d.floors && d.floors.length > 1
    ? d.floors.map((fl, idx) => idx === d.active_floor
      ? { elev: Math.round((elevsM[idx] ?? 0) * 1000), walls: d.walls, vertices: d.vertices, openings: d.openings, idx }
      : { elev: Math.round((elevsM[idx] ?? 0) * 1000), walls: fl.walls, vertices: fl.vertices, openings: fl.openings, idx })
    : [{ elev: d.floor_elevation_mm || 0, walls: d.walls, vertices: d.vertices, openings: d.openings, idx: 0 }]

  for (const fl of floors) {
    const vMap = new Map(fl.vertices.map(v => [v.id, v.pos]))
    const wMap = new Map(fl.walls.map(w => [w.id, w]))
    for (const o of fl.openings) {
      if (o.arch_top) continue
      const k = o.kind as any
      let doorKind: "single" | "double" | "sliding" | null = null
      let swingSign = 1
      let swingLeft = false
      if (k && typeof k === "object" && "DoorSingle" in k) {
        doorKind = "single"
        swingLeft = Boolean(k.DoorSingle?.swing_left)
        swingSign = k.DoorSingle?.swing_out ? -1 : 1
      } else if (k && typeof k === "object" && "DoorDouble" in k) {
        doorKind = "double"
        swingSign = k.DoorDouble?.swing_out ? -1 : 1
      } else if (k === "DoorSliding" || k === "DoorBifold") {
        doorKind = "sliding"
      }
      if (!doorKind) continue
      const w = wMap.get(o.wall_id)
      if (!w || w.kind === "SiteBoundary" || Math.abs(w.arc_bulge_mm || 0) >= 10) continue
      const pa = vMap.get(w.a), pb = vMap.get(w.b)
      if (!pa || !pb) continue
      const dx = pb.x - pa.x, dy = pb.y - pa.y
      const wlen = Math.hypot(dx, dy)
      if (wlen < 200) continue
      const ux2 = dx / wlen, uy2 = dy / wlen
      const fBar = 38
      const s0 = o.offset_mm + fBar
      const s1 = o.offset_mm + o.width_mm - fBar
      const leafW = (s1 - s0) * 0.001
      if (leafW < 0.2) continue
      const useEndHinge = doorKind === "single" && swingLeft
      const hxMm = pa.x + ux2 * (useEndHinge ? s1 : s0)
      const hyMm = pa.y + uy2 * (useEndHinge ? s1 : s0)
      const uxGl = (useEndHinge ? -ux2 : ux2)
      const uzGl = (useEndHinge ? uy2 : -uy2)
      const hyM = (fl.elev + 6) * 0.001
      const heightM = Math.max(1.2, (Math.min((w.height_mm || 3000) - 120, o.height_mm) - fBar) * 0.001)
      out.push({
        openingId: o.id,
        floorIdx: fl.idx,
        code: o.code || "P",
        kind: doorKind,
        hx: hxMm * 0.001,
        hy: hyM,
        hz: -hyMm * 0.001,
        ux: uxGl,
        uz: uzGl,
        widthM: leafW,
        heightM,
        swingSign: useEndHinge ? -swingSign : swingSign,
        openFrac: 0,
        targetOpen: 0,
      })
    }
  }
  return out
}

function getFloorElevationsM(d: PlanDoc): number[] {
  if (!d.floors || d.floors.length <= 1) return [(d.floor_elevation_mm || 0) * 0.001]
  const out: number[] = []
  let cumMm = 0
  d.floors.forEach((fl, i) => {
    const walls = i === d.active_floor ? d.walls : (fl.walls || [])
    let maxH = fl.floor_height_mm || 3200
    for (const w of walls) {
      if (w.kind !== "SiteBoundary" && (w.height_mm || 0) > maxH) maxH = w.height_mm
    }
    const rawElev = i === d.active_floor ? (d.floor_elevation_mm || fl.elevation_mm || 0) : (fl.elevation_mm || 0)
    const elevMm = i === 0 ? rawElev : Math.max(rawElev, cumMm)
    out.push(elevMm * 0.001)
    cumMm = elevMm + Math.max(2400, maxH)
  })
  return out
}

function buildWalkColliders3D(d: PlanDoc): WalkWallCollider3D[] {
  const out: WalkWallCollider3D[] = []
  const elevsM = getFloorElevationsM(d)
  const layers = d.floors && d.floors.length > 1
    ? d.floors.map((fl, i) => ({
        idx: i,
        vertices: i === d.active_floor ? d.vertices : (fl.vertices || []),
        walls: i === d.active_floor ? d.walls : (fl.walls || []),
        openings: i === d.active_floor ? d.openings : (fl.openings || []),
        yMin: elevsM[i] ?? 0,
        yMax: (elevsM[i] ?? 0) + Math.max(2.4, (fl.floor_height_mm || 3200) * 0.001),
      }))
    : [{
        idx: 0,
        vertices: d.vertices,
        walls: d.walls,
        openings: d.openings,
        yMin: elevsM[0] ?? 0,
        yMax: (elevsM[0] ?? 0) + 3.6,
      }]

  for (const lyr of layers) {
    const vMap = new Map(lyr.vertices.map(v => [v.id, v.pos]))
    for (const w of lyr.walls) {
      if (w.kind === "SiteBoundary") continue
      if (w.phase === "Demolish" && (d.reno_view || "after") === "after") continue
      if (w.phase === "New" && d.reno_view === "before") continue
      const pa = vMap.get(w.a), pb = vMap.get(w.b)
      if (!pa || !pb) continue
      const ops: WalkWallCollider3D["openings"] = []
      for (const o of lyr.openings) {
        if (o.wall_id !== w.id) continue
        const k = o.kind as any
        const isArch = k === "Archway" || Boolean(k?.Archway)
        const isDoor = Boolean(k && (k.DoorSingle || k.DoorDouble || k.DoorPivot || k === "DoorSliding" || k === "DoorBifold" || k.DoorSliding || k.DoorBifold))
        if (!isArch && !isDoor) continue
        ops.push({
          s0_m: o.offset_mm * 0.001,
          s1_m: (o.offset_mm + o.width_mm) * 0.001,
          passable: isArch,
          openingId: o.id,
        })
      }
      out.push({
        floorIdx: lyr.idx,
        yMin_m: lyr.yMin,
        yMax_m: lyr.yMax,
        ax_m: pa.x * 0.001,
        az_m: -pa.y * 0.001,
        bx_m: pb.x * 0.001,
        bz_m: -pb.y * 0.001,
        halfT_m: Math.max(0.05, (w.thickness_mm || 120) * 0.0005),
        openings: ops,
      })
    }
  }
  return out
}

function buildStairRamps3D(d: PlanDoc): StairRamp3D[] {
  const ramps: StairRamp3D[] = []
  const elevsM = getFloorElevationsM(d)
  if (!d.floors || d.floors.length <= 1) return ramps
  for (let fi = 0; fi < d.floors.length - 1; fi++) {
    const fl = d.floors[fi]
    const fixtures = fi === d.active_floor ? d.fixtures : (fl.fixtures || [])
    for (const fx of fixtures) {
      if (fx.kind !== "StairsStraight" && fx.kind !== "StairsL" && fx.kind !== "StairsU") continue
      if ((fx.label || "").toLowerCase().includes("turun") || (fx.label || "").toLowerCase().includes("down")) continue
      const rad = ((fx.rot_deg || 0) * Math.PI) / 180
      const c = Math.cos(rad), s = Math.sin(rad)
      // Transform plan local (lx, ly) in mm -> glTF world (X, Z) in meters (X = wx/1000, Z = -wy/1000)
      const toWorldXZ = (lxMm: number, lyMm: number): [number, number] => [
        (fx.pos.x + lxMm * c - lyMm * s) * 0.001,
        -(fx.pos.y + lxMm * s + lyMm * c) * 0.001,
      ]
      // Local +X unit vector & Local +Y unit vector in glTF XZ plane
      const lxUx = c, lxUz = -s
      const lyVx = -s, lyVz = -c
      const hw = fx.width_mm * 0.5
      const hd = fx.depth_mm * 0.5
      const yLow = elevsM[fi]
      const yHigh = elevsM[fi + 1]
      const pushLocalSubRamp = (
        lx0: number, lx1: number, ly0: number, ly1: number,
        climbAxis: "+y" | "-y" | "+x",
        zStart: number, zEnd: number,
      ) => {
        const [cx, cz] = toWorldXZ((lx0 + lx1) * 0.5, (ly0 + ly1) * 0.5)
        const subHW = Math.abs(lx1 - lx0) * 0.0005
        const subHD = Math.abs(ly1 - ly0) * 0.0005
        if (climbAxis === "+y") {
          ramps.push({ cx_m: cx, cz_m: cz, ux: lxUx, uz: lxUz, vx: lyVx, vz: lyVz, halfW_m: subHW, halfD_m: subHD, yLow_m: zStart, yHigh_m: zEnd })
        } else if (climbAxis === "-y") {
          ramps.push({ cx_m: cx, cz_m: cz, ux: lxUx, uz: lxUz, vx: -lyVx, vz: -lyVz, halfW_m: subHW, halfD_m: subHD, yLow_m: zStart, yHigh_m: zEnd })
        } else {
          // Climb along local +X (StairsL upper leg!)
          ramps.push({ cx_m: cx, cz_m: cz, ux: lyVx, uz: lyVz, vx: lxUx, vz: lxUz, halfW_m: subHD, halfD_m: subHW, yLow_m: zStart, yHigh_m: zEnd })
        }
      }

      if (fx.kind === "StairsL") {
        // Exact match to mesh3d.blood StairsL geometry (8 lower steps + landing + 7 upper steps)
        const legW = hw * 0.95
        const landY = hd - legW
        const yLand = yLow + (yHigh - yLow) * (9 / 16)
        pushLocalSubRamp(-hw, -hw + legW, -hd, landY, "+y", yLow, yLand)
        pushLocalSubRamp(-hw, -hw + legW, landY, hd, "+y", yLand, yLand)
        pushLocalSubRamp(-hw + legW, hw, landY, hd, "+x", yLand, yHigh)
      } else if (fx.kind === "StairsU") {
        // Exact match to mesh3d.blood StairsU geometry (7 up + landing + 7 return)
        const landY = hd - hw * 0.90
        const yLand = yLow + (yHigh - yLow) * (8 / 15)
        pushLocalSubRamp(-hw, 0, -hd, landY, "+y", yLow, yLand)
        pushLocalSubRamp(-hw, hw, landY, hd, "+y", yLand, yLand)
        pushLocalSubRamp(0, hw, -hd, landY, "-y", yLand, yHigh)
      } else {
        pushLocalSubRamp(-hw, hw, -hd, hd, "+y", yLow, yHigh)
      }
    }
  }
  return ramps
}

let customTexWallDataUrl: string | null = null
let customTexFloorDataUrl: string | null = null
let customTexTileSizeM = 0.80

function applyCustomTextureDataUrl(slot: "wall" | "floor", dataUrl: string | null) {
  if (slot === "wall") customTexWallDataUrl = dataUrl
  else customTexFloorDataUrl = dataUrl
  if (!dataUrl) {
    viewer3d?.setCustomTexture(slot, null)
    renderToolOptions()
    return
  }
  const img = new Image()
  img.onload = () => {
    viewer3d?.setCustomTexture(slot, img, customTexTileSizeM)
    renderToolOptions()
  }
  img.src = dataUrl
}

let sunTimelapseRaf: number | null = null
function stopSunTimelapse() {
  if (sunTimelapseRaf !== null) {
    cancelAnimationFrame(sunTimelapseRaf)
    sunTimelapseRaf = null
    renderToolOptions()
  }
}
function toggleSunTimelapse() {
  if (sunTimelapseRaf !== null) {
    stopSunTimelapse()
    setFeedback(bi("Timelapse bayangan dihentikan.", "Shadow study timelapse paused."))
    return
  }
  if (!viewer3d) return
  viewer3d.showSunPath = true
  let lastTs = performance.now()
  const tick = (now: number) => {
    if (!viewer3d || !is3DVisible()) { stopSunTimelapse(); return }
    const dt = Math.min(0.1, (now - lastTs) / 1000)
    lastTs = now
    isoSunHour += dt * 2.4
    if (isoSunHour > 18.0 || isoSunHour < 6.2) isoSunHour = 6.2
    viewer3d.sunHour = isoSunHour
    viewer3d.invalidateShadows()
    viewer3d.render()
    const slider = document.getElementById("v3d-sun-slider") as HTMLInputElement | null
    if (slider) slider.value = isoSunHour.toFixed(1)
    sunTimelapseRaf = requestAnimationFrame(tick)
  }
  sunTimelapseRaf = requestAnimationFrame(tick)
  renderToolOptions()
  setFeedback(bi("Timelapse studi bayangan 06:00-18:00 berjalan.", "Shadow study timelapse (06:00-18:00) running."))
}

function renderWalkMinimap(info: { mode: "orbit" | "walk"; walkPos: [number, number, number]; walkYaw: number }) {
  const wrap = document.getElementById("walk-minimap-wrap")
  const cv = document.getElementById("walk-minimap") as HTMLCanvasElement | null
  if (!wrap || !cv) return
  const show = is3DVisible() && info.mode === "walk" && !presentMode3D
  wrap.classList.toggle("hidden", !show)
  document.body.classList.toggle("walk-minimap-open", show)
  if (!show) return

  const floorCount = Math.max(1, doc.floors?.length || 1)
  const walkFlIdx = viewer3d ? viewer3d.getWalkFloorIndex() : Math.min(floorCount - 1, Math.max(0, Math.round((info.walkPos[1] - 1.65) / 3.2)))
  const flEl = document.getElementById("walk-mm-floor")
  if (flEl) flEl.textContent = `RADAR LT.${walkFlIdx + 1}`
  const physBtn = document.getElementById("btn-walk-physics")
  if (physBtn && viewer3d) {
    physBtn.textContent = viewer3d.walkCollision ? bi("Fisika", "Solid") : bi("Tembus", "Ghost")
    physBtn.classList.toggle("active", viewer3d.walkCollision)
  }
  const flBtn = document.getElementById("btn-walk-floor")
  if (flBtn) {
    flBtn.classList.toggle("hidden", floorCount <= 1)
    const nextFl = (walkFlIdx + 1) % floorCount
    flBtn.textContent = `Lt.${nextFl + 1}`
    flBtn.title = bi(`Pindah cepat ke Lantai ${nextFl + 1} di Walk View`, `Jump to Floor ${nextFl + 1} in Walk View`)
  }
  const doorBtn = document.getElementById("btn-walk-doors")
  if (doorBtn && viewer3d) {
    const isOpen = viewer3d.areMostDoorsOpen()
    doorBtn.textContent = isOpen ? bi("Tutup Pintu", "Close Doors") : bi("Buka Pintu", "Open Doors")
    doorBtn.classList.toggle("active", isOpen)
  }
  const lightBtn = document.getElementById("btn-walk-lights")
  if (lightBtn && viewer3d) {
    const lit = viewer3d.interiorLightsOn === true || (viewer3d.interiorLightsOn === null && isoSunHour >= 17.5)
    lightBtn.textContent = lit ? bi("Lampu ON", "Lights ON") : bi("Lampu", "Lights")
    lightBtn.classList.toggle("active", lit)
  }

  const cw = 192, ch = 154
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
    cv.width = Math.round(cw * dpr)
    cv.height = Math.round(ch * dpr)
  }
  const g = cv.getContext("2d")
  if (!g) return
  g.save()
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const isDark = themeMode === "dark"
  g.fillStyle = isDark ? "#17191C" : "#F4F4F0"
  g.fillRect(0, 0, cw, ch)

  const b = snap?.bounds || { min_x: 0, max_x: doc.lot_width_mm, min_y: 0, max_y: doc.lot_depth_mm }
  const minX = Math.min(0, b.min_x) - 400
  const maxX = Math.max(doc.lot_width_mm, b.max_x) + 400
  const minY = Math.min(0, b.min_y) - 400
  const maxY = Math.max(doc.lot_depth_mm, b.max_y) + 400
  const spanX = Math.max(1000, maxX - minX)
  const spanY = Math.max(1000, maxY - minY)
  const pad = 10
  const sc = Math.min((cw - pad * 2) / spanX, (ch - pad * 2) / spanY)
  const ox = (cw - spanX * sc) * 0.5
  const oy = (ch - spanY * sc) * 0.5
  walkMinimapBounds = { minX, maxX, minY, maxY, ox, oy, sc }

  const toX = (wxMm: number) => ox + (wxMm - minX) * sc
  const toY = (wyMm: number) => oy + (maxY - wyMm) * sc

  const mmFloorIso = snap?.floors_iso?.[walkFlIdx]
  const mmRooms = mmFloorIso?.rooms || snap?.rooms || []
  const mmWalls = mmFloorIso?.wall_polys || snap?.wall_polys || []

  for (const rm of mmRooms) {
    if (rm.is_exterior || rm.polygon.length < 3) continue
    g.beginPath()
    rm.polygon.forEach((p, idx) => {
      if (idx === 0) g.moveTo(toX(p.x), toY(p.y))
      else g.lineTo(toX(p.x), toY(p.y))
    })
    g.closePath()
    g.fillStyle = isDark ? "rgba(255,255,255,0.06)" : "rgba(17,17,17,0.04)"
    g.fill()
  }

  g.fillStyle = isDark ? "#E6E6E0" : "#111111"
  for (const wp of mmWalls) {
    if (wp.kind === "SiteBoundary" || wp.corners.length < 3) continue
    g.beginPath()
    wp.corners.forEach((c, idx) => {
      if (idx === 0) g.moveTo(toX(c.x), toY(c.y))
      else g.lineTo(toX(c.x), toY(c.y))
    })
    g.closePath()
    g.fill()
  }

  if (viewer3d) {
    for (const d of viewer3d.getDoorsState()) {
      const mx = (d.hx + d.ux * d.widthM * 0.5) * 1000
      const my = -(d.hz + d.uz * d.widthM * 0.5) * 1000
      g.fillStyle = d.openFrac > 0.45 ? "#1B9A59" : "#D97706"
      g.fillRect(toX(mx) - 2.5, toY(my) - 2.5, 5, 5)
    }
  }

  const camXMm = info.walkPos[0] * 1000
  const camYMm = -info.walkPos[2] * 1000
  const px = toX(camXMm)
  const py = toY(camYMm)
  const screenDir = -Math.PI * 0.5 + info.walkYaw
  g.beginPath()
  g.moveTo(px, py)
  g.arc(px, py, 24, screenDir - 0.48, screenDir + 0.48)
  g.closePath()
  g.fillStyle = "rgba(230, 51, 18, 0.24)"
  g.fill()

  g.beginPath()
  g.arc(px, py, 4.2, 0, Math.PI * 2)
  g.fillStyle = "#E63312"
  g.fill()
  g.strokeStyle = "#FFFFFF"
  g.lineWidth = 1.4
  g.stroke()
  g.restore()
}

let show3DHotspots = false
let active3DHotspotKey: string | null = null
let last3DHotspotSig = ""

function render3DHotspots(info: {
  mode: "orbit" | "walk"
  blueprintMode: boolean
  cssW: number
  cssH: number
  project: (wx: number, wy: number, wz: number) => { x: number; y: number; visible: boolean }
}) {
  const layer = document.getElementById("v3d-hotspots-layer")
  const c3d = document.getElementById("cad-canvas-3d") as HTMLCanvasElement | null
  if (!layer || !c3d) return
  const visible = show3DHotspots && is3DVisible() && !info.blueprintMode && !presentMode3D && !viewer3d?.xrayMode && Boolean(snap)
  layer.classList.toggle("hidden", !visible)
  if (!visible || !snap) return

  const cssW = Math.max(1, c3d.clientWidth)
  const cssH = Math.max(1, c3d.clientHeight)
  layer.style.left = `${c3d.offsetLeft}px`
  layer.style.top = `${c3d.offsetTop}px`
  layer.style.width = `${cssW}px`
  layer.style.height = `${cssH}px`

  const elevsM = getFloorElevationsM(doc)
  const items: {
    key: string
    floorIdx: number
    rm: EvalSnapshot["rooms"][number]
    wx: number
    wy: number
    wz: number
  }[] = []
  const floorsList = snap.floors_iso && snap.floors_iso.length > 0
    ? snap.floors_iso.map((f, idx) => ({ idx, rooms: f.rooms || [] }))
    : [{ idx: doc.active_floor || 0, rooms: snap.rooms || [] }]

  for (const fl of floorsList) {
    const baseY = elevsM[fl.idx] ?? (fl.idx * 3.2)
    for (const rm of fl.rooms) {
      if (rm.is_exterior || rm.area_mm2 < 1_500_000) continue
      items.push({
        key: `${fl.idx}:${rm.id}`,
        floorIdx: fl.idx,
        rm,
        wx: rm.centroid.x * 0.001,
        wy: baseY + ((rm.elevation_mm || 0) * 0.001) + 1.35,
        wz: -rm.centroid.y * 0.001,
      })
    }
  }

  const sig = `${doc.rev}|${getLang()}|${active3DHotspotKey || ""}|${items.map(i => `${i.key}:${i.rm.name}:${i.rm.floor_sku}`).join(",")}`
  if (sig !== last3DHotspotSig) {
    last3DHotspotSig = sig
    layer.innerHTML = ""
    for (const it of items) {
      const btn = document.createElement("button")
      btn.type = "button"
      btn.className = `v3d-hotspot-pin${active3DHotspotKey === it.key ? " active" : ""}`
      btn.dataset.hsKey = it.key
      const flPrefix = floorsList.length > 1 ? `L${it.floorIdx + 1} ` : ""
      const areaM2 = ((it.rm.area_mm2 || 0) / 1e6).toFixed(1)
      btn.textContent = `${flPrefix}${it.rm.name} (${areaM2} m2)`
      btn.onclick = ev => {
        ev.stopPropagation()
        active3DHotspotKey = active3DHotspotKey === it.key ? null : it.key
        last3DHotspotSig = ""
        viewer3d?.render()
      }
      layer.appendChild(btn)
    }

    const activeItem = items.find(i => i.key === active3DHotspotKey)
    if (activeItem) {
      const rm = activeItem.rm
      const hInfo = snap.hvac_water?.rooms?.find(h => h.room_id === rm.id || h.room_name === rm.name)
      const lInfo = snap.lighting?.rooms?.find(l => l.room_id === rm.id || l.room_name === rm.name)
      const card = document.createElement("div")
      card.className = "v3d-hotspot-card mono"
      card.dataset.hsCard = activeItem.key
      card.innerHTML = `
        <div class="v3d-hotspot-card-head">
          <span>${rm.name} (${bi(`Lt.${activeItem.floorIdx + 1}`, `Fl.${activeItem.floorIdx + 1}`)})</span>
          <button type="button" class="btn-close-x compact" data-hs-close="1" aria-label="${bi("Tutup", "Close")}">×</button>
        </div>
        <div class="v3d-hotspot-grid">
          <div><span>${bi("LUAS", "AREA")}</span><strong>${((rm.area_mm2 || 0) / 1e6).toFixed(2)} m2</strong></div>
          <div><span>${bi("LANTAI", "FLOOR")}</span><strong>${translateFloorSku(rm.floor_sku)}</strong></div>
          <div><span>${bi("PLAFON", "CEILING")}</span><strong>${translateCeilingStyle(rm.ceiling_style || doc.ceiling_style || "drop_cove")}</strong></div>
          <div><span>AC (SNI)</span><strong>${hInfo ? `${hInfo.recommended_pk}` : bi("Alami", "Natural")}</strong></div>
          <div><span>${bi("CAHAYA", "LIGHTING")}</span><strong>${lInfo ? `${lInfo.estimated_lux} Lux` : "-"}</strong></div>
          <div><span>${bi("ELEVASI", "ELEVATION")}</span><strong>${rm.elevation_mm ? `${(rm.elevation_mm / 10).toFixed(0)} cm` : "0 cm"}</strong></div>
        </div>
        <div class="v3d-hotspot-actions">
          <button type="button" class="btn-vermilion mono" data-hs-walk="1">${bi("Masuk (Walk)", "Walk Inside")}</button>
          <button type="button" class="btn-outline mono" data-hs-edit="1">${bi("Edit Ruang", "Edit Room")}</button>
        </div>
      `
      card.querySelector<HTMLButtonElement>("[data-hs-close]")!.onclick = ev => {
        ev.stopPropagation()
        active3DHotspotKey = null
        last3DHotspotSig = ""
        viewer3d?.render()
      }
      card.querySelector<HTMLButtonElement>("[data-hs-walk]")!.onclick = ev => {
        ev.stopPropagation()
        if (activeItem.floorIdx !== doc.active_floor && doc.floors.length > 1) {
          runCmd({ SwitchFloor: { index: activeItem.floorIdx } })
        }
        focus3DCameraOnRoom(rm)
      }
      card.querySelector<HTMLButtonElement>("[data-hs-edit]")!.onclick = ev => {
        ev.stopPropagation()
        if (activeItem.floorIdx !== doc.active_floor && doc.floors.length > 1) {
          runCmd({ SwitchFloor: { index: activeItem.floorIdx } })
        }
        selectEntity("room", rm.id, true)
      }
      layer.appendChild(card)
    }
  }

  // Update projected 2D screen coordinates cleanly with exact-width de-overlap so pins never pile up (60 FPS!)
  const placedPins: { x: number; y: number; hw: number }[] = []
  for (const it of items) {
    const pt = info.project(it.wx, it.wy, it.wz)
    const pin = layer.querySelector<HTMLButtonElement>(`[data-hs-key="${it.key}"]`)
    const inBounds = pt.visible && pt.x >= 28 && pt.x <= cssW - 28 && pt.y >= 24 && pt.y <= cssH - 24
    const hw = Math.max(76, ((pin?.offsetWidth || 180) * 0.5) + 4)
    let py = pt.y
    if (inBounds) {
      for (let tries = 0; tries < 8; tries++) {
        const hit = placedPins.some(p => Math.abs(p.x - pt.x) < (p.hw + hw) && Math.abs(p.y - py) < 25)
        if (!hit) break
        py = Math.max(24, py - 26)
      }
      placedPins.push({ x: pt.x, y: py, hw })
    }
    if (pin) {
      pin.style.display = inBounds ? "inline-flex" : "none"
      if (inBounds) {
        pin.style.left = `${pt.x.toFixed(1)}px`
        pin.style.top = `${py.toFixed(1)}px`
      }
    }
    if (active3DHotspotKey === it.key) {
      const card = layer.querySelector<HTMLElement>(`[data-hs-card="${it.key}"]`)
      if (card) {
        card.style.display = inBounds ? "block" : "none"
        if (inBounds) {
          const cx = Math.max(126, Math.min(cssW - 126, pt.x))
          const cy = Math.max(185, Math.min(cssH - 28, py))
          card.style.left = `${cx.toFixed(1)}px`
          card.style.top = `${cy.toFixed(1)}px`
        }
      }
    }
  }
}

function renderBlueprint3DHud(info: {
  mode: "orbit" | "walk"
  walkPos: [number, number, number]
  walkYaw: number
  blueprintMode: boolean
  showGrid: boolean
  exploded: boolean
  bounds: [number, number, number, number, number, number]
  cssW: number
  cssH: number
  project: (wx: number, wy: number, wz: number) => { x: number; y: number; visible: boolean }
}) {
  renderWalkMinimap(info)
  render3DHotspots(info)
  const hud = document.getElementById("cad-canvas-3d-hud") as HTMLCanvasElement | null
  const c3d = document.getElementById("cad-canvas-3d") as HTMLCanvasElement | null
  if (!hud || !c3d) return
  if (!info.blueprintMode || !info.showGrid || !is3DVisible()) {
    hud.classList.add("hidden")
    return
  }
  const cssW = Math.max(1, c3d.clientWidth)
  const cssH = Math.max(1, c3d.clientHeight)
  hud.classList.remove("hidden")
  hud.style.left = `${c3d.offsetLeft}px`
  hud.style.top = `${c3d.offsetTop}px`
  hud.style.width = `${cssW}px`
  hud.style.height = `${cssH}px`

  const dpr = window.devicePixelRatio || 1
  const bw = Math.round(cssW * dpr)
  const bh = Math.round(cssH * dpr)
  if (hud.width !== bw || hud.height !== bh) {
    hud.width = bw
    hud.height = bh
  }
  const g = hud.getContext("2d")
  if (!g) return
  g.save()
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, cssW, cssH)

  const [bx0, bx1, _by0, by1, bz0, bz1] = info.bounds
  const spanW = Math.max(0.1, bx1 - bx0)
  const spanD = Math.max(0.1, bz1 - bz0)
  const dimOff = 1.15
  const dimY = -0.16
  const placed: { x: number; y: number; r: number }[] = []

  const canPlace = (x: number, y: number, r: number) => {
    if (x < 12 || x > cssW - 12 || y < 12 || y > cssH - 12) return false
    for (const p of placed) {
      if (Math.hypot(x - p.x, y - p.y) < r + p.r) return false
    }
    placed.push({ x, y, r })
    return true
  }

  const drawBadge = (
    x: number,
    y: number,
    text: string,
    border = "#7DD3FC",
    fg = "#F4F8FF",
    bg = "rgba(6, 34, 82, 0.94)",
    align: "center" | "left" | "right" = "center",
  ) => {
    g.font = "600 10.5px 'IBM Plex Mono', monospace"
    const tw = g.measureText(text).width
    const pw = tw + 12
    const ph = 18
    const rawRx = align === "left" ? x : align === "right" ? x - pw : x - pw * 0.5
    const rx = Math.max(8, Math.min(cssW - pw - 8, rawRx))
    const ry = Math.max(8, Math.min(cssH - ph - 8, y - ph * 0.5))
    g.fillStyle = bg
    g.fillRect(rx, ry, pw, ph)
    g.strokeStyle = border
    g.lineWidth = 1
    g.strokeRect(rx + 0.5, ry + 0.5, pw - 1, ph - 1)
    g.fillStyle = fg
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(text, rx + pw * 0.5, ry + ph * 0.5 + 0.5)
  }

  // 1. Outer Building Dimension Badges (Width X along front chain & Depth Z along left chain)
  const pW = info.project((bx0 + bx1) * 0.5, dimY, bz1 + dimOff + 0.35)
  if (pW.visible && canPlace(pW.x, pW.y, 18)) {
    drawBadge(pW.x, pW.y, `${spanW.toFixed(2)} m`, "#7DD3FC", "#F4F8FF")
  }
  const pD = info.project(bx0 - dimOff - 0.35, dimY, (bz0 + bz1) * 0.5)
  if (pD.visible && canPlace(pD.x, pD.y, 18)) {
    drawBadge(pD.x, pD.y, `${spanD.toFixed(2)} m`, "#7DD3FC", "#F4F8FF")
  }

  // 2. Vertical Elevation Datum Readouts along Front-Left Elevation Pole
  const poleX = bx0 - dimOff
  const poleZ = bz1 + dimOff
  const isMulti = doc.floors && doc.floors.length > 1
  const lv2M = isMulti ? (doc.floors[1].elevation_mm || 3200) * 0.001 : 3.0
  const datums: { y: number; label: string; col: string }[] = info.exploded
    ? [
        { y: -0.82 - 1.45, label: "-0.82 FND", col: "#7DD3FC" },
        { y: 0.0, label: "±0.00 LT.1", col: "#F4F8FF" },
        { y: lv2M, label: `+${lv2M.toFixed(2)} ${isMulti ? "LT.2" : "RB"}`, col: "#F4F8FF" },
        { y: 3.0 + 1.70, label: "+3.00 C75", col: "#93C5FD" },
        { y: by1 + 3.15, label: `+${by1.toFixed(2)} ATAP`, col: "#F4F8FF" },
      ]
    : [
        { y: -0.82, label: "-0.82 FND", col: "#7DD3FC" },
        { y: 0.0, label: "±0.00 LT.1", col: "#F4F8FF" },
        { y: lv2M, label: `+${lv2M.toFixed(2)} ${isMulti ? "LT.2" : "RB"}`, col: "#F4F8FF" },
        { y: by1, label: `+${by1.toFixed(2)} ATAP`, col: "#F4F8FF" },
      ]

  for (const d of datums) {
    const pt = info.project(poleX, d.y, poleZ)
    if (!pt.visible) continue
    const placeRight = pt.x < 112
    const anchorX = placeRight ? pt.x + 12 : pt.x - 12
    if (!canPlace(placeRight ? anchorX + 34 : anchorX - 34, pt.y, 11)) continue
    g.strokeStyle = d.col
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(pt.x, pt.y)
    g.lineTo(anchorX, pt.y)
    g.stroke()
    drawBadge(anchorX, pt.y, d.label, d.col, "#F4F8FF", "rgba(6, 34, 82, 0.94)", placeRight ? "left" : "right")
  }

  // 3. Structural Grid As Bubbles (A-B-C along back X, 1-2-3 along right Z)
  const sg = snap?.foundation
  if (sg) {
    for (const ax of sg.x_axes) {
      const wx = ax.coord_mm * 0.001
      const pt = info.project(wx, dimY, bz0 - 0.95)
      const ptTick = info.project(wx, dimY, bz0 - 0.15)
      if (!pt.visible || !canPlace(pt.x, pt.y, 11)) continue
      if (ptTick.visible) {
        g.strokeStyle = "rgba(125, 211, 252, 0.60)"
        g.lineWidth = 1
        g.setLineDash([3, 3])
        g.beginPath()
        g.moveTo(ptTick.x, ptTick.y)
        g.lineTo(pt.x, pt.y)
        g.stroke()
        g.setLineDash([])
      }
      g.beginPath()
      g.arc(pt.x, pt.y, 9.5, 0, Math.PI * 2)
      g.fillStyle = "#062657"
      g.fill()
      g.strokeStyle = "#7DD3FC"
      g.lineWidth = 1.25
      g.stroke()
      g.fillStyle = "#F4F8FF"
      g.font = "700 10px 'IBM Plex Mono', monospace"
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.fillText(ax.label, pt.x, pt.y + 0.5)
    }
    for (const ay of sg.y_axes) {
      const wz = -ay.coord_mm * 0.001
      const pt = info.project(bx1 + 0.95, dimY, wz)
      const ptTick = info.project(bx1 + 0.15, dimY, wz)
      if (!pt.visible || !canPlace(pt.x, pt.y, 11)) continue
      if (ptTick.visible) {
        g.strokeStyle = "rgba(125, 211, 252, 0.60)"
        g.lineWidth = 1
        g.setLineDash([3, 3])
        g.beginPath()
        g.moveTo(ptTick.x, ptTick.y)
        g.lineTo(pt.x, pt.y)
        g.stroke()
        g.setLineDash([])
      }
      g.beginPath()
      g.arc(pt.x, pt.y, 9.5, 0, Math.PI * 2)
      g.fillStyle = "#062657"
      g.fill()
      g.strokeStyle = "#7DD3FC"
      g.lineWidth = 1.25
      g.stroke()
      g.fillStyle = "#F4F8FF"
      g.font = "700 10px 'IBM Plex Mono', monospace"
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.fillText(ay.label, pt.x, pt.y + 0.5)
    }
  }

  // 4. Tectonic Tier Callouts when 4-Tier Exploded Axonometric is ON
  if (info.exploded) {
    const midZ = (bz0 + bz1) * 0.5
    const tiers: { y: number; text: string; col: string }[] = [
      { y: -1.9, text: "01 FONDASI & SLOOF", col: "#7DD3FC" },
      { y: 1.4, text: "02 STRUKTUR & MEP", col: "#38BDF8" },
      { y: 4.8, text: "03 KUDA-KUDA C75", col: "#BAE6FD" },
      { y: by1 + 3.0, text: "04 PENUTUP ATAP", col: "#F4F8FF" },
    ]
    for (const tr of tiers) {
      const pt = info.project(bx1 + 0.9, tr.y, midZ)
      if (pt.visible && canPlace(pt.x + 48, pt.y, 11)) {
        drawBadge(pt.x + 8, pt.y, tr.text, tr.col, "#F4F8FF", "rgba(6, 34, 82, 0.94)", "left")
      }
    }
  }
  g.restore()
}

function ensureViewer3dSynced(force = false) {
  if (!viewer3d) {
    viewer3d = new OrthoViewer3D($<HTMLCanvasElement>("cad-canvas-3d"))
    viewer3d.onPickRay = handlePick3DRay
    viewer3d.onTryStart3DDrag = handleTryStart3DDrag
    viewer3d.onDrag3DMove = handleDrag3DMove
    viewer3d.onDrag3DEnd = handleDrag3DEnd
    viewer3d.onPostRender = renderBlueprint3DHud
  }
  if (!viewer3d.isAvailable()) {
    setFeedback("WebGL tidak tersedia di browser ini; gunakan mode ISO 2.5D.", true)
    return
  }
  viewer3d.darkMode = themeMode === "dark"
  viewer3d.qualityMode = quality3DMode
  viewer3d.sunHour = isoSunHour
  viewer3d.northDeg = isoNorthDeg
  applyDocArchStylesToViewer()
  // Collect all MEP LightPoints across all floors as real 3D warm interior lamps!
  const lamps: { x: number; y: number; z: number }[] = []
  if (doc.floors && doc.floors.length > 1) {
    doc.floors.forEach((fl, idx) => {
      const nodes = idx === doc.active_floor ? doc.mep_nodes : fl.mep_nodes
      const elevM = fl.elevation_mm * 0.001
      for (const mn of nodes) {
        if (mn.kind === "LightPoint") {
          lamps.push({ x: mn.pos.x * 0.001, y: elevM + 2.75, z: -mn.pos.y * 0.001 })
        }
      }
    })
  } else {
    const elevM = (doc.floor_elevation_mm || 0) * 0.001
    for (const mn of doc.mep_nodes) {
      if (mn.kind === "LightPoint") {
        lamps.push({ x: mn.pos.x * 0.001, y: elevM + 2.75, z: -mn.pos.y * 0.001 })
      }
    }
  }
  // Also emit warm 3000K night point lights from backlit CustomSolid WallNiche / lamp solids (#075) & garden bollards (#080)
  for (const cs of (doc.custom_solids || [])) {
    if (lamps.length >= 11) break
    if (cs.kind === "WallNiche" || cs.material === "lamp") {
      lamps.push({
        x: cs.pos.x * 0.001,
        y: ((doc.floor_elevation_mm || 0) + cs.z_mm + cs.height_mm * 0.75) * 0.001,
        z: -cs.pos.y * 0.001,
      })
    }
  }
  for (const f of doc.fixtures) {
    if (lamps.length >= 11) break
    if (f.asset_id === "garden_lamp_bollard") {
      lamps.push({
        x: f.pos.x * 0.001,
        y: ((doc.floor_elevation_mm || 0) + 660) * 0.001,
        z: -f.pos.y * 0.001,
      })
    }
  }
  // Add warm exterior front-door wall sconce lights & garden accent lights at dusk/night (#052, #071)
  if (lamps.length < 11) {
    const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
    const wMap = new Map(doc.walls.map(w => [w.id, w]))
    for (const o of doc.openings) {
      if (lamps.length >= 11) break
      const k = o.kind as any
      if (!k || (!k.DoorSingle && !k.DoorDouble)) continue
      const w = wMap.get(o.wall_id)
      if (!w || w.kind === "SiteBoundary") continue
      const pa = vMap.get(w.a), pb = vMap.get(w.b)
      if (!pa || !pb) continue
      const dx = pb.x - pa.x, dy = pb.y - pa.y
      const len = Math.hypot(dx, dy)
      if (len < 300) continue
      const midY = (pa.y + pb.y) * 0.5
      if (Math.abs(midY - (snap.bounds.min_y || 0)) > 650 && Math.abs(midY - 3500) > 400) continue
      const ux = dx / len, uy = dy / len
      const sMid = o.offset_mm + o.width_mm * 0.5
      const lx = (pa.x + ux * sMid) * 0.001
      const lz = -(pa.y + uy * sMid - 420) * 0.001
      lamps.push({ x: lx, y: 1.92, z: lz })
    }
  }
  if (lamps.length < 11) {
    const lotWm = (doc.lot_width_mm || 6000) * 0.001
    lamps.push({ x: lotWm * 0.25, y: 1.95, z: -Math.max(0.8, (snap.bounds.min_y || 2500) * 0.001 - 0.55) })
    lamps.push({ x: lotWm * 0.78, y: 1.95, z: -Math.max(0.8, (snap.bounds.min_y || 2500) * 0.001 - 0.55) })
  }
  viewer3d.setPointLights(lamps)
  // Register any user-uploaded custom 1:1 GLB assets into this WebGL context
  for (const [aid, buf] of customGlbBuffers.entries()) {
    viewer3d.registerAssetGlb(aid, buf)
  }
  const nextShellFp = computeShellFingerprint(doc)
  if (force || glbShellFingerprint !== nextShellFp) {
    // Load watertight dynamic parametric shell ONLY when structural/floor/wall/roof geometry actually changed!
    const glbShell = engine.exportGlbShell(doc)
    viewer3d.loadGlb(glbShell, doc.lot_width_mm / 1000, doc.lot_depth_mm / 1000)
    glbShellFingerprint = nextShellFp
    glbDirtyRev = doc.rev
  }
  if (viewer3d.xrayMode || viewer3d.blueprintMode) {
    const nextXrayFp = computeXrayFingerprint(doc)
    if (force || glbXrayFingerprint !== nextXrayFp) {
      const glbXray = engine.exportGlbXray(doc)
      viewer3d.loadXrayGlb(glbXray)
      glbXrayFingerprint = nextXrayFp
    }
  }
  // Sync curated 1:1 Blender Multi-GLB asset instances, 60 FPS interactive 3D doors, Walk colliders & multi-story stair ramps (#103, #110, #117)!
  viewer3d.setInteractiveDoors(buildInteractiveDoors3D(doc))
  viewer3d.setWalkColliders(buildWalkColliders3D(doc))
  viewer3d.setStairRamps(buildStairRamps3D(doc), getFloorElevationsM(doc))
  viewer3d.setAssetInstances(buildAssetInstances3D(doc, snap.rooms, assetCatalog))
  if (customTexWallDataUrl && !viewer3d.hasCustomTexture("wall")) applyCustomTextureDataUrl("wall", customTexWallDataUrl)
  if (customTexFloorDataUrl && !viewer3d.hasCustomTexture("floor")) applyCustomTextureDataUrl("floor", customTexFloorDataUrl)
}

function renderAssetCatalog() {
  const catEl = document.getElementById("asset-cat-strip")
  const gridEl = document.getElementById("asset-catalog-grid")
  if (!catEl || !gridEl) return

  const cats = ["Semua", ...Array.from(new Set(assetCatalog.map(a => a.category)))]
  catEl.innerHTML = cats.map(c =>
    `<button type="button" class="asset-cat-btn btn-with-ico ${c === activeAssetCategory ? "active" : ""}" data-acat="${c}">${ico(categoryIcon(c), 12)}<span>${c}</span></button>`
  ).join("")
  catEl.querySelectorAll<HTMLButtonElement>(".asset-cat-btn").forEach(btn => {
    btn.onclick = () => {
      activeAssetCategory = btn.dataset.acat || "Semua"
      renderAssetCatalog()
    }
  })

  const filtered = activeAssetCategory === "Semua"
    ? assetCatalog
    : assetCatalog.filter(a => a.category === activeAssetCategory)

  gridEl.innerHTML = filtered.map(item => {
    const dimTxt = `${Math.round(item.width_mm / 10)}x${Math.round(item.depth_mm / 10)} cm`
    const mountTxt = item.mount === "wall" ? "DINDING" : item.mount === "ceiling" ? "PLAFON" : "LANTAI"
    const isArmed = tool === "fixture" && (armedAssetId === item.id || (!armedAssetId && fixtureKind === item.fixtureKind))
    const previewHtml = item.isCustom
      ? assetSvgPreview(item)
      : `<img class="asset-thumb" src="/assets/thumbs/${item.id}.webp" alt="${item.name}" width="280" height="196" loading="lazy" />`
    return `
      <button type="button" class="asset-card ${isArmed ? "armed" : ""}" draggable="true" data-asset-id="${item.id}" title="${item.name} (${dimTxt}, tinggi ${Math.round(item.height_mm / 10)} cm). Drag ke 2D/3D atau klik.">
        <div class="asset-glyph">${previewHtml}</div>
        <div class="asset-name">${item.name}</div>
        <div class="asset-meta mono">
          <span>${dimTxt}</span>
          <span class="asset-mount">${mountTxt}</span>
        </div>
      </button>
    `
  }).join("")

  gridEl.querySelectorAll<HTMLButtonElement>(".asset-card").forEach(card => {
    const aid = card.dataset.assetId!
    const item = assetCatalog.find(x => x.id === aid)
    if (!item) return
    card.ondragstart = e => {
      draggingCatalogAssetId = aid
      e.dataTransfer?.setData("text/ortho-asset", aid)
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy"
      setFeedback(`Tarik '${item.name}': Area Hijau = Kosong, Area Merah = Sudah Terisi.`)
    }
    card.ondragend = () => {
      draggingCatalogAssetId = null
      drag2DAssetPreview = null
      viewer3d?.setFootprintOverlays([])
      viewer3d?.setGhostAsset(null)
      if (is2DVisible()) renderCanvas()
    }
    card.onclick = () => {
      armedAssetId = item.id
      fixtureKind = item.fixtureKind
      setTool("fixture")
      renderAssetCatalog()
      setFeedback(`Aset 1:1 '${item.name}' siap dipasang (klik kanvas 2D atau tarik langsung ke 3D, R putar).`)
    }
  })
}

function dropCatalogAssetAt(assetId: string, clientX: number, clientY: number, is3D: boolean) {
  if (readOnlyShareMode) {
    setFeedback("Mode Pratinjau Klien (Read-Only): klik Duplikat & Edit terlebih dahulu.")
    return
  }
  const item = assetCatalog.find(x => x.id === assetId)
  if (!item) return

  let rawPt: PtMm | null = null
  if (is3D) {
    if (!viewer3d) return
    const floorY_m = (doc.floor_elevation_mm || 0) * 0.001
    const hit = viewer3d.screenToWorldFloor(clientX, clientY, floorY_m)
    if (!hit) {
      setFeedback("Arahkan kursor tepat ke area lantai 3D saat melepas aset.", true)
      return
    }
    rawPt = { x: hit.x_mm, y: hit.y_mm }
  } else {
    const rect = canvas.getBoundingClientRect()
    rawPt = screenToWorld(clientX - rect.left, clientY - rect.top)
  }

  const placed = snapAssetToArchitecture(doc, rawPt, item, fixtureRotDeg)
  const cand: FootprintBox = {
    x_mm: placed.pos.x,
    y_mm: placed.pos.y,
    width_mm: item.width_mm,
    depth_mm: item.depth_mm,
    height_mm: item.height_mm,
    mount_z_mm: item.mount_z_mm,
    rot_deg: placed.rot_deg,
    mount: item.mount,
    label: item.name,
  }
  const check = checkInteriorPlacement(doc, assetCatalog, cand)
  drag2DAssetPreview = null
  draggingCatalogAssetId = null
  viewer3d?.setFootprintOverlays([])
  viewer3d?.setGhostAsset(null)
  if (!check.ok) {
    setFeedback(`AREA MERAH: Tidak bisa menaruh '${item.name}', bertabrakan dengan ${check.collidedLabel}. Geser ke area hijau.`, true)
    if (is2DVisible()) renderCanvas()
    return
  }

  const prevMaxId = doc.fixtures.reduce((m, f) => Math.max(m, f.id), 0)
  const res = engine.apply(doc, {
    PlaceFixture: {
      pos: placed.pos,
      width_mm: item.width_mm,
      depth_mm: item.depth_mm,
      rot_deg: placed.rot_deg,
      label: item.name,
      kind: item.fixtureKind,
    },
  })
  if (!res.ok) {
    setFeedback(res.message, true)
    return
  }
  let nextDoc = normalizeDoc(res.doc)
  if (item.id) {
    const added = nextDoc.fixtures.find(f => f.id > prevMaxId)
    if (added) {
      const aRes = engine.apply(nextDoc, { SetFixtureAsset: { fixture_id: added.id, asset_id: item.id } })
      if (aRes.ok) nextDoc = normalizeDoc(aRes.doc)
    }
  }
  commitDoc(
    nextDoc,
    `AREA HIJAU: ${item.name} (${Math.round(item.width_mm / 10)}x${Math.round(item.depth_mm / 10)} cm) terpasang 1:1${placed.snappedWall ? " (auto-align dinding)" : ""}.`,
  )
}

function renderToolOptions() {
  const hint = $("tool-hint")
  const extra = $("tool-extra-controls")
  hint.classList.toggle("hidden", viewMode === "3d" && !measure3DMode)
  extra.innerHTML = ""

  if (viewMode === "elev") {
    hint.textContent = "Tampak 4 Sisi dan Potongan A-A / B-B: proyeksi otomatis dari Wall-Graph lintas lantai."
    const rStyle = doc?.roof_style || "pelana"
    const intRooms = (snap?.rooms || []).filter(r => r.floor_sku !== "floor_void" && r.polygon.length >= 3)
    if (elevInteriorRoomId == null || !intRooms.some(r => r.id === elevInteriorRoomId)) {
      elevInteriorRoomId = (selectedRoomId && intRooms.some(r => r.id === selectedRoomId))
        ? selectedRoomId
        : (intRooms[0]?.id ?? null)
    }
    const intRoomSel = elevSubMode === "interior" && intRooms.length > 0
      ? `<select id="opt-elev-room" aria-label="Pilih ruangan tampak interior">${intRooms.map(r => `<option value="${r.id}" ${r.id === elevInteriorRoomId ? "selected" : ""}>Ruang: ${r.name}</option>`).join("")}</select>`
      : ""
    extra.innerHTML = `
      <select id="opt-elev-mode">
        <option value="both" ${elevSubMode === "both" ? "selected" : ""}>Depan + Potongan A-A</option>
        <option value="4sides" ${elevSubMode === "4sides" ? "selected" : ""}>4 Tampak Penuh (2x2)</option>
        <option value="sections" ${elevSubMode === "sections" ? "selected" : ""}>Potongan A-A + B-B</option>
        <option value="interior" ${elevSubMode === "interior" ? "selected" : ""}>Tampak Interior Ruang (4 Sisi)</option>
        <option value="front" ${elevSubMode === "front" ? "selected" : ""}>Tampak Depan</option>
        <option value="back" ${elevSubMode === "back" ? "selected" : ""}>Tampak Belakang</option>
        <option value="left" ${elevSubMode === "left" ? "selected" : ""}>Tampak Samping Kiri</option>
        <option value="right" ${elevSubMode === "right" ? "selected" : ""}>Tampak Samping Kanan</option>
        <option value="section" ${elevSubMode === "section" ? "selected" : ""}>Potongan A-A</option>
        <option value="section_bb" ${elevSubMode === "section_bb" ? "selected" : ""}>Potongan B-B</option>
      </select>
      ${intRoomSel}
      <select id="opt-roof-style">
        <option value="pelana" ${rStyle === "pelana" ? "selected" : ""}>Atap Pelana</option>
        <option value="limasan" ${rStyle === "limasan" ? "selected" : ""}>Atap Limasan</option>
        <option value="miring" ${rStyle === "miring" ? "selected" : ""}>Atap Miring / Mono-Pitch</option>
        <option value="datar" ${rStyle === "datar" ? "selected" : ""}>Atap Datar / Parapet</option>
      </select>
    `
    $<HTMLSelectElement>("opt-elev-mode").onchange = e => {
      elevSubMode = (e.target as HTMLSelectElement).value as any
      renderToolOptions()
      renderCanvas()
    }
    const rmSel = document.getElementById("opt-elev-room") as HTMLSelectElement | null
    if (rmSel) {
      rmSel.onchange = () => {
        elevInteriorRoomId = Number(rmSel.value) || null
        renderCanvas()
      }
    }
    $<HTMLSelectElement>("opt-roof-style").onchange = e => {
      runCmd({ SetRoofStyle: { style: (e.target as HTMLSelectElement).value } })
    }
    return
  }

  if (viewMode === "3d") {
    const v3 = viewer3d
    const hh = Math.floor(isoSunHour)
    const mm = Math.round((isoSunHour - hh) * 60)
    const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
    const isWalk = v3?.mode === "walk"
    const cutLvl = v3?.cutawayLevel ?? 0
    const cutTxt = cutLvl === 0
      ? (v3?.showRoof === false ? bi("Tanpa Atap", "No Roof") : bi("Atap Penuh", "Full Roof"))
      : cutLvl === 1 ? bi("Potong Lt.1", "Cut Fl.1") : bi("Potong Lt.2", "Cut Fl.2")
    const envTxt = v3?.envPreset === "studio" ? "Studio" : "Taman"
    const roomCamOpts = (snap?.rooms || [])
      .filter(r => r.floor_sku !== "floor_void" && r.area_mm2 >= 1_500_000)
      .map(r => `<option value="room:${r.id}" ${active3DCamPreset === `room:${r.id}` ? "selected" : ""}>Ruang: ${r.name}</option>`)
      .join("")
    const bmkOpts = (doc.camera_bookmarks || [])
      .map(bm => `<option value="bmk:${bm.id}" ${active3DCamPreset === `bmk:${bm.id}` ? "selected" : ""}>★ ${bm.name}</option>`)
      .join("")
    const hasPool = doc.fixtures.some(f => f.kind === "SwimmingPool")
    hint.textContent = measure3DMode
      ? "MODE UKUR LASER 3D: klik 2 titik di dinding/lantai/plafon/furnitur untuk mengukur jarak & tinggi (Esc batal)"
      : (v3 ? `${v3.getStatusText()} · Klik dinding/aset edit langsung` : "3D PBR: drag orbit 360 derajat")
    extra.innerHTML = `
      <select id="v3d-cam-preset" title="Kamera eksterior, ruang interior, dan bookmark proyek tersimpan">
        <optgroup label="Eksterior &amp; Umum">
          <option value="exterior" ${active3DCamPreset === "exterior" ? "selected" : ""}>Fasad Hero</option>
          <option value="angle34" ${active3DCamPreset === "angle34" ? "selected" : ""}>Sudut 3/4</option>
          <option value="birdeye" ${active3DCamPreset === "birdeye" ? "selected" : ""}>Bird-Eye</option>
          <option value="rear" ${active3DCamPreset === "rear" ? "selected" : ""}>Belakang</option>
          <option value="living" ${active3DCamPreset === "living" ? "selected" : ""}>Interior Walk</option>
          ${hasPool ? `<option value="pool" ${active3DCamPreset === "pool" ? "selected" : ""}>Area Kolam Renang</option>` : ""}
        </optgroup>
        ${bmkOpts ? `<optgroup label="Bookmark Kamera Proyek">${bmkOpts}</optgroup>` : ""}
        ${roomCamOpts ? `<optgroup label="Kamera Interior Ruang (1-Klik)">${roomCamOpts}</optgroup>` : ""}
      </select>
      <button id="btn-3d-walk" type="button" class="${isWalk ? "btn-vermilion" : "btn-outline"} btn-with-ico mono">${ico(isWalk ? "orbit" : "walk", 13)}<span>${isWalk ? "Orbit" : "Walk"}</span></button>
      <button id="btn-3d-xray" type="button" class="${v3?.xrayMode ? "btn-vermilion" : "btn-outline"} btn-with-ico mono" title="Mode 3D X-Ray Struktur (Fondasi, Kolom, Sloof, Baja Ringan) &amp; Jalur Pipa/Kabel MEP">${ico("xray", 13)}<span>X-Ray</span></button>
      ${v3?.blueprintMode ? `
        <button id="btn-bp-shell" type="button" class="${v3.blueprintXrayShell ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Dinding semi-transparan + garis dalam tembus pandang (Hidden Lines)">${ico("bpShell", 12)}<span>Tembus</span></button>
        <button id="btn-bp-struct" type="button" class="${v3.blueprintShowXray ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Tampilkan rangka Fondasi, Sloof, Kolom KP/K1/K2, Ring Balok &amp; Kuda-Kuda C75">${ico("layerCol", 12)}<span>Struktur</span></button>
        <button id="btn-bp-mep" type="button" class="${v3.blueprintShowMep ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Tampilkan jalur pipa Air Bersih/Kotor &amp; Conduit Kabel Listrik 3D">${ico("layerMep", 12)}<span>MEP</span></button>
        <button id="btn-bp-explode" type="button" class="${v3.blueprintExploded ? "btn-vermilion" : "btn-outline"} btn-with-ico mono" title="Bedah Tektonik 4-Lapis (Exploded Axonometric ISO 5456): Fondasi, Dinding/Kolom, Kuda-Kuda C75, Atap">${ico("bpExplode", 12)}<span>Bedah 3D</span></button>
        <button id="btn-bp-ortho" type="button" class="${v3.blueprintOrtho ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Proyeksi Paralel Ortografik (ISO 5456) vs Perspektif">${ico("bpOrtho", 12)}<span>${v3.blueprintOrtho ? "Ortho" : "Persp"}</span></button>
        <button id="btn-bp-grid" type="button" class="${v3.blueprintShowGrid ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Grid drafting 3D, dimensi luar &amp; tiang elevasi">${ico("grid", 12)}<span>Grid</span></button>
      ` : ""}
      ${v3?.xrayMode ? `
        <button id="btn-xray-struct" type="button" class="${v3.xrayLayers.struct ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Tampilkan/sembunyikan Fondasi, Sloof, Kolom, Ring Balok &amp; Rangka Atap">${ico("layerCol", 12)}<span>Struktur</span></button>
        <button id="btn-xray-water" type="button" class="${v3.xrayLayers.water ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Tampilkan/sembunyikan Pipa Air Bersih (Biru) &amp; Air Kotor/Septictank (Hijau)">${ico("catBath", 12)}<span>Pipa Air</span></button>
        <button id="btn-xray-elec" type="button" class="${v3.xrayLayers.electric ? "btn-ink" : "btn-outline"} btn-with-ico mono" title="Tampilkan/sembunyikan Conduit Kabel Listrik, MCB &amp; Titik Lampu (Oranye)">${ico("bulb", 12)}<span>Listrik</span></button>
      ` : ""}
      <button id="btn-3d-measure" type="button" class="${measure3DMode ? "btn-vermilion" : "btn-outline"} btn-with-ico mono" title="${bi("Alat Ukur Laser 3D: klik 2 titik di ruang 3D untuk mengukur jarak & beda tinggi", "3D Laser Measure: click 2 points in 3D space to measure distance & delta Z")}">${ico("measure3d", 13)}<span>${bi("Ukur 3D", "Measure")}</span></button>
      <button id="btn-3d-brush" type="button" class="${brush3DMode ? "btn-vermilion" : "btn-outline"} btn-with-ico mono" title="${bi("Kuas Material 3D + Eyedropper: cat banyak dinding atau lantai secara beruntun langsung di 3D", "3D Material Brush + Eyedropper: paint walls or floors directly in 3D")}">${ico("brush3d", 13)}<span>${bi("Kuas 3D", "Brush")}</span></button>
      <button id="btn-3d-cut" type="button" class="btn-outline btn-with-ico mono" title="${bi("Ganti potongan: Atap Penuh, Tanpa Atap, Potong Lt.1", "Cycle cutaway: Full Roof, No Roof, Floor 1 Cut")}">${ico("cutRoof", 13)}<span>${cutTxt}</span></button>
      <div class="popover-anchor">
        <button id="btn-3d-studio" type="button" class="btn-outline btn-with-ico mono" aria-expanded="false" title="Mode Clay, Section Box 3D, Suasana, Lampu, Kompas, warna kusen &amp; lingkungan">${ico("sliders", 13)}<span>Studio</span>${ico("chevronDown", 11, "ico-caret")}</button>
        <div id="v3d-studio-pop" class="swiss-popover hidden" role="dialog" aria-label="Pengaturan Studio 3D">
          <div class="pop-section-lbl mono">${ico("building", 12)}<span>TEMA GAYA ARSITEKTUR</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt" data-3d-theme="tropis_bali">Tropis Bali</button>
            <button type="button" class="pop-opt" data-3d-theme="japandi">Japandi</button>
            <button type="button" class="pop-opt" data-3d-theme="industrial">Industrial</button>
            <button type="button" class="pop-opt" data-3d-theme="skandinavia">Skandinavia</button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("view3d", 12)}<span>MODE VISUAL &amp; PERFORMA 3D</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt ${!v3?.clayMode && !v3?.xrayMode && !v3?.blueprintMode ? "active" : ""}" data-3d-clay="0">PBR Realistis</button>
            <button type="button" class="pop-opt ${v3?.clayMode && !v3?.xrayMode && !v3?.blueprintMode ? "active" : ""}" data-3d-clay="1">Maket Clay</button>
            <button type="button" class="pop-opt ${v3?.xrayMode ? "active" : ""}" data-3d-xray-pop="1">X-Ray MEP</button>
            <button type="button" class="pop-opt ${v3?.blueprintMode ? "active" : ""}" data-3d-bp-pop="1">Blueprint 3D</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px" role="group" aria-label="Profil kualitas dan performa 3D">
            <button type="button" class="pop-opt ${quality3DMode === "high" ? "active" : ""}" data-3d-qual="high" title="Resolusi penuh + SSAO &amp; Bloom terus aktif">Tinggi</button>
            <button type="button" class="pop-opt ${quality3DMode === "balanced" ? "active" : ""}" data-3d-qual="balanced" title="Otomatis ringan saat Walk/orbit, tajam penuh saat diam (Direkomendasikan)">Seimbang 60 FPS</button>
            <button type="button" class="pop-opt ${quality3DMode === "fast" ? "active" : ""}" data-3d-qual="fast" title="Mode paling ringan untuk GPU terintegrasi saat Walk View interior">Cepat</button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("bulb", 12)}<span>SUASANA &amp; LAMPU INTERIOR</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt ${Math.abs(isoSunHour - 8.5) < 0.6 ? "active" : ""}" data-3d-mood="8.5">Pagi 08:30</button>
            <button type="button" class="pop-opt ${Math.abs(isoSunHour - 12.5) < 0.6 ? "active" : ""}" data-3d-mood="12.5">Siang 12:30</button>
            <button type="button" class="pop-opt ${Math.abs(isoSunHour - 16.75) < 0.5 ? "active" : ""}" data-3d-mood="16.75">Golden 16:45</button>
            <button type="button" class="pop-opt ${isoSunHour >= 19.0 ? "active" : ""}" data-3d-mood="20.0">Malam 20:00</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(!v3 || v3.lampKelvin === 2700) ? "active" : ""}" data-3d-kelvin="2700">2700K Warm</button>
            <button type="button" class="pop-opt ${v3?.lampKelvin === 4000 ? "active" : ""}" data-3d-kelvin="4000">4000K Netral</button>
            <button type="button" class="pop-opt ${v3?.lampKelvin === 6000 ? "active" : ""}" data-3d-kelvin="6000">6000K Putih</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px" role="group" aria-label="Saklar lampu interior 3D">
            <button type="button" class="pop-opt ${v3?.interiorLightsOn === null || !v3 ? "active" : ""}" data-3d-lights="auto">Lampu Auto</button>
            <button type="button" class="pop-opt ${v3?.interiorLightsOn === true ? "active" : ""}" data-3d-lights="on">Lampu Nyala</button>
            <button type="button" class="pop-opt ${v3?.interiorLightsOn === false ? "active" : ""}" data-3d-lights="off">Lampu Mati</button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("compass", 12)}<span>KOMPAS &amp; MUSIM MATAHARI</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt ${isoNorthDeg === 0 ? "active" : ""}" data-3d-north="0">Utara 0°</button>
            <button type="button" class="pop-opt ${isoNorthDeg === 90 ? "active" : ""}" data-3d-north="90">Timur 90°</button>
            <button type="button" class="pop-opt ${isoNorthDeg === 180 ? "active" : ""}" data-3d-north="180">Selatan 180°</button>
            <button type="button" class="pop-opt ${isoNorthDeg === 270 ? "active" : ""}" data-3d-north="270">Barat 270°</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(!v3 || v3.sunSeason === "jun") ? "active" : ""}" data-3d-season="jun">${bi("Juni (Utara)", "June (North)")}</button>
            <button type="button" class="pop-opt ${v3?.sunSeason === "dec" ? "active" : ""}" data-3d-season="dec">${bi("Desember (Selatan)", "December (South)")}</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button id="btn-3d-sunpath" type="button" class="pop-opt btn-with-ico ${v3?.showSunPath ? "active" : ""}">${ico("sunPath", 11)}<span>${bi("Busur Matahari", "Sun Path Arc")}</span></button>
            <button id="btn-3d-timelapse" type="button" class="pop-opt btn-with-ico ${sunTimelapseRaf !== null ? "active" : ""}">${ico("sun", 11)}<span>${sunTimelapseRaf !== null ? bi("Stop Bayangan", "Pause Shadow") : bi("Putar Bayangan", "Shadow Timelapse")}</span></button>
            <button id="btn-3d-hotspots" type="button" class="pop-opt btn-with-ico ${show3DHotspots ? "active" : ""}">${ico("pin", 11)}<span>${bi("Pin Ruang 3D", "3D Room Pins")}</span></button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("texture", 12)}<span>${bi("TEKSTUR PBR KUSTOM (FOTO KERAMIK / HPL)", "CUSTOM PBR TEXTURES (PHOTO TILE / HPL)")}</span></div>
          <div class="pop-btn-row">
            <button id="btn-3d-tex-wall" type="button" class="pop-opt ${customTexWallDataUrl ? "active" : ""}">${customTexWallDataUrl ? bi("Dinding: Aktif", "Wall: Active") : bi("+ Foto Dinding", "+ Wall Photo")}</button>
            <button id="btn-3d-tex-floor" type="button" class="pop-opt ${customTexFloorDataUrl ? "active" : ""}">${customTexFloorDataUrl ? bi("Lantai: Aktif", "Floor: Active") : bi("+ Foto Lantai", "+ Floor Photo")}</button>
            <button id="btn-3d-tex-clear" type="button" class="pop-opt">${bi("Reset", "Reset")}</button>
          </div>
          <label class="pop-slider mono"><span>${bi("Skala Ubin Foto", "Photo Tile Scale")}: <strong id="v3d-tex-scale-lbl">${Math.round(customTexTileSizeM * 100)} cm</strong></span>
            <input id="v3d-tex-scale" type="range" min="0.25" max="2.4" step="0.05" value="${customTexTileSizeM.toFixed(2)}" />
          </label>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("catExterior", 12)}<span>LINGKUNGAN, PLAFON &amp; EKSTERIOR</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt ${v3?.envPreset !== "studio" ? "active" : ""}" data-3d-env="garden">Taman Tropis</button>
            <button type="button" class="pop-opt ${v3?.envPreset === "studio" ? "active" : ""}" data-3d-env="studio">Studio Putih</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(!v3 || v3.ceilingStyle === "drop_cove") ? "active" : ""}" data-3d-ceil="drop_cove">Drop + LED</button>
            <button type="button" class="pop-opt ${v3?.ceilingStyle === "wood" ? "active" : ""}" data-3d-ceil="wood">Plafon Kayu</button>
            <button type="button" class="pop-opt ${v3?.ceilingStyle === "flat" ? "active" : ""}" data-3d-ceil="flat">Plafon Rata</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt" data-3d-frame="charcoal">Kusen Charcoal</button>
            <button type="button" class="pop-opt" data-3d-frame="white">Putih</button>
            <button type="button" class="pop-opt" data-3d-frame="teak">Jati</button>
            <button type="button" class="pop-opt" data-3d-frame="bronze">Bronze</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(doc.fence_style || "wood_slats") === "wood_slats" ? "active" : ""}" data-3d-fence="wood_slats">Pagar Kayu</button>
            <button type="button" class="pop-opt ${doc.fence_style === "stone" ? "active" : ""}" data-3d-fence="stone">Andesit</button>
            <button type="button" class="pop-opt ${doc.fence_style === "roster" ? "active" : ""}" data-3d-fence="roster">Roster</button>
            <button type="button" class="pop-opt ${doc.fence_style === "none" ? "active" : ""}" data-3d-fence="none">Terbuka</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(doc.driveway_style || "stone") === "stone" ? "active" : ""}" data-3d-drive="stone">Carport Andesit</button>
            <button type="button" class="pop-opt ${doc.driveway_style === "paving" ? "active" : ""}" data-3d-drive="paving">Paving</button>
            <button type="button" class="pop-opt ${doc.driveway_style === "concrete" ? "active" : ""}" data-3d-drive="concrete">Beton</button>
            <button type="button" class="pop-opt ${doc.driveway_style === "grass" ? "active" : ""}" data-3d-drive="grass">Grass</button>
          </div>
          <div class="pop-btn-row" style="margin-top:4px">
            <button type="button" class="pop-opt ${(doc.stair_style || "concrete") === "concrete" ? "active" : ""}" data-3d-stair="concrete">Tangga Beton</button>
            <button type="button" class="pop-opt ${doc.stair_style === "floating" ? "active" : ""}" data-3d-stair="floating">Melayang</button>
            <button type="button" class="pop-opt ${doc.stair_style === "industrial" ? "active" : ""}" data-3d-stair="industrial">Industrial</button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("reno", 12)}<span>RENOVASI &amp; LIVE SECTION BOX</span></div>
          <div class="pop-btn-row">
            <button type="button" class="pop-opt ${(doc.reno_view || "after") === "after" ? "active" : ""}" data-3d-reno="after">Hasil Renov</button>
            <button type="button" class="pop-opt ${doc.reno_view === "before" ? "active" : ""}" data-3d-reno="before">Kondisi Lama</button>
            <button type="button" class="pop-opt ${doc.reno_view === "all" ? "active" : ""}" data-3d-reno="all">Semua Fase</button>
          </div>
          <button id="btn-3d-reno-existing" type="button" class="btn-outline full mono" style="margin-top:4px">Tandai Lantai Aktif = Eksisting</button>
          <div class="pop-btn-row" style="margin-top:6px" role="group" aria-label="Preset potongan Section Box 3D">
            <button type="button" class="pop-opt" data-3d-sec-preset="lt1" title="Potong horizontal setinggi +2.3m (Lantai 1)">Potong Lt.1</button>
            <button type="button" class="pop-opt" data-3d-sec-preset="lt2" title="Potong horizontal setinggi +5.5m (Lantai 2)">Potong Lt.2</button>
            <button type="button" class="pop-opt" data-3d-sec-preset="aa" title="Belah melintang tengah (Potongan A-A)">Belah A-A</button>
            <button type="button" class="pop-opt" data-3d-sec-preset="bb" title="Belah memanjang tengah (Potongan B-B)">Belah B-B</button>
          </div>
          <label class="pop-slider mono"><span>Potong Tinggi Z: <strong id="v3d-clipy-lbl">${(v3?.sectionClipY ?? 99) > 12 ? "Penuh" : `${(v3?.sectionClipY ?? 9).toFixed(1)}m`}</strong></span>
            <input id="v3d-clipy" type="range" min="0.8" max="10.0" step="0.1" value="${Math.min(10, v3?.sectionClipY ?? 10)}" />
          </label>
          <label class="pop-slider mono"><span>Potong Sumbu X (Kanan): <strong id="v3d-clipx-lbl">${(v3?.sectionClipX ?? 99) > 14 ? "Penuh" : `${(v3?.sectionClipX ?? 15).toFixed(2)}m`}</strong></span>
            <input id="v3d-clipx" type="range" min="0.5" max="15.0" step="0.2" value="${Math.min(15, v3?.sectionClipX ?? 15)}" />
          </label>
          <label class="pop-slider mono"><span>Potong Kedalaman Y (Belakang): <strong id="v3d-clipz-lbl">${(v3?.sectionClipZ ?? 99) > 16 ? "Penuh" : `${(v3?.sectionClipZ ?? 17).toFixed(2)}m`}</strong></span>
            <input id="v3d-clipz" type="range" min="0.5" max="17.0" step="0.2" value="${Math.min(17, v3?.sectionClipZ ?? 17)}" />
          </label>
          <label class="pop-slider mono"><span>Potong Depan Y (Min): <strong id="v3d-clipzmin-lbl">${(v3?.sectionClipMinZ ?? -99) < -10 ? "0.0m" : `${(v3?.sectionClipMinZ ?? 0).toFixed(2)}m`}</strong></span>
            <input id="v3d-clipzmin" type="range" min="0" max="12.0" step="0.2" value="${Math.max(0, v3?.sectionClipMinZ ?? 0)}" />
          </label>
          <div class="pop-btn-row" style="margin-top:6px">
            <button id="btn-3d-clip-sync" type="button" class="pop-opt btn-with-ico" title="Buka Tampak/Potongan 2D sesuai orientasi potongan 3D">${ico("sectionBox", 11)}<span>Buka Potongan 2D</span></button>
            <button id="btn-3d-clip-reset" type="button" class="pop-opt">Reset Section Box</button>
          </div>
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("bookmark", 12)}<span>BOOKMARK KAMERA (${(doc.camera_bookmarks || []).length}/6)</span></div>
          <div style="display:flex;gap:4px;margin-bottom:6px">
            <input id="v3d-bmk-name" type="text" placeholder="Nama sudut (mis. Fasad Sore)" style="flex:1;min-width:0;font-size:11px;padding:4px 6px" />
            <button id="btn-3d-save-cam" type="button" class="btn-vermilion mono" style="padding:4px 7px;font-size:10px">+ Simpan</button>
          </div>
          ${(doc.camera_bookmarks || []).length > 0 ? `<div class="pop-btn-row" style="margin-bottom:4px">${(doc.camera_bookmarks || []).map(bm =>
            `<button type="button" class="pop-opt" data-3d-del-bmk="${bm.id}" title="Klik untuk hapus bookmark '${bm.name}'">${bm.name} ×</button>`
          ).join("")}</div>` : ""}
          <div class="pop-section-lbl mono" style="margin-top:10px">${ico("camera", 12)}<span>RENDER &amp; EKSPOR 3D</span></div>
          <div class="pop-btn-row">
            <button id="btn-3d-snap-a" type="button" class="pop-opt btn-with-ico">${ico("camera", 11)}<span>Simpan A</span></button>
            <button id="btn-3d-split-toggle" type="button" class="pop-opt btn-with-ico ${splitCompare3DActive ? "active" : ""}">${ico("compareAb", 11)}<span>${splitCompare3DActive ? "Tutup Split" : "Split A/B"}</span></button>
          </div>
          <button id="btn-3d-gallery" type="button" class="btn-vermilion btn-with-ico full mono" style="margin-top:6px">${ico("gallery4", 13)}<span>Galeri Render 4 Sudut (4x HD)</span></button>
          <button id="btn-3d-pano360" type="button" class="btn-ink btn-with-ico full mono" style="margin-top:6px">${ico("pano360", 13)}<span>Ekspor Panorama 360° VR</span></button>
          <div class="pop-btn-row" style="margin-top:6px">
            <button id="btn-3d-video" type="button" class="pop-opt btn-with-ico" title="Rekam Video Tur 360 derajat (.webm)">${ico("video", 12)}<span>Video 360°</span></button>
            <button id="btn-3d-tour-video" type="button" class="pop-opt btn-with-ico" title="Rekam Video Tur Sinematik Multi-Ruang Interior (.webm)">${ico("walk", 12)}<span>Video Tur</span></button>
            <button id="btn-export-glb-3d" type="button" class="pop-opt btn-with-ico" title="Unduh Model 3D PBR (.glb)">${ico("bimIfc", 12)}<span>GLB</span></button>
          </div>
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:4px" class="mono" title="Simulasi waktu 06:00-22:00 (Malam otomatis menyalakan Lampu MEP)">
        ${ico(hh >= 18 || hh < 6 ? "moon" : "sun", 13)}
        <span>${timeStr}</span>
        <input id="v3d-sun-slider" type="range" min="6" max="22" step="0.5" value="${isoSunHour}" style="width:58px" />
      </label>
      <button id="btn-3d-present" type="button" class="btn-ink btn-with-ico mono" title="${bi("Mode Presentasi Klien Layar Penuh + Tur Kamera Otomatis", "Full-Screen Client Presentation Mode + Auto Fly-Tour")}">${ico("present", 13)}<span>${bi("Presentasi", "Present")}</span></button>
      <button id="btn-3d-photo" type="button" class="btn-vermilion btn-with-ico mono" title="${bi("Render Foto HD 1920x1080 PNG", "Render HD Photo 1920x1080 PNG")}">${ico("camera", 13)}<span>${bi("Foto HD", "HD Photo")}</span></button>
    `
    $<HTMLSelectElement>("v3d-cam-preset").onchange = e => {
      const val = (e.target as HTMLSelectElement).value
      active3DCamPreset = val
      if (!viewer3d) return
      if (val.startsWith("room:")) {
        const rid = Number(val.slice(5))
        const rm = snap.rooms.find(r => r.id === rid)
        if (rm && rm.polygon.length >= 3) {
          let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
          for (const p of rm.polygon) {
            if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x
            if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y
          }
          const baseZ = ((doc.floor_elevation_mm || 0) + (rm.elevation_mm || 0)) * 0.001
          // Stand in the front-left corner inset 42cm inside the room looking diagonally across the centroid
          const ex = (x0 + Math.min(420, (x1 - x0) * 0.22)) * 0.001
          const ez = -(y0 + Math.min(420, (y1 - y0) * 0.22)) * 0.001
          const lx = rm.centroid.x * 0.001
          const lz = -rm.centroid.y * 0.001
          viewer3d.focusRoomInterior(ex, baseZ + 1.55, ez, lx, baseZ + 1.25, lz)
          setFeedback(`Kamera interior: ${rm.name} (WASD jalan, drag lihat sekeliling).`)
        }
      } else if (val.startsWith("bmk:")) {
        const bid = Number(val.slice(4))
        const bm = (doc.camera_bookmarks || []).find(b => b.id === bid)
        if (bm) {
          applyCameraBookmark3D(bm)
          setFeedback(`Bookmark kamera: ${bm.name}.`)
        }
      } else if (val === "pool") {
        const pf = doc.fixtures.find(f => f.kind === "SwimmingPool")
        if (pf) {
          const px = pf.pos.x * 0.001, pz = -pf.pos.y * 0.001
          viewer3d.focusRoomInterior(px - 2.8, 1.72, pz + 2.6, px, 0.85, pz)
          setFeedback("Kamera 3D: Area Kolam Renang.")
        }
      } else {
        viewer3d.setCameraPreset(val as any)
      }
      renderToolOptions()
    }
    const m3Btn = document.getElementById("btn-3d-measure")
    if (m3Btn) {
      m3Btn.onclick = () => {
        measure3DMode = !measure3DMode
        if (!measure3DMode) {
          measure3DPtA = null
          measure3DPtB = null
          viewer3d?.setMeasureLine3D(null, null)
          setFeedback("Alat Ukur Laser 3D ditutup.")
        } else {
          brush3DMode = false
          brush3DEyedropper = false
          picked3DTarget = null
          render3DMatBar()
          setFeedback("MODE UKUR 3D AKTIF: Klik titik A lalu titik B di permukaan 3D untuk mengukur jarak & beda tinggi.")
        }
        renderToolOptions()
      }
    }
    const b3Btn = document.getElementById("btn-3d-brush")
    if (b3Btn) {
      b3Btn.onclick = () => {
        brush3DMode = !brush3DMode
        brush3DEyedropper = false
        if (brush3DMode) {
          measure3DMode = false
          measure3DPtA = null
          measure3DPtB = null
          viewer3d?.setMeasureLine3D(null, null)
          picked3DTarget = null
          setFeedback("KUAS MATERIAL 3D AKTIF: Pilih material di panel bawah lalu klik dinding/lantai secara beruntun.")
        } else {
          setFeedback("Kuas Material 3D ditutup.")
        }
        render3DMatBar()
        renderToolOptions()
      }
    }
    const gal3Btn = document.getElementById("btn-3d-gallery")
    if (gal3Btn) gal3Btn.onclick = () => openGallery4Modal()
    const saveCamBtn = document.getElementById("btn-3d-save-cam")
    if (saveCamBtn) {
      saveCamBtn.onclick = () => {
        const inp = document.getElementById("v3d-bmk-name") as HTMLInputElement | null
        saveCurrentCameraBookmark3D(inp?.value || "")
      }
    }
    document.querySelectorAll<HTMLButtonElement>("[data-3d-del-bmk]").forEach(btn => {
      btn.onclick = () => {
        const id = Number(btn.dataset["3dDelBmk"])
        if (runCmd({ DeleteCameraBookmark: { bookmark_id: id } })) renderToolOptions()
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-theme]").forEach(btn => {
      btn.onclick = () => {
        const theme = btn.dataset["3dTheme"] || "tropis_bali"
        if (runCmd({ ApplyArchTheme: { theme } })) {
          applyDocArchStylesToViewer()
          ensureViewer3dSynced(true)
          renderToolOptions()
        }
      }
    })
    const toggleXray3D = (nextState?: boolean) => {
      if (!viewer3d) return
      viewer3d.xrayMode = nextState !== undefined ? nextState : !viewer3d.xrayMode
      if (viewer3d.xrayMode) {
        if (blueprintViewMode) setBlueprintViewMode(false)
        viewer3d.blueprintMode = false
        const nextFp = computeXrayFingerprint(doc)
        if (glbXrayFingerprint !== nextFp) {
          viewer3d.loadXrayGlb(engine.exportGlbXray(doc))
          glbXrayFingerprint = nextFp
        }
        setFeedback("Mode 3D X-Ray aktif: Struktur (Biru-Abu), Air Bersih (Biru), Air Kotor (Hijau), Listrik (Oranye).")
      } else {
        setFeedback("Mode 3D X-Ray ditutup (kembali ke PBR Realistis).")
      }
      viewer3d.render()
      renderToolOptions()
    }
    const xrayBtn = document.getElementById("btn-3d-xray")
    if (xrayBtn) xrayBtn.onclick = () => toggleXray3D()
    const xrayPopBtn = document.querySelector<HTMLButtonElement>("[data-3d-xray-pop]")
    if (xrayPopBtn) xrayPopBtn.onclick = () => toggleXray3D(true)
    const bpPopBtn = document.querySelector<HTMLButtonElement>("[data-3d-bp-pop]")
    if (bpPopBtn) bpPopBtn.onclick = () => setBlueprintViewMode(true)
    const bindBpToggle = (id: string, fn: () => string) => {
      const b = document.getElementById(id)
      if (!b || !viewer3d) return
      b.onclick = () => {
        if (!viewer3d) return
        const msg = fn()
        if (viewer3d.blueprintShowXray || viewer3d.blueprintShowMep) syncXrayForViewer3D()
        viewer3d.render()
        renderToolOptions()
        setFeedback(msg)
      }
    }
    bindBpToggle("btn-bp-shell", () => {
      viewer3d!.blueprintXrayShell = !viewer3d!.blueprintXrayShell
      return viewer3d!.blueprintXrayShell ? "Blueprint 3D: Kulit bangunan transparan + garis dalam tembus pandang aktif." : "Blueprint 3D: Mode Hidden-Line solid aktif."
    })
    bindBpToggle("btn-bp-struct", () => {
      viewer3d!.blueprintShowXray = !viewer3d!.blueprintShowXray
      return `Blueprint 3D: Rangka Struktur (Fondasi, Sloof, Kolom, Ring Balok, C75) ${viewer3d!.blueprintShowXray ? "AKTIF" : "TERSEMBUNYI"}.`
    })
    bindBpToggle("btn-bp-mep", () => {
      viewer3d!.blueprintShowMep = !viewer3d!.blueprintShowMep
      return `Blueprint 3D: Jalur MEP (Pipa Air & Listrik) ${viewer3d!.blueprintShowMep ? "AKTIF" : "TERSEMBUNYI"}.`
    })
    bindBpToggle("btn-bp-explode", () => {
      viewer3d!.blueprintExploded = !viewer3d!.blueprintExploded
      return viewer3d!.blueprintExploded ? "Blueprint 3D: Bedah Tektonik 4-Lapis (Exploded Axonometric ISO 5456) aktif." : "Blueprint 3D: Kembali ke tampilan rakitan utuh."
    })
    bindBpToggle("btn-bp-ortho", () => {
      viewer3d!.blueprintOrtho = !viewer3d!.blueprintOrtho
      return viewer3d!.blueprintOrtho ? "Blueprint 3D: Proyeksi Paralel Ortografik (ISO 5456) aktif." : "Blueprint 3D: Proyeksi Perspektif aktif."
    })
    bindBpToggle("btn-bp-grid", () => {
      viewer3d!.blueprintShowGrid = !viewer3d!.blueprintShowGrid
      return `Blueprint 3D: Grid Drafting & Patok Elevasi ${viewer3d!.blueprintShowGrid ? "AKTIF" : "TERSEMBUNYI"}.`
    })
    const bindXrayLayer = (id: string, key: "struct" | "water" | "electric", lbl: string) => {
      const b = document.getElementById(id)
      if (!b || !viewer3d) return
      b.onclick = () => {
        if (!viewer3d) return
        viewer3d.xrayLayers[key] = !viewer3d.xrayLayers[key]
        viewer3d.render()
        renderToolOptions()
        setFeedback(`Layer X-Ray ${lbl}: ${viewer3d.xrayLayers[key] ? "AKTIF" : "TERSEMBUNYI"}.`)
      }
    }
    bindXrayLayer("btn-xray-struct", "struct", "Struktur (Fondasi, Kolom, Ring Balok, C75)")
    bindXrayLayer("btn-xray-water", "water", "Pipa Air Bersih & Kotor")
    bindXrayLayer("btn-xray-elec", "electric", "Kabel Listrik & MCB")

    document.querySelectorAll<HTMLButtonElement>("[data-3d-clay]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        if (blueprintViewMode) setBlueprintViewMode(false)
        viewer3d.blueprintMode = false
        viewer3d.xrayMode = false
        viewer3d.clayMode = btn.dataset["3dClay"] === "1"
        viewer3d.render()
        renderToolOptions()
        setFeedback(viewer3d.clayMode ? "Mode Maket Putih (Architectural Clay) aktif." : "Mode PBR Realistis aktif.")
      }
    })
    $("btn-3d-studio").onclick = ev => {
      ev.stopPropagation()
      const pop = $("v3d-studio-pop")
      const opening = pop.classList.contains("hidden")
      pop.classList.toggle("hidden", !opening)
      $("btn-3d-studio").setAttribute("aria-expanded", String(opening))
    }
    document.querySelectorAll<HTMLButtonElement>("[data-3d-qual]").forEach(btn => {
      btn.onclick = () => {
        const q = btn.dataset["3dQual"]
        if (q !== "high" && q !== "balanced" && q !== "fast") return
        quality3DMode = q
        try { localStorage.setItem("ortho_3d_quality_v1", q) } catch {}
        if (viewer3d) {
          viewer3d.qualityMode = q
          viewer3d.render()
        }
        renderToolOptions()
        const lbl = q === "fast" ? "Cepat (ringan maksimal untuk Walk View)" : q === "high" ? "Tinggi (SSAO/Bloom penuh)" : "Seimbang 60 FPS (adaptif saat bergerak)"
        setFeedback(`Profil performa 3D: ${lbl}.`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-mood]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const hr = Number(btn.dataset["3dMood"] || 9.5)
        isoSunHour = hr
        viewer3d.sunHour = hr
        viewer3d.invalidateShadows()
        viewer3d.render()
        renderToolOptions()
        setFeedback(`Suasana 3D: ${btn.textContent} aktif.`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-kelvin]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const k = Number(btn.dataset["3dKelvin"]) as 2700 | 4000 | 6000
        viewer3d.lampKelvin = (k === 4000 || k === 6000) ? k : 2700
        viewer3d.render()
        renderToolOptions()
        setFeedback(`Suhu warna lampu interior 3D: ${viewer3d.lampKelvin}K.`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-north]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const deg = Number(btn.dataset["3dNorth"] || 0)
        isoNorthDeg = deg
        viewer3d.northDeg = deg
        viewer3d.invalidateShadows()
        viewer3d.render()
        renderToolOptions()
        setFeedback(`Kompas arah hadap rumah: ${btn.textContent} (bayangan matahari diperbarui).`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-season]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const s = btn.dataset["3dSeason"] === "dec" ? "dec" : "jun"
        viewer3d.sunSeason = s
        viewer3d.invalidateShadows()
        viewer3d.render()
        renderToolOptions()
        setFeedback(`Simulasi deklinasi matahari Indonesia: ${s === "dec" ? "Desember (Selatan)" : "Juni (Utara)"}.`)
      }
    })
    const btnSunPath = document.getElementById("btn-3d-sunpath")
    if (btnSunPath) {
      btnSunPath.onclick = () => {
        if (!viewer3d) return
        viewer3d.showSunPath = !viewer3d.showSunPath
        viewer3d.render()
        renderToolOptions()
        setFeedback(viewer3d.showSunPath
          ? bi("Overlay Busur Matahari 3D (06:00-18:00) + Kompas Utara aktif.", "3D Solar Sun Path Arc (06:00-18:00) + North Compass enabled.")
          : bi("Overlay Busur Matahari dimatikan.", "3D Sun Path Arc hidden."))
      }
    }
    const btnTimelapse = document.getElementById("btn-3d-timelapse")
    if (btnTimelapse) btnTimelapse.onclick = () => toggleSunTimelapse()
    const btnHotspots = document.getElementById("btn-3d-hotspots")
    if (btnHotspots) {
      btnHotspots.onclick = () => {
        show3DHotspots = !show3DHotspots
        if (!show3DHotspots) active3DHotspotKey = null
        last3DHotspotSig = ""
        viewer3d?.render()
        renderToolOptions()
        setFeedback(show3DHotspots
          ? bi("Pin Info Ruang 3D aktif: klik label ruang untuk melihat luas, material, AC & Lux.", "3D Room Info Pins enabled: click any room pin for area, finish, AC & Lux specs.")
          : bi("Pin Info Ruang 3D disembunyikan.", "3D Room Info Pins hidden."))
      }
    }
    const btnTexWall = document.getElementById("btn-3d-tex-wall")
    if (btnTexWall) btnTexWall.onclick = () => $<HTMLInputElement>("custom-tex-wall-input").click()
    const btnTexFloor = document.getElementById("btn-3d-tex-floor")
    if (btnTexFloor) btnTexFloor.onclick = () => $<HTMLInputElement>("custom-tex-floor-input").click()
    const btnTexClear = document.getElementById("btn-3d-tex-clear")
    if (btnTexClear) {
      btnTexClear.onclick = () => {
        applyCustomTextureDataUrl("wall", null)
        applyCustomTextureDataUrl("floor", null)
        setFeedback(bi("Tekstur PBR kustom direset ke material prosedural standar.", "Custom PBR textures reset to procedural defaults."))
      }
    }
    const texScaleInp = document.getElementById("v3d-tex-scale") as HTMLInputElement | null
    if (texScaleInp) {
      texScaleInp.oninput = () => {
        customTexTileSizeM = Number(texScaleInp.value) || 0.80
        const lbl = document.getElementById("v3d-tex-scale-lbl")
        if (lbl) lbl.textContent = `${Math.round(customTexTileSizeM * 100)} cm`
        viewer3d?.setCustomTexTileSize(customTexTileSizeM)
      }
    }
    document.querySelectorAll<HTMLButtonElement>("[data-3d-env]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        viewer3d.envPreset = btn.dataset["3dEnv"] === "studio" ? "studio" : "garden"
        viewer3d.invalidateShadows()
        viewer3d.render()
        renderToolOptions()
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-ceil]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const mode = (btn.dataset["3dCeil"] || "drop_cove") as "drop_cove" | "wood" | "flat"
        viewer3d.ceilingStyle = mode
        runCmd({ SetArchStyle: { gable_style: "", gable_color_hex: "", frame_color: "", ceiling_style: mode } })
        viewer3d.render()
        renderToolOptions()
        const lbl = mode === "wood" ? "Plafon Kayu Jati" : mode === "flat" ? "Plafon Minimalis" : "Drop Ceiling Gypsum + LED Cove 3000K"
        setFeedback(`Gaya plafon 3D: ${lbl} (tersimpan di proyek).`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-frame]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const fk = btn.dataset["3dFrame"] || "charcoal"
        viewer3d.frameColor = FRAME_PAL_3D[fk] ?? null
        runCmd({ SetArchStyle: { gable_style: "", gable_color_hex: "", frame_color: fk, ceiling_style: "" } })
        viewer3d.render()
        setFeedback(`Warna kusen & listplank: ${btn.textContent} (tersimpan di proyek).`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-fence]").forEach(btn => {
      btn.onclick = () => {
        const fs = btn.dataset["3dFence"] || "wood_slats"
        runCmd({ SetExteriorStyle: { fence_style: fs, driveway_style: "" } })
        renderToolOptions()
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-drive]").forEach(btn => {
      btn.onclick = () => {
        const ds = btn.dataset["3dDrive"] || "stone"
        runCmd({ SetExteriorStyle: { fence_style: "", driveway_style: ds } })
        renderToolOptions()
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-stair]").forEach(btn => {
      btn.onclick = () => {
        const st = btn.dataset["3dStair"] || "concrete"
        runCmd({ SetStairStyle: { style: st } })
        renderToolOptions()
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-reno]").forEach(btn => {
      btn.onclick = () => {
        const mode = btn.dataset["3dReno"] || "after"
        runCmd({ SetRenoView: { mode } })
        renderToolOptions()
      }
    })
    const renoEx3d = document.getElementById("btn-3d-reno-existing")
    if (renoEx3d) {
      renoEx3d.onclick = () => {
        runCmd({ SetEntityPhase: { target_kind: "all_existing", entity_id: 0, phase: "Existing" } })
        renderToolOptions()
      }
    }
    document.querySelectorAll<HTMLButtonElement>("[data-3d-lights]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const mode = btn.dataset["3dLights"]
        viewer3d.interiorLightsOn = mode === "on" ? true : mode === "off" ? false : null
        viewer3d.scheduleRender(false)
        renderToolOptions()
        setFeedback(`Lampu interior 3D: ${mode === "on" ? "Dinyalakan" : mode === "off" ? "Dimatikan" : "Otomatis mengikuti waktu"}.`)
      }
    })
    document.querySelectorAll<HTMLButtonElement>("[data-3d-sec-preset]").forEach(btn => {
      btn.onclick = () => {
        if (!viewer3d) return
        const preset = btn.dataset["3dSecPreset"]
        const [bx0, bx1, _by0, _by1, bz0, bz1] = viewer3d.getHouseBounds()
        const midX = (bx0 + bx1) * 0.5
        const midD = (-bz0 + -bz1) * 0.5
        viewer3d.resetSectionBox()
        if (preset === "lt1") {
          viewer3d.sectionClipY = 2.3
          setFeedback("Section Box 3D: Potongan horizontal Lantai 1 (+2.3m).")
        } else if (preset === "lt2") {
          viewer3d.sectionClipY = 5.5
          setFeedback("Section Box 3D: Potongan horizontal Lantai 2 (+5.5m).")
        } else if (preset === "aa") {
          viewer3d.sectionClipZ = Math.max(1.5, midD)
          setFeedback(`Section Box 3D: Belah melintang A-A (Y=${midD.toFixed(1)}m).`)
        } else if (preset === "bb") {
          viewer3d.sectionClipX = Math.max(1.5, midX)
          setFeedback(`Section Box 3D: Belah memanjang B-B (X=${midX.toFixed(1)}m).`)
        }
        viewer3d.invalidateShadows()
        viewer3d.render()
        renderToolOptions()
      }
    })
    $<HTMLInputElement>("v3d-clipy").oninput = e => {
      if (!viewer3d) return
      const v = Number((e.target as HTMLInputElement).value) || 10
      viewer3d.sectionClipY = v >= 9.9 ? 99.0 : v
      $("v3d-clipy-lbl").textContent = viewer3d.sectionClipY > 12 ? "Penuh" : `${v.toFixed(1)}m`
      viewer3d.invalidateShadows()
      viewer3d.scheduleRender(true)
    }
    $<HTMLInputElement>("v3d-clipx").oninput = e => {
      if (!viewer3d) return
      const v = Number((e.target as HTMLInputElement).value) || 15
      viewer3d.sectionClipX = v >= 14.9 ? 99.0 : v
      $("v3d-clipx-lbl").textContent = viewer3d.sectionClipX > 14 ? "Penuh" : `${v.toFixed(2)}m`
      viewer3d.invalidateShadows()
      viewer3d.scheduleRender(true)
    }
    $<HTMLInputElement>("v3d-clipz").oninput = e => {
      if (!viewer3d) return
      const v = Number((e.target as HTMLInputElement).value) || 17
      viewer3d.sectionClipZ = v >= 16.9 ? 99.0 : v
      $("v3d-clipz-lbl").textContent = viewer3d.sectionClipZ > 16 ? "Penuh" : `${v.toFixed(2)}m`
      viewer3d.invalidateShadows()
      viewer3d.scheduleRender(true)
    }
    $<HTMLInputElement>("v3d-clipzmin").oninput = e => {
      if (!viewer3d) return
      const v = Number((e.target as HTMLInputElement).value) || 0
      viewer3d.sectionClipMinZ = v <= 0.05 ? -99.0 : v
      $("v3d-clipzmin-lbl").textContent = viewer3d.sectionClipMinZ < -10 ? "0.0m" : `${v.toFixed(2)}m`
      viewer3d.invalidateShadows()
      viewer3d.scheduleRender(true)
    }
    $("btn-3d-clip-sync").onclick = () => {
      if (!viewer3d) return
      const slicedX = viewer3d.sectionClipX < 50 || viewer3d.sectionClipMinX > -50
      elevSubView = slicedX ? "section_b" : "section"
      closeAllPopovers()
      setViewMode("elev")
      setFeedback(`Disinkronkan ke ${slicedX ? "Potongan B-B (Memanjang)" : "Potongan A-A (Melintang)"} sesuai Section Box 3D.`)
    }
    $("btn-3d-clip-reset").onclick = () => {
      if (!viewer3d) return
      viewer3d.resetSectionBox()
      renderToolOptions()
      setFeedback("Section Box 3D direset ke ukuran penuh.")
    }
    $("btn-3d-snap-a").onclick = () => {
      if (!viewer3d) return
      const c3 = $<HTMLCanvasElement>("cad-canvas-3d")
      viewer3d.render()
      splitCompare3DSnapA = c3.toDataURL("image/png")
      setFeedback("Snapshot 3D Opsi A disimpan. Ubah material/desain lalu klik 'Split A/B' untuk membandingkan!")
    }
    $("btn-3d-split-toggle").onclick = () => {
      if (!splitCompare3DSnapA) {
        setFeedback("Klik 'Simpan A' terlebih dahulu untuk menyimpan snapshot 3D Opsi A.", true)
        return
      }
      splitCompare3DActive = !splitCompare3DActive
      syncSplitCompareOverlay()
      renderToolOptions()
    }
    $("btn-3d-pano360").onclick = () => {
      if (!viewer3d) return
      closeAllPopovers()
      setFeedback("Merender Panorama 360° Equirectangular VR (6-face cubemap)...")
      setTimeout(() => {
        const dataUrl = viewer3d?.capturePanorama360Png(1600, 800)
        if (!dataUrl) return
        const binStr = atob(dataUrl.split(",")[1] || "")
        const bytes = new Uint8Array(binStr.length)
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i)
        downloadBlob(bytes, "ortho-panorama-360-vr.png", "image/png")
      }, 20)
    }
    $("btn-3d-walk").onclick = () => {
      if (!viewer3d) return
      viewer3d.setMode(viewer3d.mode === "walk" ? "orbit" : "walk")
      renderToolOptions()
    }
    $("btn-3d-cut").onclick = () => {
      if (!viewer3d) return
      if (viewer3d.cutawayLevel === 0 && viewer3d.showRoof) {
        viewer3d.showRoof = false
      } else if (viewer3d.cutawayLevel === 0 && !viewer3d.showRoof) {
        viewer3d.cutawayLevel = 1
      } else if (viewer3d.cutawayLevel === 1 && (doc.floors?.length ?? 1) >= 2) {
        viewer3d.cutawayLevel = 2
      } else {
        viewer3d.cutawayLevel = 0
        viewer3d.showRoof = true
      }
      viewer3d.invalidateShadows()
      viewer3d.render()
      renderToolOptions()
    }
    $<HTMLInputElement>("v3d-sun-slider").oninput = e => {
      isoSunHour = Number((e.target as HTMLInputElement).value) || 9.5
      const h2 = Math.floor(isoSunHour), m2 = Math.round((isoSunHour - h2) * 60)
      const lbl = (e.target as HTMLInputElement).previousElementSibling
      if (lbl) lbl.textContent = `${h2 >= 18 || h2 < 6 ? "MALAM" : "SUN"} ${String(h2).padStart(2, "0")}:${String(m2).padStart(2, "0")}`
      if (viewer3d) {
        viewer3d.sunHour = isoSunHour
        viewer3d.invalidateShadows()
        viewer3d.render()
      }
    }
    $("btn-3d-present").onclick = () => setPresentMode3D(true)
    $("btn-3d-photo").onclick = () => {
      if (!viewer3d) return
      const dataUrl = viewer3d.capturePhotoPng(1920, 1080)
      if (!dataUrl) return
      const binStr = atob(dataUrl.split(",")[1] || "")
      const bytes = new Uint8Array(binStr.length)
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i)
      downloadBlob(bytes, "ortho-render-3d-hd.png", "image/png")
    }
    $("btn-3d-video").onclick = async () => {
      if (!viewer3d) return
      const btn = $<HTMLButtonElement>("btn-3d-video")
      btn.disabled = true
      setFeedback("Merekam video tur 360 derajat 3D PBR (6.5 detik)...")
      const blob = await viewer3d.recordTurntable360(6500, pct => {
        btn.textContent = `${pct}%`
      })
      btn.disabled = false
      btn.textContent = "360°"
      if (blob) {
        downloadBlob(blob, "ortho-turntable-360.webm", blob.type || "video/webm")
        setFeedback(`Video Tur 360° selesai (${(blob.size / 1024).toFixed(0)} KB .webm), siap kirim WhatsApp.`)
      } else {
        setFeedback("Browser tidak mendukung MediaRecorder WebM.", true)
      }
    }
    const btnTourVid = document.getElementById("btn-3d-tour-video") as HTMLButtonElement | null
    if (btnTourVid) {
      btnTourVid.onclick = async () => {
        if (!viewer3d) return
        const wps = buildFlyTourWaypoints()
        if (wps.length < 2) {
          setFeedback("Tambahkan minimal 1 ruangan untuk merekam Video Tur Interior.", true)
          return
        }
        btnTourVid.disabled = true
        setFeedback(`Merekam Video Tur Sinematik Multi-Ruang (${wps.length} titik, 11 detik)...`)
        const blob = await viewer3d.recordFlyTourVideo(wps, 11000, pct => {
          btnTourVid.textContent = `${pct}%`
        })
        btnTourVid.disabled = false
        btnTourVid.innerHTML = `${ico("walk", 12)}<span>Video Tur</span>`
        if (blob) {
          downloadBlob(blob, "ortho-tur-interior.webm", blob.type || "video/webm")
          setFeedback(`Video Tur Interior selesai (${(blob.size / 1024).toFixed(0)} KB .webm), siap dibagikan ke klien.`)
        } else {
          setFeedback("Browser tidak mendukung MediaRecorder WebM.", true)
        }
      }
    }
    $("btn-export-glb-3d").onclick = triggerExportGlb
    return
  }

  if (viewMode === "iso") {
    const fc = Math.max(1, snap?.floors_iso?.length ?? 1)
    const hh = Math.floor(isoSunHour)
    const mm = Math.round((isoSunHour - hh) * 60)
    const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
    hint.textContent = `ISO 2.5D (${fc} Lt): drag putar, scroll zoom`
    extra.innerHTML = `
      <button id="iso-rot-l" type="button" class="btn-outline">-45°</button>
      <button id="iso-rot-r" type="button" class="btn-outline">+45°</button>
      <button id="iso-cut-btn" type="button" class="btn-outline">${isoCutaway ? "Cutaway" : "Penuh"}</button>
      <label style="display:flex;align-items:center;gap:4px" class="mono" title="Simulasi jam matahari (07:00-17:00)">
        <span>SUN ${timeStr}</span>
        <input id="iso-sun-slider" type="range" min="7" max="17" step="0.5" value="${isoSunHour}" style="width:74px" />
      </label>
      <button id="iso-north-btn" type="button" class="btn-outline mono" title="Putar orientasi Utara">U:${isoNorthDeg}°</button>
      <button id="btn-export-glb" type="button" class="btn-vermilion mono" title="Unduh Model 3D glTF 2.0 (.glb)">3D GLB</button>
      <button id="btn-export-obj" type="button" class="btn-ink mono" title="Unduh Model 3D Wavefront (.obj)">OBJ</button>
    `
    $("iso-rot-l").onclick = () => { isoYawDeg = (isoYawDeg - 45 + 360) % 360; renderCanvas() }
    $("iso-rot-r").onclick = () => { isoYawDeg = (isoYawDeg + 45) % 360; renderCanvas() }
    $("iso-cut-btn").onclick = () => { isoCutaway = !isoCutaway; renderToolOptions(); renderCanvas() }
    $<HTMLInputElement>("iso-sun-slider").oninput = e => {
      isoSunHour = Number((e.target as HTMLInputElement).value) || 9.5
      const h2 = Math.floor(isoSunHour), m2 = Math.round((isoSunHour - h2) * 60)
      const lbl = (e.target as HTMLInputElement).previousElementSibling
      if (lbl) lbl.textContent = `SUN ${String(h2).padStart(2, "0")}:${String(m2).padStart(2, "0")}`
      renderCanvas()
    }
    $("iso-north-btn").onclick = () => { isoNorthDeg = (isoNorthDeg + 90) % 360; renderToolOptions(); renderCanvas() }
    $("btn-export-glb").onclick = triggerExportGlb
    $("btn-export-obj").onclick = triggerExportObj
    return
  }

  if (tool === "select") {
    const mc = multiCount()
    $("layer-vis-strip").classList.toggle("hidden", !is2DVisible() || mc > 0)
    if (mc > 0) {
      const alignableCount = multiFixtures.size + multiColumns.size
      hint.textContent = `Multi-Select (${mc} elemen)`
      extra.innerHTML = `
        <span class="mono" style="font-weight:700;color:var(--accent)">${mc} SEL</span>
        <input id="opt-multi-dx" type="number" value="${multiDxCm}" step="50" style="width:52px" title="Delta X (cm)" />
        <input id="opt-multi-dy" type="number" value="${multiDyCm}" step="50" style="width:52px" title="Delta Y (cm)" />
        <button id="btn-multi-move" type="button" class="btn-ink mono">Geser</button>
        <button id="btn-multi-copy" type="button" class="btn-outline mono">Salin</button>
        <button id="btn-multi-rot" type="button" class="btn-outline mono">Putar 90°</button>
        <button id="btn-multi-arr" type="button" class="btn-outline mono">Array x3</button>
        ${alignableCount >= 2 ? `
          <button id="btn-align-l" type="button" class="btn-outline btn-with-ico mono" title="Ratakan Kiri (X Min)">${ico("alignLeft", 12)}<span>Kiri</span></button>
          <button id="btn-align-cx" type="button" class="btn-outline btn-with-ico mono" title="Ratakan Tengah Horizontal">${ico("alignCenter", 12)}<span>Tengah</span></button>
          <button id="btn-align-r" type="button" class="btn-outline btn-with-ico mono" title="Ratakan Kanan (X Maks)">${ico("alignRight", 12)}<span>Kanan</span></button>
          <button id="btn-align-cy" type="button" class="btn-outline mono" title="Ratakan Sejajar Vertikal (Tengah Y)">Sejajar Y</button>
          ${alignableCount >= 3 ? `
            <button id="btn-dist-x" type="button" class="btn-outline btn-with-ico mono" title="Sebar Merata Horizontal">${ico("distribute", 12)}<span>Sebar X</span></button>
            <button id="btn-dist-y" type="button" class="btn-outline mono" title="Sebar Merata Vertikal">Sebar Y</button>
          ` : ""}
        ` : ""}
        <button id="btn-multi-save-block" type="button" class="btn-outline mono" title="Simpan elemen terpilih sebagai Modul Kustom">Simpan Blok</button>
        <button id="btn-multi-del" type="button" class="btn-vermilion mono">Hapus</button>
        <button id="btn-multi-clr" type="button" class="btn-flat mono" title="Batalkan seleksi (Esc)">x</button>
      `
      $<HTMLInputElement>("opt-multi-dx").oninput = e => { multiDxCm = Number((e.target as HTMLInputElement).value) || 0 }
      $<HTMLInputElement>("opt-multi-dy").oninput = e => { multiDyCm = Number((e.target as HTMLInputElement).value) || 0 }
      $("btn-multi-move").onclick = () => runMultiTransform("move")
      $("btn-multi-copy").onclick = () => runMultiTransform("copy")
      $("btn-multi-rot").onclick = () => runMultiTransform("rotate", 90)
      $("btn-multi-arr").onclick = () => runMultiTransform("array", 0, 3)
      if (alignableCount >= 2) {
        $("btn-align-l").onclick = () => runMultiAlignDistribute("left")
        $("btn-align-cx").onclick = () => runMultiAlignDistribute("centerX")
        $("btn-align-r").onclick = () => runMultiAlignDistribute("right")
        $("btn-align-cy").onclick = () => runMultiAlignDistribute("centerY")
        if (alignableCount >= 3) {
          $("btn-dist-x").onclick = () => runMultiAlignDistribute("distX")
          $("btn-dist-y").onclick = () => runMultiAlignDistribute("distY")
        }
      }
      $("btn-multi-save-block").onclick = saveSelectionAsCustomBlock
      $("btn-multi-del").onclick = () => runMultiTransform("delete")
      $("btn-multi-clr").onclick = () => { clearSelection(); renderCanvas() }
    } else {
      hint.textContent = "Select: drag objek/kotak seleksi · Klik-tengah mouse atau 2 jari touchpad untuk geser kanvas."
    }
  } else {
    $("layer-vis-strip").classList.toggle("hidden", !is2DVisible())
  }
  if (tool === "select") {
    return
  } else if (tool === "wall") {
    hint.textContent = wallArcMode
      ? "Wall Lengkung: klik titik pusat busur di kanvas untuk memasang dinding lengkung halus."
      : "Wall: klik titik berantai; ketik panjang (cm) + Enter (Dynamic Input). Klik kanan / Esc selesai."
    extra.innerHTML = `
      <button id="opt-wall-arc" type="button" class="${wallArcMode ? "btn-vermilion" : "btn-outline"} mono">${wallArcMode ? "Lengkung ON" : "Lengkung"}</button>
      ${wallArcMode ? `R:<input id="opt-arc-r" type="number" value="${wallArcRadiusMm / 10}" step="25" style="width:52px" />cm
        <select id="opt-arc-span"><option value="90" ${wallArcSpanDeg === 90 ? "selected" : ""}>90°</option><option value="180" ${wallArcSpanDeg === 180 ? "selected" : ""}>180°</option></select>` : ""}
      <select id="opt-wall-kind">
        <option value="Hebel100" ${wallKind === "Hebel100" ? "selected" : ""}>Hebel 10cm</option>
        <option value="Brick150" ${wallKind === "Brick150" ? "selected" : ""}>Bata Merah 15cm</option>
        <option value="Concrete200" ${wallKind === "Concrete200" ? "selected" : ""}>Beton 20cm</option>
        <option value="Partition90" ${wallKind === "Partition90" ? "selected" : ""}>Partisi Gypsum</option>
        <option value="SiteBoundary" ${wallKind === "SiteBoundary" ? "selected" : ""}>Batas Lahan</option>
      </select>
      <input id="opt-wall-thick" type="number" value="${wallThickMm}" step="10" style="width:54px" title="Tebal (mm)" />mm
    `
    $("opt-wall-arc").onclick = () => { wallArcMode = !wallArcMode; wallAnchor = null; renderToolOptions(); renderCanvas() }
    if (wallArcMode) {
      $<HTMLInputElement>("opt-arc-r").onchange = e => { wallArcRadiusMm = Math.max(500, (Number((e.target as HTMLInputElement).value) || 200) * 10); renderCanvas() }
      $<HTMLSelectElement>("opt-arc-span").onchange = e => { wallArcSpanDeg = Number((e.target as HTMLSelectElement).value) || 180; renderCanvas() }
    }
    $<HTMLSelectElement>("opt-wall-kind").onchange = e => {
      wallKind = (e.target as HTMLSelectElement).value
      wallThickMm = wallKind === "Brick150" ? 150 : wallKind === "Concrete200" ? 200 : wallKind === "Partition90" ? 90 : wallKind === "SiteBoundary" ? 50 : 120
      $<HTMLInputElement>("opt-wall-thick").value = String(wallThickMm)
    }
    $<HTMLInputElement>("opt-wall-thick").onchange = e => {
      wallThickMm = Math.max(50, Number((e.target as HTMLInputElement).value) || 150)
    }
  } else if (tool === "rect") {
    hint.textContent = rectStart
      ? "Rect: klik sudut diagonal kedua atau langsung ketik ukuran mis. 300x400 + Enter (cm)."
      : "Rect: klik sudut pertama untuk membuat ruang 4 dinding sekaligus (auto-split aktif)."
    extra.innerHTML = `
      <select id="opt-rect-kind">
        <option value="Hebel100" ${wallKind === "Hebel100" ? "selected" : ""}>Hebel 10cm</option>
        <option value="Brick150" ${wallKind === "Brick150" ? "selected" : ""}>Bata Merah 15cm</option>
        <option value="Concrete200" ${wallKind === "Concrete200" ? "selected" : ""}>Beton 20cm</option>
        <option value="Partition90" ${wallKind === "Partition90" ? "selected" : ""}>Partisi Gypsum</option>
      </select>
    `
    $<HTMLSelectElement>("opt-rect-kind").onchange = e => { wallKind = (e.target as HTMLSelectElement).value }
  } else if (tool === "column") {
    hint.textContent = "Column: klik sudut dinding untuk pasang kolom, atau gunakan Auto-Kolom untuk semua sudut & bentang > 3.5m."
    extra.innerHTML = `
      <select id="opt-col-kind">
        <option value="Praktis150" ${columnKind === "Praktis150" ? "selected" : ""}>KP 15x15cm</option>
        <option value="Struktur200" ${columnKind === "Struktur200" ? "selected" : ""}>K1 20x20cm</option>
        <option value="Struktur250" ${columnKind === "Struktur250" ? "selected" : ""}>K2 25x25cm</option>
      </select>
      <button id="opt-autocol-btn" type="button" class="btn-ink">Auto-Kolom</button>
    `
    $<HTMLSelectElement>("opt-col-kind").onchange = e => { columnKind = (e.target as HTMLSelectElement).value as any; renderCanvas() }
    $("opt-autocol-btn").onclick = () => {
      runCmd({ AutoPlaceColumns: { kind: columnKind, max_span_mm: 3500 } })
    }
  } else if (tool === "mep") {
    const isRun = mepToolItem.startsWith("run:")
    hint.textContent = isRun
      ? (mepRunStart ? "MEP Jalur: klik titik tujuan kabel/pipa (klik kanan untuk selesai)." : "MEP Jalur: klik titik awal lalu titik akhir untuk menarik kabel/pipa.")
      : "MEP Titik (L): klik di kanvas untuk memasang titik lampu, saklar, stop kontak, atau plumbing."
    extra.innerHTML = `
      <select id="opt-mep-item">
        <optgroup label="Titik Listrik">
          <option value="LightPoint" ${mepToolItem === "LightPoint" ? "selected" : ""}>[LP] Titik Lampu</option>
          <option value="SwitchSingle" ${mepToolItem === "SwitchSingle" ? "selected" : ""}>[S1] Saklar Tunggal</option>
          <option value="SwitchDouble" ${mepToolItem === "SwitchDouble" ? "selected" : ""}>[S2] Saklar Ganda</option>
          <option value="Outlet" ${mepToolItem === "Outlet" ? "selected" : ""}>[SK] Stop Kontak</option>
          <option value="McbPanel" ${mepToolItem === "McbPanel" ? "selected" : ""}>[MCB] Panel MCB</option>
        </optgroup>
        <optgroup label="Titik Plumbing">
          <option value="WaterTap" ${mepToolItem === "WaterTap" ? "selected" : ""}>[KR] Kran Air Bersih</option>
          <option value="FloorDrain" ${mepToolItem === "FloorDrain" ? "selected" : ""}>[FD] Floor Drain</option>
          <option value="SepticTank" ${mepToolItem === "SepticTank" ? "selected" : ""}>[ST] Septictank Bio</option>
        </optgroup>
        <optgroup label="Jalur Kabel & Pipa">
          <option value="run:Wire" ${mepToolItem === "run:Wire" ? "selected" : ""}>-- Jalur Kabel Listrik</option>
          <option value="run:CleanWater" ${mepToolItem === "run:CleanWater" ? "selected" : ""}>-- Pipa Air Bersih (Biru)</option>
          <option value="run:WasteWater" ${mepToolItem === "run:WasteWater" ? "selected" : ""}>-- Pipa Air Kotor (Coklat)</option>
        </optgroup>
      </select>
      <button id="opt-autoroute-mep" type="button" class="btn-ink" title="Tarik jalur kabel listrik, pipa air bersih & buangan ortogonal secara otomatis">Auto-Route MEP</button>
    `
    $<HTMLSelectElement>("opt-mep-item").onchange = e => {
      mepToolItem = (e.target as HTMLSelectElement).value
      mepRunStart = null
      showMep = true
      syncStatusChips()
      renderToolOptions()
      renderCanvas()
    }
    $("opt-autoroute-mep").onclick = () => {
      showMep = true
      syncStatusChips()
      runCmd("AutoRouteMep")
    }
  } else if (tool === "dim") {
    hint.textContent = dimStart
      ? "Dimensi Manual: klik titik akhir dimensi interior."
      : "Dimensi Manual (DIM): klik titik awal lalu titik akhir untuk menaruh garis ukur permanen."
  } else if (tool === "note") {
    hint.textContent = "Anotasi (NOTE): klik di kanvas untuk menaruh penanda elevasi (+/-0.00, -0.05) atau catatan tukang."
    extra.innerHTML = `
      <select id="opt-note-kind">
        <option value="Elevation" ${noteKind === "Elevation" ? "selected" : ""}>Elevasi</option>
        <option value="Text" ${noteKind === "Text" ? "selected" : ""}>Catatan Teks</option>
      </select>
      <input id="opt-note-text" type="text" value="${noteText}" style="width:110px" placeholder="+/-0.00" />
    `
    $<HTMLSelectElement>("opt-note-kind").onchange = e => {
      noteKind = (e.target as HTMLSelectElement).value as any
      if (noteKind === "Elevation" && !noteText.startsWith("+") && !noteText.startsWith("-")) {
        noteText = "+/-0.00"
        $<HTMLInputElement>("opt-note-text").value = noteText
      }
      renderCanvas()
    }
    $<HTMLInputElement>("opt-note-text").oninput = e => { noteText = (e.target as HTMLInputElement).value; renderCanvas() }
  } else if (tool === "fillet") {
    hint.textContent = filletFirstWallId != null
      ? `Fillet: dinding #${filletFirstWallId} dipilih. Klik dinding kedua (R=${Math.round(filletRadiusMm / 10)} cm).`
      : "Fillet / Radius (E): klik 2 dinding untuk menyambung siku (R=0) atau melengkungkan sudut (R>0)."
    extra.innerHTML = `
      <label class="mono">Radius (cm) <input id="opt-fillet-r" type="number" min="0" max="300" step="10" value="${Math.round(filletRadiusMm / 10)}" style="width:62px" /></label>
      <button type="button" class="btn-outline mono ${filletRadiusMm === 0 ? "active" : ""}" data-fillet-preset="0">Siku 0</button>
      <button type="button" class="btn-outline mono ${filletRadiusMm === 600 ? "active" : ""}" data-fillet-preset="600">R60</button>
      <button type="button" class="btn-outline mono ${filletRadiusMm === 1000 ? "active" : ""}" data-fillet-preset="1000">R100</button>
    `
    $<HTMLInputElement>("opt-fillet-r").onchange = e => {
      filletRadiusMm = Math.max(0, Math.min(3000, Math.round((Number((e.target as HTMLInputElement).value) || 0) * 10)))
      renderToolOptions()
    }
    extra.querySelectorAll<HTMLButtonElement>("[data-fillet-preset]").forEach(b => {
      b.onclick = () => {
        filletRadiusMm = Number(b.dataset.filletPreset) || 0
        renderToolOptions()
      }
    })
  } else if (tool === "mirror") {
    hint.textContent = "Mirror Denah (MI): pilih sumbu pencerminan untuk membalik seluruh denah secara instan."
    extra.innerHTML = `
      <button id="opt-mir-h" type="button" class="btn-ink">Cermin Kiri-Kanan</button>
      <button id="opt-mir-v" type="button" class="btn-outline">Cermin Depan-Belakang</button>
    `
    $("opt-mir-h").onclick = () => runCmd({ MirrorPlan: { horizontal: true } })
    $("opt-mir-v").onclick = () => runCmd({ MirrorPlan: { horizontal: false } })
  } else if (tool === "door") {
    hint.textContent = "Door: pilih jenis pintu (Tunggal / Ganda / Sliding / Lipat Bi-Fold / Pivot + Sidelight / Archway), klik dinding. R balik ayun."
    extra.innerHTML = `
      <select id="opt-door-type">
        <option value="single" ${doorType === "single" ? "selected" : ""}>Pintu Tunggal</option>
        <option value="double" ${doorType === "double" ? "selected" : ""}>Pintu Ganda (140)</option>
        <option value="sliding" ${doorType === "sliding" ? "selected" : ""}>Pintu Sliding (180)</option>
        <option value="bifold" ${doorType === "bifold" ? "selected" : ""}>Pintu Lipat Bi-Fold (240)</option>
        <option value="pivot" ${doorType === "pivot" ? "selected" : ""}>Pintu Pivot + Kaca (150)</option>
        <option value="archway" ${doorType === "archway" ? "selected" : ""}>Archway (120)</option>
      </select>
      <input id="opt-door-w" type="number" value="${doorWidthMm / 10}" step="10" style="width:52px" />cm
      <button id="opt-flip-door" type="button" class="btn-outline">Ayun (R)</button>`
    $<HTMLSelectElement>("opt-door-type").onchange = e => {
      doorType = (e.target as HTMLSelectElement).value as any
      doorWidthMm = doorType === "bifold" ? 2400 : doorType === "sliding" ? 1800 : doorType === "pivot" ? 1500 : doorType === "double" ? 1400 : doorType === "archway" ? 1200 : 800
      renderToolOptions()
      renderCanvas()
    }
    $<HTMLInputElement>("opt-door-w").onchange = e => { doorWidthMm = Math.max(600, (Number((e.target as HTMLInputElement).value) || 80) * 10) }
    $("opt-flip-door").onclick = cycleDoorSwing
  } else if (tool === "window") {
    hint.textContent = "Window: pilih Jendela Standar atau Jendela Kaca Sudut modern, lalu klik dinding luar."
    extra.innerHTML = `
      <select id="opt-win-type">
        <option value="standard" ${winType === "standard" ? "selected" : ""}>Jendela Standar</option>
        <option value="corner" ${winType === "corner" ? "selected" : ""}>Jendela Kaca Sudut</option>
      </select>
      <input id="opt-win-w" type="number" value="${winWidthMm / 10}" step="10" style="width:54px" />cm`
    $<HTMLSelectElement>("opt-win-type").onchange = e => {
      winType = (e.target as HTMLSelectElement).value === "corner" ? "corner" : "standard"
      winWidthMm = winType === "corner" ? 1800 : 1200
      renderToolOptions()
    }
    $<HTMLInputElement>("opt-win-w").onchange = e => { winWidthMm = Math.max(400, (Number((e.target as HTMLInputElement).value) || 120) * 10) }
  } else if (tool === "vent") {
    hint.textContent = "Vent: pilih Bovenlight (+210cm) atau Jalusi / Kisi Tropis (+140cm), lalu klik dinding."
    extra.innerHTML = `
      <select id="opt-vent-type">
        <option value="boven" ${ventType === "boven" ? "selected" : ""}>Bovenlight</option>
        <option value="louver" ${ventType === "louver" ? "selected" : ""}>Jalusi / Kisi Tropis</option>
      </select>
      <input id="opt-vent-w" type="number" value="${ventWidthMm / 10}" step="10" style="width:54px" />cm`
    $<HTMLSelectElement>("opt-vent-type").onchange = e => {
      ventType = (e.target as HTMLSelectElement).value === "louver" ? "louver" : "boven"
      ventWidthMm = ventType === "louver" ? 900 : 600
      renderToolOptions()
    }
    $<HTMLInputElement>("opt-vent-w").onchange = e => { ventWidthMm = Math.max(300, (Number((e.target as HTMLInputElement).value) || 60) * 10) }
  } else if (tool === "fixture") {
    const isMod = fixtureKind.startsWith("mod:")
    hint.textContent = isMod
      ? "Modul Ruang Instan: klik 1 titik pojok kiri-bawah di kanvas untuk memasang paket dinding + bukaan + furnitur + MEP sekaligus."
      : "Furniture / Modul: klik di kanvas untuk menaruh simbol arsitektur atau modul ruang siap pakai. Tekan R putar 90°."
    extra.innerHTML = `
      <select id="opt-fix-kind">
        <optgroup label="Modul Ruang Instan (1-Klik)">
          <option value="mod:bathroom_15x20" ${fixtureKind === "mod:bathroom_15x20" ? "selected" : ""}>[MODUL] Kamar Mandi 1.5x2m</option>
          <option value="mod:kitchen_25x20" ${fixtureKind === "mod:kitchen_25x20" ? "selected" : ""}>[MODUL] Dapur 2.5x2m</option>
          <option value="mod:bedroom_30x30" ${fixtureKind === "mod:bedroom_30x30" ? "selected" : ""}>[MODUL] Kamar Tidur 3x3m</option>
        </optgroup>
        <optgroup label="Fasad &amp; Arsitektur Tropis">
          <option value="CanopyCarport" ${fixtureKind === "CanopyCarport" ? "selected" : ""}>Kanopi Carport (3.0x4.8m)</option>
          <option value="StairsL" ${fixtureKind === "StairsL" ? "selected" : ""}>Tangga L + Bordes (1.8x2.4m)</option>
          <option value="StairsU" ${fixtureKind === "StairsU" ? "selected" : ""}>Tangga U + Bordes (2.0x2.6m)</option>
          <option value="BalconyRailing" ${fixtureKind === "BalconyRailing" ? "selected" : ""}>Railing Balkon Kaca (2.4m)</option>
          <option value="RosterWall" ${fixtureKind === "RosterWall" ? "selected" : ""}>Dinding Roster Tropis (1.6m)</option>
          <option value="SwimmingPool" ${fixtureKind === "SwimmingPool" ? "selected" : ""}>Kolam Renang Tropis (5.0x2.4m)</option>
          <option value="SlidingGate" ${fixtureKind === "SlidingGate" ? "selected" : ""}>Gerbang Geser Kayu-Besi (3.0m)</option>
        </optgroup>
        <optgroup label="Furnitur &amp; Sanitair">
          <option value="BedQueen" ${fixtureKind === "BedQueen" ? "selected" : ""}>Kasur Queen (160x200)</option>
          <option value="BedSingle" ${fixtureKind === "BedSingle" ? "selected" : ""}>Kasur Single (100x200)</option>
          <option value="BedKing" ${fixtureKind === "BedKing" ? "selected" : ""}>Kasur King (180x200)</option>
          <option value="Wardrobe" ${fixtureKind === "Wardrobe" ? "selected" : ""}>Lemari Pakaian 2.2m (160x60)</option>
          <option value="TvConsole" ${fixtureKind === "TvConsole" ? "selected" : ""}>TV Backdrop &amp; Credenza (180x45)</option>
          <option value="WorkDesk" ${fixtureKind === "WorkDesk" ? "selected" : ""}>Meja Kerja &amp; Monitor (130x65)</option>
          <option value="Sofa3Seat" ${fixtureKind === "Sofa3Seat" ? "selected" : ""}>Sofa 3-Seat</option>
          <option value="DiningTable4" ${fixtureKind === "DiningTable4" ? "selected" : ""}>Meja Makan 4 Kursi</option>
          <option value="KitchenStove" ${fixtureKind === "KitchenStove" ? "selected" : ""}>Kompor 2 Tungku</option>
          <option value="KitchenSink" ${fixtureKind === "KitchenSink" ? "selected" : ""}>Kitchen Sink</option>
          <option value="FridgeDouble" ${fixtureKind === "FridgeDouble" ? "selected" : ""}>Kulkas 2 Pintu (78x70)</option>
          <option value="ToiletSeated" ${fixtureKind === "ToiletSeated" ? "selected" : ""}>Kloset Duduk</option>
          <option value="ShowerTray" ${fixtureKind === "ShowerTray" ? "selected" : ""}>Shower 90x90</option>
          <option value="Washbasin" ${fixtureKind === "Washbasin" ? "selected" : ""}>Wastafel</option>
          <option value="AcSplit" ${fixtureKind === "AcSplit" ? "selected" : ""}>AC Split Dinding (+2.35m)</option>
          <option value="PendantLamp" ${fixtureKind === "PendantLamp" ? "selected" : ""}>Lampu Gantung Plafon</option>
          <option value="IndoorPlant" ${fixtureKind === "IndoorPlant" ? "selected" : ""}>Tanaman Pot Indoor</option>
          <option value="StairsStraight" ${fixtureKind === "StairsStraight" ? "selected" : ""}>Tangga Lurus</option>
          <option value="CarportCar" ${fixtureKind === "CarportCar" ? "selected" : ""}>Carport Mobil</option>
        </optgroup>
      </select>
      ${isMod ? "" : `<button id="opt-rot-fix" type="button" class="btn-outline">Putar ${fixtureRotDeg}° (R)</button>`}
    `
    $<HTMLSelectElement>("opt-fix-kind").onchange = e => { fixtureKind = (e.target as HTMLSelectElement).value; renderToolOptions(); renderCanvas() }
    const rotBtn = document.getElementById("opt-rot-fix")
    if (rotBtn) rotBtn.onclick = () => { fixtureRotDeg = (fixtureRotDeg + 90) % 360; renderToolOptions(); renderCanvas() }
  } else if (tool === "offset") {
    hint.textContent = offsetSourceWallId
      ? "Offset: arahkan ke sisi target untuk preview lalu klik untuk membuat dinding sejajar."
      : "Offset: klik dinding sumber yang ingin diduplikasi sejajar."
    extra.innerHTML = `Jarak: <input id="opt-off-d" type="number" value="${offsetDistMm / 10}" step="25" style="width:60px" /> cm`
    $<HTMLInputElement>("opt-off-d").onchange = e => { offsetDistMm = Math.max(200, (Number((e.target as HTMLInputElement).value) || 300) * 10); renderCanvas() }
  } else if (tool === "measure") {
    hint.textContent = "Measure (DI): klik dua titik snap untuk mengukur jarak, delta X/Y, dan sudut."
  } else if (tool === "trace") {
    hint.textContent = traceImg
      ? (traceCalibMode
        ? (!traceCalibA ? "Kalibrasi: klik titik 1 ujung dinding pada gambar." : !traceCalibB ? "Kalibrasi: klik titik 2 ujung dinding pada gambar." : "Masukkan panjang asli (cm) lalu klik Terapkan Skala.")
        : "Trace: geser gambar untuk sejajarkan, atau klik Kalibrasi 2-Titik lalu jiplak dengan WALL/REC.")
      : "Trace Gambar (U): unggah foto/PNG denah brosur atau sketsa kertas untuk dijiplak ke skala milimeter."
    extra.innerHTML = `
      <button id="btn-trace-upload" type="button" class="btn-ink">Unggah Gambar</button>
      ${traceImg ? `
        <button id="btn-trace-calib" type="button" class="${traceCalibMode ? "btn-vermilion" : "btn-outline"}">Kalibrasi 2-Titik</button>
        ${traceCalibA && traceCalibB ? `
          <input id="trace-calib-cm" type="number" value="${traceCalibCm}" step="10" style="width:58px" title="Panjang asli (cm)" /> cm
          <button id="btn-trace-apply-scale" type="button" class="btn-vermilion">Terapkan Skala</button>
        ` : ""}
        <label class="mono" style="display:flex;align-items:center;gap:4px">
          <span>OP</span>
          <input id="trace-opacity" type="range" min="0.1" max="0.85" step="0.05" value="${traceOpacity}" style="width:58px" />
        </label>
        <button id="btn-trace-clear" type="button" class="btn-outline">Hapus</button>
      ` : ""}
    `
    $("btn-trace-upload").onclick = () => $("trace-file-input").click()
    if (traceImg) {
      $("btn-trace-calib").onclick = () => {
        traceCalibMode = !traceCalibMode
        traceCalibA = null
        traceCalibB = null
        renderToolOptions()
        renderCanvas()
      }
      if (traceCalibA && traceCalibB) {
        $<HTMLInputElement>("trace-calib-cm").oninput = e => {
          traceCalibCm = Math.max(10, Number((e.target as HTMLInputElement).value) || 300)
        }
        $("btn-trace-apply-scale").onclick = () => {
          if (!traceCalibA || !traceCalibB) return
          const curDistMm = Math.hypot(traceCalibB.x - traceCalibA.x, traceCalibB.y - traceCalibA.y)
          if (curDistMm > 10) {
            const targetMm = traceCalibCm * 10
            const ratio = targetMm / curDistMm
            traceMmPerPx = Math.max(0.5, Math.min(200, traceMmPerPx * ratio))
            setFeedback(`Skala gambar terkalibrasi (${traceCalibCm} cm -> ${(traceMmPerPx).toFixed(2)} mm/px). Siap jiplak dengan WALL/REC!`)
          }
          traceCalibMode = false
          traceCalibA = null
          traceCalibB = null
          renderToolOptions()
          renderCanvas()
        }
      }
      $<HTMLInputElement>("trace-opacity").oninput = e => {
        traceOpacity = Number((e.target as HTMLInputElement).value) || 0.45
        renderCanvas()
      }
      $("btn-trace-clear").onclick = () => {
        traceImg = null
        traceCalibMode = false
        traceCalibA = null
        traceCalibB = null
        renderToolOptions()
        renderCanvas()
      }
    }
  } else if (tool === "delete") {
    hint.textContent = "Trim / Delete: klik dinding, pintu/jendela, atau furnitur untuk langsung menghapusnya."
  }
}

function recomputeAndRender() {
  snap = engine.evaluate(doc)
  if (!readOnlyShareMode) {
    try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
  }
  // Prune stale selections if an entity was deleted or undone
  if (selectedWallId != null && !doc.walls.some(w => w.id === selectedWallId)) selectedWallId = null
  if (selectedOpeningId != null && !doc.openings.some(o => o.id === selectedOpeningId)) selectedOpeningId = null
  if (selectedFixtureId != null && !doc.fixtures.some(f => f.id === selectedFixtureId)) selectedFixtureId = null
  if (selectedColumnId != null && !doc.columns.some(c => c.id === selectedColumnId)) selectedColumnId = null
  if (selectedNoteId != null && !doc.notes.some(n => n.id === selectedNoteId)) selectedNoteId = null
  if (selectedManualDimId != null && !doc.manual_dims.some(d => d.id === selectedManualDimId)) selectedManualDimId = null
  if (selectedMepNodeId != null && !doc.mep_nodes.some(m => m.id === selectedMepNodeId)) selectedMepNodeId = null
  if (selectedMepRunId != null && !doc.mep_runs.some(r => r.id === selectedMepRunId)) selectedMepRunId = null
  if (selectedRoomId != null && !snap.rooms.some(r => r.id === selectedRoomId)) selectedRoomId = null
  updatePanels()
  syncEntityEditors()
  if (is3DVisible()) ensureViewer3dSynced(true)
  renderCanvas()
}

function syncEntityEditors() {
  const wEd = $("wall-editor")
  const oEd = $("opening-editor")
  const fEd = $("fixture-editor")
  const rEd = $("room-editor")
  const csEd = document.getElementById("custom-solid-editor")
  wEd.classList.add("hidden")
  oEd.classList.add("hidden")
  fEd.classList.add("hidden")
  rEd.classList.add("hidden")
  if (csEd) csEd.classList.add("hidden")
  renderCustomSolidsList()
  const activeRenoView = doc.reno_view || "after"
  document.querySelectorAll<HTMLButtonElement>("#reno-view-strip [data-reno-view]").forEach(b => {
    b.classList.toggle("active", b.dataset.renoView === activeRenoView)
  })

  if (selectedWallId != null) {
    const w = doc.walls.find(x => x.id === selectedWallId)
    if (w) {
      wEd.classList.remove("hidden")
      const va = doc.vertices.find(v => v.id === w.a)
      const vb = doc.vertices.find(v => v.id === w.b)
      const lenM = va && vb ? (Math.hypot(vb.pos.x - va.pos.x, vb.pos.y - va.pos.y) / 1000).toFixed(2) : "0.00"
      $("wall-edit-len").textContent = `(${lenM} m)`
      $<HTMLSelectElement>("wall-edit-kind").value = w.kind
      $<HTMLInputElement>("wall-edit-thick").value = String(w.thickness_mm)
      $<HTMLInputElement>("wall-edit-height").value = String(w.height_mm)
      const wBulge = document.getElementById("wall-edit-bulge") as HTMLInputElement | null
      if (wBulge) wBulge.value = String(Math.round((w.arc_bulge_mm || 0) / 10))
      const wPh = document.getElementById("wall-edit-phase") as HTMLSelectElement | null
      if (wPh) wPh.value = w.phase || "New"
      const curFin = w.finish || "PlasterWhite"
      const hasPaint = Boolean(w.paint_rgb && w.paint_rgb > 0)
      document.querySelectorAll<HTMLButtonElement>("#wall-finish-swatches .swatch-btn").forEach(b => {
        b.classList.toggle("active", !hasPaint && b.dataset.finish === curFin)
      })
      const wpInp = document.getElementById("wall-edit-paint") as HTMLInputElement | null
      if (wpInp) wpInp.value = rgbU32ToHex(w.paint_rgb)
    }
  } else if (selectedOpeningId != null) {
    const o = doc.openings.find(x => x.id === selectedOpeningId)
    if (o) {
      oEd.classList.remove("hidden")
      const kindKey = typeof o.kind === "string" ? o.kind : Object.keys(o.kind || {})[0] || "DoorSingle"
      const kSel = document.getElementById("op-edit-kind") as HTMLSelectElement | null
      if (kSel) kSel.value = kindKey
      $<HTMLInputElement>("op-edit-code").value = o.code
      $<HTMLInputElement>("op-edit-offset").value = String(Math.round(o.offset_mm / 10))
      $<HTMLInputElement>("op-edit-w").value = String(Math.round(o.width_mm / 10))
      $<HTMLInputElement>("op-edit-h").value = String(Math.round(o.height_mm / 10))
      const archCb = document.getElementById("op-edit-arch-top") as HTMLInputElement | null
      if (archCb) archCb.checked = Boolean(o.arch_top)
      const opPh = document.getElementById("op-edit-phase") as HTMLSelectElement | null
      if (opPh) opPh.value = o.phase || "New"
      const isDoor = o.kind && (o.kind.DoorSingle !== undefined || o.kind.DoorDouble !== undefined)
      $<HTMLButtonElement>("btn-flip-op").disabled = !isDoor
    }
  } else if (selectedFixtureId != null) {
    const f = doc.fixtures.find(x => x.id === selectedFixtureId)
    if (f) {
      fEd.classList.remove("hidden")
      $<HTMLInputElement>("fix-edit-label").value = f.label
      $<HTMLInputElement>("fix-edit-w").value = String(Math.round(f.width_mm / 10))
      $<HTMLInputElement>("fix-edit-d").value = String(Math.round(f.depth_mm / 10))
      const stairBox = document.getElementById("stair-sni-readout")
      if (stairBox) {
        if (f.kind === "StairsStraight" || f.kind === "StairsL" || f.kind === "StairsU") {
          const rise = 3200
          const run = f.kind === "StairsStraight"
            ? Math.max(f.width_mm, f.depth_mm)
            : f.kind === "StairsL"
            ? Math.max(1000, f.width_mm + f.depth_mm - 900)
            : Math.max(1000, 2 * f.depth_mm - 900)
          const steps = Math.max(10, Math.round(rise / 185))
          const opt = Math.round(rise / steps)
          const ant = Math.round(run / Math.max(1, steps - 1))
          const deg = Math.round((Math.atan2(opt, ant) * 180) / Math.PI)
          const ok = run >= 2200 && ant >= 150
          stairBox.className = `pbg-badge mono ${ok ? "ok" : "warn"}`
          stairBox.textContent = `TANGGA SNI: ${steps} ANAK · OPTRADE ${opt}mm · ANTRADE ${ant}mm · ${deg}° ${ok ? "(OK)" : "(CURAM)"}`
        } else {
          stairBox.classList.add("hidden")
        }
      }
    }
  } else if (selectedCustomSolidId != null && csEd) {
    const cs = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
    if (cs) {
      csEd.classList.remove("hidden")
      $<HTMLInputElement>("cse-label").value = cs.label
      $<HTMLSelectElement>("cse-kind").value = cs.kind
      $<HTMLSelectElement>("cse-mat").value = cs.material || "concrete"
      $<HTMLInputElement>("cse-w").value = String(Math.round(cs.width_mm / 10))
      $<HTMLInputElement>("cse-d").value = String(Math.round(cs.depth_mm / 10))
      $<HTMLInputElement>("cse-h").value = String(Math.round(cs.height_mm / 10))
      $<HTMLInputElement>("cse-z").value = String(Math.round(cs.z_mm / 10))
      $<HTMLInputElement>("cse-rot").value = String(cs.rot_deg || 0)
      $<HTMLInputElement>("cse-use-rgb").checked = cs.color_rgb > 0
      $<HTMLInputElement>("cse-rgb").value = rgbU32ToHex(cs.color_rgb)
      const csPh = document.getElementById("cse-phase") as HTMLSelectElement | null
      if (csPh) csPh.value = cs.phase || "New"
    }
  } else if (selectedRoomId != null) {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (r) {
      rEd.classList.remove("hidden")
      $<HTMLInputElement>("room-edit-name").value = r.name
      $<HTMLSelectElement>("room-edit-sku").value = r.floor_sku
      $<HTMLInputElement>("room-edit-elev").value = String(Math.round((r.elevation_mm || 0) / 10))
      const ceilSel = document.getElementById("room-edit-ceiling") as HTMLSelectElement | null
      if (ceilSel) ceilSel.value = r.ceiling_style || ""
      const voidBtn = document.getElementById("btn-room-toggle-void")
      if (voidBtn) {
        const isV = r.floor_sku === "floor_void"
        voidBtn.textContent = isV ? bi("Kembalikan Lantai", "Restore Slab") : bi("Jadikan Void", "Make Void")
        voidBtn.classList.toggle("active", isV)
      }
      const skyBtn = document.getElementById("btn-room-add-skylight")
      if (skyBtn) skyBtn.textContent = bi("+ Skylight Atap", "+ Roof Skylight")
    }
  }
}

let activeAuditPane: "summary" | "pbg" | "climate" | "lighting" | "struct" | "mep" | "hvac" = "summary"

function setAuditPane(pane: "summary" | "pbg" | "climate" | "lighting" | "struct" | "mep" | "hvac") {
  activeAuditPane = pane
  const panes: ("summary" | "pbg" | "climate" | "lighting" | "struct" | "mep" | "hvac")[] = ["summary", "pbg", "climate", "lighting", "struct", "mep", "hvac"]
  for (const p of panes) {
    document.getElementById(`audit-pane-${p}`)?.classList.toggle("hidden", p !== pane)
  }
  document.querySelectorAll<HTMLButtonElement>("#audit-subtabs [data-audit-pane]").forEach(b => {
    b.classList.toggle("active", b.dataset.auditPane === pane)
  })
  document.querySelectorAll<HTMLButtonElement>("#audit-kpi-strip [data-jump-audit]").forEach(b => {
    b.classList.toggle("active", b.dataset.jumpAudit === pane)
  })
}

function updatePanels() {
  const areaStr = `${(snap.rab.total_floor_m2_x100 / 100).toFixed(2)} m2`
  const wallStr = `${(snap.rab.total_wall_net_m2_x100 / 100).toFixed(2)} m2`

  const intBoq = computeInteriorBoq(doc, assetCatalog, interiorPriceOverrides)
  const displayTotalIdr = includeInteriorRab ? snap.rab.total_idr + intBoq.totalIdr : snap.rab.total_idr
  const displayTotalStr = `Rp ${displayTotalIdr.toLocaleString("id-ID")}`
  const floorM2 = Math.max(1, snap.rab.total_floor_m2_x100 / 100)
  const displayPerM2Str = `Rp ${Math.round(displayTotalIdr / floorM2).toLocaleString("id-ID")}/m2`

  $("hud-area").textContent = areaStr
  $("hud-rab").textContent = displayTotalStr
  const lChip = $("hud-lint-chip")
  const lTxt = $("hud-lint")
  lChip.classList.remove("has-err", "has-warn")
  if (snap.lint.error_count > 0) {
    lChip.classList.add("has-err")
    lTxt.textContent = `${snap.lint.error_count} ERR / ${snap.lint.warning_count} WARN`
  } else if (snap.lint.warning_count > 0) {
    lChip.classList.add("has-warn")
    lTxt.textContent = `OK / ${snap.lint.warning_count} WARN`
  } else {
    lTxt.textContent = "PASS (0 ERR)"
  }

  $("rab-total").textContent = displayTotalStr
  $("rab-per-m2").textContent = displayPerM2Str
  $("rab-zone-lbl").textContent = snap.rab.zone_label
  $("rab-floor-m2").textContent = areaStr
  $("rab-wall-m2").textContent = wallStr

  const breakEl = document.getElementById("rab-interior-break")
  if (breakEl) {
    breakEl.classList.toggle("hidden", !includeInteriorRab)
    if (includeInteriorRab) {
      breakEl.textContent = `Bangunan: ${snap.rab.total_formatted} + Interior (${intBoq.totalUnits} unit): Rp ${intBoq.totalIdr.toLocaleString("id-ID")}`
    }
  }
  const intSumEl = document.getElementById("rab-interior-sum")
  if (intSumEl) intSumEl.textContent = `Rp ${intBoq.totalIdr.toLocaleString("id-ID")} (${intBoq.totalUnits} unit)`
  const intListEl = document.getElementById("rab-interior-list")
  if (intListEl) {
    intListEl.innerHTML = intBoq.lines.length
      ? intBoq.lines.map(il => `
        <div class="rab-row">
          <div class="rab-row-top">
            <span class="rab-cat">${il.category}${il.isOverridden ? ' <span class="rab-tag-custom mono">KUSTOM</span>' : ""}</span>
            <span class="rab-sub-amt mono">Rp ${il.subtotalIdr.toLocaleString("id-ID")}</span>
          </div>
          <div class="rab-lbl">${il.name}</div>
          <div class="rab-price-edit mono">
            <span>${il.count} unit x Rp</span>
            <input type="number" class="rab-price-inp rab-int-inp ${il.isOverridden ? "custom" : ""}" data-aid="${il.assetId}" value="${il.unitPriceIdr}" step="100000" min="0" aria-label="Harga interior ${il.name}" />
            ${il.isOverridden ? `<button type="button" class="rab-reset-one rab-int-reset mono" data-reset-aid="${il.assetId}" title="Reset ke Rp ${il.defaultPriceIdr.toLocaleString("id-ID")}">x</button>` : ""}
          </div>
        </div>
      `).join("")
      : `<div class="rab-qty">Belum ada furnitur interior 1:1 terpasang.</div>`
    intListEl.querySelectorAll<HTMLInputElement>(".rab-int-inp").forEach(inp => {
      inp.onchange = () => {
        const aid = inp.dataset.aid!
        const val = Math.max(0, Math.round(Number(inp.value) || 0))
        interiorPriceOverrides[aid] = val
        try { localStorage.setItem("ortho_interior_prices_v1", JSON.stringify(interiorPriceOverrides)) } catch {}
        updatePanels()
      }
    })
    intListEl.querySelectorAll<HTMLButtonElement>(".rab-int-reset").forEach(btn => {
      btn.onclick = () => {
        delete interiorPriceOverrides[btn.dataset.resetAid!]
        try { localStorage.setItem("ortho_interior_prices_v1", JSON.stringify(interiorPriceOverrides)) } catch {}
        updatePanels()
      }
    })
  }

  const resetBtn = $("btn-reset-prices")
  resetBtn.classList.toggle("hidden", !doc.price_overrides || doc.price_overrides.length === 0)

  // RAB A/B Comparison Banner vs saved Baseline A
  const clearBaseBtn = $("btn-clear-baseline")
  const deltaBanner = $("rab-delta-banner")
  if (rabBaseline) {
    clearBaseBtn.classList.remove("hidden")
    deltaBanner.classList.remove("hidden", "up", "down", "same")
    const diff = snap.rab.total_idr - rabBaseline.total_idr
    const pct = rabBaseline.total_idr > 0 ? ((diff / rabBaseline.total_idr) * 100).toFixed(1) : "0.0"
    if (diff > 0) {
      deltaBanner.classList.add("up")
      deltaBanner.textContent = `VS A (${rabBaseline.label}): +Rp ${diff.toLocaleString("id-ID")} (+${pct}%)`
    } else if (diff < 0) {
      deltaBanner.classList.add("down")
      deltaBanner.textContent = `VS A (${rabBaseline.label}): -Rp ${Math.abs(diff).toLocaleString("id-ID")} (${pct}%)`
    } else {
      deltaBanner.classList.add("same")
      deltaBanner.textContent = `VS A (${rabBaseline.label}): SAMA (Rp 0)`
    }
  } else {
    clearBaseBtn.classList.add("hidden")
    deltaBanner.classList.add("hidden")
  }

  const linesEl = $("rab-lines")
  linesEl.innerHTML = snap.rab.lines.map(l => {
    let deltaHtml = ""
    if (rabBaseline) {
      const baseVal = rabBaseline.lines[l.sku] ?? 0
      const d = l.subtotal_idr - baseVal
      if (d > 0) deltaHtml = `<span class="rab-line-delta up mono">+Rp ${d.toLocaleString("id-ID")}</span>`
      else if (d < 0) deltaHtml = `<span class="rab-line-delta down mono">-Rp ${Math.abs(d).toLocaleString("id-ID")}</span>`
    }
    return `
    <div class="rab-row">
      <div class="rab-row-top">
        <span class="rab-cat">${translateRabCategory(l.category)}${l.is_overridden ? ` <span class="rab-tag-custom mono">${bi("KUSTOM", "CUSTOM")}</span>` : ""}</span>
        <span class="rab-sub-amt mono">${l.subtotal_formatted}${deltaHtml}</span>
      </div>
      <div class="rab-lbl">${l.label}</div>
      <div class="rab-price-edit mono">
        <span>${l.qty_display} ${l.unit} x Rp</span>
        <input type="number" class="rab-price-inp ${l.is_overridden ? "custom" : ""}" data-sku="${l.sku}" value="${l.unit_price_idr}" step="5000" min="0" aria-label="Harga satuan ${l.label}" title="Klik untuk edit harga satuan (Rp) per proyek" />
        ${l.is_overridden ? `<button type="button" class="rab-reset-one mono" data-reset-sku="${l.sku}" title="Kembalikan ke Rp ${l.default_unit_price_idr.toLocaleString("id-ID")}">x</button>` : ""}
      </div>
    </div>
  `
  }).join("")

  linesEl.querySelectorAll<HTMLInputElement>(".rab-price-inp").forEach(inp => {
    const commitPrice = () => {
      const sku = inp.dataset.sku!
      const val = Math.round(Number(inp.value) || 0)
      const cur = snap.rab.lines.find(x => x.sku === sku)
      if (!cur || val === cur.unit_price_idr) return
      const effective = val === cur.default_unit_price_idr ? 0 : val
      runCmd({ SetPriceOverride: { sku, unit_price_idr: effective } })
    }
    inp.onchange = commitPrice
    inp.onkeydown = e => {
      if (e.key === "Enter") {
        e.preventDefault()
        commitPrice()
        inp.blur()
      }
    }
  })
  linesEl.querySelectorAll<HTMLButtonElement>(".rab-reset-one").forEach(btn => {
    btn.onclick = () => runCmd({ SetPriceOverride: { sku: btn.dataset.resetSku!, unit_price_idr: 0 } })
  })

  const schedEl = $("rab-schedule")
  schedEl.innerHTML = snap.rab.schedule.length
    ? snap.rab.schedule.map(s => `
      <div class="sched-row">
        <div><span class="sched-code mono">${s.code}</span>${s.kind_label}</div>
        <div class="mono">${s.width_mm / 10}x${s.height_mm / 10} cm / <strong>${s.count}x</strong></div>
      </div>
    `).join("")
    : `<div class="rab-qty">Belum ada pintu atau jendela.</div>`

  // Render SNI AHSP Hardware-Store Shopping List & Material vs Labor Split
  if (snap.shopping) {
    const sh = snap.shopping
    $("shop-split-box").innerHTML = `
      <div class="micro-label mono">PEMISAHAN MATERIAL VS UPAH TUKANG (SNI AHSP)</div>
      <div class="shop-split-bar">
        <div class="shop-bar-mat" style="width:${sh.material_pct}%"></div>
        <div class="shop-bar-lab" style="width:${sh.labor_pct}%"></div>
      </div>
      <div class="shop-split-nums mono">
        <div><strong style="color:var(--ink)">MATERIAL (${sh.material_pct}%)</strong><div>${sh.material_formatted}</div></div>
        <div style="text-align:right"><strong style="color:var(--accent)">UPAH (${sh.labor_pct}%)</strong><div>${sh.labor_formatted}</div></div>
      </div>
      <div class="shop-kpi-row mono">
        <span>SEMEN: ${sh.cement_sacks} sak (50kg)</span>
        <span>BESI BETON: ${sh.rebar_total_kg} kg</span>
      </div>
    `
    $("shop-lines").innerHTML = sh.items.map(it => `
      <div class="rab-row">
        <div class="rab-row-top">
          <span class="rab-cat">${it.group}</span>
          <span class="shop-qty-badge mono">${it.qty_display} ${it.unit}</span>
        </div>
        <div class="rab-lbl">${it.name}</div>
        <div class="rab-row-top mono" style="font-size:10px;color:var(--muted);margin-top:2px">
          <span>${it.notes}</span>
          <span>~${it.est_cost_formatted}</span>
        </div>
      </div>
    `).join("")
  }
  const bbsEl = document.getElementById("shop-bbs-list")
  if (bbsEl && snap.bbs) {
    const bbs = snap.bbs
    bbsEl.innerHTML = `
      <div class="pbg-badge mono ok" style="margin-top:6px">TOTAL BESI 12M: ${bbs.total_bars_12m} BTG (${bbs.total_weight_kg} KG) · D12:${bbs.d12_bars} · D10:${bbs.d10_bars} · D8:${bbs.d8_bars}</div>
      ${bbs.rows.map(r => `
        <div class="rab-row">
          <div class="rab-row-top">
            <span class="rab-cat mono">${r.code} · ${r.bar_dia}</span>
            <span class="shop-qty-badge mono">${r.bars_12m} btg 12m</span>
          </div>
          <div class="rab-lbl">${r.element}</div>
          <div class="rab-row-top mono" style="font-size:10px;color:var(--muted);margin-top:2px">
            <span>${r.shape_note} (${r.pieces}x @ ${(r.cut_len_m_x100 / 100).toFixed(2)}m)</span>
            <span>${(r.weight_kg_x10 / 10).toFixed(1)} kg</span>
          </div>
        </div>
      `).join("")}
    `
  }

  renderFinSimulator(displayTotalIdr, snap.rab, intBoq)

  // Render Construction Schedule & SVG S-Curve (Kurva-S)
  if (snap.schedule) {
    const sc = snap.schedule
    $("sched-duration").textContent = `${sc.total_weeks} Minggu`
    $("sched-months").textContent = `~${(sc.estimated_months_x10 / 10).toFixed(1)} Bulan`
    $("sched-crew").textContent = sc.recommended_crew

    // Swiss SVG S-Curve chart
    const W = 290, H = 126, padL = 28, padR = 8, padT = 10, padB = 20
    const cw = W - padL - padR, ch = H - padT - padB
    const nW = Math.max(1, sc.scurve.length)
    const maxWeekly = Math.max(100, ...sc.scurve.map(p => p.weekly_pct_x10))
    const bars = sc.scurve.map((p, idx) => {
      const bw = Math.max(4, cw / nW - 2)
      const bx = padL + (idx / nW) * cw + 1
      const bh = (p.weekly_pct_x10 / maxWeekly) * (ch * 0.48)
      const by = padT + ch - bh
      return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="var(--rule)" />`
    }).join("")
    const pts: string[] = [`${padL},${padT + ch}`]
    sc.scurve.forEach((p, idx) => {
      const x = padL + ((idx + 1) / nW) * cw
      const y = padT + ch - (p.cumulative_pct_x10 / 1000) * ch
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    })
    const dots = sc.scurve.map((p, idx) => {
      const x = padL + ((idx + 1) / nW) * cw
      const y = padT + ch - (p.cumulative_pct_x10 / 1000) * ch
      return `<rect x="${(x - 2).toFixed(1)}" y="${(y - 2).toFixed(1)}" width="4" height="4" fill="var(--accent)"><title>Minggu ${p.week}: ${(p.cumulative_pct_x10 / 10).toFixed(1)}% (${p.cumulative_formatted})</title></rect>`
    }).join("")
    const gridLines = [0, 25, 50, 75, 100].map(pct => {
      const y = padT + ch - (pct / 100) * ch
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--rule)" stroke-dasharray="2 2" stroke-width="0.7" />
              <text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="var(--muted)" font-family="monospace">${pct}%</text>`
    }).join("")
    const midWk = Math.ceil(nW / 2)
    $("sched-scurve").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" aria-label="Grafik Kurva-S Progres Mingguan">
        ${gridLines}
        ${bars}
        <polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${pts.join(" ")}" />
        ${dots}
        <text x="${padL}" y="${H - 4}" font-size="8" fill="var(--muted)" font-family="monospace">M1</text>
        <text x="${(padL + cw * 0.5).toFixed(1)}" y="${H - 4}" text-anchor="middle" font-size="8" fill="var(--muted)" font-family="monospace">M${midWk}</text>
        <text x="${W - padR}" y="${H - 4}" text-anchor="end" font-size="8" fill="var(--muted)" font-family="monospace">M${nW}</text>
      </svg>
    `

    // Recommended 4-stage Termin payments synced to exact RAB total
    const tot = snap.rab.total_idr
    const fmtRp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`
    const w30 = sc.scurve.find(p => p.cumulative_pct_x10 >= 300)?.week ?? 3
    const w65 = sc.scurve.find(p => p.cumulative_pct_x10 >= 650)?.week ?? Math.ceil(nW * 0.65)
    $("sched-termin").innerHTML = `
      <div class="termin-cell"><div class="termin-k">DP 30% (M1)</div><div class="termin-v">${fmtRp(tot * 0.30)}</div></div>
      <div class="termin-cell"><div class="termin-k">T2 35% (M${w30})</div><div class="termin-v">${fmtRp(tot * 0.35)}</div></div>
      <div class="termin-cell"><div class="termin-k">T3 30% (M${w65})</div><div class="termin-v">${fmtRp(tot * 0.30)}</div></div>
      <div class="termin-cell"><div class="termin-k">RETENSI 5% (M${nW})</div><div class="termin-v">${fmtRp(tot * 0.05)}</div></div>
    `

    // Gantt Phase Ledger (Clean 2-line Swiss layout, non-wrapping cost, crew in tooltip)
    $("sched-tasks").innerHTML = sc.tasks.map((t, idx) => {
      const leftPct = ((t.start_week - 1) / nW) * 100
      const widthPct = Math.max(4, (t.duration_weeks / nW) * 100)
      return `
        <div class="gantt-row" title="Tim: ${t.crew_summary} (${t.duration_weeks} minggu)">
          <div class="gantt-head">
            <span class="gantt-title">${t.name}</span>
            <span class="gantt-cost mono">${t.cost_formatted}</span>
          </div>
          <div class="gantt-meta mono">
            <span class="gantt-wk">Mg ${t.start_week}-${t.end_week}</span>
            <div class="gantt-track"><div class="gantt-bar ${idx === 1 || idx === 3 ? "accent" : ""}" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></div></div>
            <span class="gantt-pct">${(t.weight_pct_x10 / 10).toFixed(1)}%</span>
          </div>
        </div>
      `
    }).join("")
    renderFieldTracker()
  }

  const badge = $("lint-badge")
  const totalIssues = snap.lint.error_count + snap.lint.warning_count
  badge.textContent = String(totalIssues)
  badge.className = "tab-count mono" + (snap.lint.error_count > 0 ? " err" : snap.lint.warning_count > 0 ? " warn" : "")

  // Compact 4-Tile Audit KPI Overview Strip (click any tile to open its focused detail sub-tab)
  const auditStrip = document.getElementById("audit-kpi-strip")
  if (auditStrip) {
    const pbgOk = snap.pbg ? snap.pbg.passed : true
    const pbgVal = snap.pbg ? (pbgOk ? bi("Lulus", "Pass") : `${snap.pbg.issues.length} ${bi("Catatan", "Notes")}`) : "-"
    const climScore = snap.climate ? snap.climate.overall_score : 0
    const climOk = climScore >= 78
    const strOk = snap.structure ? snap.structure.passed : true
    const strVal = snap.structure ? (strOk ? "SNI Pass" : `${snap.structure.diagnostics.length} ${bi("Cek", "Check")}`) : "-"
    const plnVal = snap.mep_power ? `${snap.mep_power.pln_va.toLocaleString("id-ID")} VA` : "-"
    auditStrip.innerHTML = `
      <button type="button" class="audit-kpi-tile ${pbgOk ? "ok" : "warn"} ${activeAuditPane === "pbg" ? "active" : ""}" data-jump-audit="pbg">
        <span class="audit-kpi-k">${bi("PBG Tata Ruang", "PBG Zoning")}</span>
        <span class="audit-kpi-v mono">${pbgVal}</span>
      </button>
      <button type="button" class="audit-kpi-tile ${climOk ? "ok" : "warn"} ${activeAuditPane === "climate" ? "active" : ""}" data-jump-audit="climate">
        <span class="audit-kpi-k">${bi("Iklim Tropis", "Tropical Climate")}</span>
        <span class="audit-kpi-v mono">${climScore}/100</span>
      </button>
      <button type="button" class="audit-kpi-tile ${strOk ? "ok" : "warn"} ${activeAuditPane === "struct" ? "active" : ""}" data-jump-audit="struct">
        <span class="audit-kpi-k">${bi("Struktur SNI", "SNI Structure")}</span>
        <span class="audit-kpi-v mono">${strVal}</span>
      </button>
      <button type="button" class="audit-kpi-tile ok ${activeAuditPane === "mep" ? "active" : ""}" data-jump-audit="mep">
        <span class="audit-kpi-k">${bi("Daya PLN", "Power Load")}</span>
        <span class="audit-kpi-v mono">${plnVal}</span>
      </button>
    `
    auditStrip.querySelectorAll<HTMLButtonElement>("[data-jump-audit]").forEach(btn => {
      btn.onclick = () => setAuditPane(btn.dataset.jumpAudit as any)
    })
  }

  // PBG Compliance Panel (KDB, KLB, KDH, GSB)
  if (snap.pbg) {
    const p = snap.pbg
    const pbgEl = $("pbg-panel")
    pbgEl.innerHTML = `
      <div class="pbg-badge mono ${p.passed ? "ok" : "warn"}">${p.passed ? "LULUS PBG" : `${p.issues.length} CATATAN PBG`} · LAHAN ${(p.lot_area_m2_x100 / 100).toFixed(1)} m2</div>
      <div class="pbg-grid mono">
        <div class="pbg-cell ${p.kdb_ok ? "" : "fail"}">
          <div class="pbg-k">KDB (Tapak)</div>
          <div class="pbg-v">${(p.kdb_pct_x10 / 10).toFixed(1)}%</div>
          <div class="pbg-lim">Maks ${p.limits.max_kdb_pct}%</div>
        </div>
        <div class="pbg-cell ${p.klb_ok ? "" : "fail"}">
          <div class="pbg-k">KLB (Total)</div>
          <div class="pbg-v">${(p.klb_x100 / 100).toFixed(2)}</div>
          <div class="pbg-lim">Maks ${(p.limits.max_klb_x100 / 100).toFixed(2)}</div>
        </div>
        <div class="pbg-cell ${p.kdh_ok ? "" : "fail"}">
          <div class="pbg-k">KDH (Hijau)</div>
          <div class="pbg-v">${(p.kdh_pct_x10 / 10).toFixed(1)}%</div>
          <div class="pbg-lim">Min ${p.limits.min_kdh_pct}%</div>
        </div>
        <div class="pbg-cell ${p.gsb_ok ? "" : "fail"}">
          <div class="pbg-k">GSB (Depan)</div>
          <div class="pbg-v">${(p.front_setback_mm / 1000).toFixed(2)} m</div>
          <div class="pbg-lim">Min ${(p.limits.min_gsb_mm / 1000).toFixed(1)} m</div>
        </div>
      </div>
      ${p.issues.map(it => `<div class="lint-card Warning" style="margin-top:6px"><div class="lint-card-head"><span>${it.code}</span><span>PBG</span></div><div>${it.message}</div></div>`).join("")}
    `
  }

  // Tropical Daylight & Cross-Ventilation Panel (Compact Swiss Tabular Ledger, zero repeated prose!)
  if (snap.climate) {
    const cl = snap.climate
    const climEl = $("climate-panel")
    const cls = cl.overall_score >= 78 ? "ok" : "warn"
    climEl.innerHTML = `
      <div class="pbg-badge mono ${cls}">SKOR ${cl.overall_score}/100 · WFR ${(cl.avg_wfr_pct_x10 / 10).toFixed(1)}% · SILANG ${cl.cross_vent_rooms}/${cl.total_rooms}</div>
      <div style="margin-top:4px">
        <button id="btn-toggle-climate-map" type="button" class="btn-outline full mono">${showClimate ? "Sembunyikan Peta Angin 2D" : "Tampilkan Peta Cahaya &amp; Angin 2D"}</button>
      </div>
      <table class="audit-table">
        <thead>
          <tr><th>Ruang</th><th class="num">WFR</th><th class="num">Angin</th><th class="num">Skor</th></tr>
        </thead>
        <tbody>
          ${cl.rooms.map(rm => {
            const hasWarn = rm.status !== "optimal" || rm.west_exposure_pct > 25 || !rm.has_cross_vent
            const warnTxt = hasWarn ? `<tr class="audit-note-row"><td colspan="4">${rm.advice}</td></tr>` : ""
            return `
              <tr>
                <td><strong>${rm.room_name}</strong></td>
                <td class="num mono">${(rm.wfr_pct_x10 / 10).toFixed(1)}%</td>
                <td class="num mono">${rm.has_cross_vent ? "Silang" : "1 Arah"}</td>
                <td class="num mono"><span class="climate-pill ${rm.status}">${rm.comfort_score}</span></td>
              </tr>
              ${warnTxt}
            `
          }).join("")}
        </tbody>
      </table>
    `
    const btnMap = document.getElementById("btn-toggle-climate-map")
    if (btnMap) {
      btnMap.onclick = () => {
        showClimate = !showClimate
        syncStatusChips()
        updatePanels()
        renderCanvas()
      }
    }
  }

  // SNI 03-6575 Illuminance (Lux) & Per-Room Ceiling Audit Panel (#106)
  if (snap.lighting) {
    const lt = snap.lighting
    const lEl = document.getElementById("lighting-panel")
    if (lEl) {
      const okAll = lt.fail_count === 0
      lEl.innerHTML = `
        <div class="pbg-badge mono ${okAll ? "ok" : "warn"}">${lt.standard} · RATA-RATA ${lt.avg_lux} LUX · ${lt.pass_count}/${lt.rooms.length} PASS</div>
        ${lt.rooms.map(rm => {
          const rf = snap.rooms.find(x => x.id === rm.room_id)
          const ceils: [string, string][] = [["drop_cove", "Drop+LED"], ["coffered", "Coffered"], ["wood", "Kayu"], ["flat", "Rata"]]
          return `
            <div class="lux-card">
              <div class="lux-head">
                <span>${rm.room_name} (${(rm.area_m2_x100 / 100).toFixed(1)} m2)</span>
                <span class="lux-pill mono ${rm.pass ? "ok" : "warn"}">${rm.estimated_lux}/${rm.target_lux} LUX</span>
              </div>
              <div class="climate-sub mono">${rm.light_points} titik lampu · ${rm.recommendation}</div>
              ${rf ? `<div class="lux-ceil-row mono">${ceils.map(([cv, cl]) =>
                `<button type="button" class="lux-ceil-btn ${rm.ceiling_style === cv ? "active" : ""}" data-lux-rm="${rm.room_id}" data-lux-ceil="${cv}">${cl}</button>`
              ).join("")}</div>` : ""}
            </div>
          `
        }).join("")}
      `
      lEl.querySelectorAll<HTMLButtonElement>("[data-lux-ceil]").forEach(btn => {
        btn.onclick = () => {
          const rid = Number(btn.dataset.luxRm)
          const style = btn.dataset.luxCeil || "drop_cove"
          const rf = snap.rooms.find(x => x.id === rid)
          if (!rf) return
          runCmd({ SetRoomCeiling: { anchor: rf.centroid, ceiling_style: style } })
          if (is3DVisible()) ensureViewer3dSynced(true)
        }
      })
    }
  }

  // Structural Linter SNI 2847 Panel (Preliminary Column, Beams, Slab, Footplat + Issues #112)
  if (snap.structure) {
    const st = snap.structure
    const stEl = $("struct-panel")
    const maxSpanM = (st.max_span_mm / 1000).toFixed(2)
    stEl.innerHTML = `
      <div class="pbg-badge mono ${st.passed ? "ok" : "warn"}">${st.passed ? bi("STRUKTUR SNI 2847 PASS", "SNI 2847 STRUCTURE PASS") : bi("PERLU CEK STRUKTUR", "STRUCTURAL REVIEW NEEDED")}</div>
      <div class="pbg-grid mono">
        <div class="pbg-cell"><div class="pbg-k">${bi("Bentang Maks", "Max Span")}</div><div class="pbg-v">${maxSpanM} m</div></div>
        <div class="pbg-cell ${st.floating_cols > 0 ? "fail" : ""}"><div class="pbg-k">Floating Col</div><div class="pbg-v">${st.floating_cols}</div></div>
      </div>
      <div class="climate-row" style="margin-top:6px">
        <div class="climate-row-head"><span>${bi("Balok Induk (L/12)", "Primary Beam (L/12)")}</span></div>
        <div class="climate-sub mono">${st.rec_beam}</div>
      </div>
      ${st.rec_column ? `
      <div class="climate-row" style="margin-top:5px">
        <div class="climate-row-head"><span>${bi("Kolom Struktur SNI", "Structural Column")}</span></div>
        <div class="climate-sub mono">${st.rec_column}</div>
      </div>` : ""}
      ${st.rec_secondary_beam ? `
      <div class="climate-row" style="margin-top:5px">
        <div class="climate-row-head"><span>${bi("Balok Anak (L/15)", "Secondary Beam (L/15)")}</span></div>
        <div class="climate-sub mono">${st.rec_secondary_beam}</div>
      </div>` : ""}
      ${st.rec_slab ? `
      <div class="climate-row" style="margin-top:5px">
        <div class="climate-row-head"><span>${bi("Pelat Lantai (L/30)", "Floor Slab (L/30)")}</span></div>
        <div class="climate-sub mono">${st.rec_slab}</div>
      </div>` : ""}
      ${st.rec_footplat ? `
      <div class="climate-row" style="margin-top:5px">
        <div class="climate-row-head"><span>${bi("Pondasi & Footplat", "Foundation & Footplat")}</span></div>
        <div class="climate-sub mono">${st.rec_footplat}</div>
      </div>` : ""}
      ${st.diagnostics.map((d, idx) => `
        <button type="button" class="lint-card ${d.severity}" data-struct-idx="${idx}" style="margin-top:6px">
          <div class="lint-card-head"><span>${d.code}</span><span>${d.severity.toUpperCase()}</span></div>
          <div>${d.message}</div>
        </button>
      `).join("")}
    `
    stEl.querySelectorAll<HTMLElement>("[data-struct-idx]").forEach(el => {
      el.onclick = () => {
        const d = st.diagnostics[Number(el.dataset.structIdx)]
        if (d) {
          highlightPoint = d.at
          const r = canvas.getBoundingClientRect()
          camX = r.width * 0.5 - d.at.x * zoom
          camY = r.height * 0.5 + d.at.y * zoom
          renderCanvas()
        }
      }
    })
  }

  // Tropical HVAC (BTU/PK), Clean Water Tank (Toren), Water Heater & SNI 2398 Septic Panel (#112)
  if (snap.hvac_water) {
    const hv = snap.hvac_water
    const hvEl = document.getElementById("hvac-water-panel")
    if (hvEl) {
      hvEl.innerHTML = `
        <div class="pbg-badge mono ${hv.septic_ok ? "ok" : "warn"}">${hv.standard} · ${(hv.total_ac_pk_x10 / 10).toFixed(1)} PK (${hv.total_ac_watt} W)</div>
        <div class="pbg-grid mono">
          <div class="pbg-cell"><div class="pbg-k">${bi("Toren Air Bersih", "Overhead Tank")}</div><div class="pbg-v">${hv.water_tank_liters} L</div><div class="pbg-lim">${hv.occupant_est} ${bi("penghuni", "occupants")} (${hv.bedroom_count} KT)</div></div>
          <div class="pbg-cell"><div class="pbg-k">Water Heater</div><div class="pbg-v">${hv.water_heater_liters} L</div><div class="pbg-lim">${hv.total_btu.toLocaleString("id-ID")} BTU/h</div></div>
        </div>
        <div class="lux-card" style="margin-top:6px;border-left:3px solid ${hv.septic_ok ? "var(--ok)" : "var(--warn)"}">
          <div class="lux-head">
            <span>${bi("Audit Septic Tank (SNI 2398)", "Septic Tank Audit (SNI 2398)")}</span>
            <span class="lux-pill mono ${hv.septic_ok ? "ok" : "warn"}">${hv.septic_ok ? "PASS" : "SEP001"}</span>
          </div>
          <div class="climate-sub mono">${hv.septic_note}</div>
        </div>
        ${hv.rooms.map(rm => `
          <div class="lux-card">
            <div class="lux-head">
              <span>${rm.room_name} (${(rm.area_m2_x100 / 100).toFixed(1)} m2)</span>
              <span class="lux-pill mono ok">${rm.recommended_pk}</span>
            </div>
            <div class="climate-sub mono">${rm.btu_needed.toLocaleString("id-ID")} BTU/h · ~${rm.estimated_watt} W · ${rm.note}</div>
          </div>
        `).join("")}
      `
    }
  }

  // PLN Power Load, MCB Circuit Groups & MEP Routing Summary (Compact Grid + Table)
  if (snap.mep_power) {
    const mp = snap.mep_power
    const mpEl = document.getElementById("mep-power-panel")
    if (mpEl) {
      mpEl.innerHTML = `
        <div class="pbg-grid mono">
          <div class="pbg-cell"><div class="pbg-k">Paket PLN</div><div class="pbg-v">${mp.pln_va.toLocaleString("id-ID")} VA</div><div class="pbg-lim">Beban ${mp.total_va} VA</div></div>
          <div class="pbg-cell"><div class="pbg-k">MCB Utama</div><div class="pbg-v">${mp.main_mcb_amp} A</div><div class="pbg-lim">${mp.light_count} LP · ${mp.outlet_count} SK · ${mp.ac_count} AC</div></div>
        </div>
        <div class="climate-sub mono" style="margin-top:6px">
          Kabel ${(mp.wire_len_m_x10 / 10).toFixed(1)}m · Air Bersih ${(mp.clean_pipe_m_x10 / 10).toFixed(1)}m · Air Kotor ${(mp.waste_pipe_m_x10 / 10).toFixed(1)}m
        </div>
        <div style="margin-top:6px">
          <button id="btn-audit-autoroute-mep" type="button" class="btn-outline full mono">Auto-Route Kabel &amp; Pipa</button>
        </div>
        <table class="audit-table">
          <thead><tr><th>Grup MCB</th><th class="num">Titik</th><th class="num">Beban</th><th class="num">MCB</th></tr></thead>
          <tbody>
            ${mp.groups.map(g => `
              <tr>
                <td>${g.name}</td>
                <td class="num mono">${g.points}</td>
                <td class="num mono">${g.load_va} VA</td>
                <td class="num mono">${g.mcb_amp}A</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `
      const btnRoute = document.getElementById("btn-audit-autoroute-mep")
      if (btnRoute) {
        btnRoute.onclick = () => {
          showMep = true
          syncStatusChips()
          runCmd("AutoRouteMep")
        }
      }
    }
  }

  const lintEl = $("lint-list")
  if (snap.lint.diagnostics.length === 0) {
    lintEl.innerHTML = `<div class="lint-ok">${bi("PASS: Semua aturan arsitektur dan aksesibilitas terpenuhi (0 error, 0 warning).", "PASS: All architecture and accessibility rules satisfied (0 errors, 0 warnings).")}</div>`
  } else {
    lintEl.innerHTML = snap.lint.diagnostics.map((d, idx) => `
      <button type="button" class="lint-card ${d.severity}" data-lint-idx="${idx}">
        <div class="lint-card-head"><span>${d.code}</span><span>${d.severity.toUpperCase()}</span></div>
        <div>${translateDiagMsg(d.code, d.message)}</div>
      </button>
    `).join("")
    lintEl.querySelectorAll<HTMLElement>(".lint-card").forEach(el => {
      el.onclick = () => {
        const d = snap.lint.diagnostics[Number(el.dataset.lintIdx)]
        if (d) {
          highlightPoint = d.at
          const r = canvas.getBoundingClientRect()
          camX = r.width * 0.5 - d.at.x * zoom
          camY = r.height * 0.5 + d.at.y * zoom
          renderCanvas()
        }
      }
    })
  }

  // Client Review Pins Panel (#036: Zero-Backend Share Link Collaboration)
  const pinsEl = $("review-pins-panel")
  if (pinsEl) {
    const openCount = reviewPins.filter(p => !p.resolved).length
    pinsEl.innerHTML = `
      <div class="pbg-badge mono ${openCount === 0 ? "ok" : "warn"}">PIN REVIEW KLIEN: ${reviewPins.length} TOTAL (${openCount} TERBUKA)</div>
      <div class="prop-row-2" style="margin-top:6px">
        <button id="btn-audit-add-pin" type="button" class="${reviewPinMode ? "btn-vermilion" : "btn-outline"} mono">${reviewPinMode ? "Batal Mode Pin" : "+ Tambah Pin 2D"}</button>
        <button id="btn-audit-share-pins" type="button" class="btn-ink mono">Salin Link + Pin</button>
      </div>
      ${reviewPins.length === 0
        ? `<div class="climate-sub" style="margin-top:6px">Belum ada catatan pin. Klik "+ Tambah Pin 2D" atau bagikan link ke klien untuk mengumpulkan catatan tanpa server.</div>`
        : reviewPins.map((p, idx) => `
          <div class="pin-card ${p.resolved ? "resolved" : ""}" data-pin-id="${p.id}">
            <div class="pin-card-head">
              <div><span class="pin-num-badge mono">#${idx + 1}</span> <strong>${p.author}</strong> <span class="climate-sub mono">Lt.${p.floor + 1}</span></div>
              <span class="climate-sub mono">${p.resolved ? "SELESAI" : "TERBUKA"}</span>
            </div>
            <div>${p.text}</div>
            <div class="pin-card-actions mono">
              <button type="button" data-pin-act="focus" data-pin-id="${p.id}">Fokus</button>
              <button type="button" data-pin-act="toggle" data-pin-id="${p.id}">${p.resolved ? "Buka Lagi" : "Tandai Selesai"}</button>
              <button type="button" data-pin-act="del" data-pin-id="${p.id}">Hapus</button>
            </div>
          </div>
        `).join("")}
    `
    const bAdd = document.getElementById("btn-audit-add-pin")
    if (bAdd) bAdd.onclick = () => setReviewPinMode(!reviewPinMode)
    const bSh = document.getElementById("btn-audit-share-pins")
    if (bSh) bSh.onclick = () => $("btn-share-link").click()
    pinsEl.querySelectorAll<HTMLButtonElement>("button[data-pin-act]").forEach(btn => {
      btn.onclick = () => {
        const pid = Number(btn.dataset.pinId)
        const act = btn.dataset.pinAct
        const pin = reviewPins.find(x => x.id === pid)
        if (!pin) return
        if (act === "focus") {
          if (doc.active_floor !== pin.floor && pin.floor < doc.floors.length) {
            runCmd({ SwitchFloor: { floor_index: pin.floor } })
          }
          highlightPoint = pin.pos
          const r = canvas.getBoundingClientRect()
          camX = r.width * 0.5 - pin.pos.x * zoom
          camY = r.height * 0.5 + pin.pos.y * zoom
          renderCanvas()
        } else if (act === "toggle") {
          pin.resolved = !pin.resolved
          saveReviewPinsLocal()
          updatePanels()
          renderCanvas()
        } else if (act === "del") {
          reviewPins = reviewPins.filter(x => x.id !== pid)
          saveReviewPinsLocal()
          updatePanels()
          renderCanvas()
        }
      }
    })
  }

  $<HTMLInputElement>("prop-title").value = doc.title
  $<HTMLInputElement>("prop-client").value = doc.client_name
  $<HTMLInputElement>("prop-arch").value = doc.architect_name
  const sbEl = document.getElementById("prop-studio-badge") as HTMLInputElement | null
  if (sbEl) sbEl.value = doc.studio_badge || ""
  $<HTMLInputElement>("prop-lot-w").value = String(doc.lot_width_mm / 10)
  $<HTMLInputElement>("prop-lot-d").value = String(doc.lot_depth_mm / 10)
  const rsEl = document.getElementById("prop-road-side") as HTMLSelectElement | null
  if (rsEl) rsEl.value = doc.road_side || "front"
  const slEl = document.getElementById("prop-lot-slope") as HTMLInputElement | null
  if (slEl) slEl.value = String(Math.round((doc.slope_front_back_mm || 0) / 10))
  $<HTMLSelectElement>("prop-roof-finish").value = doc.roof_finish || "terracotta"
  const rpInp = document.getElementById("prop-roof-pitch") as HTMLInputElement | null
  if (rpInp) rpInp.value = String(doc.roof_pitch_deg && doc.roof_pitch_deg > 0 ? doc.roof_pitch_deg : (doc.roof_style === "miring" ? 12 : 30))
  const roInp = document.getElementById("prop-roof-overhang") as HTMLInputElement | null
  if (roInp) roInp.value = String(Math.round((doc.roof_overhang_mm && doc.roof_overhang_mm > 0 ? doc.roof_overhang_mm : 850) / 10))
  const rcyCb = document.getElementById("prop-roof-courtyard") as HTMLInputElement | null
  if (rcyCb) rcyCb.checked = Boolean(doc.roof_courtyard_cut)
  const fnSel = document.getElementById("prop-fence-style") as HTMLSelectElement | null
  if (fnSel) fnSel.value = doc.fence_style || "wood_slats"
  const dvSel = document.getElementById("prop-driveway-style") as HTMLSelectElement | null
  if (dvSel) dvSel.value = doc.driveway_style || "stone"
  const stSel = document.getElementById("prop-stair-style") as HTMLSelectElement | null
  if (stSel) stSel.value = doc.stair_style || "concrete"
  const cnSel = document.getElementById("prop-canopy-style") as HTMLSelectElement | null
  if (cnSel) cnSel.value = doc.canopy_style || "hollow_glass"
  renderMillworksList()
  $<HTMLSelectElement>("zone-select").value = doc.zone
  $<HTMLSelectElement>("scale-select").value = String(doc.scale_denom)

  // Sync topbar multi-floor selector
  const flSel = $<HTMLSelectElement>("floor-select")
  const flList = doc.floors && doc.floors.length > 0
    ? doc.floors
    : [{ name: doc.floor_name || "Lantai 1", elevation_mm: doc.floor_elevation_mm || 0 }]
  flSel.innerHTML = flList.map((f, idx) =>
    `<option value="${idx}" ${idx === doc.active_floor ? "selected" : ""}>${f.name} (+${(f.elevation_mm / 1000).toFixed(1)}m)</option>`
  ).join("")
  $("btn-del-floor").classList.toggle("hidden", flList.length <= 1)

  const roomsEl = $("rooms-list")
  roomsEl.innerHTML = snap.rooms.map(r => `
    <button type="button" class="room-row ${r.id === selectedRoomId ? "selected" : ""}" data-room-id="${r.id}">
      <span>${r.name}</span>
      <strong class="mono">${(r.area_mm2 / 1_000_000).toFixed(2)} m2</strong>
    </button>
  `).join("")
  roomsEl.querySelectorAll<HTMLElement>(".room-row").forEach(el => {
    el.onclick = () => selectEntity("room", Number(el.dataset.roomId))
  })
}

function pointInPoly(p: PtMm, poly: PtMm[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y
    const xj = poly[j].x, yj = poly[j].y
    const intersect = (yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function hitTestOpening(worldPt: PtMm): number | null {
  let bestId: number | null = null
  let bestDist = Math.max(260, 16 / zoom)
  for (const op of snap.opening_renders) {
    const mx = (op.p_start.x + op.p_end.x) * 0.5
    const my = (op.p_start.y + op.p_end.y) * 0.5
    const d = Math.hypot(worldPt.x - mx, worldPt.y - my)
    if (d < bestDist) {
      bestDist = d
      bestId = op.opening_id
    }
  }
  return bestId
}

function hitTestFixture(worldPt: PtMm): number | null {
  for (let i = doc.fixtures.length - 1; i >= 0; i--) {
    const f = doc.fixtures[i]
    const rad = (-f.rot_deg * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    const dx = worldPt.x - f.pos.x, dy = worldPt.y - f.pos.y
    const lx = dx * c - dy * s
    const ly = dx * s + dy * c
    if (Math.abs(lx) <= f.width_mm * 0.5 + 80 && Math.abs(ly) <= f.depth_mm * 0.5 + 80) {
      return f.id
    }
  }
  return null
}

function hitTestCustomSolid(worldPt: PtMm): number | null {
  const arr = doc.custom_solids || []
  for (let i = arr.length - 1; i >= 0; i--) {
    const cs = arr[i]
    const rad = (-cs.rot_deg * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    const dx = worldPt.x - cs.pos.x, dy = worldPt.y - cs.pos.y
    const lx = dx * c - dy * s
    const ly = dx * s + dy * c
    if (Math.abs(lx) <= cs.width_mm * 0.5 + 100 && Math.abs(ly) <= cs.depth_mm * 0.5 + 100) {
      return cs.id
    }
  }
  return null
}

function hitTestColumn(worldPt: PtMm): number | null {
  for (let i = doc.columns.length - 1; i >= 0; i--) {
    const c = doc.columns[i]
    if (Math.abs(worldPt.x - c.pos.x) <= c.width_mm * 0.5 + 90 && Math.abs(worldPt.y - c.pos.y) <= c.depth_mm * 0.5 + 90) {
      return c.id
    }
  }
  return null
}

function hitTestNote(worldPt: PtMm): number | null {
  const rad = Math.max(240, 18 / zoom)
  for (let i = doc.notes.length - 1; i >= 0; i--) {
    const n = doc.notes[i]
    if (Math.hypot(worldPt.x - n.pos.x, worldPt.y - n.pos.y) <= rad) return n.id
  }
  return null
}

function hitTestManualDim(worldPt: PtMm): number | null {
  const thresh = Math.max(200, 14 / zoom)
  for (let i = doc.manual_dims.length - 1; i >= 0; i--) {
    const md = doc.manual_dims[i]
    const dx = md.b.x - md.a.x, dy = md.b.y - md.a.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    const ax = md.a.x + nx * md.offset_mm, ay = md.a.y + ny * md.offset_mm
    const bx = md.b.x + nx * md.offset_mm, by = md.b.y + ny * md.offset_mm
    const t = Math.max(0, Math.min(1, ((worldPt.x - ax) * (bx - ax) + (worldPt.y - ay) * (by - ay)) / (len * len)))
    const px = ax + (bx - ax) * t, py = ay + (by - ay) * t
    if (Math.hypot(worldPt.x - px, worldPt.y - py) <= thresh) return md.id
  }
  return null
}

function hitTestMepNode(worldPt: PtMm): number | null {
  const rad = Math.max(220, 16 / zoom)
  for (let i = doc.mep_nodes.length - 1; i >= 0; i--) {
    const m = doc.mep_nodes[i]
    if (Math.hypot(worldPt.x - m.pos.x, worldPt.y - m.pos.y) <= rad) return m.id
  }
  return null
}

function hitTestMepRun(worldPt: PtMm): number | null {
  const thresh = Math.max(160, 12 / zoom)
  for (let i = doc.mep_runs.length - 1; i >= 0; i--) {
    const r = doc.mep_runs[i]
    const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y
    const len2 = dx * dx + dy * dy
    if (len2 < 1) continue
    const t = Math.max(0, Math.min(1, ((worldPt.x - r.a.x) * dx + (worldPt.y - r.a.y) * dy) / len2))
    const px = r.a.x + dx * t, py = r.a.y + dy * t
    if (Math.hypot(worldPt.x - px, worldPt.y - py) <= thresh) return r.id
  }
  return null
}

function hitTestWall(worldPt: PtMm): number | null {
  let bestId: number | null = null
  let bestDist = Math.max(180, 12 / zoom)
  for (const w of doc.walls) {
    const va = doc.vertices.find(v => v.id === w.a)
    const vb = doc.vertices.find(v => v.id === w.b)
    if (!va || !vb) continue
    const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
    const len2 = dx * dx + dy * dy
    if (len2 < 1) continue
    const t = Math.max(0, Math.min(1, ((worldPt.x - va.pos.x) * dx + (worldPt.y - va.pos.y) * dy) / len2))
    const px = va.pos.x + dx * t, py = va.pos.y + dy * t
    const d = Math.hypot(worldPt.x - px, worldPt.y - py)
    if (d < bestDist) {
      bestDist = d
      bestId = w.id
    }
  }
  return bestId
}

function getCanvasPalette() {
  if (blueprintViewMode) {
    return {
      paper: "#0A3678",
      surface: "#0D3D85",
      gridMajor: "rgba(125,211,252,0.22)",
      gridMinor: "rgba(125,211,252,0.09)",
      lotStroke: "rgba(125,211,252,0.58)",
      roomWet: "#0E3F8A",
      roomStd: "#0B3A80",
      roomHaloWet: "rgba(10,54,120,0.92)",
      roomHaloStd: "rgba(10,54,120,0.92)",
      furnStroke: "#7DD3FC",
      wallFillConcrete: "#1D56AC",
      wallFillPart: "#134796",
      wallFillStd: "#11438E",
      wallFillSolid: "#DCEBFF",
      wallStroke: "#F4F8FF",
      hatchStroke: "#9BC3F7",
      colFill: "#DCEBFF",
      dimExt: "rgba(125,211,252,0.45)",
      dimTotal: "#F4F8FF",
      dimSub: "#7DD3FC",
      ink: "#F4F8FF",
      muted: "#9BC3F7",
      accent: "#FCA5A5",
      winBlue: "#7DD3FC",
      isoLotFill: "#0D3D85",
      isoLotStroke: "#7DD3FC",
      isoWallTop: "#DCEBFF",
      isoWallLight: "#164FA3",
      isoWallDark: "#0F3F88",
    }
  }
  if (themeMode === "dark") {
    return {
      paper: "#141517",
      surface: "#1B1D21",
      gridMajor: "rgba(239,239,234,0.09)",
      gridMinor: "rgba(239,239,234,0.035)",
      lotStroke: "rgba(239,239,234,0.34)",
      roomWet: "#1E2A34",
      roomStd: "#1D1F23",
      roomHaloWet: "rgba(30,42,52,0.88)",
      roomHaloStd: "rgba(29,31,35,0.88)",
      furnStroke: "#9D9D95",
      wallFillConcrete: "#0B0C0E",
      wallFillPart: "#343840",
      wallFillStd: "#2A2D33",
      wallFillSolid: "#EFEFEA",
      wallStroke: "#EFEFEA",
      hatchStroke: "#7E838E",
      colFill: "#EFEFEA",
      dimExt: "rgba(239,239,234,0.28)",
      dimTotal: "#EFEFEA",
      dimSub: "#A8A8A0",
      ink: "#EFEFEA",
      muted: "#A4A49C",
      accent: "#F04424",
      winBlue: "#52A8FF",
      isoLotFill: "#1C1E22",
      isoLotStroke: "#3C4048",
      isoWallTop: "#EFEFEA",
      isoWallLight: "#343840",
      isoWallDark: "#24272D",
    }
  }
  return {
    paper: "#F4F4F0",
    surface: "#FFFFFF",
    gridMajor: "rgba(17,17,17,0.085)",
    gridMinor: "rgba(17,17,17,0.035)",
    lotStroke: "rgba(17,17,17,0.32)",
    roomWet: "#E8EEF2",
    roomStd: "#FFFFFF",
    roomHaloWet: "rgba(232,238,242,0.88)",
    roomHaloStd: "rgba(255,255,255,0.88)",
    furnStroke: "#6E6E68",
    wallFillConcrete: "#1C1C1A",
    wallFillPart: "#E4E4DF",
    wallFillStd: "#EFEFEA",
    wallFillSolid: "#141414",
    wallStroke: "#111111",
    hatchStroke: "#3A3A36",
    colFill: "#111111",
    dimExt: "rgba(17,17,17,0.22)",
    dimTotal: "#111111",
    dimSub: "#5C5C57",
    ink: "#111111",
    muted: "#5C5C57",
    accent: "#E63312",
    winBlue: "#0F4C81",
    isoLotFill: "#EAEAE4",
    isoLotStroke: "#BDBDB6",
    isoWallTop: "#181818",
    isoWallLight: "#FFFFFF",
    isoWallDark: "#DFDFDA",
  }
}

function applyTheme(next: "light" | "dark") {
  themeMode = next
  document.documentElement.dataset.theme = next
  try { localStorage.setItem("ortho_theme_v1", next) } catch {}
  const btn = $("btn-theme")
  if (btn) {
    const label = next === "dark" ? "Ganti ke Tema Terang" : "Ganti ke Tema Gelap"
    btn.innerHTML = ico(next === "dark" ? "sun" : "moon", 15)
    btn.title = label
    btn.setAttribute("aria-label", label)
  }
  if (viewer3d) { viewer3d.darkMode = next === "dark"; if (is3DVisible()) viewer3d.render() }
  if (snap) renderCanvas()
}

let inspectorCollapsed = false

function setInspectorCollapsed(collapsed: boolean, persist = true) {
  inspectorCollapsed = collapsed
  document.body.classList.toggle("inspector-collapsed", collapsed)
  if (persist) {
    try { localStorage.setItem("ortho_inspector_collapsed", collapsed ? "1" : "0") } catch {}
  }
  const btn = document.getElementById("btn-toggle-sidebar")
  if (btn) {
    const lbl = collapsed ? "Tampilkan Panel Kanan (Ctrl+B)" : "Sembunyikan Panel Kanan (Ctrl+B)"
    btn.innerHTML = ico(collapsed ? "panelRightOpen" : "panelRight", 15)
    btn.title = lbl
    btn.setAttribute("aria-label", lbl)
    btn.setAttribute("aria-pressed", String(collapsed))
    btn.classList.toggle("active", collapsed)
  }
  requestAnimationFrame(() => {
    if (snap) renderCanvas()
    if (viewer3d && is3DVisible()) viewer3d.render()
  })
}

function renderCanvas() {
  if (viewMode === "3d") {
    ensureViewer3dSynced()
    return
  }
  const pal = getCanvasPalette()
  const dpr = window.devicePixelRatio || 1
  const rect = canvas.getBoundingClientRect()
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = pal.paper
  ctx.fillRect(0, 0, rect.width, rect.height)

  if (viewMode === "iso") {
    renderIsoCanvas(rect.width, rect.height)
    return
  }
  if (viewMode === "elev") {
    renderElevationCanvas(rect.width, rect.height)
    return
  }

  // 1. Drafting Grid
  if (showGrid) {
    const tl = screenToWorld(0, 0)
    const br = screenToWorld(rect.width, rect.height)
    const minorStep = zoom > 0.09 ? 200 : 500
    const startX = Math.floor(tl.x / minorStep) * minorStep
    const endX = Math.ceil(br.x / minorStep) * minorStep
    const startY = Math.floor(br.y / minorStep) * minorStep
    const endY = Math.ceil(tl.y / minorStep) * minorStep

    ctx.lineWidth = 1
    for (let x = startX; x <= endX; x += minorStep) {
      const sx = Math.round(camX + x * zoom) + 0.5
      ctx.strokeStyle = x % 1000 === 0 ? pal.gridMajor : pal.gridMinor
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, rect.height); ctx.stroke()
    }
    for (let y = startY; y <= endY; y += minorStep) {
      const sy = Math.round(camY - y * zoom) + 0.5
      ctx.strokeStyle = y % 1000 === 0 ? pal.gridMajor : pal.gridMinor
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(rect.width, sy); ctx.stroke()
    }
  }

  // 1b. Structural Grid As (A-B-C / 1-2-3)
  if (showStructGrid && snap.foundation) {
    ctx.save()
    for (const ax of snap.foundation.x_axes) {
      const p0 = worldToScreen({ x: ax.coord_mm, y: ax.start_mm })
      const p1 = worldToScreen({ x: ax.coord_mm, y: ax.end_mm })
      ctx.strokeStyle = blueprintViewMode
        ? "rgba(125,211,252,0.42)"
        : themeMode === "dark" ? "rgba(239,239,234,0.22)" : "rgba(17,17,17,0.20)"
      ctx.setLineDash([8, 4, 2, 4])
      ctx.lineWidth = 0.85
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = pal.paper
      ctx.strokeStyle = pal.ink
      ctx.lineWidth = 1.2
      ctx.fillRect(p1.x - 9, p1.y - 20, 18, 18)
      ctx.strokeRect(p1.x - 9, p1.y - 20, 18, 18)
      ctx.fillStyle = pal.ink
      ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText(ax.label, p1.x, p1.y - 7.5)
    }
    for (const ay of snap.foundation.y_axes) {
      const p0 = worldToScreen({ x: ay.start_mm, y: ay.coord_mm })
      const p1 = worldToScreen({ x: ay.end_mm, y: ay.coord_mm })
      ctx.strokeStyle = blueprintViewMode
        ? "rgba(125,211,252,0.42)"
        : themeMode === "dark" ? "rgba(239,239,234,0.22)" : "rgba(17,17,17,0.20)"
      ctx.setLineDash([8, 4, 2, 4])
      ctx.lineWidth = 0.85
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = pal.paper
      ctx.strokeStyle = pal.ink
      ctx.lineWidth = 1.2
      ctx.fillRect(p1.x + 2, p1.y - 9, 18, 18)
      ctx.strokeRect(p1.x + 2, p1.y - 9, 18, 18)
      ctx.fillStyle = pal.ink
      ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText(ay.label, p1.x + 11, p1.y + 3.5)
    }
    ctx.restore()
  }

  // Lot boundary (supports arbitrary freeform polygon when doc.lot_polygon is set!)
  ctx.save()
  ctx.strokeStyle = pal.lotStroke
  ctx.setLineDash([5, 4])
  ctx.lineWidth = 1.2
  if (doc.lot_polygon && doc.lot_polygon.length >= 3) {
    ctx.beginPath()
    doc.lot_polygon.forEach((pt, idx) => {
      const s = worldToScreen(pt)
      if (idx === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    })
    ctx.closePath()
    ctx.stroke()
    // Interactive corner grips (K1..Kn) for live 2D polygon site reshaping (#101)
    if (tool === "select" && !readOnlyShareMode) {
      ctx.setLineDash([])
      doc.lot_polygon.forEach((pt, idx) => {
        const s = worldToScreen(pt)
        ctx.fillStyle = draggingLotVertexIdx === idx ? "#E63312" : "#FFFFFF"
        ctx.strokeStyle = "#E63312"
        ctx.lineWidth = 1.5
        ctx.fillRect(s.x - 4.5, s.y - 4.5, 9, 9)
        ctx.strokeRect(s.x - 4.5, s.y - 4.5, 9, 9)
        ctx.fillStyle = "#E63312"
        ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "left"
        ctx.fillText(`K${idx + 1}`, s.x + 7, s.y - 5)
      })
    }
  } else {
    const l0 = worldToScreen({ x: 0, y: 0 })
    const l1 = worldToScreen({ x: doc.lot_width_mm, y: doc.lot_depth_mm })
    ctx.strokeRect(l0.x, l1.y, l1.x - l0.x, l0.y - l1.y)
  }
  // GSB Front Setback Line (when Audit overlay is active)
  if (showAudit && snap.pbg && snap.pbg.limits) {
    const gsbY = snap.pbg.limits.min_gsb_mm
    const ga = worldToScreen({ x: -300, y: gsbY })
    const gb = worldToScreen({ x: doc.lot_width_mm + 300, y: gsbY })
    ctx.strokeStyle = snap.pbg.gsb_ok ? "rgba(27, 107, 68, 0.55)" : "rgba(230, 51, 18, 0.78)"
    ctx.setLineDash([7, 4])
    ctx.lineWidth = 1.15
    ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = snap.pbg.gsb_ok ? "#1B6B44" : "#E63312"
    ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "left"
    ctx.fillText(`GSB ${(gsbY / 1000).toFixed(1)}m`, gb.x + 4, gb.y + 3)
  }

  // Site Plan Road Access, Hook Side Street, Perimeter Drainage & Contour Slope (#051)
  if (doc.road_side && doc.road_side !== "front") {
    ctx.save()
    ctx.fillStyle = themeMode === "dark" ? "rgba(255,255,255,0.06)" : "rgba(17,17,17,0.05)"
    ctx.strokeStyle = pal.muted
    ctx.setLineDash([8, 6])
    ctx.lineWidth = 1.2
    if (doc.road_side === "hook_right" || doc.road_side === "hook_left") {
      const rx0 = doc.road_side === "hook_right" ? doc.lot_width_mm + 400 : -3400
      const p0 = worldToScreen({ x: rx0, y: doc.lot_depth_mm })
      const p1 = worldToScreen({ x: rx0 + 3000, y: -3200 })
      ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y)
      const midX = (p0.x + p1.x) * 0.5
      ctx.beginPath(); ctx.moveTo(midX, p0.y); ctx.lineTo(midX, p1.y); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = pal.muted
      ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText("JALAN SAMPING (HOOK)", midX, (p0.y + p1.y) * 0.5)
    } else if (doc.road_side === "tusuk_sate") {
      const p0 = worldToScreen({ x: doc.lot_width_mm * 0.25, y: -400 })
      const p1 = worldToScreen({ x: doc.lot_width_mm * 0.75, y: -4200 })
      ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y)
      ctx.setLineDash([])
      ctx.fillStyle = pal.muted
      ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText("JALAN TUSUK SATE", (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5)
    }
    ctx.restore()
  }
  if ((doc.slope_front_back_mm || 0) !== 0) {
    const sl = doc.slope_front_back_mm || 0
    ctx.save()
    ctx.strokeStyle = "#0F5E9C"
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1.2
    const d0 = worldToScreen({ x: 180, y: 180 })
    const d1 = worldToScreen({ x: doc.lot_width_mm - 180, y: doc.lot_depth_mm - 180 })
    ctx.strokeRect(d0.x, d1.y, d1.x - d0.x, d0.y - d1.y)
    ctx.setLineDash([])
    ctx.fillStyle = "#0F5E9C"
    ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "left"
    ctx.fillText(`KONTUR ${sl > 0 ? "+" : ""}${(sl / 1000).toFixed(2)}m (${sl > 0 ? "CUT" : "FILL"}) + DRAINASE`, d0.x + 4, d1.y - 5)
    ctx.restore()
  }

  // Architectural Section Cut Lines (A-A & B-B) when Notes overlay is ON
  if (showNotes && snap.elevation) {
    const cutY = snap.elevation.section_aa?.cut_y_mm
    const cutX = snap.elevation.section_bb?.cut_y_mm
    const b = snap.bounds
    if (typeof cutY === "number") {
      const a0 = worldToScreen({ x: b.min_x - 650, y: cutY })
      const a1 = worldToScreen({ x: b.max_x + 650, y: cutY })
      ctx.strokeStyle = "rgba(230, 51, 18, 0.55)"
      ctx.setLineDash([10, 4, 2, 4])
      ctx.lineWidth = 1.1
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke()
      ctx.setLineDash([])
      for (const endPt of [a0, a1]) {
        ctx.fillStyle = pal.accent
        ctx.fillRect(endPt.x - 8, endPt.y - 8, 16, 16)
        ctx.fillStyle = "#FFFFFF"
        ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        ctx.fillText("A", endPt.x, endPt.y + 3)
      }
    }
    if (typeof cutX === "number") {
      const b0 = worldToScreen({ x: cutX, y: b.min_y - 650 })
      const b1 = worldToScreen({ x: cutX, y: b.max_y + 650 })
      ctx.strokeStyle = "rgba(15, 76, 129, 0.52)"
      ctx.setLineDash([10, 4, 2, 4])
      ctx.lineWidth = 1.1
      ctx.beginPath(); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b1.x, b1.y); ctx.stroke()
      ctx.setLineDash([])
      for (const endPt of [b0, b1]) {
        ctx.fillStyle = pal.winBlue
        ctx.fillRect(endPt.x - 8, endPt.y - 8, 16, 16)
        ctx.fillStyle = "#FFFFFF"
        ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        ctx.fillText("B", endPt.x, endPt.y + 3)
      }
    }
  }
  ctx.restore()

  // 1b. Ghost Underlay from Floor Below (when editing Lantai 2+)
  if (snap.underlay_wall_polys && snap.underlay_wall_polys.length > 0) {
    ctx.save()
    ctx.fillStyle = "rgba(15, 76, 129, 0.06)"
    ctx.strokeStyle = "rgba(15, 76, 129, 0.34)"
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 1
    for (const wp of snap.underlay_wall_polys) {
      if (wp.corners.length < 4 || wp.kind === "SiteBoundary") continue
      ctx.beginPath()
      wp.corners.forEach((pt, idx) => {
        const s = worldToScreen(pt)
        if (idx === 0) ctx.moveTo(s.x, s.y)
        else ctx.lineTo(s.x, s.y)
      })
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    ctx.setLineDash([])
    for (const col of snap.underlay_columns ?? []) {
      const c = worldToScreen(col.pos)
      const cw = Math.max(6, col.width_mm * zoom)
      const ch = Math.max(6, col.depth_mm * zoom)
      ctx.strokeStyle = "rgba(15, 76, 129, 0.48)"
      ctx.strokeRect(c.x - cw * 0.5, c.y - ch * 0.5, cw, ch)
    }
    ctx.restore()
  }

  // 2. Rooms
  for (const r of snap.rooms) {
    if (r.polygon.length < 3) continue
    ctx.beginPath()
    r.polygon.forEach((pt, idx) => {
      const s = worldToScreen(pt)
      if (idx === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    })
    ctx.closePath()
    if (r.id === selectedRoomId) {
      ctx.fillStyle = blueprintViewMode ? "rgba(125, 211, 252, 0.20)" : "rgba(230, 51, 18, 0.14)"
    } else if (blueprintViewMode) {
      ctx.fillStyle = r.floor_sku === "floor_keramik_km_30" ? pal.roomWet : pal.roomStd
    } else if (r.floor_sku === "floor_void") {
      ctx.fillStyle = themeMode === "dark" ? "rgba(20, 22, 26, 0.9)" : "#ECECE7"
    } else if (r.floor_sku === "floor_rumput") {
      ctx.fillStyle = themeMode === "dark" ? "#1E2D22" : "#E4EFE4"
    } else if (r.floor_sku === "floor_teras_batu" || r.floor_sku === "floor_paving") {
      ctx.fillStyle = themeMode === "dark" ? "#262624" : "#EAE8E1"
    } else if (r.floor_sku === "floor_parket_oak" || r.floor_sku === "floor_vinyl_spc") {
      ctx.fillStyle = themeMode === "dark" ? "#2D2721" : "#F6EFE5"
    } else if (r.floor_sku === "floor_terrazzo" || r.floor_sku === "floor_travertine") {
      ctx.fillStyle = themeMode === "dark" ? "#2C2925" : "#F3EDE6"
    } else if (r.floor_sku === "floor_keramik_km_30") {
      ctx.fillStyle = pal.roomWet
    } else {
      ctx.fillStyle = pal.roomStd
    }
    ctx.fill()
    if (r.floor_sku === "floor_void" && r.polygon.length >= 4) {
      // Crisp architectural Void cross-X symbol
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const p of r.polygon) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y
      }
      const a = worldToScreen({ x: x0, y: y0 }), b = worldToScreen({ x: x1, y: y1 })
      const c = worldToScreen({ x: x1, y: y0 }), d = worldToScreen({ x: x0, y: y1 })
      ctx.save()
      ctx.strokeStyle = pal.muted
      ctx.setLineDash([4, 3])
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
      ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y)
      ctx.stroke()
      ctx.restore()
    }
  }

  // 2b. Reference Image Underlay (drawn above room fills, beneath walls/symbols so tracing works inside rooms too!)
  if (traceImg) {
    const imgWmm = traceImg.naturalWidth * traceMmPerPx
    const imgHmm = traceImg.naturalHeight * traceMmPerPx
    const bl = worldToScreen(traceOriginWorld)
    const tr = worldToScreen({ x: traceOriginWorld.x + imgWmm, y: traceOriginWorld.y + imgHmm })
    ctx.save()
    ctx.globalAlpha = traceOpacity
    ctx.drawImage(traceImg, bl.x, tr.y, tr.x - bl.x, bl.y - tr.y)
    ctx.globalAlpha = 1
    if (tool === "trace") {
      ctx.strokeStyle = pal.accent
      ctx.setLineDash([5, 4])
      ctx.lineWidth = 1.2
      ctx.strokeRect(bl.x, tr.y, tr.x - bl.x, bl.y - tr.y)
      if (traceCalibA) {
        const pa = worldToScreen(traceCalibA)
        ctx.fillStyle = pal.accent
        ctx.fillRect(pa.x - 4, pa.y - 4, 8, 8)
        const pb = traceCalibB ? worldToScreen(traceCalibB) : worldToScreen(pointerWorld)
        ctx.setLineDash([])
        ctx.lineWidth = 1.8
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke()
        if (traceCalibB) ctx.fillRect(pb.x - 4, pb.y - 4, 8, 8)
      }
    }
    ctx.restore()
  }

  // 2c. Foundation Overlay (drawn above room fills, beneath walls so Batu Kali & Footplat are razor-sharp everywhere)
  if (showFoundation && snap.foundation) {
    ctx.save()
    for (const st of snap.foundation.strips) {
      const dx = st.b.x - st.a.x, dy = st.b.y - st.a.y
      const len = Math.hypot(dx, dy)
      if (len < 1) continue
      const nx = -dy / len, ny = dx / len
      const hw = st.width_mm * 0.5
      const pts = [
        worldToScreen({ x: st.a.x + nx * hw, y: st.a.y + ny * hw }),
        worldToScreen({ x: st.b.x + nx * hw, y: st.b.y + ny * hw }),
        worldToScreen({ x: st.b.x - nx * hw, y: st.b.y - ny * hw }),
        worldToScreen({ x: st.a.x - nx * hw, y: st.a.y - ny * hw }),
      ]
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      ctx.lineTo(pts[1].x, pts[1].y)
      ctx.lineTo(pts[2].x, pts[2].y)
      ctx.lineTo(pts[3].x, pts[3].y)
      ctx.closePath()
      ctx.fillStyle = themeMode === "dark" ? "rgba(180, 155, 118, 0.22)" : "rgba(138, 112, 74, 0.16)"
      ctx.strokeStyle = themeMode === "dark" ? "rgba(215, 190, 148, 0.72)" : "rgba(110, 88, 56, 0.78)"
      ctx.setLineDash([4, 3])
      ctx.lineWidth = 1.15
      ctx.fill()
      ctx.stroke()
    }
    ctx.setLineDash([])
    for (const fp of snap.foundation.footplats) {
      const c = worldToScreen(fp.pos)
      const fw = fp.width_mm * zoom, fh = fp.depth_mm * zoom
      ctx.fillStyle = "rgba(230, 51, 18, 0.16)"
      ctx.strokeStyle = pal.accent
      ctx.lineWidth = 1.5
      ctx.fillRect(c.x - fw * 0.5, c.y - fh * 0.5, fw, fh)
      ctx.strokeRect(c.x - fw * 0.5, c.y - fh * 0.5, fw, fh)
      ctx.beginPath()
      ctx.moveTo(c.x - fw * 0.5, c.y - fh * 0.5); ctx.lineTo(c.x + fw * 0.5, c.y + fh * 0.5)
      ctx.moveTo(c.x - fw * 0.5, c.y + fh * 0.5); ctx.lineTo(c.x + fw * 0.5, c.y - fh * 0.5)
      ctx.stroke()
      ctx.fillStyle = pal.accent
      ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "left"
      ctx.fillText(fp.label, c.x + fw * 0.5 + 3, c.y - fh * 0.5 + 8)
    }
    ctx.restore()
  }

  // 3. Architectural Furniture Symbols (computed directly in Blood Wasm!)
  // 5b. Custom 3D Architectural Solids 2D Plan Representation (#076)
  const csList = doc.custom_solids || []
  if (csList.length > 0) {
    const matFill: Record<string, string> = {
      concrete: "rgba(125,130,136,0.22)",
      wood: "rgba(140,92,48,0.24)",
      stone: "rgba(76,82,88,0.26)",
      brick: "rgba(165,82,58,0.24)",
      frame: "rgba(32,34,38,0.28)",
      glass: "rgba(38,118,168,0.22)",
      lamp: "rgba(235,180,55,0.30)",
      plaster: "rgba(220,218,212,0.28)",
      cream: "rgba(225,205,175,0.28)",
    }
    for (const cs of csList) {
      const isSel = cs.id === selectedCustomSolidId
      const sc = worldToScreen(cs.pos)
      const sw = Math.max(8, cs.width_mm * zoom)
      const sd = Math.max(8, cs.depth_mm * zoom)
      const csPhase = cs.phase || "New"
      ctx.save()
      ctx.translate(sc.x, sc.y)
      ctx.rotate((-cs.rot_deg * Math.PI) / 180)
      if (csPhase === "Demolish") {
        ctx.fillStyle = "rgba(201, 42, 14, 0.16)"
        ctx.strokeStyle = "#C92A0E"
        ctx.setLineDash([5, 3])
        ctx.lineWidth = isSel ? 2.2 : 1.7
        if ((doc.reno_view || "after") === "after") ctx.globalAlpha = 0.45
      } else if (csPhase === "Existing") {
        ctx.fillStyle = "rgba(130, 134, 140, 0.16)"
        ctx.strokeStyle = isSel ? pal.accent : "#6E706A"
        ctx.lineWidth = isSel ? 2.0 : 1.2
        if (cs.z_mm >= 1800) ctx.setLineDash([5, 3])
      } else {
        ctx.fillStyle = cs.color_rgb > 0 ? `${rgbU32ToHex(cs.color_rgb)}44` : (matFill[cs.material] || matFill.concrete)
        ctx.strokeStyle = isSel ? pal.accent : (cs.kind === "Skylight" ? pal.winBlue : pal.ink)
        ctx.lineWidth = isSel ? 2.0 : 1.3
        if (cs.z_mm >= 1800) ctx.setLineDash([5, 3])
        if (doc.reno_view === "before") ctx.globalAlpha = 0.32
      }
      if (cs.kind === "Cylinder") {
        ctx.beginPath()
        ctx.ellipse(0, 0, sw * 0.5, sd * 0.5, 0, 0, Math.PI * 2)
        ctx.fill(); ctx.stroke()
      } else {
        ctx.fillRect(-sw * 0.5, -sd * 0.5, sw, sd)
        ctx.strokeRect(-sw * 0.5, -sd * 0.5, sw, sd)
        if (cs.kind === "Skylight") {
          ctx.beginPath()
          ctx.moveTo(-sw * 0.5, -sd * 0.5); ctx.lineTo(sw * 0.5, sd * 0.5)
          ctx.moveTo(sw * 0.5, -sd * 0.5); ctx.lineTo(-sw * 0.5, sd * 0.5)
          ctx.stroke()
        } else if (cs.kind === "Slats") {
          const n = Math.max(3, Math.min(12, Math.round(cs.width_mm / 180)))
          for (let i = 1; i < n; i++) {
            const lx = -sw * 0.5 + (sw * i) / n
            ctx.beginPath(); ctx.moveTo(lx, -sd * 0.5); ctx.lineTo(lx, sd * 0.5); ctx.stroke()
          }
        } else if (cs.kind === "Arch") {
          ctx.beginPath()
          ctx.moveTo(-sw * 0.32, -sd * 0.5); ctx.lineTo(-sw * 0.32, sd * 0.5)
          ctx.moveTo(sw * 0.32, -sd * 0.5); ctx.lineTo(sw * 0.32, sd * 0.5)
          ctx.stroke()
        } else if (cs.kind === "WallNiche") {
          ctx.strokeStyle = "#D49B2A"
          ctx.lineWidth = 2.0
          ctx.beginPath(); ctx.moveTo(-sw * 0.4, 0); ctx.lineTo(sw * 0.4, 0); ctx.stroke()
        }
      }
      ctx.restore()
      if (zoom >= 0.032) {
        ctx.fillStyle = isSel ? pal.accent : pal.ink
        ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        const zTag = cs.z_mm !== 0 ? ` +${(cs.z_mm / 1000).toFixed(1)}m` : ""
        ctx.fillText(`${cs.label.slice(0, 16)}${zTag}`, sc.x, sc.y + sd * 0.5 + 10)
      }
    }
  }
  if (placingCustomSolidMode && is2DVisible()) {
    const spec = readCustomSolidForm()
    const sp = worldToScreen(currentSnap.pos)
    const sw = Math.max(10, spec.width_mm * zoom)
    const sd = Math.max(10, spec.depth_mm * zoom)
    ctx.save()
    ctx.translate(sp.x, sp.y)
    ctx.rotate((-spec.rot_deg * Math.PI) / 180)
    ctx.fillStyle = "rgba(201, 42, 14, 0.16)"
    ctx.strokeStyle = "#C92A0E"
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 1.6
    if (spec.kind === "Cylinder") {
      ctx.beginPath(); ctx.ellipse(0, 0, sw * 0.5, sd * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    } else {
      ctx.fillRect(-sw * 0.5, -sd * 0.5, sw, sd); ctx.strokeRect(-sw * 0.5, -sd * 0.5, sw, sd)
    }
    ctx.restore()
    drawTooltip(sp.x, sp.y - sd * 0.5 - 14, `KLIK TARUH: ${spec.label} (Z=${Math.round(spec.z_mm / 10)}cm)`, true)
  }

  if (showFurn && snap.fixture_symbols) {
    for (const fs of snap.fixture_symbols) {
      if (blueprintViewMode) {
        const fDoc = doc.fixtures.find(x => x.id === fs.fixture_id)
        const isStair = fDoc && (fDoc.kind === "StairsStraight" || fDoc.kind === "StairsL" || fDoc.kind === "StairsU")
        if (!isStair) continue
      }
      const isSel = fs.fixture_id === selectedFixtureId || multiFixtures.has(fs.fixture_id)
      ctx.strokeStyle = isSel ? pal.accent : pal.furnStroke
      ctx.lineWidth = isSel ? 1.6 : 1.05
      ctx.beginPath()
      for (const seg of fs.segments) {
        const a = worldToScreen({ x: seg.x0, y: seg.y0 })
        const b = worldToScreen({ x: seg.x1, y: seg.y1 })
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
      }
      ctx.stroke()

      // Numbered architectural stair annotation: diagonal cut-line, NAIK arrow & step counts (#097)
      const fDocSt = doc.fixtures.find(x => x.id === fs.fixture_id)
      if (fDocSt && (fDocSt.kind === "StairsStraight" || fDocSt.kind === "StairsL" || fDocSt.kind === "StairsU")) {
        const rad = (fDocSt.rot_deg * Math.PI) / 180
        const cr = Math.cos(rad), sr = Math.sin(rad)
        const hw = fDocSt.width_mm * 0.5, hd = fDocSt.depth_mm * 0.5
        const toW = (lx: number, ly: number) => worldToScreen({
          x: fDocSt.pos.x + lx * cr - ly * sr,
          y: fDocSt.pos.y + lx * sr + ly * cr,
        })
        const p0 = toW(0, -hd * 0.78)
        const p1 = toW(0, hd * 0.72)
        const h1 = toW(-hw * 0.24, hd * 0.50)
        const h2 = toW(hw * 0.24, hd * 0.50)
        const c0 = toW(-hw * 0.96, -hd * 0.14)
        const c1 = toW(hw * 0.96, hd * 0.18)
        ctx.save()
        ctx.strokeStyle = isSel ? pal.accent : (blueprintViewMode ? pal.winBlue : pal.ink)
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y)
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(h1.x, h1.y)
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(h2.x, h2.y)
        ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y)
        ctx.stroke()
        if (zoom >= 0.032) {
          ctx.fillStyle = isSel ? pal.accent : (blueprintViewMode ? pal.winBlue : pal.ink)
          ctx.font = "700 8.5px IBM Plex Mono, Consolas, monospace"
          ctx.textAlign = "center"
          ctx.textBaseline = "middle"
          const pLbl = toW(0, -hd * 0.48)
          ctx.fillText("NAIK", pLbl.x, pLbl.y)
          ctx.font = "600 8px IBM Plex Mono, Consolas, monospace"
          const n1 = toW(-hw * 0.52, -hd * 0.78)
          const n8 = toW(-hw * 0.52, 0)
          const n15 = toW(-hw * 0.52, hd * 0.74)
          ctx.fillText("1", n1.x, n1.y)
          ctx.fillText("8", n8.x, n8.y)
          ctx.fillText("15", n15.x, n15.y)
        }
        ctx.restore()
      }
    }
  }

  // Parametric Built-In Millwork 2D Architectural Symbols (#107)
  if (showFurn && !blueprintViewMode && snap.millwork_symbols && snap.millwork_symbols.length > 0) {
    for (const ms of snap.millwork_symbols) {
      const mwDoc = (doc.millworks || []).find(x => x.id === ms.millwork_id)
      ctx.save()
      ctx.strokeStyle = pal.winBlue
      ctx.lineWidth = 1.35
      ctx.beginPath()
      for (const seg of ms.segments) {
        const a = worldToScreen({ x: seg.x0, y: seg.y0 })
        const b = worldToScreen({ x: seg.x1, y: seg.y1 })
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
      }
      ctx.stroke()
      if (mwDoc && zoom >= 0.03) {
        const cPt = worldToScreen(mwDoc.pos)
        const tag = mwDoc.kind === "KitchenSet" ? "KS" : mwDoc.kind === "Wardrobe" ? "WR" : "TV"
        ctx.fillStyle = pal.winBlue
        ctx.font = "700 8.5px IBM Plex Mono, Consolas, monospace"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(`${tag} ${(mwDoc.length_mm / 1000).toFixed(1)}m`, cPt.x, cPt.y)
      }
      ctx.restore()
    }
  }

  // Visual Diff 2D Overlay (Revision A vs Current B: Red Dashed = Removed, Green = Added) (#109)
  if (activeDiffSnapshot) {
    const keySeg = (ax: number, ay: number, bx: number, by: number) => {
      const p1 = `${Math.round(ax / 20)},${Math.round(ay / 20)}`
      const p2 = `${Math.round(bx / 20)},${Math.round(by / 20)}`
      return p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`
    }
    const wallSegs = (d: PlanDoc) => {
      const vmap = new Map<number, PtMm>()
      for (const v of d.vertices) vmap.set(v.id, v.pos)
      const list: { key: string; a: PtMm; b: PtMm }[] = []
      for (const w of d.walls) {
        const a = vmap.get(w.a), b = vmap.get(w.b)
        if (a && b) list.push({ key: keySeg(a.x, a.y, b.x, b.y), a, b })
      }
      return list
    }
    const oldSegs = wallSegs(activeDiffSnapshot.doc)
    const curSegs = wallSegs(doc)
    const oldSet = new Set(oldSegs.map(s => s.key))
    const curSet = new Set(curSegs.map(s => s.key))
    ctx.save()
    // Removed walls from Snapshot A -> crisp Red dashed overlay
    ctx.strokeStyle = "#DC2626"
    ctx.lineWidth = 3.2
    ctx.setLineDash([7, 4])
    ctx.beginPath()
    for (const s of oldSegs) {
      if (curSet.has(s.key)) continue
      const pa = worldToScreen(s.a), pb = worldToScreen(s.b)
      ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y)
    }
    ctx.stroke()
    // Newly added walls in Current B -> crisp Emerald green highlight
    ctx.strokeStyle = "#16A34A"
    ctx.lineWidth = 3.4
    ctx.setLineDash([])
    ctx.beginPath()
    for (const s of curSegs) {
      if (oldSet.has(s.key)) continue
      const pa = worldToScreen(s.a), pb = worldToScreen(s.b)
      ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y)
    }
    ctx.stroke()
    ctx.restore()
  }

  // 4. Walls + 45-degree Architectural Cut-Wall Hatching
  for (const wp of snap.wall_polys) {
    if (wp.corners.length < 4) continue
    const isSel = wp.wall_id === selectedWallId || wp.wall_id === offsetSourceWallId || wp.wall_id === filletFirstWallId || multiWalls.has(wp.wall_id)
    ctx.beginPath()
    wp.corners.forEach((pt, idx) => {
      const s = worldToScreen(pt)
      if (idx === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    })
    ctx.closePath()
    if (wp.kind === "SiteBoundary") {
      ctx.strokeStyle = isSel ? pal.accent : pal.lotStroke
      ctx.lineWidth = isSel ? 1.8 : 1
      ctx.stroke()
    } else {
      const wDoc = doc.walls.find(x => x.id === wp.wall_id)
      const wPhase = wDoc?.phase || "New"
      const rMode = doc.reno_view || "after"
      const finTint: Record<string, string> = {
        TerracottaBrick: "#D69481",
        WoodSlats: "#C99F78",
        FlutedPanel: "#B58246",
        AndesiteStone: "#8D9299",
        ExposedConcrete: "#B8BCC2",
        WarmCream: "#EFE8DC",
      }
      ctx.save()
      if (wPhase === "Demolish") {
        if (rMode === "after") ctx.globalAlpha = 0.48
        ctx.fillStyle = blueprintViewMode
          ? "rgba(252, 165, 165, 0.18)"
          : isSel ? "rgba(230, 51, 18, 0.30)" : "rgba(201, 42, 14, 0.14)"
        ctx.fill()
        ctx.setLineDash([6, 4])
        ctx.strokeStyle = blueprintViewMode ? "#FCA5A5" : "#C92A0E"
        ctx.lineWidth = isSel ? 2.4 : 1.9
        ctx.stroke()
      } else if (wPhase === "Existing") {
        ctx.fillStyle = blueprintViewMode
          ? "#0E3D82"
          : isSel
          ? "rgba(230, 51, 18, 0.24)"
          : darkTheme ? "#3A3D44" : "#DCDCD6"
        ctx.fill()
        ctx.strokeStyle = isSel ? pal.accent : (blueprintViewMode ? "#9BC3F7" : darkTheme ? "#8B909A" : "#686862")
        ctx.lineWidth = isSel ? 2.2 : 1.35
        ctx.stroke()
      } else {
        if (rMode === "before") {
          ctx.globalAlpha = 0.34
          ctx.setLineDash([5, 3])
        }
        ctx.fillStyle = isSel
          ? (blueprintViewMode ? "rgba(125, 211, 252, 0.28)" : "rgba(230, 51, 18, 0.24)")
          : blueprintViewMode
          ? (wp.kind === "Concrete200" ? pal.wallFillConcrete : wp.kind === "Partition90" ? pal.wallFillPart : pal.wallFillStd)
          : wDoc?.paint_rgb && wDoc.paint_rgb > 0
          ? rgbU32ToHex(wDoc.paint_rgb)
          : wDoc?.finish && finTint[wDoc.finish]
          ? finTint[wDoc.finish]
          : showHatch
          ? wp.kind === "Concrete200"
            ? pal.wallFillConcrete
            : wp.kind === "Partition90"
            ? pal.wallFillPart
            : pal.wallFillStd
          : wp.kind === "Partition90"
          ? pal.wallFillPart
          : pal.wallFillSolid
        ctx.fill()
        ctx.strokeStyle = isSel ? pal.accent : pal.wallStroke
        ctx.lineWidth = isSel ? 2.2 : 1.5
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  if (showHatch && snap.wall_hatches) {
    ctx.strokeStyle = pal.hatchStroke
    ctx.lineWidth = 0.85
    ctx.beginPath()
    for (const h of snap.wall_hatches) {
      const a = worldToScreen({ x: h.x0, y: h.y0 })
      const b = worldToScreen({ x: h.x1, y: h.y1 })
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
    }
    ctx.stroke()
  }

  // 4b. Structural & Practical Concrete Columns
  if (showCols && doc.columns.length > 0) {
    for (const col of doc.columns) {
      const isSel = col.id === selectedColumnId || multiColumns.has(col.id)
      const c = worldToScreen(col.pos)
      const cw = Math.max(6, col.width_mm * zoom)
      const ch = Math.max(6, col.depth_mm * zoom)
      ctx.fillStyle = isSel ? pal.accent : pal.colFill
      ctx.fillRect(c.x - cw * 0.5, c.y - ch * 0.5, cw, ch)
      if (isSel) {
        ctx.strokeStyle = pal.ink
        ctx.lineWidth = 1.5
        ctx.strokeRect(c.x - cw * 0.5 - 2, c.y - ch * 0.5 - 2, cw + 4, ch + 4)
      }
    }
  }

  // 5. Openings (Doors with swing arcs, Windows, Vents)
  for (const op of snap.opening_renders) {
    const isSel = op.opening_id === selectedOpeningId
    const s0 = worldToScreen(op.p_start)
    const s1 = worldToScreen(op.p_end)
    const isDoor = op.kind && (op.kind.DoorSingle !== undefined || op.kind.DoorDouble !== undefined || op.kind.DoorPivot !== undefined)
    const isBifold = op.kind === "DoorBifold"
    const isLouver = op.kind && op.kind.LouverVent !== undefined
    const isWin = op.kind && (op.kind.Window !== undefined || op.kind.WindowCorner !== undefined || op.kind.Vent !== undefined)
    if (isBifold) {
      // Crisp 4-panel accordion bi-fold door symbol across s0..s1 (#093)
      const dx = s1.x - s0.x, dy = s1.y - s0.y
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len, ny = dx / len
      const fold = Math.min(10, len * 0.12)
      ctx.strokeStyle = isSel ? pal.ink : pal.accent
      ctx.lineWidth = isSel ? 2.4 : 1.7
      ctx.beginPath()
      ctx.moveTo(s0.x, s0.y)
      for (let bi = 1; bi <= 4; bi++) {
        const t = bi / 4
        const off = bi % 2 === 1 ? fold : 0
        ctx.lineTo(s0.x + dx * t + nx * off, s0.y + dy * t + ny * off)
      }
      ctx.stroke()
    } else if (isLouver) {
      // Tropical louver / jalusi parallel slatted symbol (#093)
      const dx = s1.x - s0.x, dy = s1.y - s0.y
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len, ny = dx / len
      ctx.strokeStyle = isSel ? pal.accent : pal.winBlue
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(s0.x + nx * 3, s0.y + ny * 3); ctx.lineTo(s1.x + nx * 3, s1.y + ny * 3)
      ctx.moveTo(s0.x - nx * 3, s0.y - ny * 3); ctx.lineTo(s1.x - nx * 3, s1.y - ny * 3)
      const steps = Math.max(4, Math.floor(len / 8))
      for (let si = 1; si < steps; si++) {
        const t = si / steps
        const bx = s0.x + dx * t, by = s0.y + dy * t
        ctx.moveTo(bx - nx * 3, by - ny * 3); ctx.lineTo(bx + nx * 3 + (dx / len) * 2.5, by + ny * 3 + (dy / len) * 2.5)
      }
      ctx.stroke()
    } else if (isDoor) {
      const h = worldToScreen(op.hinge)
      const tip = worldToScreen(op.leaf_tip)
      ctx.strokeStyle = isSel ? "#111111" : "#E63312"
      ctx.lineWidth = isSel ? 3 : 2
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(tip.x, tip.y); ctx.stroke()

      const a0 = (op.arc_start_deg * Math.PI) / 180
      const a1 = (op.arc_end_deg * Math.PI) / 180
      let diff = a1 - a0
      if (diff > Math.PI) diff -= Math.PI * 2
      if (diff < -Math.PI) diff += Math.PI * 2
      ctx.save()
      ctx.strokeStyle = isSel ? "#111111" : "rgba(230, 51, 18, 0.62)"
      ctx.setLineDash([3, 3])
      ctx.lineWidth = isSel ? 1.6 : 1.1
      ctx.beginPath()
      for (let i = 0; i <= 18; i++) {
        const ang = a0 + (diff * i) / 18
        const pt = worldToScreen({
          x: op.hinge.x + op.swing_radius_mm * Math.cos(ang),
          y: op.hinge.y + op.swing_radius_mm * Math.sin(ang),
        })
        if (i === 0) ctx.moveTo(pt.x, pt.y)
        else ctx.lineTo(pt.x, pt.y)
      }
      ctx.stroke()
      ctx.restore()
    } else if (isWin) {
      ctx.strokeStyle = isSel ? "#E63312" : "#0F4C81"
      ctx.lineWidth = isSel ? 4.5 : 3.5
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.strokeStyle = "#FFFFFF"
      ctx.lineWidth = 1.1
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
    } else {
      ctx.save()
      ctx.strokeStyle = isSel ? "#E63312" : "#5C5C57"
      ctx.setLineDash([4, 3])
      ctx.lineWidth = isSel ? 2.2 : 1.2
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.restore()
    }
    const rawOp = doc.openings.find(x => x.id === op.opening_id)
    const opPhase = rawOp?.phase || "New"
    ctx.fillStyle = isSel
      ? "#111111"
      : opPhase === "Demolish"
      ? "#C92A0E"
      : opPhase === "Existing"
      ? "#666660"
      : isDoor ? "#E63312" : "#0F4C81"
    ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "center"
    const archTag = rawOp?.arch_top ? " [ARCH]" : ""
    const phTag = opPhase === "Demolish" ? " [BONGKAR]" : opPhase === "Existing" ? " [EKS]" : ""
    const opLbl = `${op.code}${archTag}${phTag}`
    ctx.fillText(opLbl, (s0.x + s1.x) * 0.5, (s0.y + s1.y) * 0.5 - 6)
  }

  // 6. Auto-Dimensions (+ Click-to-Edit Wall Dimensions #068)
  clickableDimHits = []
  if (showDims) {
    for (const dm of snap.auto_dims) {
      const a = worldToScreen(dm.a), b = worldToScreen(dm.b)
      const ea = worldToScreen(dm.ext_a), eb = worldToScreen(dm.ext_b)
      ctx.strokeStyle = pal.dimExt
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(ea.x, ea.y); ctx.lineTo(a.x, a.y)
      ctx.moveTo(eb.x, eb.y); ctx.lineTo(b.x, b.y)
      ctx.stroke()

      ctx.strokeStyle = dm.is_total ? pal.dimTotal : pal.dimSub
      ctx.lineWidth = dm.is_total ? 1.2 : 0.9
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      for (const t of [a, b]) {
        ctx.beginPath(); ctx.moveTo(t.x - 4, t.y + 4); ctx.lineTo(t.x + 4, t.y - 4); ctx.stroke()
      }
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5
      const tx = dm.is_horizontal ? mx : mx - 22
      const ty = dm.is_horizontal ? my - 7 : my + 4
      const matched = !dm.is_total ? findWallMatchingAutoDim(dm) : null
      if (matched) {
        clickableDimHits.push({
          wallId: matched.wallId,
          cx: tx,
          cy: ty - 3,
          hw: 20,
          hh: 8,
          lenMm: matched.lenMm,
          label: dm.label,
        })
      }
      const isHov = matched != null && hoveredDimWallId === matched.wallId
      ctx.fillStyle = isHov ? "#FDF0ED" : pal.paper
      ctx.fillRect(tx - 18, ty - 10, 36, 13)
      if (isHov) {
        ctx.strokeStyle = "#C92A0E"
        ctx.lineWidth = 1.2
        ctx.strokeRect(tx - 18, ty - 10, 36, 13)
      }
      ctx.fillStyle = isHov ? "#A8210A" : dm.is_total ? pal.dimTotal : pal.dimSub
      ctx.font = `${dm.is_total || isHov ? "700" : "500"} 10.5px "IBM Plex Mono", Consolas, monospace`
      ctx.textAlign = "center"
      ctx.fillText(dm.label, tx, ty)
    }

    // Selected Wall Clickable Inline Length Badge (#068)
    if (selectedWallId != null) {
      const sw = doc.walls.find(x => x.id === selectedWallId && x.kind !== "SiteBoundary")
      if (sw) {
        const va = doc.vertices.find(v => v.id === sw.a)
        const vb = doc.vertices.find(v => v.id === sw.b)
        if (va && vb) {
          const wLen = Math.hypot(vb.pos.x - va.pos.x, vb.pos.y - va.pos.y)
          if (wLen >= 300) {
            const sa = worldToScreen(va.pos), sb = worldToScreen(vb.pos)
            const sdx = sb.x - sa.x, sdy = sb.y - sa.y
            const slen = Math.hypot(sdx, sdy) || 1
            const nx = -sdy / slen, ny = sdx / slen
            const cx = (sa.x + sb.x) * 0.5 + nx * 20
            const cy = (sa.y + sb.y) * 0.5 + ny * 20
            const txt = `${(wLen / 1000).toFixed(2)} m`
            const hw = 28, hh = 9
            clickableDimHits.unshift({ wallId: sw.id, cx, cy, hw, hh, lenMm: wLen, label: txt })
            ctx.fillStyle = hoveredDimWallId === sw.id ? "#C92A0E" : "#FFFFFF"
            ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2)
            ctx.strokeStyle = "#C92A0E"
            ctx.lineWidth = 1.4
            ctx.strokeRect(cx - hw, cy - hh, hw * 2, hh * 2)
            ctx.fillStyle = hoveredDimWallId === sw.id ? "#FFFFFF" : "#A8210A"
            ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
            ctx.textAlign = "center"
            ctx.fillText(txt, cx, cy + 3.5)
          }
        }
      }
    }

    // User Manual Dimensions
    for (const md of doc.manual_dims) {
      const dx = md.b.x - md.a.x, dy = md.b.y - md.a.y
      const len = Math.hypot(dx, dy)
      if (len < 1) continue
      const nx = -dy / len, ny = dx / len
      const pa: PtMm = { x: md.a.x + nx * md.offset_mm, y: md.a.y + ny * md.offset_mm }
      const pb: PtMm = { x: md.b.x + nx * md.offset_mm, y: md.b.y + ny * md.offset_mm }
      const a = worldToScreen(pa), b = worldToScreen(pb)
      const ea = worldToScreen(md.a), eb = worldToScreen(md.b)
      const isSel = md.id === selectedManualDimId
      ctx.strokeStyle = "rgba(17,17,17,0.28)"
      ctx.lineWidth = 0.75
      ctx.beginPath()
      ctx.moveTo(ea.x, ea.y); ctx.lineTo(a.x, a.y)
      ctx.moveTo(eb.x, eb.y); ctx.lineTo(b.x, b.y)
      ctx.stroke()
      ctx.strokeStyle = isSel ? "#111111" : "#E63312"
      ctx.lineWidth = isSel ? 1.8 : 1.1
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      for (const t of [a, b]) {
        ctx.beginPath(); ctx.moveTo(t.x - 3.5, t.y + 3.5); ctx.lineTo(t.x + 3.5, t.y - 3.5); ctx.stroke()
      }
      const lbl = md.label_override || `${(len / 1000).toFixed(2)}`
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5 - 7
      ctx.fillStyle = "#F4F4F0"
      ctx.fillRect(mx - 16, my - 9, 32, 12)
      ctx.fillStyle = isSel ? "#111111" : "#E63312"
      ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText(lbl, mx, my)
    }
  }

  // 6b. Notes & Floor Elevation Targets
  if (showNotes && doc.notes.length > 0) {
    for (const n of doc.notes) {
      const s = worldToScreen(n.pos)
      const isSel = n.id === selectedNoteId
      if (n.kind === "Elevation") {
        ctx.save()
        ctx.strokeStyle = isSel ? "#E63312" : "#111111"
        ctx.fillStyle = "#FFFFFF"
        ctx.lineWidth = 1.2
        ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(s.x - 8, s.y); ctx.lineTo(s.x + 8, s.y)
        ctx.moveTo(s.x, s.y - 8); ctx.lineTo(s.x, s.y + 8)
        ctx.stroke()
        ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
        const tw = ctx.measureText(n.text).width + 6
        ctx.fillStyle = "rgba(255,255,255,0.9)"
        ctx.fillRect(s.x + 8, s.y - 7, tw, 14)
        ctx.fillStyle = isSel ? "#E63312" : "#111111"
        ctx.textAlign = "left"
        ctx.fillText(n.text, s.x + 11, s.y + 3.5)
        ctx.restore()
      } else {
        ctx.save()
        ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
        const tw = ctx.measureText(n.text).width + 10
        ctx.fillStyle = isSel ? "#E63312" : "#FFFFFF"
        ctx.strokeStyle = isSel ? "#E63312" : "#111111"
        ctx.lineWidth = 1
        ctx.fillRect(s.x, s.y - 10, tw, 16)
        ctx.strokeRect(s.x, s.y - 10, tw, 16)
        ctx.fillStyle = isSel ? "#FFFFFF" : "#111111"
        ctx.textAlign = "left"
        ctx.fillText(n.text, s.x + 5, s.y + 1.5)
        ctx.restore()
      }
    }
  }

  // 6c. MEP Electrical & Plumbing Layer (Runs + Nodes)
  if (showMep && (doc.mep_runs.length > 0 || doc.mep_nodes.length > 0)) {
    for (const mr of doc.mep_runs) {
      const a = worldToScreen(mr.a), b = worldToScreen(mr.b)
      const isSel = mr.id === selectedMepRunId
      ctx.save()
      if (mr.kind === "Wire") {
        ctx.strokeStyle = isSel ? "#111111" : "rgba(217, 95, 2, 0.78)"
        ctx.setLineDash([5, 4])
        ctx.lineWidth = isSel ? 2.4 : 1.3
      } else if (mr.kind === "CleanWater") {
        ctx.strokeStyle = isSel ? "#111111" : "rgba(14, 116, 196, 0.85)"
        ctx.lineWidth = isSel ? 2.6 : 1.6
      } else {
        ctx.strokeStyle = isSel ? "#111111" : "rgba(122, 74, 38, 0.85)"
        ctx.setLineDash([6, 3])
        ctx.lineWidth = isSel ? 2.6 : 1.6
      }
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      ctx.restore()
    }

    const MEP_CODE: Record<string, string> = {
      LightPoint: "LP", SwitchSingle: "S1", SwitchDouble: "S2", Outlet: "SK",
      McbPanel: "MCB", WaterTap: "KR", FloorDrain: "FD", SepticTank: "ST",
    }
    for (const mn of doc.mep_nodes) {
      const s = worldToScreen(mn.pos)
      const isSel = mn.id === selectedMepNodeId
      const isElec = mn.kind === "LightPoint" || mn.kind === "SwitchSingle" || mn.kind === "SwitchDouble" || mn.kind === "Outlet" || mn.kind === "McbPanel"
      ctx.save()
      if (mn.kind === "LightPoint") {
        ctx.fillStyle = "#FFF7E6"
        ctx.strokeStyle = isSel ? "#111111" : "#D95F02"
        ctx.lineWidth = isSel ? 2 : 1.4
        ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(s.x - 4.2, s.y - 4.2); ctx.lineTo(s.x + 4.2, s.y + 4.2)
        ctx.moveTo(s.x + 4.2, s.y - 4.2); ctx.lineTo(s.x - 4.2, s.y + 4.2)
        ctx.stroke()
      } else if (mn.kind === "SwitchSingle" || mn.kind === "SwitchDouble") {
        ctx.fillStyle = "#FFFFFF"
        ctx.strokeStyle = isSel ? "#111111" : "#D95F02"
        ctx.lineWidth = 1.4
        ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(s.x + 2.5, s.y - 2.5); ctx.lineTo(s.x + 8, s.y - 8); ctx.stroke()
        if (mn.kind === "SwitchDouble") {
          ctx.beginPath(); ctx.moveTo(s.x + 5, s.y - 8); ctx.lineTo(s.x + 10, s.y - 5); ctx.stroke()
        }
      } else if (mn.kind === "Outlet") {
        ctx.fillStyle = "#FFFFFF"
        ctx.strokeStyle = isSel ? "#111111" : "#C82A0D"
        ctx.lineWidth = 1.4
        ctx.fillRect(s.x - 4.5, s.y - 4.5, 9, 9)
        ctx.strokeRect(s.x - 4.5, s.y - 4.5, 9, 9)
        ctx.beginPath()
        ctx.moveTo(s.x - 1.5, s.y - 2); ctx.lineTo(s.x - 1.5, s.y + 2)
        ctx.moveTo(s.x + 1.5, s.y - 2); ctx.lineTo(s.x + 1.5, s.y + 2)
        ctx.stroke()
      } else if (mn.kind === "McbPanel") {
        ctx.fillStyle = "#111111"
        ctx.strokeStyle = "#E63312"
        ctx.lineWidth = 1.5
        ctx.fillRect(s.x - 8, s.y - 5, 16, 10)
        ctx.strokeRect(s.x - 8, s.y - 5, 16, 10)
      } else if (mn.kind === "WaterTap") {
        ctx.fillStyle = "#0E74C4"
        ctx.strokeStyle = isSel ? "#111111" : "#FFFFFF"
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(s.x, s.y - 5.5); ctx.lineTo(s.x + 5.5, s.y); ctx.lineTo(s.x, s.y + 5.5); ctx.lineTo(s.x - 5.5, s.y)
        ctx.closePath(); ctx.fill(); ctx.stroke()
      } else if (mn.kind === "FloorDrain") {
        ctx.fillStyle = "#FFFFFF"
        ctx.strokeStyle = isSel ? "#111111" : "#7A4A26"
        ctx.lineWidth = 1.4
        ctx.fillRect(s.x - 5, s.y - 5, 10, 10)
        ctx.strokeRect(s.x - 5, s.y - 5, 10, 10)
        ctx.beginPath()
        ctx.moveTo(s.x - 5, s.y); ctx.lineTo(s.x + 5, s.y)
        ctx.moveTo(s.x, s.y - 5); ctx.lineTo(s.x, s.y + 5)
        ctx.stroke()
      } else if (mn.kind === "SepticTank") {
        ctx.fillStyle = "rgba(122, 74, 38, 0.14)"
        ctx.strokeStyle = isSel ? "#111111" : "#7A4A26"
        ctx.setLineDash([3, 2])
        ctx.lineWidth = 1.4
        ctx.fillRect(s.x - 16, s.y - 11, 32, 22)
        ctx.strokeRect(s.x - 16, s.y - 11, 32, 22)
      }
      ctx.fillStyle = isSel ? "#111111" : isElec ? "#C2410C" : "#0E74C4"
      ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "left"
      ctx.fillText(MEP_CODE[mn.kind] ?? "MEP", s.x + 8, s.y + 3)
      ctx.restore()
    }
  }

  // 7. Room Labels (zoom-adaptive typography hierarchy with clean paper halo)
  const roomFontSz = zoom < 0.032 ? 8.5 : zoom > 0.085 ? 11.5 : 10.2
  for (const r of snap.rooms) {
    const c = worldToScreen(r.centroid)
    const nameUp = r.name.toUpperCase()
    const elevMm = r.elevation_mm || 0
    const elevStr = elevMm !== 0 ? ` · ${elevMm > 0 ? "+" : ""}${(elevMm / 1000).toFixed(2)}m` : ""
    const areaTxt = `${(r.area_mm2 / 1_000_000).toFixed(2)} m2${elevStr}`
    ctx.font = `700 ${roomFontSz}px "Helvetica Neue", Arial, sans-serif`
    const bpElevMm = (doc.floor_elevation_mm || 0) + (r.elevation_mm || (r.floor_sku === "floor_keramik_km_30" ? -50 : 0))
    const elevTxt = bpElevMm === 0 ? "±0.00" : `${bpElevMm > 0 ? "+" : ""}${(bpElevMm / 1000).toFixed(2)}`
    const subTxt = blueprintViewMode ? `${(r.area_mm2 / 1_000_000).toFixed(2)} m2 · EL.${elevTxt}` : areaTxt
    const tw = Math.max(ctx.measureText(nameUp).width, ctx.measureText(subTxt).width, 54) + 14
    ctx.fillStyle = r.floor_sku === "floor_keramik_km_30" ? pal.roomHaloWet : pal.roomHaloStd
    ctx.fillRect(c.x - tw * 0.5, c.y - 14, tw, 28)
    if (blueprintViewMode) {
      ctx.strokeStyle = "rgba(125,211,252,0.45)"
      ctx.lineWidth = 0.8
      ctx.strokeRect(c.x - tw * 0.5, c.y - 14, tw, 28)
    }
    ctx.fillStyle = pal.ink
    ctx.textAlign = "center"
    ctx.fillText(nameUp, c.x, c.y - 2)
    ctx.fillStyle = blueprintViewMode ? pal.winBlue : pal.muted
    ctx.font = `600 ${Math.max(8, roomFontSz - 0.6)}px "IBM Plex Mono", Consolas, monospace`
    ctx.fillText(subTxt, c.x, c.y + 11)
  }

  // 8. Wall Vertex Grips & Selected Opening Slide/Resize Grips (Select mode)
  if (tool === "select") {
    for (const v of doc.vertices) {
      const s = worldToScreen(v.pos)
      ctx.fillStyle = v.id === draggingVertexId ? "#E63312" : "#FFFFFF"
      ctx.strokeStyle = "#111111"
      ctx.lineWidth = 1.2
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6)
      ctx.strokeRect(s.x - 3, s.y - 3, 6, 6)
    }
    if (selectedOpeningId != null) {
      const op = snap.opening_renders.find(x => x.opening_id === selectedOpeningId)
      if (op) {
        const p0 = worldToScreen(op.p_start)
        const p1 = worldToScreen(op.p_end)
        const pm = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 }
        for (const [gp, isMid] of [[p0, false], [p1, false], [pm, true]] as const) {
          ctx.fillStyle = isMid ? "#E63312" : "#FFFFFF"
          ctx.strokeStyle = "#E63312"
          ctx.lineWidth = 1.6
          const r = isMid ? 5 : 4
          ctx.fillRect(gp.x - r, gp.y - r, r * 2, r * 2)
          ctx.strokeRect(gp.x - r, gp.y - r, r * 2, r * 2)
        }
      }
    }
    // Marquee Box Selection overlay (L->R blue Window, R->L vermilion Crossing)
    if (marqueeStartScreen && marqueeCurScreen) {
      const x = Math.min(marqueeStartScreen.x, marqueeCurScreen.x)
      const y = Math.min(marqueeStartScreen.y, marqueeCurScreen.y)
      const w = Math.abs(marqueeCurScreen.x - marqueeStartScreen.x)
      const h = Math.abs(marqueeCurScreen.y - marqueeStartScreen.y)
      const isCrossing = marqueeCurScreen.x < marqueeStartScreen.x
      ctx.save()
      ctx.fillStyle = isCrossing ? "rgba(230, 51, 18, 0.10)" : "rgba(15, 76, 129, 0.10)"
      ctx.strokeStyle = isCrossing ? "#E63312" : "#0F4C81"
      ctx.lineWidth = 1.2
      if (isCrossing) ctx.setLineDash([5, 3])
      ctx.fillRect(x, y, w, h)
      ctx.strokeRect(x, y, w, h)
      ctx.restore()
    }
  }

  // 9. Linter Badges
  if (showRoofPlan && snap.roof_plan) {
    const rp = snap.roof_plan
    ctx.save()
    for (const rl of rp.lines) {
      const a = worldToScreen(rl.a), b = worldToScreen(rl.b)
      if (rl.kind === "eave") {
        ctx.strokeStyle = blueprintViewMode ? "#7DD3FC" : pal.accent
        ctx.setLineDash([7, 4])
        ctx.lineWidth = blueprintViewMode ? 1.2 : 1.6
      } else if (rl.kind === "ridge" || rl.kind === "hip") {
        ctx.strokeStyle = blueprintViewMode ? "#DCEBFF" : pal.accent
        ctx.setLineDash(blueprintViewMode ? [10, 4, 2, 4] : [])
        ctx.lineWidth = blueprintViewMode ? 1.4 : 2.1
      } else if (rl.kind === "truss") {
        ctx.strokeStyle = blueprintViewMode ? "rgba(125,211,252,0.34)" : themeMode === "dark" ? "rgba(240,68,36,0.38)" : "rgba(230,51,18,0.34)"
        ctx.setLineDash([2, 3])
        ctx.lineWidth = 0.9
      } else {
        ctx.strokeStyle = pal.winBlue
        ctx.setLineDash([])
        ctx.lineWidth = 1.3
      }
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    }
    const badgePt = worldToScreen({ x: rp.eave_min_x, y: rp.eave_max_y })
    const bTxt = rp.roof_style === "datar"
      ? `ATAP DATAR · ${(rp.roof_area_m2_x100 / 100).toFixed(1)} m2 · Listplank ${(rp.listplank_m_x100 / 100).toFixed(1)} m'`
      : `ATAP ${rp.roof_style.toUpperCase()} ${rp.pitch_deg}° · ${(rp.roof_area_m2_x100 / 100).toFixed(1)} m2 · ${rp.c75_bars} btg C75 · ${rp.reng_bars} btg Reng`
    ctx.setLineDash([])
    ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
    const bw = ctx.measureText(bTxt).width + 12
    ctx.fillStyle = pal.accent
    ctx.fillRect(badgePt.x, badgePt.y - 22, bw, 17)
    ctx.fillStyle = "#FFFFFF"
    ctx.textAlign = "left"
    ctx.fillText(bTxt, badgePt.x + 6, badgePt.y - 10)
    ctx.restore()
  }

  // 9b. Reflected Ceiling Plan (RCP): Recessed Drop Ceiling Soffits, 3000K LED Cove & Downlight Alignment (#061)
  if (showRcp) {
    ctx.save()
    const ceilH = ((doc.wall_height_mm || 3200) - 155) / 1000
    const dropH = ceilH - 0.135
    for (const r of snap.rooms) {
      if (r.is_exterior || r.floor_sku === "floor_void" || r.floor_sku === "floor_paving" || r.floor_sku === "floor_rumput") continue
      if (r.polygon.length < 3 || r.area_mm2 < 2_500_000) continue
      let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity
      for (const pt of r.polygon) {
        if (pt.x < rx0) rx0 = pt.x; if (pt.x > rx1) rx1 = pt.x
        if (pt.y < ry0) ry0 = pt.y; if (pt.y > ry1) ry1 = pt.y
      }
      const rw = rx1 - rx0, rd = ry1 - ry0
      const hasDrop = r.area_mm2 >= 6_000_000 && rw >= 2200 && rd >= 2200 && r.area_mm2 >= rw * rd * 0.78

      // Subtle architectural RCP diagonal hatch tint inside room
      ctx.beginPath()
      r.polygon.forEach((pt, idx) => {
        const s = worldToScreen(pt)
        if (idx === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y)
      })
      ctx.closePath()
      ctx.fillStyle = themeMode === "dark" ? "rgba(245, 158, 11, 0.06)" : "rgba(180, 83, 9, 0.05)"
      ctx.fill()

      if (hasDrop) {
        const inset = 465 // 85mm wall half + 380mm gypsum drop soffit width
        const p0 = worldToScreen({ x: rx0 + inset, y: ry1 - inset })
        const p1 = worldToScreen({ x: rx1 - inset, y: ry0 + inset })
        const boxW = p1.x - p0.x, boxH = p1.y - p0.y
        if (boxW > 14 && boxH > 14) {
          // Recessed gypsum drop-ceiling inner tray line
          ctx.strokeStyle = themeMode === "dark" ? "#E2E8F0" : "#1F2937"
          ctx.lineWidth = 1.3
          ctx.setLineDash([6, 3])
          ctx.strokeRect(p0.x, p0.y, boxW, boxH)
          // Warm 3000K LED cove strip line tucked 4px inside the tray
          ctx.strokeStyle = themeMode === "dark" ? "#F59E0B" : "#B45309"
          ctx.lineWidth = 1.6
          ctx.setLineDash([3, 2])
          ctx.strokeRect(p0.x + 4, p0.y + 4, Math.max(4, boxW - 8), Math.max(4, boxH - 8))
        }
      }

      // Recessed ceiling downlight crosshair markers inside room
      const cSc = worldToScreen(r.centroid)
      ctx.setLineDash([])
      ctx.strokeStyle = themeMode === "dark" ? "#F59E0B" : "#B45309"
      ctx.lineWidth = 1.2
      const lights = doc.mep_nodes.filter(n => n.kind === "LightPoint" && n.pos.x >= rx0 && n.pos.x <= rx1 && n.pos.y >= ry0 && n.pos.y <= ry1)
      const ptsToDraw = lights.length > 0 ? lights.map(l => l.pos) : [r.centroid]
      for (const lp of ptsToDraw) {
        const ls = worldToScreen(lp)
        ctx.beginPath(); ctx.arc(ls.x, ls.y, 5, 0, Math.PI * 2); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(ls.x - 8, ls.y); ctx.lineTo(ls.x + 8, ls.y); ctx.moveTo(ls.x, ls.y - 8); ctx.lineTo(ls.x, ls.y + 8); ctx.stroke()
      }

      // Crisp Swiss ceiling elevation tag
      const tag = hasDrop ? `RCP +${ceilH.toFixed(2)}m · DROP +${dropH.toFixed(2)}m · LED` : `RCP +${ceilH.toFixed(2)}m`
      ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
      const tw = ctx.measureText(tag).width + 10
      ctx.fillStyle = themeMode === "dark" ? "rgba(24,24,27,0.90)" : "rgba(255,251,235,0.94)"
      ctx.fillRect(cSc.x - tw * 0.5, cSc.y + 14, tw, 15)
      ctx.strokeStyle = themeMode === "dark" ? "#F59E0B" : "#B45309"
      ctx.lineWidth = 1
      ctx.strokeRect(cSc.x - tw * 0.5, cSc.y + 14, tw, 15)
      ctx.fillStyle = themeMode === "dark" ? "#FCD34D" : "#92400E"
      ctx.textAlign = "center"
      ctx.fillText(tag, cSc.x, cSc.y + 24.5)
    }
    ctx.restore()
  }

  // 2c. Tropical Daylight & Cross-Ventilation Heatmap + Airflow Arrows Overlay (#035)
  if (showClimate && snap.climate) {
    const climMap = new Map(snap.climate.rooms.map(rc => [rc.room_id, rc]))
    ctx.save()
    for (const r of snap.rooms) {
      const rc = climMap.get(r.id)
      if (!rc || r.polygon.length < 3) continue
      ctx.beginPath()
      r.polygon.forEach((pt, idx) => {
        const s = worldToScreen(pt)
        if (idx === 0) ctx.moveTo(s.x, s.y)
        else ctx.lineTo(s.x, s.y)
      })
      ctx.closePath()
      ctx.fillStyle = rc.status === "Optimal"
        ? "rgba(27, 107, 68, 0.22)"
        : rc.status === "Cukup"
        ? "rgba(205, 138, 12, 0.22)"
        : "rgba(230, 51, 18, 0.24)"
      ctx.fill()
      // Score badge below centroid
      const c = worldToScreen(r.centroid)
      const txt = `${rc.comfort_score}/100 · WFR ${(rc.wfr_pct_x10 / 10).toFixed(1)}%`
      ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
      const tw = ctx.measureText(txt).width + 10
      ctx.fillStyle = rc.status === "Optimal" ? "#1B6B44" : rc.status === "Cukup" ? "#8A5300" : "#E63312"
      ctx.fillRect(c.x - tw * 0.5, c.y + 16, tw, 15)
      ctx.fillStyle = "#FFFFFF"
      ctx.textAlign = "center"
      ctx.fillText(txt, c.x, c.y + 27)
    }
    // Cross-ventilation natural breeze arrows
    for (const af of snap.climate.airflows) {
      const pa = worldToScreen(af.a)
      const pb = worldToScreen(af.b)
      const dx = pb.x - pa.x, dy = pb.y - pa.y
      const len = Math.hypot(dx, dy)
      if (len < 12) continue
      const ux = dx / len, uy = dy / len
      ctx.strokeStyle = "#0B69A3"
      ctx.lineWidth = 2.0
      ctx.setLineDash([7, 4])
      ctx.beginPath()
      ctx.moveTo(pa.x, pa.y)
      ctx.lineTo(pb.x, pb.y)
      ctx.stroke()
      ctx.setLineDash([])
      // Arrowheads at midpoint and destination showing natural breeze flow
      for (const frac of [0.55, 0.92]) {
        const ax = pa.x + dx * frac, ay = pa.y + dy * frac
        ctx.fillStyle = "#0B69A3"
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(ax - ux * 8 - uy * 4.5, ay - uy * 8 + ux * 4.5)
        ctx.lineTo(ax - ux * 8 + uy * 4.5, ay - uy * 8 - ux * 4.5)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.restore()
  }

  if (showAudit) {
    for (const d of snap.lint.diagnostics) {
      const s = worldToScreen(d.at)
      const color = d.severity === "Error" ? "#E63312" : "#8A5300"
      ctx.save()
      ctx.strokeStyle = color
      ctx.fillStyle = d.severity === "Error" ? "rgba(230,51,18,0.14)" : "rgba(138,83,0,0.14)"
      ctx.lineWidth = 1.6
      ctx.fillRect(s.x - 10, s.y - 10, 20, 20)
      ctx.strokeRect(s.x - 10, s.y - 10, 20, 20)
      ctx.fillStyle = color
      ctx.font = '700 11px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText("!", s.x, s.y + 4)
      ctx.restore()
    }
  }

  // 9c. Client Review Pin Markers on active floor (#036)
  if (reviewPins.length > 0) {
    ctx.save()
    reviewPins.forEach((pin, idx) => {
      if (pin.floor !== doc.active_floor) return
      const s = worldToScreen(pin.pos)
      const bg = pin.resolved ? "#1B6B44" : "#E63312"
      // Pointer stem
      ctx.strokeStyle = bg
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(s.x, s.y)
      ctx.lineTo(s.x, s.y - 16)
      ctx.stroke()
      // Numbered Swiss square pin head
      ctx.fillStyle = bg
      ctx.fillRect(s.x - 11, s.y - 34, 22, 18)
      ctx.strokeStyle = "#FFFFFF"
      ctx.lineWidth = 1.2
      ctx.strokeRect(s.x - 11, s.y - 34, 22, 18)
      ctx.fillStyle = "#FFFFFF"
      ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText(`#${idx + 1}`, s.x, s.y - 21)
      // Compact label snippet right beside the pin
      const shortTxt = pin.text.length > 26 ? pin.text.slice(0, 24) + ".." : pin.text
      ctx.font = '600 9.5px "Helvetica Neue", Arial, sans-serif'
      const tw = ctx.measureText(shortTxt).width + 10
      ctx.fillStyle = themeMode === "dark" ? "rgba(27,29,32,0.94)" : "rgba(255,255,255,0.95)"
      ctx.fillRect(s.x + 13, s.y - 34, tw, 18)
      ctx.strokeStyle = bg
      ctx.lineWidth = 1
      ctx.strokeRect(s.x + 13, s.y - 34, tw, 18)
      ctx.fillStyle = pal.ink
      ctx.textAlign = "left"
      ctx.fillText(shortTxt, s.x + 18, s.y - 22)
    })
    ctx.restore()
  }

  if (highlightPoint) {
    const s = worldToScreen(highlightPoint)
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 2
    ctx.strokeRect(s.x - 18, s.y - 18, 36, 36)
  }

  // 10. LIVE GHOST PREVIEWS (Door / Window / Vent / Fixture / Offset / Wall / Measure)
  renderGhostPreviews()

  // 11. OSNAP Geometric Marker
  const sp = worldToScreen(currentSnap.pos)
  ctx.save()
  ctx.lineWidth = 1.6
  if (currentSnap.kind === "Endpoint") {
    ctx.strokeStyle = "#E63312"
    ctx.strokeRect(sp.x - 6, sp.y - 6, 12, 12)
  } else if (currentSnap.kind === "Midpoint") {
    ctx.strokeStyle = "#0F4C81"
    ctx.beginPath(); ctx.moveTo(sp.x, sp.y - 7); ctx.lineTo(sp.x + 7, sp.y + 6); ctx.lineTo(sp.x - 7, sp.y + 6); ctx.closePath(); ctx.stroke()
  } else if (currentSnap.kind === "Perpendicular") {
    ctx.strokeStyle = "#111111"
    ctx.beginPath(); ctx.moveTo(sp.x - 6, sp.y + 6); ctx.lineTo(sp.x + 6, sp.y + 6); ctx.moveTo(sp.x, sp.y + 6); ctx.lineTo(sp.x, sp.y - 6); ctx.stroke()
  } else if (currentSnap.kind === "OnWall") {
    ctx.strokeStyle = "#E63312"
    ctx.beginPath(); ctx.moveTo(sp.x, sp.y - 6); ctx.lineTo(sp.x + 6, sp.y); ctx.lineTo(sp.x, sp.y + 6); ctx.lineTo(sp.x - 6, sp.y); ctx.closePath(); ctx.stroke()
  } else {
    ctx.fillStyle = "#111111"
    ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4)
  }
  ctx.restore()
  drawEdgeRulers(rect.width, rect.height, pal)
}

function drawEdgeRulers(w: number, h: number, pal: ReturnType<typeof getCanvasPalette>) {
  const rs = 22
  // Pick smallest clean metric step whose screen spacing is >= 68px so labels & ticks never collide
  const candidates = [100, 200, 500, 1000, 2000, 5000, 10000]
  let stepMm = 10000
  for (const c of candidates) {
    if (c * zoom >= 68) { stepMm = c; break }
  }
  const subStep = stepMm / 2
  const decimals = stepMm < 1000 ? 1 : 0
  const fmtTick = (mm: number) => {
    const m = mm / 1000
    if (Math.abs(m) < 1e-6) return "0"
    return decimals > 0 ? m.toFixed(decimals) : String(Math.round(m))
  }
  const bg = themeMode === "dark" ? "#17181B" : "#FFFFFF"
  const ruleLine = themeMode === "dark" ? "#2A2C32" : "#DFDFD8"

  ctx.save()
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, rs)
  ctx.fillRect(0, 0, rs, h)
  ctx.strokeStyle = ruleLine
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, rs + 0.5); ctx.lineTo(w, rs + 0.5)
  ctx.moveTo(rs + 0.5, 0); ctx.lineTo(rs + 0.5, h)
  ctx.stroke()

  ctx.font = '600 9px "IBM Plex Mono", Consolas, monospace'
  ctx.fillStyle = pal.muted
  ctx.strokeStyle = pal.muted
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"

  // Top horizontal ruler (clipped cleanly to x >= rs; text lane y=0..13, tick lane y=14..22)
  ctx.save()
  ctx.beginPath(); ctx.rect(rs, 0, Math.max(0, w - rs), rs); ctx.clip()
  const worldLeft = Math.floor((0 - camX) / zoom / subStep) * subStep
  const worldRight = Math.ceil((w - camX) / zoom / subStep) * subStep
  for (let wx = worldLeft; wx <= worldRight; wx += subStep) {
    const sx = camX + wx * zoom
    if (sx < rs - 20 || sx > w + 20) continue
    const isMaj = Math.abs(wx % stepMm) < 1
    const px = Math.round(sx) + 0.5
    ctx.beginPath()
    ctx.moveTo(px, isMaj ? 14 : 18)
    ctx.lineTo(px, rs)
    ctx.stroke()
    if (isMaj && sx > rs + 14 && sx < w - 14) {
      ctx.fillText(fmtTick(wx), sx, 7.5)
    }
  }
  ctx.restore()

  // Left vertical ruler (clipped cleanly to y >= rs; text lane x=0..13, tick lane x=14..22)
  ctx.save()
  ctx.beginPath(); ctx.rect(0, rs, rs, Math.max(0, h - rs)); ctx.clip()
  const worldBot = Math.floor((camY - h) / zoom / subStep) * subStep
  const worldTop = Math.ceil((camY - 0) / zoom / subStep) * subStep
  for (let wy = worldBot; wy <= worldTop; wy += subStep) {
    const sy = camY - wy * zoom
    if (sy < rs - 20 || sy > h + 20) continue
    const isMaj = Math.abs(wy % stepMm) < 1
    const py = Math.round(sy) + 0.5
    ctx.beginPath()
    ctx.moveTo(isMaj ? 14 : 18, py)
    ctx.lineTo(rs, py)
    ctx.stroke()
    if (isMaj && sy > rs + 14 && sy < h - 14) {
      ctx.save()
      ctx.translate(7.5, sy)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText(fmtTick(wy), 0, 0)
      ctx.restore()
    }
  }
  ctx.restore()

  // Live vermilion cursor indicator ticks on top & left rulers (tick lane only, never crossing text)
  const curS = worldToScreen(currentSnap.pos)
  ctx.strokeStyle = "#C92A0E"
  ctx.lineWidth = 1.5
  if (curS.x >= rs && curS.x <= w) {
    ctx.beginPath(); ctx.moveTo(curS.x, 14); ctx.lineTo(curS.x, rs); ctx.stroke()
  }
  if (curS.y >= rs && curS.y <= h) {
    ctx.beginPath(); ctx.moveTo(14, curS.y); ctx.lineTo(rs, curS.y); ctx.stroke()
  }

  // Top-left unit box ("m")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, rs, rs)
  ctx.strokeStyle = ruleLine
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(rs + 0.5, 0); ctx.lineTo(rs + 0.5, rs + 0.5)
  ctx.lineTo(0, rs + 0.5)
  ctx.stroke()
  ctx.fillStyle = pal.ink
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("m", rs * 0.5, rs * 0.5)
  ctx.restore()
}

function renderElevationCanvas(w: number, h: number) {
  const pal = getCanvasPalette()
  const elev = snap.elevation
  if (!elev) return

  const drawPanel = (drw: typeof elev.front, bx: number, by: number, bw: number, bh: number, compact = false) => {
    // Panel subtle frame
    ctx.strokeStyle = pal.dimExt
    ctx.lineWidth = 1
    ctx.strokeRect(bx, by, bw, bh)

    // Panel header
    ctx.fillStyle = pal.ink
    ctx.font = compact ? '700 9.5px "IBM Plex Mono", Consolas, monospace' : '700 11px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "left"
    ctx.fillText(drw.title, bx + 10, by + 18)

    const spanX = Math.max(2000, drw.max_x - drw.min_x)
    const minZ = -750
    const spanZ = Math.max(3500, drw.max_z - minZ)
    const labelCol = compact ? 118 : 190
    const drawW = Math.max(120, bw - labelCol)
    const drawH = Math.max(80, bh - 38)
    const sc = Math.min(drawW / spanX, drawH / spanZ)
    const ox = bx + 14 + (drawW - spanX * sc) * 0.5
    const oy = by + bh - 12 - (drawH - spanZ * sc) * 0.5

    const toX = (mx: number) => ox + (mx - drw.min_x) * sc
    const toY = (mz: number) => oy - (mz - minZ) * sc

    // Ground horizon line (Z=0)
    const gy = toY(0)
    ctx.strokeStyle = pal.ink
    ctx.lineWidth = 1.6
    ctx.beginPath(); ctx.moveTo(bx + 12, gy); ctx.lineTo(bx + drawW + 18, gy); ctx.stroke()

    // Elevation rects
    for (const rc of drw.rects) {
      const rx = toX(rc.x), ry = toY(rc.z + rc.h)
      const rw = rc.w * sc, rh = rc.h * sc
      if (rc.kind === "WallFacade") {
        ctx.fillStyle = pal.roomStd
        ctx.strokeStyle = pal.wallStroke
        ctx.lineWidth = 1.3
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
      } else if (rc.kind === "WallCut") {
        ctx.fillStyle = pal.colFill
        ctx.strokeStyle = pal.wallStroke
        ctx.lineWidth = 1.4
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
      } else if (rc.kind === "Slab") {
        ctx.fillStyle = blueprintViewMode ? "#134796" : themeMode === "dark" ? "#3B3F47" : "#D4D4CE"
        ctx.strokeStyle = pal.wallStroke
        ctx.lineWidth = 1.1
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
      } else if (rc.kind === "Column") {
        ctx.fillStyle = blueprintViewMode ? "rgba(125,211,252,0.16)" : themeMode === "dark" ? "rgba(239,239,234,0.08)" : "rgba(17,17,17,0.06)"
        ctx.strokeStyle = pal.dimSub
        ctx.lineWidth = 0.8
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
      } else if (rc.kind === "Door") {
        const isArch = Boolean(rc.arch_top) && rw > 8 && rh > 10
        const ar = isArch ? Math.min(rw * 0.5, rh * 0.42) : 0
        ctx.fillStyle = blueprintViewMode ? "rgba(125,211,252,0.14)" : themeMode === "dark" ? "rgba(240,68,36,0.22)" : "#F6E7DF"
        ctx.strokeStyle = blueprintViewMode ? pal.winBlue : pal.accent
        ctx.lineWidth = 1.4
        if (isArch) {
          ctx.beginPath()
          ctx.moveTo(rx, ry + rh)
          ctx.lineTo(rx, ry + ar)
          ctx.ellipse(rx + rw * 0.5, ry + ar, rw * 0.5, ar, 0, Math.PI, 0, false)
          ctx.lineTo(rx + rw, ry + rh)
          ctx.closePath()
          ctx.fill(); ctx.stroke()
        } else {
          ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
          ctx.strokeRect(rx + 3, ry + 3, Math.max(2, rw - 6), Math.max(2, rh - 6))
        }
        ctx.fillStyle = pal.accent
        ctx.beginPath(); ctx.arc(rx + rw - 6, ry + rh * 0.52, 2.2, 0, Math.PI * 2); ctx.fill()
        ctx.font = '700 9px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        ctx.fillText(rc.label, rx + rw * 0.5, ry + rh * 0.5 + 3)
      } else if (rc.kind === "Window" || rc.kind === "Vent") {
        const isArch = Boolean(rc.arch_top) && rw > 8 && rh > 10
        const ar = isArch ? Math.min(rw * 0.5, rh * 0.42) : 0
        ctx.fillStyle = themeMode === "dark" ? "rgba(82,168,255,0.24)" : "rgba(15,76,129,0.16)"
        ctx.strokeStyle = pal.winBlue
        ctx.lineWidth = 1.3
        if (isArch) {
          ctx.beginPath()
          ctx.moveTo(rx, ry + rh)
          ctx.lineTo(rx, ry + ar)
          ctx.ellipse(rx + rw * 0.5, ry + ar, rw * 0.5, ar, 0, Math.PI, 0, false)
          ctx.lineTo(rx + rw, ry + rh)
          ctx.closePath()
          ctx.fill(); ctx.stroke()
          ctx.beginPath()
          ctx.moveTo(rx, ry + ar); ctx.lineTo(rx + rw, ry + ar)
          ctx.moveTo(rx + rw * 0.5, ry + ar); ctx.lineTo(rx + rw * 0.5, ry + rh)
          ctx.stroke()
        } else {
          ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
          ctx.beginPath()
          ctx.moveTo(rx + rw * 0.5, ry); ctx.lineTo(rx + rw * 0.5, ry + rh)
          ctx.stroke()
        }
        ctx.fillStyle = pal.winBlue
        ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        ctx.fillText(rc.label, rx + rw * 0.5, ry - 4)
      } else if (rc.kind === "Archway") {
        ctx.save()
        ctx.setLineDash([4, 3])
        ctx.strokeStyle = pal.muted
        ctx.lineWidth = 1.1
        if (rc.arch_top && rw > 8 && rh > 10) {
          const ar = Math.min(rw * 0.5, rh * 0.42)
          ctx.beginPath()
          ctx.moveTo(rx, ry + rh)
          ctx.lineTo(rx, ry + ar)
          ctx.ellipse(rx + rw * 0.5, ry + ar, rw * 0.5, ar, 0, Math.PI, 0, false)
          ctx.lineTo(rx + rw, ry + rh)
          ctx.stroke()
        } else {
          ctx.strokeRect(rx, ry, rw, rh)
        }
        ctx.restore()
      } else {
        ctx.fillStyle = blueprintViewMode ? "#11438E" : themeMode === "dark" ? "#2E323A" : "#E5E3DC"
        ctx.strokeStyle = pal.wallStroke
        ctx.lineWidth = 1.2
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh)
      }
    }

    // Roof & Contoured Ground polygons with crisp architectural lines (#101)
    for (const poly of drw.polys) {
      if (poly.pts.length < 3) continue
      ctx.beginPath()
      poly.pts.forEach((p, idx) => {
        const px = toX(p.x), py = toY(p.y)
        if (idx === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      ctx.closePath()
      if (poly.kind === "GroundLine") {
        ctx.fillStyle = blueprintViewMode ? "rgba(125, 211, 252, 0.14)" : themeMode === "dark" ? "rgba(84, 118, 72, 0.28)" : "rgba(116, 148, 92, 0.24)"
        ctx.fill()
        ctx.save()
        ctx.strokeStyle = blueprintViewMode ? "#7DD3FC" : "#4E7A3E"
        ctx.setLineDash([5, 3])
        ctx.lineWidth = 1.5
        ctx.stroke()
        ctx.restore()
      } else {
        ctx.fillStyle = blueprintViewMode ? "#11438E" : themeMode === "dark" ? "#2B2F37" : "#E6DDD4"
        ctx.fill()
        ctx.strokeStyle = pal.wallStroke
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
    }

    // Elevation datum lines & labels on the right
    const lblX = bx + drawW + 18
    for (const lv of drw.levels) {
      const ly = toY(lv.z_mm)
      ctx.save()
      ctx.strokeStyle = pal.dimExt
      ctx.setLineDash([3, 3])
      ctx.lineWidth = 0.8
      ctx.beginPath(); ctx.moveTo(ox, ly); ctx.lineTo(lblX - 6, ly); ctx.stroke()
      ctx.restore()
      ctx.fillStyle = pal.accent
      ctx.fillRect(lblX - 6, ly - 2, 4, 4)
      ctx.fillStyle = pal.ink
      ctx.font = compact ? '600 8px "IBM Plex Mono", Consolas, monospace' : '600 9.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "left"
      const shortLbl = compact ? lv.label.split(" ").slice(0, 2).join(" ") : lv.label
      ctx.fillText(shortLbl, lblX + 2, ly + 3)
    }
  }

  const pad = 14
  const availH = h - 76
  if (elevSubMode === "interior") {
    const validRooms = snap.rooms.filter(r => r.floor_sku !== "floor_void" && r.polygon.length >= 3)
    const rm = validRooms.find(r => r.id === elevInteriorRoomId) || validRooms[0]
    if (rm) {
      renderInteriorWallElevations(w, h, rm)
    } else {
      ctx.fillStyle = pal.muted
      ctx.font = '600 13px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText("Buat minimal satu ruang tertutup di denah 2D untuk melihat Tampak Interior 4 Sisi.", w * 0.5, h * 0.5)
    }
    return
  }
  if (elevSubMode === "4sides") {
    const colW = (w - pad * 2 - 10) * 0.5
    const rowH = (availH - 10) * 0.5
    drawPanel(elev.front, pad, pad, colW, rowH, true)
    drawPanel(elev.back, pad + colW + 10, pad, colW, rowH, true)
    drawPanel(elev.left, pad, pad + rowH + 10, colW, rowH, true)
    drawPanel(elev.right, pad + colW + 10, pad + rowH + 10, colW, rowH, true)
  } else if (elevSubMode === "sections") {
    const half = (availH - 12) * 0.5
    drawPanel(elev.section_aa, pad, pad, w - pad * 2, half)
    drawPanel(elev.section_bb, pad, pad + half + 12, w - pad * 2, half)
  } else if (elevSubMode === "front") {
    drawPanel(elev.front, pad, pad, w - pad * 2, availH)
  } else if (elevSubMode === "back") {
    drawPanel(elev.back, pad, pad, w - pad * 2, availH)
  } else if (elevSubMode === "left") {
    drawPanel(elev.left, pad, pad, w - pad * 2, availH)
  } else if (elevSubMode === "right") {
    drawPanel(elev.right, pad, pad, w - pad * 2, availH)
  } else if (elevSubMode === "section") {
    drawPanel(elev.section_aa, pad, pad, w - pad * 2, availH)
  } else if (elevSubMode === "section_bb") {
    drawPanel(elev.section_bb, pad, pad, w - pad * 2, availH)
  } else {
    const half = (availH - 12) * 0.5
    drawPanel(elev.front, pad, pad, w - pad * 2, half)
    drawPanel(elev.section_aa, pad, pad + half + 12, w - pad * 2, half)
  }
}

/** Render 4-Side Interior Wall Elevations (Utara, Selatan, Timur, Barat) for contractor installation heights (#073). */
function renderInteriorWallElevations(
  w: number,
  h: number,
  room: { id: number; name: string; polygon: PtMm[]; centroid: PtMm; elevation_mm?: number },
) {
  const pal = getCanvasPalette()
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of room.polygon) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y
  }
  const roomW = Math.max(800, maxX - minX)
  const roomD = Math.max(800, maxY - minY)
  const ceilMm = 3045
  const dropCeilMm = 2820
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  const wMap = new Map(doc.walls.map(wl => [wl.id, wl]))

  const sides: {
    key: "N" | "S" | "E" | "W"
    title: string
    spanMm: number
    projectH: (pt: PtMm) => number
    distToWall: (pt: PtMm) => number
  }[] = [
    {
      key: "N",
      title: `DINDING UTARA (+Y) · ${room.name} (${(roomW / 1000).toFixed(2)} m)`,
      spanMm: roomW,
      projectH: pt => pt.x - minX,
      distToWall: pt => Math.abs(maxY - pt.y),
    },
    {
      key: "S",
      title: `DINDING SELATAN (-Y) · ${room.name} (${(roomW / 1000).toFixed(2)} m)`,
      spanMm: roomW,
      projectH: pt => maxX - pt.x,
      distToWall: pt => Math.abs(pt.y - minY),
    },
    {
      key: "E",
      title: `DINDING TIMUR (+X) · ${room.name} (${(roomD / 1000).toFixed(2)} m)`,
      spanMm: roomD,
      projectH: pt => maxY - pt.y,
      distToWall: pt => Math.abs(maxX - pt.x),
    },
    {
      key: "W",
      title: `DINDING BARAT (-X) · ${room.name} (${(roomD / 1000).toFixed(2)} m)`,
      spanMm: roomD,
      projectH: pt => pt.y - minY,
      distToWall: pt => Math.abs(pt.x - minX),
    },
  ]

  const pad = 14
  const availH = h - 76
  const colW = (w - pad * 2 - 10) * 0.5
  const rowH = (availH - 10) * 0.5

  const drawSide = (side: (typeof sides)[number], px: number, py: number, pw: number, ph: number) => {
    ctx.fillStyle = pal.surface
    ctx.strokeStyle = pal.wallStroke
    ctx.lineWidth = 1.2
    ctx.fillRect(px, py, pw, ph)
    ctx.strokeRect(px, py, pw, ph)

    ctx.fillStyle = pal.ink
    ctx.fillRect(px, py, pw, 22)
    ctx.fillStyle = pal.surface
    ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "left"
    ctx.fillText(side.title, px + 8, py + 14)

    const padL = 24, padR = 66, padT = 32, padB = 22
    const drawW = Math.max(80, pw - padL - padR)
    const drawH = Math.max(70, ph - padT - padB)
    const scale = Math.min(drawW / side.spanMm, drawH / (ceilMm + 160))
    const ox = px + padL + (drawW - side.spanMm * scale) * 0.5
    const oy = py + ph - padB
    const toX = (uMm: number) => ox + uMm * scale
    const toY = (zMm: number) => oy - zMm * scale

    // Interior wall plane rectangle
    ctx.fillStyle = themeMode === "dark" ? "#1E2025" : "#FAF9F6"
    ctx.strokeStyle = pal.wallStroke
    ctx.lineWidth = 1.5
    ctx.fillRect(toX(0), toY(ceilMm), side.spanMm * scale, ceilMm * scale)
    ctx.strokeRect(toX(0), toY(ceilMm), side.spanMm * scale, ceilMm * scale)

    // Drop ceiling RCP dashed soffit band
    ctx.save()
    ctx.strokeStyle = pal.accent
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.moveTo(toX(0), toY(dropCeilMm))
    ctx.lineTo(toX(side.spanMm), toY(dropCeilMm))
    ctx.stroke()
    ctx.restore()

    // Base skirting line (+10cm)
    ctx.fillStyle = themeMode === "dark" ? "#2E323A" : "#DCDAD2"
    ctx.fillRect(toX(0), toY(100), side.spanMm * scale, 100 * scale)

    // 1. Openings sitting on this room wall
    for (const o of doc.openings) {
      const wl = wMap.get(o.wall_id)
      if (!wl) continue
      const va = vMap.get(wl.a), vb = vMap.get(wl.b)
      if (!va || !vb) continue
      const dx = vb.x - va.x, dy = vb.y - va.y
      const len = Math.hypot(dx, dy)
      if (len < 100) continue
      const ux = dx / len, uy = dy / len
      const p0: PtMm = { x: va.x + ux * o.offset_mm, y: va.y + uy * o.offset_mm }
      const p1: PtMm = { x: va.x + ux * (o.offset_mm + o.width_mm), y: va.y + uy * (o.offset_mm + o.width_mm) }
      const mid: PtMm = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 }
      if (side.distToWall(mid) > 220) continue
      const u0 = Math.max(0, Math.min(side.spanMm, Math.min(side.projectH(p0), side.projectH(p1))))
      const u1 = Math.max(0, Math.min(side.spanMm, Math.max(side.projectH(p0), side.projectH(p1))))
      if (u1 - u0 < 120) continue
      const k = o.kind as any
      const sill = k?.Window?.sill_mm ?? k?.Vent?.sill_mm ?? 0
      const isWin = Boolean(k?.Window || k?.Vent)
      const rx = toX(u0), ry = toY(sill + o.height_mm)
      const rw = (u1 - u0) * scale, rh = o.height_mm * scale
      ctx.fillStyle = isWin ? (themeMode === "dark" ? "#1E3A52" : "#D6E8F6") : (themeMode === "dark" ? "#463526" : "#DFCBB5")
      ctx.strokeStyle = isWin ? pal.winBlue : pal.wallStroke
      ctx.lineWidth = 1.4
      if (o.arch_top && rw > 8 && rh > 10) {
        const ar = Math.min(rw * 0.5, rh * 0.42)
        ctx.beginPath()
        ctx.moveTo(rx, ry + rh)
        ctx.lineTo(rx, ry + ar)
        ctx.ellipse(rx + rw * 0.5, ry + ar, rw * 0.5, ar, 0, Math.PI, 0, false)
        ctx.lineTo(rx + rw, ry + rh)
        ctx.closePath()
        ctx.fill(); ctx.stroke()
      } else {
        ctx.fillRect(rx, ry, rw, rh)
        ctx.strokeRect(rx, ry, rw, rh)
      }
      ctx.fillStyle = pal.ink
      ctx.font = '700 8px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillText(`${o.code} (${Math.round(o.width_mm / 10)}x${Math.round(o.height_mm / 10)})`, rx + rw * 0.5, ry + rh * 0.5 + 3)
    }

    // 2. 1:1 Furniture & Wall/Ceiling Assets standing near or mounted on this wall (suppressed in Blueprint mode!)
    if (!blueprintViewMode) for (const f of doc.fixtures) {
      if (!pointInPoly(f.pos, room.polygon)) continue
      const cat = resolveCatalogForFixture(f, assetCatalog)
      const eff = effectiveFootprintMm(f, cat)
      const maxReach = Math.max(eff.width_mm, eff.depth_mm) * 0.5 + 480
      if (side.distToWall(f.pos) > maxReach) continue
      const rot = (((f.rot_deg || 0) % 180) + 180) % 180
      const isHorizWall = side.key === "N" || side.key === "S"
      const spanAxis = isHorizWall
        ? (rot === 90 ? eff.depth_mm : eff.width_mm)
        : (rot === 90 ? eff.width_mm : eff.depth_mm)
      const uMid = side.projectH(f.pos)
      const u0 = Math.max(0, uMid - spanAxis * 0.5)
      const u1 = Math.min(side.spanMm, uMid + spanAxis * 0.5)
      if (u1 - u0 < 80) continue
      const z0 = cat?.mount === "ceiling" ? Math.max(1800, ceilMm - (cat.height_mm || 600)) : (cat?.mount_z_mm ?? 0)
      const hMm = cat?.height_mm ?? 850
      const rx = toX(u0), ry = toY(Math.min(ceilMm, z0 + hMm))
      const rw = (u1 - u0) * scale, rh = Math.min(ceilMm - z0, hMm) * scale
      ctx.fillStyle = themeMode === "dark" ? "rgba(180, 145, 110, 0.25)" : "rgba(140, 105, 70, 0.16)"
      ctx.strokeStyle = pal.ink
      ctx.lineWidth = 1.2
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
      ctx.fillStyle = pal.ink
      ctx.font = '600 7.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      const shortName = (cat?.name || f.label || f.kind).slice(0, 16)
      const elevTag = z0 > 100 ? ` +${(z0 / 1000).toFixed(2)}m` : ""
      ctx.fillText(`${shortName}${elevTag}`, rx + rw * 0.5, Math.max(ry + 9, ry + rh * 0.5 + 3))
    }

    // 3. MEP Nodes near this wall at exact Indonesian SNI installation heights
    for (const mn of doc.mep_nodes) {
      if (!pointInPoly(mn.pos, room.polygon)) continue
      if (side.distToWall(mn.pos) > 550) continue
      const u = side.projectH(mn.pos)
      if (u < 0 || u > side.spanMm) continue
      const mk = mn.kind
      const zMm = mk === "Switch" ? 1250
        : mk === "Outlet" ? 400
        : mk === "AcPower" ? 2350
        : mk === "McbPanel" ? 1500
        : mk === "WaterTap" ? 1100
        : mk === "LightPoint" ? ceilMm - 30
        : 100
      const mx = toX(u), my = toY(zMm)
      ctx.fillStyle = pal.accent
      ctx.beginPath(); ctx.arc(mx, my, 3.6, 0, Math.PI * 2); ctx.fill()
      ctx.font = '700 7px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "left"
      ctx.fillText(`${mk} +${(zMm / 1000).toFixed(2)}`, mx + 5, my + 2.5)
    }

    // 4. Right elevation datum ticks
    const lblX = toX(side.spanMm) + 6
    const datums: [number, string][] = [
      [0, "+0.00 Lantai"],
      [400, "+0.40 Outlet"],
      [1250, "+1.25 Saklar"],
      [2350, "+2.35 AC"],
      [ceilMm, `+${(ceilMm / 1000).toFixed(2)} Plafon`],
    ]
    for (const [zVal, lbl] of datums) {
      const ly = toY(zVal)
      ctx.fillStyle = pal.muted
      ctx.font = '600 7.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "left"
      ctx.fillText(lbl, lblX, ly + 2.5)
    }
  }

  drawSide(sides[0], pad, pad, colW, rowH)
  drawSide(sides[1], pad + colW + 10, pad, colW, rowH)
  drawSide(sides[2], pad, pad + rowH + 10, colW, rowH)
  drawSide(sides[3], pad + colW + 10, pad + rowH + 10, colW, rowH)
}

function renderIsoCanvas(w: number, h: number) {
  const pal = getCanvasPalette()
  const b = snap.bounds
  const cxW = (b.min_x + b.max_x) * 0.5
  const cyW = (b.min_y + b.max_y) * 0.5
  const yaw = (isoYawDeg * Math.PI) / 180
  const pitch = (isoPitchDeg * Math.PI) / 180
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch)
  const scale = isoZoom * Math.min(w, h) / 680

  const floors = snap.floors_iso && snap.floors_iso.length > 0 ? snap.floors_iso : []
  const totalZ = floors.length > 0 ? floors[floors.length - 1].elevation_mm + 2400 : 2400
  const czW = totalZ * 0.36

  const proj = (x: number, y: number, z: number) => {
    const dx = x - cxW
    const dy = y - cyW
    const dz = z - czW
    const rx = dx * cosY - dy * sinY
    const ry = dx * sinY + dy * cosY
    const sx = w * 0.5 + isoPanX + rx * scale
    const sy = h * 0.54 + isoPanY + (ry * sinP - dz * cosP) * scale
    const depth = ry * cosP + dz * sinP
    return { x: sx, y: sy, depth }
  }

  // 1. Subtle ground lot plate & 1m grid on Z = 0
  const g0 = proj(0, 0, 0)
  const g1 = proj(doc.lot_width_mm, 0, 0)
  const g2 = proj(doc.lot_width_mm, doc.lot_depth_mm, 0)
  const g3 = proj(0, doc.lot_depth_mm, 0)
  ctx.fillStyle = pal.isoLotFill
  ctx.strokeStyle = pal.isoLotStroke
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(g0.x, g0.y); ctx.lineTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.lineTo(g3.x, g3.y)
  ctx.closePath(); ctx.fill(); ctx.stroke()

  ctx.strokeStyle = pal.gridMinor
  ctx.lineWidth = 0.8
  for (let gx = 1000; gx < doc.lot_width_mm; gx += 1000) {
    const p0 = proj(gx, 0, 0), p1 = proj(gx, doc.lot_depth_mm, 0)
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
  }
  for (let gy = 1000; gy < doc.lot_depth_mm; gy += 1000) {
    const p0 = proj(0, gy, 0), p1 = proj(doc.lot_width_mm, gy, 0)
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
  }

  // 1b. Tropical Equatorial Sun Vector & Ground Shadow Projection
  const solarFrac = (isoSunHour - 6.0) / 12.0 // 0 = 06:00 East, 0.5 = 12:00 Noon, 1 = 18:00 West
  const altRad = Math.max(0.32, Math.sin(solarFrac * Math.PI) * 1.28)
  const rawAzim = (1.0 - solarFrac) * Math.PI // +X East -> +Y North -> -X West
  const azim = rawAzim + (isoNorthDeg * Math.PI) / 180
  const sunX = Math.cos(altRad) * Math.cos(azim)
  const sunY = Math.cos(altRad) * Math.sin(azim) * 0.45 - Math.cos(altRad) * 0.25
  const sunZ = Math.sin(altRad)
  const shScale = 1.0 / Math.max(0.35, sunZ)

  if (isoShowShadows && !blueprintViewMode) {
    ctx.fillStyle = themeMode === "dark" ? "rgba(0, 0, 0, 0.42)" : "rgba(17, 17, 17, 0.14)"
    for (let fi = 0; fi < floors.length; fi++) {
      const fl = floors[fi]
      const z0 = fl.elevation_mm
      const wallH = isoCutaway ? (fl.is_active || fi === floors.length - 1 ? 1850 : 2850) : fl.floor_height_mm
      const zTop = z0 + wallH
      for (const wp of fl.wall_polys) {
        if (wp.corners.length < 4 || wp.kind === "SiteBoundary") continue
        // Project wall top polygon onto Z=0 ground plane along sun ray
        const sPts = wp.corners.map(c => proj(c.x - sunX * zTop * shScale, c.y - sunY * zTop * shScale, 2))
        const bPts = wp.corners.map(c => proj(c.x - sunX * z0 * shScale, c.y - sunY * z0 * shScale, 2))
        // Connect each edge quad between base shadow and top shadow
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4
          ctx.beginPath()
          ctx.moveTo(bPts[i].x, bPts[i].y); ctx.lineTo(bPts[j].x, bPts[j].y)
          ctx.lineTo(sPts[j].x, sPts[j].y); ctx.lineTo(sPts[i].x, sPts[i].y)
          ctx.closePath(); ctx.fill()
        }
      }
    }
  }

  // Sun Ray Compass Vector indicator
  const sunOrigin = proj(cxW + sunX * 5200, cyW + sunY * 5200, 1200)
  const sunTarget = proj(cxW + sunX * 3600, cyW + sunY * 3600, 300)
  ctx.save()
  ctx.strokeStyle = pal.accent
  ctx.lineWidth = 1.8
  ctx.beginPath(); ctx.moveTo(sunOrigin.x, sunOrigin.y); ctx.lineTo(sunTarget.x, sunTarget.y); ctx.stroke()
  ctx.fillStyle = pal.accent
  ctx.beginPath(); ctx.arc(sunOrigin.x, sunOrigin.y, 5, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  // 2. Render each story from bottom to top using painter's depth sorting per story
  for (let fi = 0; fi < floors.length; fi++) {
    const fl = floors[fi]
    const z0 = fl.elevation_mm
    const wallH = isoCutaway ? (fl.is_active || fi === floors.length - 1 ? 1850 : 2850) : fl.floor_height_mm

    // Floor room plates
    for (const r of fl.rooms) {
      if (r.polygon.length < 3) continue
      ctx.beginPath()
      r.polygon.forEach((pt, idx) => {
        const s = proj(pt.x, pt.y, z0 + 10)
        if (idx === 0) ctx.moveTo(s.x, s.y)
        else ctx.lineTo(s.x, s.y)
      })
      ctx.closePath()
      ctx.fillStyle = blueprintViewMode
        ? (r.floor_sku === "floor_keramik_km_30" ? "rgba(18, 72, 148, 0.92)" : "rgba(14, 62, 132, 0.92)")
        : r.floor_sku === "floor_keramik_km_30" ? "rgba(218, 232, 242, 0.92)" : "rgba(255, 255, 255, 0.92)"
      ctx.fill()
      ctx.strokeStyle = blueprintViewMode ? "rgba(125,211,252,0.45)" : "rgba(17,17,17,0.16)"
      ctx.lineWidth = 0.8
      ctx.stroke()
    }

    // Collect depth-sorted 3D faces (wall extrusions, window glazing, columns)
    type IsoFace = { depth: number; pts: { x: number; y: number }[]; fill: string; stroke: string; lw: number }
    const faces: IsoFace[] = []

    const pushPrism = (base: PtMm[], zb: number, zt: number, topFill: string, sideLight: string, sideDark: string, stroke: string) => {
      if (base.length < 3) return
      const n = base.length
      // Side quads
      for (let i = 0; i < n; i++) {
        const a = base[i], bPt = base[(i + 1) % n]
        const p0 = proj(a.x, a.y, zb)
        const p1 = proj(bPt.x, bPt.y, zb)
        const p2 = proj(bPt.x, bPt.y, zt)
        const p3 = proj(a.x, a.y, zt)
        const dx = bPt.x - a.x, dy = bPt.y - a.y
        const elen = Math.hypot(dx, dy) || 1
        const fnx = dy / elen, fny = -dx / elen
        const lit = fnx * sunX + fny * sunY >= 0
        faces.push({
          depth: (p0.depth + p1.depth + p2.depth + p3.depth) * 0.25,
          pts: [p0, p1, p2, p3],
          fill: lit ? sideLight : sideDark,
          stroke,
          lw: 0.75,
        })
      }
      // Top cap
      const topPts = base.map(p => proj(p.x, p.y, zt))
      const topDepth = topPts.reduce((acc, p) => acc + p.depth, 0) / n + 40
      faces.push({ depth: topDepth, pts: topPts, fill: topFill, stroke, lw: 0.85 })
    }

    // Extruded walls
    for (const wp of fl.wall_polys) {
      if (wp.corners.length < 4 || wp.kind === "SiteBoundary") continue
      const topColor = pal.isoWallTop
      const lightFace = wp.kind === "Concrete200" ? "#4A4A46" : pal.isoWallLight
      const darkFace = wp.kind === "Concrete200" ? "#32322F" : pal.isoWallDark
      pushPrism(wp.corners, z0, z0 + wallH, topColor, lightFace, darkFace, pal.wallStroke)
    }

    // Window glazing panes & Door sill/swing highlights
    for (const op of fl.opening_renders) {
      const isWin = op.kind && (op.kind.Window !== undefined || op.kind.Vent !== undefined)
      const isDoor = op.kind && (op.kind.DoorSingle !== undefined || op.kind.DoorDouble !== undefined)
      if (isWin) {
        const sill = op.kind.Window?.sill_mm ?? op.kind.Vent?.sill_mm ?? 850
        const topZ = Math.min(z0 + wallH, z0 + sill + 1200)
        const botZ = Math.min(z0 + wallH - 100, z0 + sill)
        if (topZ > botZ) {
          const p0 = proj(op.p_start.x, op.p_start.y, botZ)
          const p1 = proj(op.p_end.x, op.p_end.y, botZ)
          const p2 = proj(op.p_end.x, op.p_end.y, topZ)
          const p3 = proj(op.p_start.x, op.p_start.y, topZ)
          faces.push({
            depth: (p0.depth + p1.depth + p2.depth + p3.depth) * 0.25 + 15,
            pts: [p0, p1, p2, p3],
            fill: blueprintViewMode ? "rgba(125, 211, 252, 0.24)" : "rgba(15, 76, 129, 0.36)",
            stroke: blueprintViewMode ? "#7DD3FC" : "#0F4C81",
            lw: 1.1,
          })
        }
      } else if (isDoor) {
        // Draw vermilion door leaf standing open on floor plane
        const h0 = proj(op.hinge.x, op.hinge.y, z0 + 15)
        const t0 = proj(op.leaf_tip.x, op.leaf_tip.y, z0 + 15)
        const t1 = proj(op.leaf_tip.x, op.leaf_tip.y, z0 + Math.min(wallH, 1850))
        const h1 = proj(op.hinge.x, op.hinge.y, z0 + Math.min(wallH, 1850))
        faces.push({
          depth: (h0.depth + t0.depth + t1.depth + h1.depth) * 0.25 + 10,
          pts: [h0, t0, t1, h1],
          fill: blueprintViewMode ? "rgba(125, 211, 252, 0.20)" : "rgba(230, 51, 18, 0.22)",
          stroke: blueprintViewMode ? "#F4F8FF" : "#E63312",
          lw: 1.1,
        })
      }
    }

    // Extruded structural columns
    if (showCols) {
      for (const col of fl.columns) {
        const hw = col.width_mm * 0.5, hd = col.depth_mm * 0.5
        const pts: PtMm[] = [
          { x: col.pos.x - hw, y: col.pos.y - hd },
          { x: col.pos.x + hw, y: col.pos.y - hd },
          { x: col.pos.x + hw, y: col.pos.y + hd },
          { x: col.pos.x - hw, y: col.pos.y + hd },
        ]
        if (blueprintViewMode) {
          pushPrism(pts, z0, z0 + wallH + 35, "#DCEBFF", "#1D56AC", "#11438E", "#F4F8FF")
        } else {
          pushPrism(pts, z0, z0 + wallH + 35, "#E63312", "#2C2C2A", "#141414", "#111111")
        }
      }
    }

    faces.sort((a, b) => a.depth - b.depth)
    for (const f of faces) {
      ctx.beginPath()
      f.pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      })
      ctx.closePath()
      ctx.fillStyle = f.fill
      ctx.fill()
      ctx.strokeStyle = f.stroke
      ctx.lineWidth = f.lw
      ctx.stroke()
    }
  }

  // Draw floating Story Elevation Tags on top so neither floor badge is ever occluded
  for (let fi = 0; fi < floors.length; fi++) {
    const fl = floors[fi]
    const z0 = fl.elevation_mm
    const wallH = isoCutaway ? (fl.is_active || fi === floors.length - 1 ? 1850 : 2850) : fl.floor_height_mm
    const anchorPt = proj(doc.lot_width_mm, doc.lot_depth_mm * 0.65, z0 + wallH * 0.5)
    const tagPt = proj(doc.lot_width_mm + 950, doc.lot_depth_mm * 0.65, z0 + wallH * 0.5)
    ctx.strokeStyle = fl.is_active ? "#E63312" : "#111111"
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(anchorPt.x, anchorPt.y); ctx.lineTo(tagPt.x, tagPt.y); ctx.stroke()
    const tagTxt = `${fl.name.toUpperCase()} (+${(z0 / 1000).toFixed(2)}m)`
    ctx.font = '700 10px "IBM Plex Mono", Consolas, monospace'
    const tw = ctx.measureText(tagTxt).width + 12
    ctx.fillStyle = fl.is_active ? "#E63312" : "#111111"
    ctx.fillRect(tagPt.x, tagPt.y - 9, tw, 18)
    ctx.fillStyle = "#FFFFFF"
    ctx.textAlign = "left"
    ctx.fillText(tagTxt, tagPt.x + 6, tagPt.y + 3.5)
  }

  // Compass & Sun readout top-left in ISO mode
  const sHh = Math.floor(isoSunHour), sMm = Math.round((isoSunHour - sHh) * 60)
  ctx.fillStyle = pal.ink
  ctx.font = '600 10px "IBM Plex Mono", Consolas, monospace'
  ctx.textAlign = "left"
  ctx.fillText(
    `AXONOMETRIC 2.5D  /  YAW ${Math.round(isoYawDeg)}°  /  SUN ${String(sHh).padStart(2, "0")}:${String(sMm).padStart(2, "0")}  /  UTARA ${isoNorthDeg}°`,
    16,
    22,
  )
}

function renderGhostPreviews() {
  const sp = worldToScreen(currentSnap.pos)

  // Wall chain ghost + AutoCAD Dynamic Input HUD + Polar Tracking Ray (#045)
  if (tool === "wall" && wallAnchor) {
    const a = worldToScreen(wallAnchor)
    ctx.save()
    if (polarLock && polarSnappedDeg != null) {
      const rad = (polarSnappedDeg * Math.PI) / 180
      const rayLen = 2400
      ctx.strokeStyle = "#0F6B46"
      ctx.lineWidth = 1.1
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(a.x - Math.cos(rad) * 140, a.y + Math.sin(rad) * 140)
      ctx.lineTo(a.x + Math.cos(rad) * rayLen, a.y - Math.sin(rad) * rayLen)
      ctx.stroke()
    }
    ctx.strokeStyle = "#C92A0E"
    ctx.lineWidth = Math.max(2, wallThickMm * zoom)
    ctx.globalAlpha = 0.25
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    ctx.globalAlpha = 1
    ctx.lineWidth = 1.4
    ctx.setLineDash([5, 4])
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    const dx = currentSnap.pos.x - wallAnchor.x
    const dy = currentSnap.pos.y - wallAnchor.y
    const lenMm = Math.round(Math.hypot(dx, dy))
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
    const lbl = dynamicInput
      ? `INPUT: ${dynamicInput} cm [Enter]`
      : polarLock && polarSnappedDeg != null
        ? `POLAR ${((polarSnappedDeg % 360) + 360) % 360} deg / ${(lenMm / 1000).toFixed(2)} m`
        : `${(lenMm / 1000).toFixed(2)} m / ${deg} deg`
    drawTooltip((a.x + sp.x) * 0.5, (a.y + sp.y) * 0.5 - 16, lbl, Boolean(dynamicInput))
    ctx.restore()
  }

  // Rectangular room (REC) ghost + Dynamic Input HUD
  if (tool === "rect" && rectStart) {
    const a = worldToScreen(rectStart)
    const x0 = Math.min(a.x, sp.x), y0 = Math.min(a.y, sp.y)
    const wPx = Math.abs(sp.x - a.x), hPx = Math.abs(sp.y - a.y)
    const wMm = Math.abs(currentSnap.pos.x - rectStart.x)
    const hMm = Math.abs(currentSnap.pos.y - rectStart.y)
    const areaM2 = ((wMm * hMm) / 1_000_000).toFixed(2)
    ctx.save()
    ctx.fillStyle = "rgba(230, 51, 18, 0.08)"
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 1.6
    ctx.setLineDash([5, 4])
    ctx.fillRect(x0, y0, wPx, hPx)
    ctx.strokeRect(x0, y0, wPx, hPx)
    const lbl = dynamicInput
      ? `REC: ${dynamicInput} cm [Enter]`
      : `${(wMm / 1000).toFixed(2)} x ${(hMm / 1000).toFixed(2)} m (${areaM2} m2)`
    drawTooltip(x0 + wPx * 0.5, y0 - 14, lbl, Boolean(dynamicInput))
    ctx.restore()
  }

  // Column placement ghost
  if (tool === "column") {
    const sz = columnKind === "Struktur250" ? 250 : columnKind === "Struktur200" ? 200 : 150
    const px = Math.max(8, sz * zoom)
    ctx.save()
    ctx.fillStyle = "rgba(230, 51, 18, 0.45)"
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 1.4
    ctx.fillRect(sp.x - px * 0.5, sp.y - px * 0.5, px, px)
    ctx.strokeRect(sp.x - px * 0.5, sp.y - px * 0.5, px, px)
    drawTooltip(sp.x, sp.y - px * 0.5 - 14, `${columnKind === "Praktis150" ? "KP" : columnKind === "Struktur200" ? "K1" : "K2"} ${sz / 10}x${sz / 10}cm`)
    ctx.restore()
  }

  // Manual Dim ghost
  if (tool === "dim" && dimStart) {
    const a = worldToScreen(dimStart)
    ctx.save()
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 1.4
    ctx.setLineDash([4, 3])
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    const dMm = Math.round(Math.hypot(currentSnap.pos.x - dimStart.x, currentSnap.pos.y - dimStart.y))
    drawTooltip((a.x + sp.x) * 0.5, (a.y + sp.y) * 0.5 - 16, `DIM ${(dMm / 1000).toFixed(2)} m`)
    ctx.restore()
  }

  // Note / Elevation ghost
  if (tool === "note") {
    ctx.save()
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 1.3
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2); ctx.stroke()
    drawTooltip(sp.x, sp.y - 18, `${noteKind === "Elevation" ? "EL" : "TXT"}: ${noteText || "+/-0.00"}`)
    ctx.restore()
  }

  // MEP point or run ghost
  if (tool === "mep") {
    ctx.save()
    if (mepToolItem.startsWith("run:") && mepRunStart) {
      const a = worldToScreen(mepRunStart)
      const rk = mepToolItem.slice(4)
      ctx.strokeStyle = rk === "CleanWater" ? "#0E74C4" : rk === "WasteWater" ? "#7A4A26" : "#D95F02"
      ctx.setLineDash([4, 3])
      ctx.lineWidth = 1.8
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
      const d = Math.round(Math.hypot(currentSnap.pos.x - mepRunStart.x, currentSnap.pos.y - mepRunStart.y))
      drawTooltip((a.x + sp.x) * 0.5, (a.y + sp.y) * 0.5 - 14, `${rk} ${(d / 1000).toFixed(2)} m`)
    } else {
      ctx.strokeStyle = "#D95F02"
      ctx.lineWidth = 1.4
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2); ctx.stroke()
      drawTooltip(sp.x, sp.y - 18, `MEP: ${mepToolItem.replace("run:", "")}`)
    }
    ctx.restore()
  }

  // Door / Window / Vent live snapped wall ghost
  if ((tool === "door" || tool === "window" || tool === "vent") && currentSnap.wall_id != null && currentSnap.offset_on_wall_mm != null) {
    const w = doc.walls.find(x => x.id === currentSnap.wall_id)
    const va = w && doc.vertices.find(v => v.id === w.a)
    const vb = w && doc.vertices.find(v => v.id === w.b)
    if (w && va && vb) {
      const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len, uy = dy / len
      const nx = -uy, ny = ux
      const width = tool === "door" ? doorWidthMm : tool === "window" ? winWidthMm : ventWidthMm
      const off = Math.max(0, Math.min(len - width, currentSnap.offset_on_wall_mm - width * 0.5))
      const p0: PtMm = { x: va.pos.x + ux * off, y: va.pos.y + uy * off }
      const p1: PtMm = { x: va.pos.x + ux * (off + width), y: va.pos.y + uy * (off + width) }
      const s0 = worldToScreen(p0), s1 = worldToScreen(p1)

      ctx.save()
      ctx.strokeStyle = tool === "door" ? "#E63312" : "#0F4C81"
      ctx.lineWidth = Math.max(4, w.thickness_mm * zoom)
      ctx.globalAlpha = 0.35
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.globalAlpha = 1

      if (tool === "door") {
        const signN = doorSwingOut ? -1 : 1
        const hinge = doorSwingLeft ? p1 : p0
        const tip: PtMm = { x: hinge.x + nx * signN * width, y: hinge.y + ny * signN * width }
        const hs = worldToScreen(hinge), ts = worldToScreen(tip)
        ctx.lineWidth = 2
        ctx.beginPath(); ctx.moveTo(hs.x, hs.y); ctx.lineTo(ts.x, ts.y); ctx.stroke()
        const a0 = doorSwingLeft ? Math.atan2(-uy, -ux) : Math.atan2(uy, ux)
        const a1 = Math.atan2(ny * signN, nx * signN)
        let diff = a1 - a0
        if (diff > Math.PI) diff -= Math.PI * 2
        if (diff < -Math.PI) diff += Math.PI * 2
        ctx.setLineDash([3, 3])
        ctx.lineWidth = 1.2
        ctx.beginPath()
        for (let i = 0; i <= 16; i++) {
          const ang = a0 + (diff * i) / 16
          const pt = worldToScreen({ x: hinge.x + width * Math.cos(ang), y: hinge.y + width * Math.sin(ang) })
          if (i === 0) ctx.moveTo(pt.x, pt.y)
          else ctx.lineTo(pt.x, pt.y)
        }
        ctx.stroke()
      }
      drawTooltip((s0.x + s1.x) * 0.5, (s0.y + s1.y) * 0.5 - 16, `${tool.toUpperCase()} ${width / 10} cm @ ${Math.round(off / 10)} cm`)
      ctx.restore()
    }
  }

  // Fixture or Room Module Stamp ghost preview + Red/Green Interior Collision Zones (#059)
  const drawFootprintZones2D = (cand: FootprintBox, check: CollisionCheckResult) => {
    const drawObb = (box: FootprintBox, fill: string, stroke: string, cross: boolean, tag: string) => {
      const pts = obbCornersMm(box.x_mm, box.y_mm, box.width_mm, box.depth_mm, box.rot_deg, 0).map(([x, y]) => worldToScreen({ x, y }))
      ctx.save()
      ctx.fillStyle = fill
      ctx.strokeStyle = stroke
      ctx.lineWidth = cross ? 1.8 : 1.5
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      if (cross) {
        ctx.beginPath()
        ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y)
        ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y)
        ctx.stroke()
      }
      if (tag) {
        const ctr = worldToScreen({ x: box.x_mm, y: box.y_mm })
        ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
        ctx.textAlign = "center"
        ctx.fillStyle = stroke
        ctx.fillText(tag, ctr.x, ctr.y + 3)
      }
      ctx.restore()
    }
    // 0. Door swing clearance amber zones (helps prevent ARCH001 before dropping!)
    for (const dz of check.doorZones) {
      const pts = dz.corners.map(([x, y]) => worldToScreen({ x, y }))
      ctx.save()
      ctx.fillStyle = "rgba(217, 119, 6, 0.14)"
      ctx.strokeStyle = "#B45309"
      ctx.lineWidth = 1.1
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    // 0b. Staircase & stairwell void clearance zones (cobalt hatched overlay #117)
    for (const sz of check.stairZones || []) {
      const pts = sz.corners.map(([x, y]) => worldToScreen({ x, y }))
      if (pts.length < 4) continue
      ctx.save()
      ctx.fillStyle = "rgba(37, 99, 235, 0.13)"
      ctx.strokeStyle = "#1D4ED8"
      ctx.lineWidth = 1.2
      ctx.setLineDash([5, 3])
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeStyle = "rgba(29, 78, 216, 0.34)"
      ctx.lineWidth = 0.9
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y)
      ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y)
      ctx.stroke()
      const cx = (pts[0].x + pts[2].x) * 0.5
      const cy = (pts[0].y + pts[2].y) * 0.5
      ctx.font = '700 8.5px "IBM Plex Mono", Consolas, monospace'
      ctx.textAlign = "center"
      ctx.fillStyle = "#1E40AF"
      ctx.fillText(bi("ZONA TANGGA / VOID", "STAIR / VOID ZONE"), cx, cy + 3)
      ctx.restore()
    }
    // 1. All existing occupied objects -> RED Area Merah
    for (const occ of check.occupied) {
      drawObb(occ, "rgba(220, 38, 38, 0.22)", "#DC2626", true, "TERISI")
    }
    // 2. Active candidate placement box -> GREEN Area Hijau (empty) or RED Area Merah (collision!)
    if (check.ok) {
      drawObb(cand, "rgba(22, 163, 74, 0.28)", "#15803D", false, "")
    } else {
      drawObb(cand, "rgba(220, 38, 38, 0.34)", "#DC2626", true, "")
    }
    const cScr = worldToScreen({ x: cand.x_mm, y: cand.y_mm })
    const lbl = check.ok
      ? `AREA HIJAU${check.doorWarning ? ` (${check.doorWarning})` : " (KOSONG)"}: ${cand.label} (${Math.round(cand.width_mm / 10)}x${Math.round(cand.depth_mm / 10)} cm)`
      : `AREA MERAH: ${check.collidedLabel}`
    drawTooltip(cScr.x, cScr.y - (Math.max(cand.width_mm, cand.depth_mm) * zoom) * 0.5 - 14, lbl, !check.ok)
  }

  const drawAlignGuides2D = (gx: number | null | undefined, gy: number | null | undefined) => {
    if (gx == null && gy == null) return
    const rect = canvas.getBoundingClientRect()
    ctx.save()
    ctx.strokeStyle = "#0F766E"
    ctx.lineWidth = 1.1
    ctx.setLineDash([5, 4])
    if (gx != null) {
      const sx = worldToScreen({ x: gx, y: 0 }).x
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, rect.height); ctx.stroke()
    }
    if (gy != null) {
      const sy = worldToScreen({ x: 0, y: gy }).y
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(rect.width, sy); ctx.stroke()
    }
    ctx.restore()
  }

  if (drag2DAssetPreview) {
    const dp = drag2DAssetPreview
    drawAlignGuides2D(dp.guideX, dp.guideY)
    drawFootprintZones2D({
      x_mm: dp.pos.x,
      y_mm: dp.pos.y,
      width_mm: dp.item.width_mm,
      depth_mm: dp.item.depth_mm,
      height_mm: dp.item.height_mm,
      mount_z_mm: dp.item.mount_z_mm,
      rot_deg: dp.rot_deg,
      mount: dp.item.mount,
      label: dp.item.name,
    }, dp.check)
  } else if (draggingFixtureId != null && dragFixturePreviewPos && dragFixtureCheck) {
    const f = doc.fixtures.find(x => x.id === draggingFixtureId)
    if (f) {
      const cat = resolveCatalogForFixture(f, assetCatalog)
      const eff = effectiveFootprintMm(f, cat)
      drawAlignGuides2D(dragFixtureGuides.x, dragFixtureGuides.y)
      drawFootprintZones2D({
        x_mm: dragFixturePreviewPos.x,
        y_mm: dragFixturePreviewPos.y,
        width_mm: eff.width_mm,
        depth_mm: eff.depth_mm,
        height_mm: cat?.height_mm || 1000,
        mount_z_mm: cat?.mount_z_mm || 0,
        rot_deg: dragFixtureRotDeg,
        mount: cat?.mount ?? "floor",
        label: f.label || f.kind,
        fixtureId: f.id,
      }, dragFixtureCheck)
    }
  } else if (tool === "fixture") {
    const modInfo = ROOM_MODULE_SIZES[fixtureKind]
    if (modInfo) {
      const [mw, md, mlbl] = modInfo
      const tr = worldToScreen({ x: currentSnap.pos.x + mw, y: currentSnap.pos.y + md })
      ctx.save()
      ctx.fillStyle = "rgba(230, 51, 18, 0.12)"
      ctx.strokeStyle = "#E63312"
      ctx.setLineDash([5, 3])
      ctx.lineWidth = 1.8
      ctx.fillRect(sp.x, tr.y, tr.x - sp.x, sp.y - tr.y)
      ctx.strokeRect(sp.x, tr.y, tr.x - sp.x, sp.y - tr.y)
      ctx.restore()
      drawTooltip((sp.x + tr.x) * 0.5, tr.y - 12, `${mlbl} (${mw / 10}x${md / 10} cm)`, true)
    } else {
      const catItem = (armedAssetId && assetCatalog.find(a => a.id === armedAssetId)) || assetCatalog.find(a => a.fixtureKind === fixtureKind)
      const [defW, defD] = FIXTURE_DEFAULTS[fixtureKind] ?? [1000, 1000]
      const placed = catItem
        ? snapAssetToArchitecture(doc, currentSnap.pos, catItem, fixtureRotDeg)
        : { pos: currentSnap.pos, rot_deg: fixtureRotDeg, snappedWall: false }
      const cand: FootprintBox = {
        x_mm: placed.pos.x,
        y_mm: placed.pos.y,
        width_mm: catItem?.width_mm ?? defW,
        depth_mm: catItem?.depth_mm ?? defD,
        height_mm: catItem?.height_mm ?? 1000,
        mount_z_mm: catItem?.mount_z_mm ?? 0,
        rot_deg: placed.rot_deg,
        mount: catItem?.mount ?? "floor",
        label: catItem?.name ?? fixtureKind,
      }
      const chk = checkInteriorPlacement(doc, assetCatalog, cand)
      drawFootprintZones2D(cand, chk)
    }
  }

  // Offset parallel wall ghost preview
  if (tool === "offset" && offsetSourceWallId != null) {
    const w = doc.walls.find(x => x.id === offsetSourceWallId)
    const va = w && doc.vertices.find(v => v.id === w.a)
    const vb = w && doc.vertices.find(v => v.id === w.b)
    if (w && va && vb) {
      const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len, ny = dx / len
      const side = (pointerWorld.x - va.pos.x) * nx + (pointerWorld.y - va.pos.y) * ny >= 0 ? 1 : -1
      const ox = Math.round(nx * side * offsetDistMm)
      const oy = Math.round(ny * side * offsetDistMm)
      const ga = worldToScreen({ x: va.pos.x + ox, y: va.pos.y + oy })
      const gb = worldToScreen({ x: vb.pos.x + ox, y: vb.pos.y + oy })
      ctx.save()
      ctx.strokeStyle = "#E63312"
      ctx.lineWidth = Math.max(2, w.thickness_mm * zoom)
      ctx.globalAlpha = 0.25
      ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke()
      ctx.globalAlpha = 1
      ctx.lineWidth = 1.5
      ctx.setLineDash([5, 4])
      ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke()
      drawTooltip((ga.x + gb.x) * 0.5, (ga.y + gb.y) * 0.5 - 16, `OFFSET ${(offsetDistMm / 1000).toFixed(2)} m`)
      ctx.restore()
    }
  }

  // Measure preview
  if (tool === "measure" && measureStart) {
    const a = worldToScreen(measureStart)
    ctx.save()
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 1.6
    ctx.setLineDash([4, 4])
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    const dx = currentSnap.pos.x - measureStart.x
    const dy = currentSnap.pos.y - measureStart.y
    const lenMm = Math.round(Math.hypot(dx, dy))
    drawTooltip((a.x + sp.x) * 0.5, (a.y + sp.y) * 0.5 - 16, `d = ${(lenMm / 1000).toFixed(2)} m (dx:${dx / 10} dy:${dy / 10} cm)`)
    ctx.restore()
  }
}

function drawTooltip(x: number, y: number, text: string, accent = false) {
  ctx.font = '700 10.5px "IBM Plex Mono", Consolas, monospace'
  const w = ctx.measureText(text).width + 14
  ctx.fillStyle = accent ? "#E63312" : "#111111"
  ctx.fillRect(x - w / 2, y - 12, w, 20)
  ctx.fillStyle = "#FFFFFF"
  ctx.textAlign = "center"
  ctx.fillText(text, x, y + 2)
}

let pendingDownload: { url: string; filename: string; sizeText: string; ext: string } | null = null

function closeDownloadModal(cancelled = true) {
  $("download-modal").classList.add("hidden")
  const prevImg = document.getElementById("dl-preview-img") as HTMLImageElement | null
  if (prevImg) prevImg.removeAttribute("src")
  $("dl-preview-wrap").classList.add("hidden")
  if (pendingDownload) {
    const oldUrl = pendingDownload.url
    pendingDownload = null
    setTimeout(() => URL.revokeObjectURL(oldUrl), 1500)
  }
  if (cancelled) setFeedback("Unduhan dibatalkan.")
}

function executePendingDownload() {
  if (!pendingDownload) return
  const fnInput = $<HTMLInputElement>("dl-filename-input")
  const rawName = fnInput.value.trim() || pendingDownload.filename
  const finalName = rawName.includes(".") ? rawName : `${rawName}.${pendingDownload.ext.toLowerCase()}`
  const a = document.createElement("a")
  a.href = pendingDownload.url
  a.download = finalName
  a.click()
  const sz = pendingDownload.sizeText
  closeDownloadModal(false)
  setFeedback(`Mengunduh '${finalName}' (${sz}).`)
}

function downloadBlob(data: Uint8Array | string | Blob, filename: string, mime: string) {
  if (pendingDownload) closeDownloadModal(false)
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime })
  const url = URL.createObjectURL(blob)
  const ext = (filename.split(".").pop() || "FILE").toUpperCase()
  const sizeText = blob.size >= 1024 * 1024
    ? `${(blob.size / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(0.1, blob.size / 1024).toFixed(1)} KB`
  pendingDownload = { url, filename, sizeText, ext }

  $("dl-format-badge").textContent = ext
  $("dl-size-text").textContent = `Ukuran berkas: ${sizeText}`
  const fnInput = $<HTMLInputElement>("dl-filename-input")
  fnInput.value = filename

  const prevWrap = $("dl-preview-wrap")
  const prevImg = document.getElementById("dl-preview-img") as HTMLImageElement | null
  if (prevImg && (mime.startsWith("image/png") || mime.startsWith("image/svg"))) {
    prevImg.src = url
    prevWrap.classList.remove("hidden")
  } else {
    prevWrap.classList.add("hidden")
  }

  $("download-modal").classList.remove("hidden")
  setTimeout(() => $("btn-dl-confirm").focus(), 10)
}

function deleteSelectedEntity() {
  if (multiCount() > 0) {
    runMultiTransform("delete")
    return
  }
  if (selectedCustomSolidId != null) {
    const id = selectedCustomSolidId
    selectedCustomSolidId = null
    runCmd({ DeleteCustomSolid: { solid_id: id } })
    renderCustomSolidsList()
  } else if (selectedOpeningId != null) {
    const id = selectedOpeningId
    selectedOpeningId = null
    runCmd({ DeleteOpening: { opening_id: id } })
  } else if (selectedColumnId != null) {
    const id = selectedColumnId
    selectedColumnId = null
    runCmd({ DeleteColumn: { column_id: id } })
  } else if (selectedNoteId != null) {
    const id = selectedNoteId
    selectedNoteId = null
    runCmd({ DeleteNote: { note_id: id } })
  } else if (selectedManualDimId != null) {
    const id = selectedManualDimId
    selectedManualDimId = null
    runCmd({ DeleteManualDim: { dim_id: id } })
  } else if (selectedMepNodeId != null) {
    const id = selectedMepNodeId
    selectedMepNodeId = null
    runCmd({ DeleteMepNode: { node_id: id } })
  } else if (selectedMepRunId != null) {
    const id = selectedMepRunId
    selectedMepRunId = null
    runCmd({ DeleteMepRun: { run_id: id } })
  } else if (selectedFixtureId != null) {
    const id = selectedFixtureId
    selectedFixtureId = null
    runCmd({ DeleteFixture: { fixture_id: id } })
  } else if (selectedWallId != null) {
    const id = selectedWallId
    selectedWallId = null
    runCmd({ DeleteWall: { wall_id: id } })
  }
}

function commitDynamicInput() {
  const raw = dynamicInput.trim()
  dynamicInput = ""
  if (!raw) return
  if (tool === "wall" && wallAnchor) {
    const dx = currentSnap.pos.x - wallAnchor.x
    const dy = currentSnap.pos.y - wallAnchor.y
    const cursorDeg = Math.hypot(dx, dy) > 1 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0
    const parsed = engine.parseCmd(raw, wallAnchor, cursorDeg)
    if (parsed.ExtendWallTo) {
      const target = parsed.ExtendWallTo.target as PtMm
      if (runCmd({ AddWall: { a: wallAnchor, b: target, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
        wallAnchor = target
      }
    } else if (parsed.Error) {
      setFeedback(parsed.Error.message, true)
    }
  } else if (tool === "rect" && rectStart) {
    const parts = raw.toLowerCase().split(/[x,]/).map(s => Number(s.trim())).filter(n => !Number.isNaN(n) && n > 0)
    if (parts.length === 2) {
      const signX = currentSnap.pos.x >= rectStart.x ? 1 : -1
      const signY = currentSnap.pos.y >= rectStart.y ? 1 : -1
      const b: PtMm = {
        x: rectStart.x + Math.round(parts[0] * 10) * signX,
        y: rectStart.y + Math.round(parts[1] * 10) * signY,
      }
      runCmd({ AddWallRect: { a: rectStart, b, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })
      rectStart = null
      renderToolOptions()
    } else {
      setFeedback("Format ukuran persegi: LebarxPanjang (cm), mis. 300x400", true)
    }
  }
  renderCanvas()
}

function flipSelectedOpening() {
  if (selectedOpeningId == null) return
  const o = doc.openings.find(x => x.id === selectedOpeningId)
  if (!o || !o.kind) return
  let nextKind = o.kind
  if (o.kind.DoorSingle) {
    const { swing_left, swing_out } = o.kind.DoorSingle
    if (!swing_left && !swing_out) nextKind = { DoorSingle: { swing_left: true, swing_out: false } }
    else if (swing_left && !swing_out) nextKind = { DoorSingle: { swing_left: false, swing_out: true } }
    else if (!swing_left && swing_out) nextKind = { DoorSingle: { swing_left: true, swing_out: true } }
    else nextKind = { DoorSingle: { swing_left: false, swing_out: false } }
  } else if (o.kind.DoorDouble) {
    nextKind = { DoorDouble: { swing_out: !o.kind.DoorDouble.swing_out } }
  } else {
    return
  }
  runCmd({
    UpdateOpening: {
      opening_id: o.id,
      offset_mm: o.offset_mm,
      width_mm: o.width_mm,
      height_mm: o.height_mm,
      code: o.code,
      kind: nextKind,
    },
  })
}

function rotateSelectedFixture() {
  if (selectedFixtureId == null) return
  const f = doc.fixtures.find(x => x.id === selectedFixtureId)
  if (!f) return
  const nextRot = (f.rot_deg + 90) % 360
  const cat = resolveCatalogForFixture(f, assetCatalog)
  const eff = effectiveFootprintMm(f, cat)
  const chk = checkInteriorPlacement(doc, assetCatalog, {
    x_mm: f.pos.x,
    y_mm: f.pos.y,
    width_mm: eff.width_mm,
    depth_mm: eff.depth_mm,
    height_mm: cat?.height_mm || 1000,
    mount_z_mm: cat?.mount_z_mm || 0,
    rot_deg: nextRot,
    mount: cat?.mount ?? "floor",
    label: f.label || f.kind,
    fixtureId: f.id,
  }, f.id)
  if (!chk.ok) {
    setFeedback(`AREA MERAH: Tidak bisa memutar '${f.label}', akan menyatu dengan ${chk.collidedLabel}.`, true)
    return
  }
  runCmd({
    MoveFixture: {
      fixture_id: f.id,
      to: f.pos,
      rot_deg: nextRot,
    },
  })
}

function handleCommandLine(raw: string) {
  const lowRaw = raw.trim().toLowerCase()
  if (lowRaw === "autofurnish" || lowRaw === "isi ruang") {
    const rm = snap.rooms.find(r => r.id === selectedRoomId) || snap.rooms[0]
    if (rm) runAutoFurnishForRoom(rm)
    else setFeedback("Pilih atau buat ruang tertutup terlebih dahulu untuk Auto-Furnish.", true)
    return
  }
  if (lowRaw.startsWith("theme ") || lowRaw.startsWith("tema ")) {
    const arg = lowRaw.split(/\s+/)[1] || "tropis_bali"
    const key = arg.includes("trop") || arg.includes("bali")
      ? "tropis_bali"
      : arg.includes("jap")
      ? "japandi"
      : arg.includes("ind")
      ? "industrial"
      : "skandinavia"
    if (runCmd({ ApplyArchTheme: { theme: key } })) {
      applyDocArchStylesToViewer()
      if (is3DVisible()) ensureViewer3dSynced(true)
    }
    return
  }
  if (lowRaw === "present" || lowRaw === "presentasi") {
    setPresentMode3D(true)
    return
  }
  if (lowRaw === "tour" || lowRaw === "tur") {
    setPresentMode3D(true)
    setTimeout(() => toggleFlyTour3D(), 80)
    return
  }
  const anchor = wallAnchor ?? currentSnap.pos
  const cursorDeg = wallAnchor
    ? (Math.atan2(currentSnap.pos.y - wallAnchor.y, currentSnap.pos.x - wallAnchor.x) * 180) / Math.PI
    : 0
  const parsed = engine.parseCmd(raw, anchor, cursorDeg)
  if (parsed.SelectTool) {
    const t = parsed.SelectTool.tool as string
    if (t === "autocol") {
      runCmd({ AutoPlaceColumns: { kind: columnKind, max_span_mm: parsed.SelectTool.param_mm || 3500 } })
      return
    }
    if (t === "door") doorWidthMm = parsed.SelectTool.param_mm
    if (t === "window") winWidthMm = parsed.SelectTool.param_mm
    if (t === "vent") ventWidthMm = parsed.SelectTool.param_mm
    if (t === "offset") offsetDistMm = parsed.SelectTool.param_mm
    setTool(t as Tool)
    setFeedback(`Tool aktif: ${t.toUpperCase()}`)
  } else if (parsed.AddWallSegment) {
    const { a, b } = parsed.AddWallSegment
    if (runCmd({ AddWall: { a, b, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
      setTool("wall")
      wallAnchor = b
    }
  } else if (parsed.ExtendWallTo) {
    const target = parsed.ExtendWallTo.target as PtMm
    const start = wallAnchor ?? { x: 0, y: 0 }
    if (runCmd({ AddWall: { a: start, b: target, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
      wallAnchor = target
    }
  } else if (parsed === "ToggleOrtho") {
    orthoLock = !orthoLock
    syncStatusChips()
  } else if (parsed === "ToggleOsnap") {
    osnapEnabled = !osnapEnabled
    syncStatusChips()
  } else if (parsed === "Undo") {
    doUndo()
  } else if (parsed === "Redo") {
    doRedo()
  } else if (parsed === "Cancel") {
    setTool("select")
    clearSelection()
    setFeedback("Dibatalkan.")
  } else if (parsed.Export) {
    const fmt = parsed.Export.format
    if (fmt === "pdf") triggerExportPdf("A4")
    else if (fmt === "png") triggerExportPng()
    else if (fmt === "svg") triggerExportSvg()
    else if (fmt === "dxf") triggerExportDxf()
    else if (fmt === "csv") triggerExportCsv()
    else if (fmt === "obj") triggerExportObj()
    else if (fmt === "glb") triggerExportGlb()
  } else if (parsed.Error) {
    setFeedback(parsed.Error.message, true)
  }
}

function doUndo() {
  if (undoStack.length === 0) return setFeedback("Tidak ada riwayat Undo.")
  redoStack.push(structuredClone(doc))
  doc = undoStack.pop()!
  recomputeAndRender()
  setFeedback("Undo berhasil.")
}

function doRedo() {
  if (redoStack.length === 0) return setFeedback("Tidak ada riwayat Redo.")
  undoStack.push(structuredClone(doc))
  doc = redoStack.pop()!
  recomputeAndRender()
  setFeedback("Redo berhasil.")
}

function triggerExportPdf(paper: "A4" | "A3") {
  const isEn = getLang() === "en"
  setFeedback(bi(`Membuat Paket Tukang PDF (${paper}) di Blood Wasm...`, `Generating 12-Sheet Construction PDF (${paper}) in Blood Wasm...`))
  const bytes = engine.exportPdf(doc, isEn ? (`${paper}_EN` as "A4_EN" | "A3_EN") : paper)
  downloadBlob(bytes, `ortho-denah-${paper.toLowerCase()}${isEn ? "-en" : ""}.pdf`, "application/pdf")
  setFeedback(bi(`PDF ${paper} selesai (${(bytes.length / 1024).toFixed(1)} KB).`, `PDF ${paper} ready (${(bytes.length / 1024).toFixed(1)} KB).`))
}

function triggerExportPng() {
  setFeedback("Merender PNG HD (SHX Stroke Font) di Blood Wasm...")
  setTimeout(() => {
    const bytes = engine.exportPng(doc, 2000)
    downloadBlob(bytes, "ortho-denah-hd.png", "image/png")
    setFeedback(`PNG HD selesai (${(bytes.length / 1024).toFixed(1)} KB).`)
  }, 20)
}

function triggerExportSvg() {
  const svg = engine.exportSvg(doc)
  downloadBlob(svg, "ortho-denah.svg", "image/svg+xml")
  setFeedback(`SVG selesai (${(svg.length / 1024).toFixed(1)} KB).`)
}

function triggerExportDxf() {
  const dxf = engine.exportDxf(doc)
  downloadBlob(dxf, "ortho-denah.dxf", "application/dxf")
  setFeedback(`DXF R12 selesai (${(dxf.length / 1024).toFixed(1)} KB).`)
}

function triggerExportCsv() {
  const csv = engine.exportCsv(doc)
  downloadBlob(csv, "ortho-rab-boq.csv", "text/csv;charset=utf-8")
  setFeedback(`RAB CSV selesai (${(csv.length / 1024).toFixed(1)} KB), siap buka di Excel/Sheets.`)
}

function triggerExportObj() {
  const obj = engine.exportObj(doc)
  downloadBlob(obj, "ortho-model-3d.obj", "text/plain;charset=utf-8")
  setFeedback(`3D Wavefront OBJ selesai (${(obj.length / 1024).toFixed(1)} KB), siap buka di Blender/SketchUp.`)
}

function triggerExportGlb() {
  const glb = engine.exportGlb(doc)
  downloadBlob(glb, "ortho-model-3d.glb", "model/gltf-binary")
  setFeedback(`3D glTF 2.0 GLB selesai (${(glb.length / 1024).toFixed(1)} KB), siap buka di Blender/3D Viewer.`)
}

function syncStatusChips() {
  const o = $("toggle-ortho")
  o.classList.toggle("active", orthoLock)
  o.innerHTML = `${ico("ortho", 12)}<span>F8 ORTHO: ${orthoLock ? "ON" : "OFF"}</span>`
  const p = $("toggle-polar")
  p.classList.toggle("active", polarLock)
  p.innerHTML = `${ico("polar", 12)}<span>F10 POLAR: ${polarLock ? "ON" : "OFF"}</span>`
  const s = $("toggle-osnap")
  s.classList.toggle("active", osnapEnabled)
  s.innerHTML = `${ico("osnap", 12)}<span>F3 OSNAP: ${osnapEnabled ? "ON" : "OFF"}</span>`
  const g = $("toggle-grid")
  g.classList.toggle("active", showGrid)
  g.innerHTML = `${ico("grid", 12)}<span>GRID: ${showGrid ? "ON" : "OFF"}</span>`

  $("layer-sgrid").classList.toggle("active", showStructGrid)
  $("layer-fond").classList.toggle("active", showFoundation)
  $("layer-roof").classList.toggle("active", showRoofPlan)
  $("layer-rcp").classList.toggle("active", showRcp)
  $("layer-cols").classList.toggle("active", showCols)
  $("layer-mep").classList.toggle("active", showMep)
  $("layer-furn").classList.toggle("active", showFurn)
  $("layer-dims").classList.toggle("active", showDims)
  $("layer-notes").classList.toggle("active", showNotes)
  $("layer-hatch").classList.toggle("active", showHatch)
  $("layer-climate").classList.toggle("active", showClimate)
  $("layer-audit").classList.toggle("active", showAudit)
  const activeCount = [showStructGrid, showFoundation, showRoofPlan, showRcp, showCols, showMep, showFurn, showDims, showNotes, showHatch, showClimate, showAudit].filter(Boolean).length
  const cntEl = document.getElementById("layer-active-count")
  if (cntEl) cntEl.textContent = `${activeCount}/12`
}

function closeContextMenu2D() {
  document.getElementById("ctx-menu-2d")?.classList.add("hidden")
}

function closeAllPopovers() {
  document.querySelectorAll<HTMLElement>(".swiss-popover").forEach(p => p.classList.add("hidden"))
  document.querySelectorAll<HTMLElement>("[aria-expanded='true']").forEach(b => b.setAttribute("aria-expanded", "false"))
  closeContextMenu2D()
}

function focus3DCameraOnRoom(rm: { id: number; name: string; polygon: PtMm[]; centroid: PtMm; elevation_mm?: number }) {
  if (!is3DVisible()) setViewMode("split")
  ensureViewer3dSynced(false)
  if (!viewer3d || rm.polygon.length < 3) return
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of rm.polygon) {
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y
  }
  const baseZ = ((doc.floor_elevation_mm || 0) + (rm.elevation_mm || 0)) * 0.001
  const ex = (x0 + Math.min(420, (x1 - x0) * 0.22)) * 0.001
  const ez = -(y0 + Math.min(420, (y1 - y0) * 0.22)) * 0.001
  const lx = rm.centroid.x * 0.001
  const lz = -rm.centroid.y * 0.001
  active3DCamPreset = `room:${rm.id}`
  viewer3d.focusRoomInterior(ex, baseZ + 1.55, ez, lx, baseZ + 1.25, lz)
  setFeedback(`Kamera 3D fokus ke '${rm.name}'.`)
}

function toggleRoomMezzanineVoid(rm: EvalSnapshot["rooms"][number]) {
  const isVoid = rm.floor_sku === "floor_void"
  const nextSku = isVoid ? "floor_granit_60" : "floor_void"
  const cleanName = rm.name.replace(/^Void\s+/i, "").trim() || "Ruang"
  const nextName = isVoid ? cleanName : (rm.name.toLowerCase().includes("void") ? rm.name : `Void ${cleanName}`)
  runCmd({
    SetRoomMeta: {
      anchor: rm.centroid,
      name: nextName,
      floor_sku: nextSku,
    },
  })
  if (!isVoid) {
    runCmd({ SetRoomCeiling: { anchor: rm.centroid, ceiling_style: "flat" } })
  }
  if (is3DVisible()) ensureViewer3dSynced(true)
  setFeedback(
    isVoid
      ? bi(`'${nextName}' dikembalikan menjadi plat lantai penuh.`, `'${nextName}' restored to full floor slab.`)
      : doc.active_floor > 0
      ? bi(`'${nextName}' dijadikan Void Mezzanine 3D dengan railing kaca otomatis.`, `'${nextName}' converted to 3D Mezzanine Void with automatic glass railing.`)
      : bi(`'${nextName}' ditandai Void. Tambahkan Lantai 2 agar lubang void terlihat menembus antar lantai.`, `'${nextName}' marked as Void. Add Floor 2 so the mezzanine cutout opens between stories.`),
  )
}

function addSkylightToRoom(rm: EvalSnapshot["rooms"][number]) {
  if (!rm.polygon || rm.polygon.length < 3) return
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of rm.polygon) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y
  }
  const rw = Math.max(800, maxX - minX)
  const rd = Math.max(800, maxY - minY)
  const skW = Math.max(700, Math.min(2000, Math.round((rw * 0.44) / 50) * 50))
  const skD = Math.max(700, Math.min(1600, Math.round((rd * 0.44) / 50) * 50))
  let storyH = 3200
  for (const w of doc.walls) {
    if (w.kind !== "SiteBoundary" && (w.height_mm || 0) > storyH) storyH = w.height_mm
  }
  runCmd({
    PlaceCustomSolid: {
      pos: { x: Math.round(rm.centroid.x / 50) * 50, y: Math.round(rm.centroid.y / 50) * 50 },
      width_mm: skW,
      depth_mm: skD,
      height_mm: 180,
      z_mm: storyH - 140,
      rot_deg: 0,
      kind: "Skylight",
      material: "glass",
      color_rgb: 0,
      label: `Skylight ${rm.name}`,
    },
  })
  if (is3DVisible()) ensureViewer3dSynced(true)
  setFeedback(bi(
    `Skylight atap (${(skW / 1000).toFixed(2)} x ${(skD / 1000).toFixed(2)} m) dipasang di '${rm.name}': atap dan plafon otomatis terpotong cahaya.`,
    `Roof skylight (${(skW / 1000).toFixed(2)} x ${(skD / 1000).toFixed(2)} m) added above '${rm.name}' with real roof and ceiling cutout.`,
  ))
}

function openContextMenu2D(clientX: number, clientY: number, wpt: PtMm) {
  const menu = document.getElementById("ctx-menu-2d")
  if (!menu) return
  closeAllPopovers()

  const hitOpId = hitTestOpening(wpt)
  const hitCsId = hitOpId == null ? hitTestCustomSolid(wpt) : null
  const hitFixId = hitOpId == null && hitCsId == null && showFurn ? hitTestFixture(wpt) : null
  const hitWallId = hitOpId == null && hitCsId == null && hitFixId == null ? hitTestWall(wpt) : null
  const hitRoom = hitOpId == null && hitCsId == null && hitFixId == null && hitWallId == null
    ? snap.rooms.find(rm => pointInPoly(wpt, rm.polygon)) ?? null
    : null

  const actions = new Map<string, () => void>()
  const item = (id: string, iconName: Parameters<typeof ico>[0], label: string, fn: () => void, kbd = "", danger = false) => {
    actions.set(id, fn)
    return `<button type="button" class="ctx-item${danger ? " danger" : ""}" role="menuitem" data-ctx-id="${id}"><span class="ctx-item-left">${ico(iconName, 13)}<span>${label}</span></span>${kbd ? `<kbd class="mono">${kbd}</kbd>` : ""}</button>`
  }
  const phaseRow = (targetKind: "wall" | "opening" | "custom_solid", entityId: number, curPhase: string) => {
    const p = curPhase || "New"
    actions.set("ph-new", () => runCmd({ SetEntityPhase: { target_kind: targetKind, entity_id: entityId, phase: "New" } }))
    actions.set("ph-ex", () => runCmd({ SetEntityPhase: { target_kind: targetKind, entity_id: entityId, phase: "Existing" } }))
    actions.set("ph-dm", () => runCmd({ SetEntityPhase: { target_kind: targetKind, entity_id: entityId, phase: "Demolish" } }))
    return `<div class="ctx-div"></div><div class="ctx-pill-row mono" aria-label="Fase Renovasi">
      <button type="button" class="ctx-pill ${p === "New" ? "active" : ""}" data-ctx-id="ph-new">Baru</button>
      <button type="button" class="ctx-pill ${p === "Existing" ? "active" : ""}" data-ctx-id="ph-ex">Eksisting</button>
      <button type="button" class="ctx-pill demo ${p === "Demolish" ? "active" : ""}" data-ctx-id="ph-dm">Bongkar</button>
    </div>`
  }

  let html = ""
  if (hitOpId != null) {
    const op = doc.openings.find(o => o.id === hitOpId)
    if (!op) return
    clearMultiSelection()
    selectEntity("opening", hitOpId, false)
    const k = op.kind as any
    const canFlip = Boolean(k && (k.DoorSingle || k.DoorDouble || k.DoorPivot))
    html += `<div class="ctx-head mono">BUKAAN · ${op.code || `#${op.id}`} (${Math.round(op.width_mm / 10)}x${Math.round(op.height_mm / 10)} cm)</div>`
    if (canFlip) {
      html += item("op-flip", "flip", "Balik Arah Ayun (Flip)", () => {
        let nextKind: any = op.kind
        if (k.DoorSingle) nextKind = { DoorSingle: { swing_left: !k.DoorSingle.swing_left, swing_out: !k.DoorSingle.swing_out } }
        else if (k.DoorDouble) nextKind = { DoorDouble: { swing_out: !k.DoorDouble.swing_out } }
        else if (k.DoorPivot) nextKind = { DoorPivot: { swing_out: !k.DoorPivot.swing_out } }
        runCmd({ UpdateOpening: { opening_id: op.id, offset_mm: op.offset_mm, width_mm: op.width_mm, height_mm: op.height_mm, kind: nextKind } })
      }, "R")
    }
    html += item("op-arch", "window", op.arch_top ? "Nonaktifkan Arch Top" : "Aktifkan Arch Top (Lengkung)", () => {
      runCmd({ SetOpeningArchTop: { opening_id: op.id, arch_top: !op.arch_top } })
    })
    html += item("op-edit", "info", "Edit Ukuran & Jenis Bukaan", () => {
      selectEntity("opening", op.id, true)
    })
    html += phaseRow("opening", op.id, op.phase || "New")
    html += `<div class="ctx-div"></div>`
    html += item("op-del", "trash", "Hapus Bukaan", () => {
      selectedOpeningId = null
      runCmd({ DeleteOpening: { opening_id: op.id } })
    }, "Del", true)
  } else if (hitCsId != null) {
    const cs = (doc.custom_solids || []).find(s => s.id === hitCsId)
    if (!cs) return
    clearMultiSelection()
    selectEntity("custom_solid", hitCsId, false)
    html += `<div class="ctx-head mono">CUSTOM 3D · ${cs.label}</div>`
    const rotCs = (delta: number) => {
      const nextRot = ((cs.rot_deg + delta) % 360 + 360) % 360
      runCmd({ UpdateCustomSolid: { solid_id: cs.id, label: cs.label, kind: cs.kind, pos: cs.pos, z_mm: cs.z_mm, width_mm: cs.width_mm, depth_mm: cs.depth_mm, height_mm: cs.height_mm, rot_deg: nextRot, material: cs.material, color_rgb: cs.color_rgb } })
    }
    html += item("cs-rot90", "rotate", "Putar +90°", () => rotCs(90), "R")
    html += item("cs-rot45", "rotate", "Putar +45°", () => rotCs(45))
    html += item("cs-dup", "copy", "Duplikat (+60 cm)", () => {
      runCmd({ PlaceCustomSolid: { label: cs.label, kind: cs.kind, pos: { x: cs.pos.x + 600, y: cs.pos.y }, z_mm: cs.z_mm, width_mm: cs.width_mm, depth_mm: cs.depth_mm, height_mm: cs.height_mm, rot_deg: cs.rot_deg, material: cs.material, color_rgb: cs.color_rgb } })
    })
    html += item("cs-edit", "info", "Edit Properti Custom 3D", () => selectEntity("custom_solid", cs.id, true))
    html += phaseRow("custom_solid", cs.id, cs.phase || "New")
    html += `<div class="ctx-div"></div>`
    html += item("cs-del", "trash", "Hapus Objek Custom", () => {
      selectedCustomSolidId = null
      runCmd({ DeleteCustomSolid: { solid_id: cs.id } })
    }, "Del", true)
  } else if (hitFixId != null) {
    const f = doc.fixtures.find(x => x.id === hitFixId)
    if (!f) return
    clearMultiSelection()
    selectEntity("fixture", hitFixId, false)
    const cat = resolveCatalogForFixture(f, assetCatalog)
    const eff = effectiveFootprintMm(f, cat)
    const rotFix = (delta: number) => {
      const nRot = ((f.rot_deg + delta) % 360 + 360) % 360
      const chk = checkInteriorPlacement(doc, assetCatalog, {
        x_mm: f.pos.x, y_mm: f.pos.y, width_mm: eff.width_mm, depth_mm: eff.depth_mm,
        height_mm: cat?.height_mm || 1000, mount_z_mm: cat?.mount_z_mm || 0, rot_deg: nRot,
        mount: cat?.mount ?? "floor", label: f.label || f.kind, fixtureId: f.id,
      }, f.id)
      if (!chk.ok) {
        setFeedback(`AREA MERAH: Tidak bisa putar, bertabrakan dengan ${chk.collidedLabel}.`, true)
        return
      }
      runCmd({ MoveFixture: { fixture_id: f.id, to: f.pos, rot_deg: nRot } })
    }
    html += `<div class="ctx-head mono">ASET 1:1 · ${f.label || f.kind}</div>`
    html += item("fx-r90", "rotate", "Putar +90°", () => rotFix(90), "R")
    html += item("fx-r45", "rotate", "Putar +45°", () => rotFix(45))
    html += item("fx-dup", "copy", "Duplikat di Ruang Kosong", () => {
      const stepX = Math.max(600, eff.width_mm + 120)
      const stepY = Math.max(600, eff.depth_mm + 120)
      const candidates: PtMm[] = [
        { x: f.pos.x + stepX, y: f.pos.y }, { x: f.pos.x - stepX, y: f.pos.y },
        { x: f.pos.x, y: f.pos.y + stepY }, { x: f.pos.x, y: f.pos.y - stepY },
      ]
      let chosen: PtMm | null = null
      for (const cPos of candidates) {
        const chk = checkInteriorPlacement(doc, assetCatalog, {
          x_mm: cPos.x, y_mm: cPos.y, width_mm: eff.width_mm, depth_mm: eff.depth_mm,
          height_mm: cat?.height_mm || 1000, mount_z_mm: cat?.mount_z_mm || 0, rot_deg: f.rot_deg,
          mount: cat?.mount ?? "floor", label: f.label || f.kind,
        })
        if (chk.ok) { chosen = cPos; break }
      }
      if (!chosen) { setFeedback("AREA MERAH: Tidak ada ruang kosong di sekitar untuk duplikasi.", true); return }
      const prevMax = doc.fixtures.reduce((m, x) => Math.max(m, x.id), 0)
      const r = engine.apply(doc, { PlaceFixture: { pos: chosen, width_mm: f.width_mm, depth_mm: f.depth_mm, rot_deg: f.rot_deg, label: f.label, kind: f.kind } })
      if (!r.ok) return
      let nd = normalizeDoc(r.doc)
      if (f.asset_id) {
        const added = nd.fixtures.find(x => x.id > prevMax)
        if (added) {
          const ar = engine.apply(nd, { SetFixtureAsset: { fixture_id: added.id, asset_id: f.asset_id } })
          if (ar.ok) nd = normalizeDoc(ar.doc)
        }
      }
      commitDoc(nd, `AREA HIJAU: '${f.label || f.kind}' diduplikasi 1:1.`)
    })
    html += item("fx-edit", "info", "Edit Properti Aset", () => selectEntity("fixture", f.id, true))
    html += `<div class="ctx-div"></div>`
    html += item("fx-del", "trash", "Hapus Objek", () => {
      selectedFixtureId = null
      runCmd({ DeleteFixture: { fixture_id: f.id } })
    }, "Del", true)
  } else if (hitWallId != null) {
    const w = doc.walls.find(x => x.id === hitWallId)
    if (!w) return
    clearMultiSelection()
    selectEntity("wall", hitWallId, false)
    const va = doc.vertices.find(v => v.id === w.a)
    const vb = doc.vertices.find(v => v.id === w.b)
    const wLen = va && vb ? Math.hypot(vb.pos.x - va.pos.x, vb.pos.y - va.pos.y) : 1000
    const placeOnWall = (widthMm: number, heightMm: number, kindObj: any) => {
      if (!va || !vb || wLen < widthMm + 120) {
        setFeedback(`Dinding terlalu pendek (${Math.round(wLen / 10)} cm) untuk bukaan ${Math.round(widthMm / 10)} cm.`, true)
        return
      }
      const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
      const t = Math.max(0, Math.min(1, ((wpt.x - va.pos.x) * dx + (wpt.y - va.pos.y) * dy) / (wLen * wLen)))
      const rawOff = Math.round(t * wLen - widthMm * 0.5)
      const offsetMm = Math.max(80, Math.min(Math.round(wLen - widthMm - 80), Math.round(rawOff / 50) * 50))
      runCmd({ PlaceOpening: { wall_id: w.id, offset_mm: offsetMm, width_mm: widthMm, height_mm: heightMm, kind: kindObj } })
    }
    html += `<div class="ctx-head mono">DINDING #${w.id} · ${(wLen / 1000).toFixed(2)} m</div>`
    html += item("w-len", "layerDim", "Ubah Panjang Presisi (cm)", () => {
      const mScreen = va && vb ? worldToScreen({ x: (va.pos.x + vb.pos.x) * 0.5, y: (va.pos.y + vb.pos.y) * 0.5 }) : { x: 300, y: 200 }
      openDimInlineEditor({ wallId: w.id, lenMm: Math.round(wLen), cx: mScreen.x, cy: mScreen.y, hw: 26, hh: 10 })
    })
    const isCurved = Math.abs(w.arc_bulge_mm || 0) >= 10
    html += item("w-arc", "fillet", isCurved ? "Luruskan Dinding Lengkung" : "Lengkungkan Dinding (+60 cm)", () => {
      runCmd({ SetWallArc: { wall_id: w.id, bulge_mm: isCurved ? 0 : 600 } })
    })
    html += `<div class="ctx-div"></div>`
    html += item("w-door", "door", "Pasang Pintu Tunggal (90 cm)", () => placeOnWall(900, 2100, { DoorSingle: { swing_left: false, swing_out: false } }), "D")
    html += item("w-win", "window", "Pasang Jendela Kaca (120 cm)", () => placeOnWall(1200, 1200, { Window: { sill_mm: 900 } }), "J")
    html += item("w-bifold", "door", "Pasang Pintu Lipat Taman (240 cm)", () => placeOnWall(2400, 2150, "DoorBifold"))
    html += item("w-pivot", "door", "Pasang Pintu Pivot Utama (150 cm)", () => placeOnWall(1500, 2200, { DoorPivot: { swing_out: false } }))
    const placeMillworkOnWall = (kind: MillworkKind, depthMm: number, heightMm: number, lbl: string) => {
      if (!va || !vb) return
      const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
      const len = Math.max(800, Math.min(8000, Math.round((wLen - 180) / 50) * 50))
      const ux = dx / (wLen || 1), uy = dy / (wLen || 1)
      const nx = -uy, ny = ux
      // Offset inward toward the room side of the click point
      const mx = (va.pos.x + vb.pos.x) * 0.5, my = (va.pos.y + vb.pos.y) * 0.5
      const side = ((wpt.x - mx) * nx + (wpt.y - my) * ny) >= 0 ? 1 : -1
      const shift = w.thickness_mm * 0.5 + depthMm * 0.5 + 10
      const rotDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
      runCmd({
        PlaceMillwork: {
          pos: { x: Math.round(mx + nx * side * shift), y: Math.round(my + ny * side * shift) },
          length_mm: len,
          depth_mm: depthMm,
          height_mm: heightMm,
          rot_deg: side > 0 ? rotDeg : (rotDeg + 180) % 360,
          kind,
          finish: "HplOak",
          has_upper: kind === "KitchenSet",
          label: `${lbl} ${(len / 1000).toFixed(1)}m`,
        },
      })
    }
    html += `<div class="ctx-div"></div>`
    html += item("w-mw-kit", "millwork", `Pasang Kitchen Set di Dinding (${(Math.max(800, wLen - 180) / 1000).toFixed(1)}m)`, () => placeMillworkOnWall("KitchenSet", 600, 2400, "Kitchen Set"))
    html += item("w-mw-ward", "millwork", `Pasang Wardrobe Plafon Penuh (${(Math.max(800, wLen - 180) / 1000).toFixed(1)}m)`, () => placeMillworkOnWall("Wardrobe", 600, 2800, "Wardrobe Built-In"))
    html += item("w-mw-tv", "millwork", `Pasang Backdrop TV Fluted (${(Math.max(800, wLen - 180) / 1000).toFixed(1)}m)`, () => placeMillworkOnWall("TvBackdrop", 420, 2600, "Backdrop TV"))
    html += `<div class="ctx-div"></div>`
    html += item("w-offs", "offset", "Offset Dinding Sejajar", () => {
      setTool("offset")
      offsetSourceWallId = w.id
      renderToolOptions()
      setFeedback(`Offset Dinding #${w.id}: klik sisi tujuan di kanvas 2D.`)
    }, "O")
    html += item("w-edit", "brush3d", "Ganti Material & Cat Dinding", () => selectEntity("wall", w.id, true))
    html += phaseRow("wall", w.id, w.phase || "New")
    html += `<div class="ctx-div"></div>`
    html += item("w-del", "trash", "Hapus Dinding", () => {
      selectedWallId = null
      runCmd({ DeleteWall: { wall_id: w.id } })
    }, "Del", true)
  } else if (hitRoom) {
    clearMultiSelection()
    selectEntity("room", hitRoom.id, false)
    html += `<div class="ctx-head mono">RUANG · ${hitRoom.name} (${(hitRoom.area_mm2 / 1e6).toFixed(2)} m2)</div>`
    html += item("rm-edit", "info", bi("Edit Nama & Material Lantai", "Edit Name & Floor Finish"), () => selectEntity("room", hitRoom.id, true))
    html += item("rm-furn", "interior", bi("Isi Ruang Otomatis (Auto-Furnish 1:1)", "Auto-Furnish Room (1:1 Assets)"), () => runAutoFurnishForRoom(hitRoom))
    html += item("rm-3d", "view3d", bi("Fokus Kamera 3D ke Ruang Ini", "Focus 3D Camera Inside Room"), () => focus3DCameraOnRoom(hitRoom))
    const isVoidRm = hitRoom.floor_sku === "floor_void"
    html += item("rm-void", "floors", isVoidRm ? bi("Kembalikan ke Lantai Penuh", "Restore Full Floor Slab") : bi("Jadikan Void / Mezzanine (1-Klik)", "Convert to Void / Mezzanine (1-Click)"), () => toggleRoomMezzanineVoid(hitRoom))
    html += item("rm-sky", "sun", bi("+ Pasang Skylight Atap Nyata", "+ Add Real Roof Skylight Cutout"), () => addSkylightToRoom(hitRoom))
    const curCeil = hitRoom.ceiling_style || doc.ceiling_style || "drop_cove"
    actions.set("rm-ceil-drop", () => { runCmd({ SetRoomCeiling: { anchor: hitRoom.centroid, ceiling_style: "drop_cove" } }); if (is3DVisible()) ensureViewer3dSynced(true) })
    actions.set("rm-ceil-cof", () => { runCmd({ SetRoomCeiling: { anchor: hitRoom.centroid, ceiling_style: "coffered" } }); if (is3DVisible()) ensureViewer3dSynced(true) })
    actions.set("rm-ceil-wood", () => { runCmd({ SetRoomCeiling: { anchor: hitRoom.centroid, ceiling_style: "wood" } }); if (is3DVisible()) ensureViewer3dSynced(true) })
    actions.set("rm-ceil-flat", () => { runCmd({ SetRoomCeiling: { anchor: hitRoom.centroid, ceiling_style: "flat" } }); if (is3DVisible()) ensureViewer3dSynced(true) })
    html += `<div class="ctx-div"></div><div class="ctx-pill-row mono" aria-label="Desain plafon ruang">
      <button type="button" class="ctx-pill ${curCeil === "drop_cove" ? "active" : ""}" data-ctx-id="rm-ceil-drop">Drop+LED</button>
      <button type="button" class="ctx-pill ${curCeil === "coffered" ? "active" : ""}" data-ctx-id="rm-ceil-cof">Coffered</button>
      <button type="button" class="ctx-pill ${curCeil === "wood" ? "active" : ""}" data-ctx-id="rm-ceil-wood">Kayu</button>
      <button type="button" class="ctx-pill ${curCeil === "flat" ? "active" : ""}" data-ctx-id="rm-ceil-flat">Rata</button>
    </div>`
    html += `<div class="ctx-div"></div>`
    html += item("rm-pin", "pin", "Tambah Pin Review di Titik Ini", () => {
      pendingPinPos = { ...wpt }
      $("pin-pop-coords").textContent = `PIN REVIEW #${reviewPins.length + 1} · X:${(wpt.x / 10).toFixed(0)} Y:${(wpt.y / 10).toFixed(0)} cm`
      const authEl = $<HTMLInputElement>("pin-author")
      if (!authEl.value.trim()) authEl.value = readOnlyShareMode ? "Klien" : "Arsitek"
      const txtEl = $<HTMLInputElement>("pin-text")
      txtEl.value = ""
      $("review-pin-popover").classList.remove("hidden")
      setTimeout(() => txtEl.focus(), 10)
    })
  } else {
    html += `<div class="ctx-head mono">KANVAS 2D · ${(wpt.x / 1000).toFixed(2)}, ${(wpt.y / 1000).toFixed(2)} m</div>`
    html += item("cv-fit", "fit", "Pas ke Layar (Fit View)", () => fitToView(), "Z")
    html += item("cv-rep", "refresh", `Ulangi Alat (${lastUsedDrawTool.toUpperCase()})`, () => setTool(lastUsedDrawTool))
    html += item("cv-undo", "undo", "Undo", () => doUndo(), "Ctrl+Z")
    html += item("cv-redo", "redo", "Redo", () => doRedo(), "Ctrl+Y")
    html += `<div class="ctx-div"></div>`
    html += item("cv-wall", "housePlan", "Gambar Dinding Berantai", () => setTool("wall"), "W")
    html += item("cv-rect", "autoGrid", "Buat Ruang Persegi (REC)", () => setTool("rect"), "B")
    html += item("cv-col", "layerCol", "Auto-Pasang Kolom Struktur", () => runCmd({ AutoPlaceColumns: { kind: columnKind, max_span_mm: 3500 } }))
    actions.set("tg-grid", () => { showGrid = !showGrid; syncStatusChips(); renderCanvas() })
    actions.set("tg-ortho", () => { orthoLock = !orthoLock; if (orthoLock) polarLock = false; syncStatusChips() })
    actions.set("tg-osnap", () => { osnapEnabled = !osnapEnabled; syncStatusChips() })
    html += `<div class="ctx-div"></div><div class="ctx-pill-row mono" aria-label="Toggle cepat">
      <button type="button" class="ctx-pill ${showGrid ? "active" : ""}" data-ctx-id="tg-grid">Grid</button>
      <button type="button" class="ctx-pill ${orthoLock ? "active" : ""}" data-ctx-id="tg-ortho">Ortho</button>
      <button type="button" class="ctx-pill ${osnapEnabled ? "active" : ""}" data-ctx-id="tg-osnap">Osnap</button>
    </div>`
  }

  menu.innerHTML = html
  menu.classList.remove("hidden")
  const wrap = menu.parentElement
  const wr = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
  const mw = menu.offsetWidth || 256
  const mh = menu.offsetHeight || 220
  const left = Math.max(8, Math.min(wr.width - mw - 8, clientX - wr.left))
  const top = Math.max(8, Math.min(wr.height - mh - 8, clientY - wr.top))
  menu.style.left = `${left}px`
  menu.style.top = `${top}px`

  menu.querySelectorAll<HTMLButtonElement>("[data-ctx-id]").forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation()
      const fn = actions.get(btn.dataset.ctxId || "")
      closeContextMenu2D()
      fn?.()
    }
  })
}

function bindEvents() {
  window.addEventListener("resize", () => {
    renderCanvas()
    if (is3DVisible()) viewer3d?.render()
  })
  document.addEventListener("click", e => {
    const tgt = e.target as HTMLElement | null
    if (!tgt?.closest(".popover-anchor") && !tgt?.closest("#ctx-menu-2d")) closeAllPopovers()
  })
  const wirePopover = (btnId: string, popId: string, autoCloseOnItem = true) => {
    const btn = document.getElementById(btnId)
    const pop = document.getElementById(popId)
    if (!btn || !pop) return
    btn.onclick = ev => {
      ev.stopPropagation()
      const wasHidden = pop.classList.contains("hidden")
      closeAllPopovers()
      if (wasHidden) {
        pop.classList.remove("hidden")
        btn.setAttribute("aria-expanded", "true")
      }
    }
    if (autoCloseOnItem) {
      pop.querySelectorAll<HTMLButtonElement>("button.pop-menu-item").forEach(item => {
        item.addEventListener("click", () => closeAllPopovers())
      })
    }
  }
  wirePopover("btn-menu-file", "menu-file-pop", true)
  wirePopover("btn-menu-export", "menu-export-pop", true)
  wirePopover("btn-menu-layers", "menu-layers-pop", false)

  canvas.addEventListener("contextmenu", e => {
    e.preventDefault()
    // If the user just dragged with right-click to pan the 2D/ISO camera, do not open menu or reset tools!
    if (performance.now() - lastRightDragPanMs < 260) return
    if (viewMode === "iso" || viewMode === "elev") return
    // Fast AutoCAD cancel when mid-chain drawing
    if (tool === "wall" && wallAnchor) {
      wallAnchor = null
      setFeedback("Rantai dinding selesai.")
      renderCanvas()
      return
    }
    if (rectStart != null || offsetSourceWallId != null || dimStart != null || measureStart != null || mepRunStart != null) {
      rectStart = null
      offsetSourceWallId = null
      dimStart = null
      measureStart = null
      mepRunStart = null
      renderToolOptions()
      renderCanvas()
      setFeedback("Aksi gambar dibatalkan.")
      return
    }
    const r = canvas.getBoundingClientRect()
    const wpt = screenToWorld(e.clientX - r.left, e.clientY - r.top)
    openContextMenu2D(e.clientX, e.clientY, wpt)
  })

  // Block browser middle-click autoscroll on canvas at capture phase (Windows Chrome/Edge/WebView)
  window.addEventListener("mousedown", e => {
    if (e.button === 1 && e.target === canvas) e.preventDefault()
  }, { capture: true })

  canvas.addEventListener("auxclick", e => {
    if (e.button === 1 || e.button === 2) e.preventDefault()
  })

  let lastTrackpadPanMs = 0
  let touchPinchState: { mx: number; my: number; dist: number } | null = null

  const startCanvasPan = (clientX: number, clientY: number, button: number, pointerId: number | null = null) => {
    closeContextMenu2D()
    panning = true
    panButton = button
    panMovedPx = 0
    panLast = { x: clientX, y: clientY }
    panPointerId = pointerId
    canvas.style.cursor = "grabbing"
    if (pointerId != null && typeof canvas.setPointerCapture === "function") {
      try { canvas.setPointerCapture(pointerId) } catch {}
    }
  }

  const moveCanvasPan = (clientX: number, clientY: number) => {
    if (!panning || viewMode === "elev") return
    const dx = clientX - panLast.x
    const dy = clientY - panLast.y
    if (dx === 0 && dy === 0) return
    panMovedPx += Math.hypot(dx, dy)
    if (viewMode === "iso") {
      isoPanX += dx
      isoPanY += dy
    } else {
      camX += dx
      camY += dy
    }
    panLast = { x: clientX, y: clientY }
    renderCanvas()
  }

  const endCanvasPan = () => {
    if (!panning) return
    if (panButton === 2 && panMovedPx > 4) {
      lastRightDragPanMs = performance.now()
    }
    if (panPointerId != null && typeof canvas.releasePointerCapture === "function") {
      try {
        if (canvas.hasPointerCapture(panPointerId)) canvas.releasePointerCapture(panPointerId)
      } catch {}
    }
    panning = false
    panPointerId = null
    panButton = -1
    canvas.style.cursor = spaceHeld ? "grab" : ""
  }

  // Pointer-capture pan for middle-click (scroll press), right-click drag, and Space+drag in 2D / Split / ISO
  canvas.addEventListener("pointerdown", e => {
    if (viewMode === "elev") return
    if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceHeld)) {
      e.preventDefault()
      startCanvasPan(e.clientX, e.clientY, e.button, e.pointerId)
    }
  }, { capture: true })

  canvas.addEventListener("pointermove", e => {
    if (!panning) return
    if (panPointerId != null && e.pointerId !== panPointerId) return
    e.preventDefault()
    moveCanvasPan(e.clientX, e.clientY)
  })

  canvas.addEventListener("pointerup", e => {
    if (panning && (panPointerId == null || e.pointerId === panPointerId)) {
      endCanvasPan()
    }
  })

  canvas.addEventListener("pointercancel", () => {
    if (panning) endCanvasPan()
  })

  canvas.addEventListener("lostpointercapture", () => {
    if (panning) endCanvasPan()
  })

  canvas.addEventListener("wheel", e => {
    e.preventDefault()
    if (viewMode === "elev") return

    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top

    // 1. Pinch-to-Zoom on laptop Precision Touchpad / macOS Trackpad (Ctrl+Wheel)
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.max(0.75, Math.min(1.35, Math.exp(-e.deltaY * 0.01)))
      if (viewMode === "iso") {
        isoZoom = Math.max(0.015, Math.min(0.18, isoZoom * factor))
      } else {
        const before = screenToWorld(sx, sy)
        zoom = Math.max(0.012, Math.min(0.45, zoom * factor))
        camX = sx - before.x * zoom
        camY = sy + before.y * zoom
      }
      renderCanvas()
      return
    }

    // 2. Two-finger Laptop Touchpad Pan vs Notched Mouse Scroll Wheel Zoom
    const absX = Math.abs(e.deltaX)
    const absY = Math.abs(e.deltaY)
    const now = performance.now()
    const isNotchedMouse =
      e.deltaMode !== 0 ||
      (absX === 0 && absY >= 96 && Number.isInteger(e.deltaY) && (absY % 100 === 0 || absY % 120 === 0 || absY % 125 === 0 || absY % 150 === 0))
    const isTrackpadPan =
      absX > 0 ||
      (e.deltaMode === 0 && (!isNotchedMouse || now - lastTrackpadPanMs < 260))

    if (isTrackpadPan) {
      lastTrackpadPanMs = now
      if (viewMode === "iso") {
        isoPanX -= e.deltaX
        isoPanY -= e.deltaY
      } else {
        camX -= e.deltaX
        camY -= e.deltaY
      }
      renderCanvas()
      return
    }

    // 3. Discrete Mouse Scroll Wheel -> Zoom around cursor
    if (viewMode === "iso") {
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
      isoZoom = Math.max(0.015, Math.min(0.18, isoZoom * factor))
      renderCanvas()
      return
    }
    const before = screenToWorld(sx, sy)
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14
    zoom = Math.max(0.012, Math.min(0.45, zoom * factor))
    camX = sx - before.x * zoom
    camY = sy + before.y * zoom
    renderCanvas()
  }, { passive: false })

  // Direct 2-finger touch pan & pinch-to-zoom on touchscreen laptops / tablets
  canvas.addEventListener("touchstart", e => {
    if (e.touches.length === 2 && viewMode !== "elev") {
      e.preventDefault()
      const t0 = e.touches[0], t1 = e.touches[1]
      touchPinchState = {
        mx: (t0.clientX + t1.clientX) * 0.5,
        my: (t0.clientY + t1.clientY) * 0.5,
        dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
      }
    }
  }, { passive: false })

  canvas.addEventListener("touchmove", e => {
    if (e.touches.length === 2 && touchPinchState && viewMode !== "elev") {
      e.preventDefault()
      const t0 = e.touches[0], t1 = e.touches[1]
      const mx = (t0.clientX + t1.clientX) * 0.5
      const my = (t0.clientY + t1.clientY) * 0.5
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)
      const dx = mx - touchPinchState.mx
      const dy = my - touchPinchState.my
      if (viewMode === "iso") {
        isoPanX += dx
        isoPanY += dy
        if (touchPinchState.dist > 10 && dist > 10) {
          isoZoom = Math.max(0.015, Math.min(0.18, isoZoom * (dist / touchPinchState.dist)))
        }
      } else {
        camX += dx
        camY += dy
        if (touchPinchState.dist > 10 && dist > 10) {
          const r = canvas.getBoundingClientRect()
          const sx = mx - r.left
          const sy = my - r.top
          const before = screenToWorld(sx, sy)
          zoom = Math.max(0.012, Math.min(0.45, zoom * (dist / touchPinchState.dist)))
          camX = sx - before.x * zoom
          camY = sy + before.y * zoom
        }
      }
      touchPinchState = { mx, my, dist }
      renderCanvas()
    }
  }, { passive: false })

  canvas.addEventListener("touchend", e => {
    if (e.touches.length < 2) touchPinchState = null
  })

  canvas.addEventListener("mousedown", e => {
    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    highlightPoint = null

    if (viewMode === "elev") return
    if (viewMode === "iso") {
      if (e.button === 0) {
        isoOrbiting = true
        panLast = { x: e.clientX, y: e.clientY }
      } else if (e.button === 1 || e.button === 2) {
        e.preventDefault()
        if (!panning) startCanvasPan(e.clientX, e.clientY, e.button, null)
      }
      return
    }

    if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceHeld)) {
      e.preventDefault()
      if (!panning) startCanvasPan(e.clientX, e.clientY, e.button, null)
      return
    }
    if (e.button !== 0) return

    const worldPt = currentSnap.pos

    // Client / Architect Review Pin Placement Mode (works in BOTH Read-Only & Edit mode!)
    if (reviewPinMode) {
      pendingPinPos = screenToWorld(sx, sy)
      $("pin-pop-coords").textContent = `PIN REVIEW #${reviewPins.length + 1} · X:${(pendingPinPos.x / 10).toFixed(0)} Y:${(pendingPinPos.y / 10).toFixed(0)} cm`
      const authEl = $<HTMLInputElement>("pin-author")
      if (!authEl.value.trim()) authEl.value = readOnlyShareMode ? "Klien" : "Arsitek"
      const txtEl = $<HTMLInputElement>("pin-text")
      txtEl.value = ""
      $("review-pin-popover").classList.remove("hidden")
      setTimeout(() => txtEl.focus(), 10)
      return
    }

    // Custom 3D Solid Click-to-Place Mode (#076)
    if (placingCustomSolidMode && is2DVisible()) {
      placeCustomSolidAt(worldPt)
      return
    }

    if (tool === "select") {
      closeDimInlineEditor()
      // -2. Clickable 2D Wall Dimension Labels (Click to Type New Wall Length in cm, #068)
      if (showDims && !e.shiftKey && !readOnlyShareMode) {
        const dimHit = clickableDimHits.find(h => Math.abs(sx - h.cx) <= h.hw + 2 && Math.abs(sy - h.cy) <= h.hh + 2)
        if (dimHit) {
          clearMultiSelection()
          selectEntity("wall", dimHit.wallId, false)
          openDimInlineEditor(dimHit)
          return
        }
      }
      // -1. Interactive Draggable Section Cut Markers (A-A red badges & B-B blue badges)
      if (showNotes && snap.elevation && !e.shiftKey && !readOnlyShareMode) {
        const b = snap.bounds
        const cutY = snap.elevation.section_aa?.cut_y_mm
        const cutX = snap.elevation.section_bb?.cut_y_mm
        if (typeof cutY === "number") {
          const a0 = worldToScreen({ x: b.min_x - 650, y: cutY })
          const a1 = worldToScreen({ x: b.max_x + 650, y: cutY })
          if (Math.hypot(a0.x - sx, a0.y - sy) <= 13 || Math.hypot(a1.x - sx, a1.y - sy) <= 13) {
            draggingSectionCut = "aa"
            dragInitialDoc = structuredClone(doc)
            dragMoved = false
            return
          }
        }
        if (typeof cutX === "number") {
          const b0 = worldToScreen({ x: cutX, y: b.min_y - 650 })
          const b1 = worldToScreen({ x: cutX, y: b.max_y + 650 })
          if (Math.hypot(b0.x - sx, b0.y - sy) <= 13 || Math.hypot(b1.x - sx, b1.y - sy) <= 13) {
            draggingSectionCut = "bb"
            dragInitialDoc = structuredClone(doc)
            dragMoved = false
            return
          }
        }
      }
      // 0. Selected Opening interactive Slide / Width-Resize Grips
      if (selectedOpeningId != null && !e.shiftKey) {
        const op = snap.opening_renders.find(x => x.opening_id === selectedOpeningId)
        if (op) {
          const p0 = worldToScreen(op.p_start)
          const p1 = worldToScreen(op.p_end)
          const pm = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 }
          if (Math.hypot(p0.x - sx, p0.y - sy) <= 9) {
            draggingOpeningId = op.opening_id; draggingOpeningHandle = "start"
            dragInitialDoc = structuredClone(doc); dragMoved = false; return
          }
          if (Math.hypot(p1.x - sx, p1.y - sy) <= 9) {
            draggingOpeningId = op.opening_id; draggingOpeningHandle = "end"
            dragInitialDoc = structuredClone(doc); dragMoved = false; return
          }
          if (Math.hypot(pm.x - sx, pm.y - sy) <= 10) {
            draggingOpeningId = op.opening_id; draggingOpeningHandle = "slide"
            dragInitialDoc = structuredClone(doc); dragMoved = false; return
          }
        }
      }
      // 1. Vertex grip drag (with clean Undo snapshot) & Polygon Lot corner grips (#101)
      if (!e.shiftKey) {
        if (doc.lot_polygon && doc.lot_polygon.length >= 3 && !readOnlyShareMode) {
          for (let li = 0; li < doc.lot_polygon.length; li++) {
            const ls = worldToScreen(doc.lot_polygon[li])
            if (Math.hypot(ls.x - sx, ls.y - sy) <= 10) {
              draggingLotVertexIdx = li
              dragInitialDoc = structuredClone(doc)
              dragMoved = false
              return
            }
          }
        }
        for (const v of doc.vertices) {
          const vs = worldToScreen(v.pos)
          if (Math.hypot(vs.x - sx, vs.y - sy) <= 10) {
            draggingVertexId = v.id
            dragInitialDoc = structuredClone(doc)
            dragMoved = false
            return
          }
        }
      }
      // 2. Column, Note, Manual Dim, Opening selection (+ Shift+Click multi-select!)
      if (showCols) {
        const hitCol = hitTestColumn(pointerWorld)
        if (hitCol != null) {
          if (e.shiftKey) {
            if (multiColumns.has(hitCol)) multiColumns.delete(hitCol); else multiColumns.add(hitCol)
            renderToolOptions(); renderCanvas(); return
          }
          clearMultiSelection()
          selectEntity("column", hitCol, false); setFeedback(`Kolom #${hitCol} dipilih (tekan Del untuk hapus).`); return
        }
      }
      if (showNotes) {
        const hitNote = hitTestNote(pointerWorld)
        if (hitNote != null) {
          if (e.shiftKey) {
            if (multiNotes.has(hitNote)) multiNotes.delete(hitNote); else multiNotes.add(hitNote)
            renderToolOptions(); renderCanvas(); return
          }
          clearMultiSelection()
          selectEntity("note", hitNote, false); setFeedback(`Catatan #${hitNote} dipilih (tekan Del untuk hapus).`); return
        }
      }
      if (showDims) {
        const hitDim = hitTestManualDim(pointerWorld)
        if (hitDim != null) { clearMultiSelection(); selectEntity("dim", hitDim, false); setFeedback(`Dimensi #${hitDim} dipilih (tekan Del untuk hapus).`); return }
      }
      if (showMep) {
        const hitMn = hitTestMepNode(pointerWorld)
        if (hitMn != null) {
          if (e.shiftKey) {
            if (multiMepNodes.has(hitMn)) multiMepNodes.delete(hitMn); else multiMepNodes.add(hitMn)
            renderToolOptions(); renderCanvas(); return
          }
          clearMultiSelection()
          selectEntity("mep_node", hitMn, false); setFeedback(`Titik MEP #${hitMn} dipilih (tekan Del untuk hapus).`); return
        }
        const hitMr = hitTestMepRun(pointerWorld)
        if (hitMr != null) { clearMultiSelection(); selectEntity("mep_run", hitMr, false); setFeedback(`Jalur MEP #${hitMr} dipilih (tekan Del untuk hapus).`); return }
      }
      const hitOp = hitTestOpening(pointerWorld)
      if (hitOp != null) {
        clearMultiSelection()
        selectEntity("opening", hitOp)
        draggingOpeningId = hitOp
        draggingOpeningHandle = "slide"
        dragInitialDoc = structuredClone(doc)
        dragMoved = false
        return
      }
      // 2b. Custom 3D Solid selection + direct drag (#076)
      const hitCs = hitTestCustomSolid(pointerWorld)
      if (hitCs != null && !e.shiftKey) {
        clearMultiSelection()
        selectEntity("custom_solid", hitCs)
        draggingCustomSolidId = hitCs
        dragInitialDoc = structuredClone(doc)
        dragMoved = false
        return
      }
      // 3. Fixture selection + direct drag (with clean Undo snapshot)
      if (showFurn) {
        const hitFix = hitTestFixture(pointerWorld)
        if (hitFix != null) {
          if (e.shiftKey) {
            if (multiFixtures.has(hitFix)) multiFixtures.delete(hitFix); else multiFixtures.add(hitFix)
            renderToolOptions(); renderCanvas(); return
          }
          clearMultiSelection()
          selectEntity("fixture", hitFix)
          const hitObj = doc.fixtures.find(x => x.id === hitFix)
          draggingFixtureId = hitFix
          dragFixtureRotDeg = hitObj?.rot_deg ?? 0
          dragFixtureGuides = { x: null, y: null }
          dragInitialDoc = structuredClone(doc)
          dragMoved = false
          return
        }
      }
      // 4. Wall selection + direct parallel wall drag!
      const hitWall = hitTestWall(pointerWorld)
      if (hitWall != null) {
        if (e.shiftKey) {
          if (multiWalls.has(hitWall)) multiWalls.delete(hitWall); else multiWalls.add(hitWall)
          renderToolOptions(); renderCanvas(); return
        }
        clearMultiSelection()
        selectEntity("wall", hitWall)
        draggingWallId = hitWall
        dragWallLastWorld = { ...currentSnap.pos }
        dragInitialDoc = structuredClone(doc)
        dragMoved = false
        return
      }
      // 5. Start Marquee Box Selection on empty space / room interior (clicks without drag select the room on mouseup!)
      marqueeStartScreen = { x: sx, y: sy }
      marqueeCurScreen = { x: sx, y: sy }
      return
    }

    if (tool === "wall") {
      if (wallArcMode) {
        runCmd({
          AddArcWall: {
            center: worldPt,
            radius_mm: wallArcRadiusMm,
            start_deg: 0,
            end_deg: wallArcSpanDeg,
            segments: wallArcSpanDeg >= 180 ? 8 : 5,
            thickness_mm: wallThickMm,
            height_mm: 3200,
            kind: wallKind,
          },
        })
        renderCanvas()
        return
      }
      if (!wallAnchor) {
        wallAnchor = worldPt
        dynamicInput = ""
        setFeedback(`Titik awal dinding: (${worldPt.x / 10}, ${worldPt.y / 10} cm). Klik titik berikut atau langsung ketik panjang (cm) + Enter.`)
      } else {
        if (runCmd({ AddWall: { a: wallAnchor, b: worldPt, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
          wallAnchor = worldPt
          dynamicInput = ""
        }
      }
      renderCanvas()
      return
    }

    if (tool === "rect") {
      if (!rectStart) {
        rectStart = worldPt
        dynamicInput = ""
        renderToolOptions()
        setFeedback(`Sudut 1 persegi: (${worldPt.x / 10}, ${worldPt.y / 10} cm). Klik sudut 2 atau ketik 300x400 + Enter.`)
      } else {
        if (runCmd({ AddWallRect: { a: rectStart, b: worldPt, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
          rectStart = null
          dynamicInput = ""
          renderToolOptions()
        }
      }
      renderCanvas()
      return
    }

    if (tool === "column") {
      runCmd({ PlaceColumn: { pos: worldPt, width_mm: 0, depth_mm: 0, height_mm: 3200, kind: columnKind } })
      return
    }

    if (tool === "mep") {
      if (mepToolItem.startsWith("run:")) {
        const rk = mepToolItem.slice(4)
        if (!mepRunStart) {
          mepRunStart = worldPt
          renderToolOptions()
        } else {
          if (runCmd({ AddMepRun: { a: mepRunStart, b: worldPt, kind: rk } })) {
            mepRunStart = worldPt
          }
          renderToolOptions()
        }
        renderCanvas()
      } else {
        runCmd({ PlaceMepNode: { pos: worldPt, kind: mepToolItem, circuit: "G1" } })
      }
      return
    }

    if (tool === "dim") {
      if (!dimStart) {
        dimStart = worldPt
        renderToolOptions()
      } else {
        runCmd({ AddManualDim: { a: dimStart, b: worldPt, offset_mm: 350, label_override: "" } })
        dimStart = null
        renderToolOptions()
      }
      renderCanvas()
      return
    }

    if (tool === "note") {
      const txt = noteText.trim() || (noteKind === "Elevation" ? "+/-0.00" : "CATATAN")
      runCmd({ AddNote: { pos: worldPt, text: txt, kind: noteKind } })
      return
    }

    if (tool === "fillet") {
      const hitW = currentSnap.wall_id ?? hitTestWall(pointerWorld)
      if (hitW == null) { setFeedback("Klik pada sebuah dinding.", true); return }
      if (filletFirstWallId == null) {
        filletFirstWallId = hitW
        renderToolOptions()
        renderCanvas()
      } else {
        if (filletRadiusMm > 50) {
          runCmd({ FilletWallsRadius: { wall_a_id: filletFirstWallId, wall_b_id: hitW, radius_mm: filletRadiusMm } })
        } else {
          runCmd({ FilletWalls: { wall_a_id: filletFirstWallId, wall_b_id: hitW } })
        }
        filletFirstWallId = null
        renderToolOptions()
      }
      return
    }

    if (tool === "door" || tool === "window" || tool === "vent") {
      if (currentSnap.wall_id == null || currentSnap.offset_on_wall_mm == null) {
        setFeedback("Arahkan kursor tepat ke sebuah dinding terlebih dahulu.", true)
        return
      }
      const width = tool === "door" ? doorWidthMm : tool === "window" ? winWidthMm : ventWidthMm
      const height = tool === "door"
        ? (doorType === "bifold" || doorType === "pivot" ? 2300 : 2100)
        : tool === "window"
        ? (winType === "corner" ? 1800 : 1300)
        : (ventType === "louver" ? 1000 : 400)
      const w = doc.walls.find(x => x.id === currentSnap.wall_id)
      const va = w && doc.vertices.find(v => v.id === w.a)
      const vb = w && doc.vertices.find(v => v.id === w.b)
      const wLen = va && vb ? Math.round(Math.hypot(vb.pos.x - va.pos.x, vb.pos.y - va.pos.y)) : 3000
      const offset = Math.max(0, Math.min(wLen - width, currentSnap.offset_on_wall_mm - Math.round(width / 2)))
      const code = tool === "door"
        ? (doorType === "double" ? "PG1" : doorType === "sliding" ? "PS1" : doorType === "bifold" ? "PL1" : doorType === "pivot" ? "PP1" : doorType === "archway" ? "A1" : width >= 900 ? "P1" : width <= 700 ? "P3" : "P2")
        : tool === "window" ? (winType === "corner" ? "JS1" : "J1") : (ventType === "louver" ? "JL1" : "BV1")
      const kind = tool === "door"
        ? (doorType === "double"
          ? { DoorDouble: { swing_out: doorSwingOut } }
          : doorType === "sliding"
          ? "DoorSliding"
          : doorType === "bifold"
          ? "DoorBifold"
          : doorType === "pivot"
          ? { DoorPivot: { swing_out: doorSwingOut } }
          : doorType === "archway"
          ? "Archway"
          : { DoorSingle: { swing_left: doorSwingLeft, swing_out: doorSwingOut } })
        : tool === "window"
        ? (winType === "corner" ? { WindowCorner: { sill_mm: 450 } } : { Window: { sill_mm: 850 } })
        : (ventType === "louver" ? { LouverVent: { sill_mm: 1400 } } : { Vent: { sill_mm: 2100 } })
      runCmd({ PlaceOpening: { wall_id: currentSnap.wall_id, offset_mm: offset, width_mm: width, height_mm: height, code, kind } })
      return
    }

    if (tool === "fixture") {
      if (fixtureKind.startsWith("mod:")) {
        runCmd({ PlaceRoomModule: { origin: worldPt, module: fixtureKind.slice(4) } })
      } else if (fixtureKind.startsWith("custom:")) {
        const blk = customBlocks.find(b => b.id === fixtureKind.slice(7))
        if (blk) stampCustomBlock(blk, worldPt)
      } else {
        const catItem = (armedAssetId && assetCatalog.find(a => a.id === armedAssetId)) || assetCatalog.find(a => a.fixtureKind === fixtureKind)
        if (catItem) {
          const placed = snapAssetToArchitecture(doc, worldPt, catItem, fixtureRotDeg)
          const chk = checkInteriorPlacement(doc, assetCatalog, {
            x_mm: placed.pos.x,
            y_mm: placed.pos.y,
            width_mm: catItem.width_mm,
            depth_mm: catItem.depth_mm,
            height_mm: catItem.height_mm,
            mount_z_mm: catItem.mount_z_mm,
            rot_deg: placed.rot_deg,
            mount: catItem.mount,
            label: catItem.name,
          })
          if (!chk.ok) {
            setFeedback(`AREA MERAH: Tidak bisa memasang '${catItem.name}' di atas ${chk.collidedLabel}. Pilih area hijau.`, true)
            return
          }
          const prevMaxId = doc.fixtures.reduce((m, f) => Math.max(m, f.id), 0)
          const res = engine.apply(doc, {
            PlaceFixture: {
              pos: placed.pos,
              width_mm: catItem.width_mm,
              depth_mm: catItem.depth_mm,
              rot_deg: placed.rot_deg,
              label: catItem.name,
              kind: catItem.fixtureKind,
            },
          })
          if (res.ok) {
            let nextDoc = normalizeDoc(res.doc)
            if (catItem.id) {
              const added = nextDoc.fixtures.find(f => f.id > prevMaxId)
              if (added) {
                const aRes = engine.apply(nextDoc, { SetFixtureAsset: { fixture_id: added.id, asset_id: catItem.id } })
                if (aRes.ok) nextDoc = normalizeDoc(aRes.doc)
              }
            }
            commitDoc(nextDoc, `AREA HIJAU: ${catItem.name} terpasang 1:1${placed.snappedWall ? " (auto-align dinding)" : ""}.`)
          } else {
            setFeedback(res.message, true)
          }
        } else {
          const [fw, fd] = FIXTURE_DEFAULTS[fixtureKind] ?? [1000, 1000]
          const chk = checkInteriorPlacement(doc, assetCatalog, {
            x_mm: worldPt.x,
            y_mm: worldPt.y,
            width_mm: fw,
            depth_mm: fd,
            height_mm: 1000,
            mount_z_mm: 0,
            rot_deg: fixtureRotDeg,
            mount: "floor",
            label: fixtureKind,
          })
          if (!chk.ok) {
            setFeedback(`AREA MERAH: Tidak bisa memasang '${fixtureKind}', bertabrakan dengan ${chk.collidedLabel}.`, true)
            return
          }
          runCmd({ PlaceFixture: { pos: worldPt, width_mm: 0, depth_mm: 0, rot_deg: fixtureRotDeg, label: fixtureKind, kind: fixtureKind } })
        }
      }
      return
    }

    if (tool === "offset") {
      if (offsetSourceWallId == null) {
        const hitW = currentSnap.wall_id ?? hitTestWall(pointerWorld)
        if (hitW != null) {
          offsetSourceWallId = hitW
          renderToolOptions()
          renderCanvas()
        } else {
          setFeedback("Klik dinding sumber untuk di-offset.", true)
        }
      } else {
        const w = doc.walls.find(x => x.id === offsetSourceWallId)
        const va = w && doc.vertices.find(v => v.id === w.a)
        const vb = w && doc.vertices.find(v => v.id === w.b)
        if (w && va && vb) {
          const dx = vb.pos.x - va.pos.x, dy = vb.pos.y - va.pos.y
          const len = Math.hypot(dx, dy) || 1
          const nx = -dy / len, ny = dx / len
          const side = (pointerWorld.x - va.pos.x) * nx + (pointerWorld.y - va.pos.y) * ny >= 0 ? 1 : -1
          const ox = Math.round(nx * side * offsetDistMm)
          const oy = Math.round(ny * side * offsetDistMm)
          runCmd({
            AddWall: {
              a: { x: va.pos.x + ox, y: va.pos.y + oy },
              b: { x: vb.pos.x + ox, y: vb.pos.y + oy },
              thickness_mm: w.thickness_mm,
              height_mm: w.height_mm,
              kind: w.kind,
            },
          })
        }
        offsetSourceWallId = null
        renderToolOptions()
      }
      return
    }

    if (tool === "measure") {
      if (!measureStart) {
        measureStart = worldPt
      } else {
        const d = Math.round(Math.hypot(worldPt.x - measureStart.x, worldPt.y - measureStart.y))
        setFeedback(`Jarak terukur: ${(d / 1000).toFixed(2)} m (${d} mm).`)
        measureStart = null
      }
      renderCanvas()
      return
    }

    if (tool === "trace") {
      if (!traceImg) { $("trace-file-input").click(); return }
      if (traceCalibMode) {
        if (!traceCalibA) { traceCalibA = { ...pointerWorld } }
        else if (!traceCalibB) { traceCalibB = { ...pointerWorld } }
        else { traceCalibA = { ...pointerWorld }; traceCalibB = null }
        renderToolOptions()
        renderCanvas()
      } else {
        traceDragging = true
        traceDragLastWorld = { ...pointerWorld }
      }
      return
    }

    if (tool === "delete") {
      const hitMn = hitTestMepNode(pointerWorld)
      if (hitMn != null) { runCmd({ DeleteMepNode: { node_id: hitMn } }); return }
      const hitMr = hitTestMepRun(pointerWorld)
      if (hitMr != null) { runCmd({ DeleteMepRun: { run_id: hitMr } }); return }
      const hitCol = hitTestColumn(pointerWorld)
      if (hitCol != null) { runCmd({ DeleteColumn: { column_id: hitCol } }); return }
      const hitNote = hitTestNote(pointerWorld)
      if (hitNote != null) { runCmd({ DeleteNote: { note_id: hitNote } }); return }
      const hitDim = hitTestManualDim(pointerWorld)
      if (hitDim != null) { runCmd({ DeleteManualDim: { dim_id: hitDim } }); return }
      const hitOp = hitTestOpening(pointerWorld)
      if (hitOp != null) { runCmd({ DeleteOpening: { opening_id: hitOp } }); return }
      const hitCs = hitTestCustomSolid(pointerWorld)
      if (hitCs != null) { runCmd({ DeleteCustomSolid: { solid_id: hitCs } }); renderCustomSolidsList(); return }
      const hitFix = hitTestFixture(pointerWorld)
      if (hitFix != null) { runCmd({ DeleteFixture: { fixture_id: hitFix } }); return }
      const hitW = currentSnap.wall_id ?? hitTestWall(pointerWorld)
      if (hitW != null) { runCmd({ TrimWallAt: { wall_id: hitW, click: pointerWorld } }) }
    }
  })

  window.addEventListener("mousemove", e => {
    if (isoOrbiting) {
      isoYawDeg = (isoYawDeg + (e.clientX - panLast.x) * 0.45 + 360) % 360
      isoPitchDeg = Math.max(14, Math.min(62, isoPitchDeg + (e.clientY - panLast.y) * 0.25))
      panLast = { x: e.clientX, y: e.clientY }
      renderCanvas()
      return
    }
    if (panning) {
      moveCanvasPan(e.clientX, e.clientY)
      return
    }
    if (viewMode === "iso" || viewMode === "elev") return
    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    if (sx < 0 || sy < 0 || sx > r.width || sy > r.height) return

    pointerWorld = screenToWorld(sx, sy)
    if (marqueeStartScreen) {
      marqueeCurScreen = { x: sx, y: sy }
      renderCanvas()
      return
    }
    if (traceDragging && traceImg) {
      traceOriginWorld = {
        x: traceOriginWorld.x + (pointerWorld.x - traceDragLastWorld.x),
        y: traceOriginWorld.y + (pointerWorld.y - traceDragLastWorld.y),
      }
      traceDragLastWorld = { ...pointerWorld }
      renderCanvas()
      return
    }
    const snapRadiusMm = Math.max(120, Math.round(14 / zoom))
    const activeAnchor = wallAnchor ?? dimStart ?? measureStart
    const gridStepMm = zoom > 0.08 ? 50 : 100
    currentSnap = engine.snap({
      doc,
      cursor: pointerWorld,
      ortho_anchor: activeAnchor,
      ortho_lock: orthoLock && !polarLock && draggingFixtureId == null && tool !== "rect",
      osnap_enabled: osnapEnabled && draggingFixtureId == null,
      grid_mm: gridStepMm,
      radius_mm: snapRadiusMm,
    })
    polarSnappedDeg = null
    if (polarLock && activeAnchor && draggingFixtureId == null && tool !== "rect") {
      const strongOsnap = currentSnap.kind === "Endpoint" || currentSnap.kind === "Midpoint" || currentSnap.kind === "Intersection"
      if (!strongOsnap) {
        const dx = pointerWorld.x - activeAnchor.x
        const dy = pointerWorld.y - activeAnchor.y
        const dist = Math.hypot(dx, dy)
        if (dist >= 80) {
          const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI
          const stepDeg = 15
          const nearest = Math.round(rawDeg / stepDeg) * stepDeg
          if (Math.abs(rawDeg - nearest) <= 6.5) {
            const rad = (nearest * Math.PI) / 180
            const qDist = Math.max(gridStepMm, Math.round(dist / gridStepMm) * gridStepMm)
            currentSnap = {
              pos: {
                x: Math.round(activeAnchor.x + Math.cos(rad) * qDist),
                y: Math.round(activeAnchor.y + Math.sin(rad) * qDist),
              },
              kind: `Polar ${((nearest % 360) + 360) % 360} deg`,
              wall_id: null,
              vertex_id: null,
              offset_on_wall_mm: null,
            }
            polarSnappedDeg = nearest
          }
        }
      }
    }

    if (draggingSectionCut != null && !readOnlyShareMode) {
      const snappedY = Math.max(100, Math.round(pointerWorld.y / 50) * 50)
      const snappedX = Math.max(100, Math.round(pointerWorld.x / 50) * 50)
      const cmd = draggingSectionCut === "aa"
        ? { SetSectionCuts: { cut_y_mm: snappedY, cut_x_mm: -1 } }
        : { SetSectionCuts: { cut_y_mm: -1, cut_x_mm: snappedX } }
      const res = engine.apply(doc, cmd)
      if (res.ok) {
        doc = res.doc
        snap = engine.evaluate(doc)
        dragMoved = true
        setFeedback(draggingSectionCut === "aa"
          ? `Potongan A-A @ Y = ${(snappedY / 1000).toFixed(2)} m (TAMPAK & PDF sinkron)`
          : `Potongan B-B @ X = ${(snappedX / 1000).toFixed(2)} m (TAMPAK & PDF sinkron)`)
      }
      renderCanvas()
      return
    }

    if (draggingLotVertexIdx != null && doc.lot_polygon && draggingLotVertexIdx < doc.lot_polygon.length && !readOnlyShareMode) {
      const nextPts = doc.lot_polygon.map((p, idx) =>
        idx === draggingLotVertexIdx
          ? { x: Math.round(currentSnap.pos.x / 100) * 100, y: Math.round(currentSnap.pos.y / 100) * 100 }
          : p,
      )
      const res = engine.apply(doc, { SetLotPolygon: { points: nextPts } })
      if (res.ok) {
        doc = normalizeDoc(res.doc)
        snap = engine.evaluate(doc)
        dragMoved = true
        updatePanels()
        setFeedback(`Sudut kavling K${draggingLotVertexIdx + 1}: (${(nextPts[draggingLotVertexIdx].x / 1000).toFixed(2)}m, ${(nextPts[draggingLotVertexIdx].y / 1000).toFixed(2)}m) | Luas ${(snap.pbg.lot_area_m2_x100 / 100).toFixed(2)} m2`)
      }
    } else if (draggingVertexId != null) {
      const res = engine.apply(doc, { MoveVertex: { vertex_id: draggingVertexId, to: currentSnap.pos } })
      if (res.ok) {
        doc = res.doc
        snap = engine.evaluate(doc)
        dragMoved = true
        updatePanels()
      }
    } else if (draggingWallId != null && !readOnlyShareMode) {
      const dx = Math.round((currentSnap.pos.x - dragWallLastWorld.x) / 50) * 50
      const dy = Math.round((currentSnap.pos.y - dragWallLastWorld.y) / 50) * 50
      if (dx !== 0 || dy !== 0) {
        const res = engine.apply(doc, { MoveWall: { wall_id: draggingWallId, dx, dy } })
        if (res.ok) {
          doc = res.doc
          snap = engine.evaluate(doc)
          dragWallLastWorld = { x: dragWallLastWorld.x + dx, y: dragWallLastWorld.y + dy }
          dragMoved = true
          updatePanels()
        }
      }
    } else if (draggingOpeningId != null && draggingOpeningHandle && !readOnlyShareMode) {
      const o = doc.openings.find(x => x.id === draggingOpeningId)
      const w = o && doc.walls.find(x => x.id === o.wall_id)
      const va = w && doc.vertices.find(v => v.id === w.a)
      const vb = w && doc.vertices.find(v => v.id === w.b)
      if (o && w && va && vb) {
        const wx = vb.pos.x - va.pos.x, wy = vb.pos.y - va.pos.y
        const wlen = Math.hypot(wx, wy)
        if (wlen > 400) {
          const proj = ((pointerWorld.x - va.pos.x) * wx + (pointerWorld.y - va.pos.y) * wy) / wlen
          const snappedProj = Math.round(proj / 50) * 50
          let nextOff = o.offset_mm
          let nextW = o.width_mm
          if (draggingOpeningHandle === "slide") {
            nextOff = Math.max(50, Math.min(Math.round(wlen) - o.width_mm - 50, snappedProj - Math.round(o.width_mm / 2)))
          } else if (draggingOpeningHandle === "end") {
            nextW = Math.max(400, Math.min(Math.round(wlen) - o.offset_mm - 50, snappedProj - o.offset_mm))
          } else if (draggingOpeningHandle === "start") {
            const endPos = o.offset_mm + o.width_mm
            const newStart = Math.max(50, Math.min(endPos - 400, snappedProj))
            nextOff = newStart
            nextW = endPos - newStart
          }
          if (nextOff !== o.offset_mm || nextW !== o.width_mm) {
            const res = engine.apply(doc, {
              UpdateOpening: {
                opening_id: o.id,
                offset_mm: nextOff,
                width_mm: nextW,
                height_mm: o.height_mm,
                code: o.code,
                kind: o.kind,
              },
            })
            if (res.ok) {
              doc = res.doc
              snap = engine.evaluate(doc)
              dragMoved = true
              updatePanels()
              setFeedback(`${o.code}: lebar ${Math.round(nextW / 10)} cm @ offset ${Math.round(nextOff / 10)} cm`)
            }
          }
        }
      }
    } else if (draggingCustomSolidId != null && !readOnlyShareMode) {
      const cs = (doc.custom_solids || []).find(x => x.id === draggingCustomSolidId)
      if (cs) {
        const res = engine.apply(doc, {
          UpdateCustomSolid: {
            solid_id: cs.id,
            pos: currentSnap.pos,
            width_mm: cs.width_mm,
            depth_mm: cs.depth_mm,
            height_mm: cs.height_mm,
            z_mm: cs.z_mm,
            rot_deg: cs.rot_deg,
            kind: cs.kind,
            material: cs.material,
            color_rgb: cs.color_rgb,
            label: cs.label,
          },
        })
        if (res.ok) {
          doc = normalizeDoc(res.doc)
          snap = engine.evaluate(doc)
          dragMoved = true
          updatePanels()
        }
      }
    } else if (draggingFixtureId != null) {
      const f = doc.fixtures.find(x => x.id === draggingFixtureId)
      if (f) {
        const cat = resolveCatalogForFixture(f, assetCatalog)
        const eff = effectiveFootprintMm(f, cat)
        const aligned = snapAlignWithFurniture(doc, currentSnap.pos, f.id)
        dragFixtureGuides = { x: aligned.guideX, y: aligned.guideY }
        const cand: FootprintBox = {
          x_mm: aligned.pos.x,
          y_mm: aligned.pos.y,
          width_mm: eff.width_mm,
          depth_mm: eff.depth_mm,
          height_mm: cat?.height_mm || 1000,
          mount_z_mm: cat?.mount_z_mm || 0,
          rot_deg: dragFixtureRotDeg,
          mount: cat?.mount ?? "floor",
          label: f.label || f.kind,
          fixtureId: f.id,
        }
        dragFixturePreviewPos = { ...aligned.pos }
        dragFixtureCheck = checkInteriorPlacement(doc, assetCatalog, cand, f.id)
        dragMoved = true
        setFeedback(dragFixtureCheck.ok
          ? `AREA HIJAU${dragFixtureCheck.doorWarning ? ` (${dragFixtureCheck.doorWarning})` : " (Kosong)"}: lepas untuk memindahkan '${cand.label}' (R putar 90°, Shift+R 15°).`
          : `AREA MERAH: ${dragFixtureCheck.reason}`, !dragFixtureCheck.ok)
      }
    }

    $("status-coords").textContent = `X: ${currentSnap.pos.x}  Y: ${currentSnap.pos.y} mm`
    $("status-snap").textContent = `SNAP: ${currentSnap.kind.toUpperCase()}`
    if (tool === "select" && is2DVisible() && showDims && draggingVertexId == null && draggingWallId == null && draggingFixtureId == null && draggingOpeningId == null && !panning) {
      const hHit = clickableDimHits.find(h => Math.abs(sx - h.cx) <= h.hw + 2 && Math.abs(sy - h.cy) <= h.hh + 2)
      hoveredDimWallId = hHit ? hHit.wallId : null
      canvas.style.cursor = hHit ? "pointer" : ""
    } else if (hoveredDimWallId != null) {
      hoveredDimWallId = null
    }
    renderCanvas()
  })

  window.addEventListener("mouseup", () => {
    if (isoOrbiting) isoOrbiting = false
    if (panning) endCanvasPan()
    if (traceDragging) traceDragging = false
    if (marqueeStartScreen && marqueeCurScreen) {
      const dx = Math.abs(marqueeCurScreen.x - marqueeStartScreen.x)
      const dy = Math.abs(marqueeCurScreen.y - marqueeStartScreen.y)
      if (dx < 6 && dy < 6) {
        // Plain click on empty space / room interior
        const wpt = screenToWorld(marqueeStartScreen.x, marqueeStartScreen.y)
        const hitRoom = snap.rooms.find(rm => pointInPoly(wpt, rm.polygon))
        clearMultiSelection()
        if (hitRoom) selectEntity("room", hitRoom.id)
        else clearSelection()
      } else {
        // Finalize Marquee Box Selection (Window L->R vs Crossing R->L)
        const isCrossing = marqueeCurScreen.x < marqueeStartScreen.x
        const pA = screenToWorld(Math.min(marqueeStartScreen.x, marqueeCurScreen.x), Math.max(marqueeStartScreen.y, marqueeCurScreen.y))
        const pB = screenToWorld(Math.max(marqueeStartScreen.x, marqueeCurScreen.x), Math.min(marqueeStartScreen.y, marqueeCurScreen.y))
        const inBox = (pt: PtMm) => pt.x >= pA.x && pt.x <= pB.x && pt.y >= pA.y && pt.y <= pB.y
        clearSelection()
        for (const w of doc.walls) {
          const va = doc.vertices.find(v => v.id === w.a)
          const vb = doc.vertices.find(v => v.id === w.b)
          if (!va || !vb) continue
          const hit = isCrossing
            ? (inBox(va.pos) || inBox(vb.pos) || inBox({ x: (va.pos.x + vb.pos.x) / 2, y: (va.pos.y + vb.pos.y) / 2 }))
            : (inBox(va.pos) && inBox(vb.pos))
          if (hit) multiWalls.add(w.id)
        }
        if (showFurn) {
          for (const f of doc.fixtures) if (inBox(f.pos)) multiFixtures.add(f.id)
        }
        if (showCols) {
          for (const c of doc.columns) if (inBox(c.pos)) multiColumns.add(c.id)
        }
        if (showNotes) {
          for (const n of doc.notes) if (inBox(n.pos)) multiNotes.add(n.id)
        }
        if (showMep) {
          for (const m of doc.mep_nodes) if (inBox(m.pos)) multiMepNodes.add(m.id)
        }
        renderToolOptions()
        setFeedback(`Multi-Select (${isCrossing ? "Crossing" : "Window"}): ${multiCount()} elemen dipilih.`)
      }
      marqueeStartScreen = null
      marqueeCurScreen = null
      renderCanvas()
    }
    if (draggingSectionCut != null) {
      if (dragMoved && dragInitialDoc) {
        undoStack.push(dragInitialDoc)
        if (undoStack.length > 60) undoStack.shift()
        redoStack.length = 0
        try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
        setFeedback(`Garis potongan ${draggingSectionCut === "aa" ? "A-A" : "B-B"} disimpan (bisa di-Undo Ctrl+Z).`)
      }
      draggingSectionCut = null
      dragInitialDoc = null
      dragMoved = false
    }
    if (draggingLotVertexIdx != null) {
      draggingLotVertexIdx = null
      if (dragMoved && dragInitialDoc) {
        pushUndoSnapshot(dragInitialDoc)
        if (!readOnlyShareMode) {
          try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
        }
        if (is3DVisible()) ensureViewer3dSynced(false)
        setFeedback("Batas poligon kavling diperbarui (PBG & 3D sinkron, bisa Undo Ctrl+Z).")
      }
      dragInitialDoc = null
      dragMoved = false
      renderCanvas()
      return
    }
    if (draggingVertexId != null || draggingFixtureId != null || draggingCustomSolidId != null || draggingWallId != null || draggingOpeningId != null) {
      if (draggingCustomSolidId != null) {
        draggingCustomSolidId = null
        if (dragMoved && dragInitialDoc) {
          pushUndoSnapshot(dragInitialDoc)
          if (!readOnlyShareMode) {
            try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
          }
          syncEntityEditors()
          if (is3DVisible()) ensureViewer3dSynced(false)
          setFeedback("Posisi objek custom 3D diperbarui (bisa Undo Ctrl+Z).")
        }
        dragInitialDoc = null
        dragMoved = false
        renderCanvas()
        return
      }
      if (draggingFixtureId != null) {
        const fid = draggingFixtureId
        const previewPos = dragFixturePreviewPos
        const previewCheck = dragFixtureCheck
        draggingFixtureId = null
        dragFixturePreviewPos = null
        dragFixtureCheck = null
        if (dragMoved && previewPos && previewCheck) {
          const f = doc.fixtures.find(x => x.id === fid)
          if (!previewCheck.ok) {
            setFeedback(`Dibatalkan (Area Merah): '${f?.label || "Objek"}' tidak boleh menyatu dengan ${previewCheck.collidedLabel}.`, true)
          } else if (f) {
            const res = engine.apply(doc, { MoveFixture: { fixture_id: f.id, to: previewPos, rot_deg: dragFixtureRotDeg } })
            if (res.ok) {
              commitDoc(normalizeDoc(res.doc), `AREA HIJAU: Posisi '${f.label}' diperbarui (bisa Undo Ctrl+Z).`)
            }
          }
        }
        dragFixtureGuides = { x: null, y: null }
        dragInitialDoc = null
        dragMoved = false
        renderCanvas()
        return
      }
      const msg = draggingVertexId != null
        ? "Titik sudut dinding diperbarui (bisa di-Undo dengan Ctrl+Z)."
        : draggingWallId != null
        ? "Dinding digeser langsung (bisa di-Undo dengan Ctrl+Z)."
        : "Posisi/lebar bukaan diperbarui langsung (bisa di-Undo dengan Ctrl+Z)."
      draggingVertexId = null
  draggingLotVertexIdx = null
      draggingWallId = null
      draggingOpeningId = null
      draggingOpeningHandle = null
      if (dragMoved && dragInitialDoc) {
        pushUndoSnapshot(dragInitialDoc)
        if (!readOnlyShareMode) {
          try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
        }
        syncEntityEditors()
        setFeedback(msg)
      }
      dragInitialDoc = null
      dragMoved = false
    }
  })

  window.addEventListener("keydown", e => {
    if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
      spaceHeld = true
      canvas.style.cursor = "grab"
      return
    }
    if (e.key === "F8") { e.preventDefault(); orthoLock = !orthoLock; if (orthoLock) polarLock = false; syncStatusChips(); return }
    if (e.key === "F10") { e.preventDefault(); polarLock = !polarLock; if (polarLock) orthoLock = false; syncStatusChips(); return }
    if (e.key === "F3") { e.preventDefault(); osnapEnabled = !osnapEnabled; syncStatusChips(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void saveProjectToDisk(e.shiftKey); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); setInspectorCollapsed(!inspectorCollapsed); return }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p") {
      e.preventDefault()
      openCommandPalette()
      return
    }
    const activeTag = document.activeElement?.tagName
    const editingInput = activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT"
    if (!editingInput && (e.ctrlKey || e.metaKey)) {
      const lk = e.key.toLowerCase()
      const hasSelText = Boolean(window.getSelection()?.toString())
      if (lk === "c" && !hasSelText && copySelectedToClipboard()) { e.preventDefault(); return }
      if (lk === "v" && !hasSelText && pasteFromClipboard()) { e.preventDefault(); return }
      if (lk === "d") { e.preventDefault(); duplicateSelectedEntity(); return }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault()
      $("copilot-modal").classList.remove("hidden")
      setTimeout(() => $<HTMLInputElement>("copilot-input").focus(), 10)
      return
    }

    if (e.key === "Escape") {
      if (presentMode3D) {
        setPresentMode3D(false)
        return
      }
      if (!$("download-modal").classList.contains("hidden")) {
        closeDownloadModal(true)
        return
      }
      if (document.querySelector(".swiss-popover:not(.hidden)") || document.querySelector("#ctx-menu-2d:not(.hidden)")) {
        closeAllPopovers()
        return
      }
      if (!$("copilot-modal").classList.contains("hidden")) {
        $("copilot-modal").classList.add("hidden")
        return
      }
      if (!$("projects-modal").classList.contains("hidden")) {
        $("projects-modal").classList.add("hidden")
        return
      }
      if (!$("blueprint-modal").classList.contains("hidden")) {
        closeBlueprintModal()
        return
      }
      if (!$("gallery-modal").classList.contains("hidden")) {
        $("gallery-modal").classList.add("hidden")
        return
      }
      if (!document.getElementById("snapshots-modal")?.classList.contains("hidden")) {
        document.getElementById("snapshots-modal")?.classList.add("hidden")
        return
      }
      if (!document.getElementById("cmd-palette-modal")?.classList.contains("hidden")) {
        closeCommandPalette()
        return
      }
      if (brush3DMode) {
        brush3DMode = false
        brush3DEyedropper = false
        renderToolOptions()
        render3DMatBar()
        return
      }
      if (picked3DTarget) {
        picked3DTarget = null
        viewer3d?.setFootprintOverlays([])
        render3DMatBar()
        return
      }
    }

    if (e.key === "Escape" && !$("gen-modal").classList.contains("hidden")) {
      $("gen-modal").classList.add("hidden")
      return
    }
    if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT") {
      if (e.key === "Escape") (document.activeElement as HTMLElement).blur()
      return
    }
    if (viewMode === "3d" && viewer3d?.handleKeyDown(e.key)) {
      e.preventDefault()
      return
    }

    // AutoCAD-style Dynamic Input capture while drawing a Wall or Rectangle
    const inDynamicMode = (tool === "wall" && wallAnchor != null) || (tool === "rect" && rectStart != null)
    if (inDynamicMode) {
      if (e.key === "Enter" && dynamicInput.length > 0) {
        e.preventDefault()
        commitDynamicInput()
        return
      }
      if (e.key === "Backspace" && dynamicInput.length > 0) {
        e.preventDefault()
        dynamicInput = dynamicInput.slice(0, -1)
        renderCanvas()
        return
      }
      if (e.key === "Escape" && dynamicInput.length > 0) {
        e.preventDefault()
        dynamicInput = ""
        renderCanvas()
        return
      }
      if (/^[0-9.,@<xX-]$/.test(e.key)) {
        e.preventDefault()
        dynamicInput += e.key
        renderCanvas()
        return
      }
    }

    if (e.key === "Delete" || e.key === "Backspace") {
      if (
        selectedWallId != null || selectedOpeningId != null || selectedFixtureId != null || selectedCustomSolidId != null ||
        selectedColumnId != null || selectedNoteId != null || selectedManualDimId != null ||
        selectedMepNodeId != null || selectedMepRunId != null
      ) {
        e.preventDefault()
        deleteSelectedEntity()
        return
      }
    }

    const k = e.key.toLowerCase()
    if (k === "escape") {
      if (presentMode3D) {
        setPresentMode3D(false)
        return
      }
      placingCustomSolidMode = false
      if (measure3DMode) {
        measure3DMode = false
        measure3DPtA = null
        measure3DPtB = null
        viewer3d?.setMeasureLine3D(null, null)
        renderToolOptions()
      }
      const csBtn = document.getElementById("btn-cs-place-mode")
      if (csBtn) csBtn.textContent = "Klik Titik di Kanvas 2D"
      closeDimInlineEditor()
      $("gen-modal").classList.add("hidden")
      $("projects-modal").classList.add("hidden")
      setTool("select"); clearSelection()
    }
    else if (k === "s") setTool("select")
    else if (k === "w") setTool("wall")
    else if (k === "b") setTool("rect")
    else if (k === "d") setTool("door")
    else if (k === "j") setTool("window")
    else if (k === "v") setTool("vent")
    else if (k === "f") setTool("fixture")
    else if (k === "c") setTool("column")
    else if (k === "l") setTool("mep")
    else if (k === "i") setTool("dim")
    else if (k === "n") setTool("note")
    else if (k === "o") setTool("offset")
    else if (k === "e") setTool("fillet")
    else if (k === "x") setTool("mirror")
    else if (k === "m") setTool("measure")
    else if (k === "u") setTool("trace")
    else if (k === "t") setTool("delete")
    else if (k === "z") { if (viewMode === "3d") { viewer3d?.resetCamera() } else if (viewMode === "iso") { isoZoom = 0.046; isoPanX = 0; isoPanY = 0; renderCanvas() } else fitToView() }
    else if (k === "2") setViewMode("2d")
    else if (k === "3") setViewMode("iso")
    else if (k === "4") setViewMode("elev")
    else if (k === "5") setViewMode("3d")
    else if (k === "6") setViewMode("split")
    else if (k === "g") { showGrid = !showGrid; syncStatusChips(); renderCanvas() }
    else if (k === "r") {
      const step = e.shiftKey ? 15 : 90
      if (drag3DState && viewer3d) {
        drag3DState.rot_deg = (drag3DState.rot_deg + step) % 360
        const cand: FootprintBox = {
          x_mm: drag3DState.curPos.x,
          y_mm: drag3DState.curPos.y,
          width_mm: drag3DState.width_mm,
          depth_mm: drag3DState.depth_mm,
          height_mm: drag3DState.height_mm,
          mount_z_mm: drag3DState.mount_z_mm,
          rot_deg: drag3DState.rot_deg,
          mount: drag3DState.mount,
          label: drag3DState.label,
          fixtureId: drag3DState.fixtureId,
        }
        drag3DState.check = checkInteriorPlacement(doc, assetCatalog, cand, drag3DState.fixtureId)
        viewer3d.setDragAssetOverride(drag3DState.fixtureId, {
          x_m: drag3DState.curPos.x * 0.001,
          y_m: (drag3DState.floorElevMm + drag3DState.mount_z_mm) * 0.001,
          z_m: -drag3DState.curPos.y * 0.001,
          rot_rad: (drag3DState.rot_deg * Math.PI) / 180,
        })
        pushFootprintOverlays3D(cand, drag3DState.check, drag3DState.floorElevMm)
        setFeedback(`Putar ${drag3DState.rot_deg}° (${drag3DState.check.ok ? "AREA HIJAU" : `AREA MERAH: ${drag3DState.check.collidedLabel}`}).`, !drag3DState.check.ok)
      } else if (draggingFixtureId != null && dragFixturePreviewPos) {
        dragFixtureRotDeg = (dragFixtureRotDeg + step) % 360
        const f = doc.fixtures.find(x => x.id === draggingFixtureId)
        if (f) {
          const cat = resolveCatalogForFixture(f, assetCatalog)
          const eff = effectiveFootprintMm(f, cat)
          dragFixtureCheck = checkInteriorPlacement(doc, assetCatalog, {
            x_mm: dragFixturePreviewPos.x,
            y_mm: dragFixturePreviewPos.y,
            width_mm: eff.width_mm,
            depth_mm: eff.depth_mm,
            height_mm: cat?.height_mm || 1000,
            mount_z_mm: cat?.mount_z_mm || 0,
            rot_deg: dragFixtureRotDeg,
            mount: cat?.mount ?? "floor",
            label: f.label || f.kind,
            fixtureId: f.id,
          }, f.id)
          dragMoved = true
          renderCanvas()
        }
      } else if (draggingCatalogAssetId != null || tool === "fixture") {
        fixtureRotDeg = (fixtureRotDeg + step) % 360
        renderToolOptions()
        renderCanvas()
      } else if (is3DVisible() && picked3DTarget?.kind === "fixture") {
        const btn = document.getElementById(e.shiftKey ? "v3d-fix-rot15" : "v3d-fix-rot") as HTMLButtonElement | null
        btn?.click()
      } else if (tool === "door") cycleDoorSwing()
      else if (tool === "select" && selectedCustomSolidId != null) {
        const cs = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
        if (cs) {
          runCmd({
            UpdateCustomSolid: {
              solid_id: cs.id, pos: cs.pos, width_mm: cs.width_mm, depth_mm: cs.depth_mm, height_mm: cs.height_mm,
              z_mm: cs.z_mm, rot_deg: (cs.rot_deg + step) % 360, kind: cs.kind, material: cs.material, color_rgb: cs.color_rgb, label: cs.label,
            },
          })
        }
      }
      else if (tool === "select" && selectedFixtureId != null) rotateSelectedFixture()
      else if (tool === "select" && selectedOpeningId != null) flipSelectedOpening()
    } else if (k === "/" || (k >= "0" && k <= "9") || k === "@") {
      const inp = $<HTMLInputElement>("cmd-input")
      inp.focus()
      if (k !== "/") {
        inp.value = e.key
        e.preventDefault()
      }
    }
  })

  window.addEventListener("blur", () => {
    if (panning || isoOrbiting || spaceHeld) {
      endCanvasPan()
      isoOrbiting = false
      spaceHeld = false
      canvas.style.cursor = ""
    }
  })

  window.addEventListener("keyup", e => {
    viewer3d?.handleKeyUp(e.key)
    if (e.code === "Space") { spaceHeld = false; canvas.style.cursor = "crosshair" }
  })

  // Toolbar, tabs, and layer controls
  document.querySelectorAll<HTMLButtonElement>(".tool-btn").forEach(b => {
    b.onclick = () => setTool(b.dataset.tool as Tool)
  })
  document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach(b => {
    b.onclick = () => switchTab(b.dataset.tab!)
  })

  $("view-2d").onclick = () => setViewMode("2d")
  $("view-elev").onclick = () => setViewMode("elev")
  $("view-iso").onclick = () => setViewMode("iso")
  $("view-3d").onclick = () => setViewMode("3d")
  const vSplitBtn = document.getElementById("view-split")
  if (vSplitBtn) vSplitBtn.onclick = () => setViewMode("split")

  // Draggable Swiss Vertical Resizer for Dual-Viewport 2D+3D Split Mode (#092)
  const splitResizer = document.getElementById("split-resizer")
  if (splitResizer) {
    let splitDragging = false
    splitResizer.addEventListener("mousedown", e => {
      e.preventDefault()
      splitDragging = true
      splitResizer.classList.add("dragging")
      document.body.style.cursor = "col-resize"
    })
    window.addEventListener("mousemove", e => {
      if (!splitDragging) return
      const st = document.getElementById("viewport-stage")
      if (!st) return
      const r = st.getBoundingClientRect()
      if (r.width < 200) return
      const pct = Math.max(28, Math.min(72, Math.round(((e.clientX - r.left) / r.width) * 100)))
      splitRatioPct = pct
      st.style.setProperty("--split-pct", `${pct}%`)
      renderCanvas()
      viewer3d?.render()
    })
    window.addEventListener("mouseup", () => {
      if (!splitDragging) return
      splitDragging = false
      splitResizer.classList.remove("dragging")
      document.body.style.cursor = ""
      try { localStorage.setItem("ortho_split_pct_v1", String(splitRatioPct)) } catch {}
    })
  }
  const bpBtn = document.getElementById("btn-blueprint-view")
  if (bpBtn) bpBtn.onclick = () => setBlueprintViewMode(!blueprintViewMode)
  const bpPrevBar = document.getElementById("btn-bp-preview-bar")
  if (bpPrevBar) bpPrevBar.onclick = () => openBlueprintModal()
  const bpOpenTop = document.getElementById("btn-open-blueprint-top")
  if (bpOpenTop) bpOpenTop.onclick = () => openBlueprintModal()
  const bpOpenMenu = document.getElementById("btn-open-blueprint-menu")
  if (bpOpenMenu) bpOpenMenu.onclick = () => openBlueprintModal()
  $("btn-bp-close").onclick = closeBlueprintModal
  $("blueprint-modal").onclick = e => { if (e.target === $("blueprint-modal")) closeBlueprintModal() }
  $("btn-bp-style-cyan").onclick = () => { bpModalStyle = "cyanotype"; renderBlueprintModalPreview() }
  $("btn-bp-style-mono").onclick = () => { bpModalStyle = "mono"; renderBlueprintModalPreview() }
  const bpFloorsSel = document.getElementById("bp-floors-select") as HTMLSelectElement | null
  if (bpFloorsSel) {
    bpFloorsSel.onchange = () => {
      bpModalFloorScope = bpFloorsSel.value
      renderBlueprintModalPreview()
    }
  }
  document.querySelectorAll<HTMLButtonElement>("#bp-sheet-list .bp-sheet-btn").forEach(b => {
    b.onclick = () => {
      bpModalSheet = b.dataset.bpSheet || "plan"
      renderBlueprintModalPreview()
    }
  })
  document.querySelectorAll<HTMLInputElement>("#bp-sheet-list .bp-sheet-chk").forEach(chk => {
    chk.onchange = () => {
      renderBlueprintModalPreview()
    }
  })
  $("btn-bp-dl-svg").onclick = () => {
    const targetDoc = getBpPreviewDoc()
    const svg = engine.exportBlueprintSvg(targetDoc, bpModalSheet, effectiveBpStyle())
    downloadBlob(svg, `ortho-blueprint-${bpModalSheet}-${bpModalStyle}.svg`, "image/svg+xml;charset=utf-8")
    setFeedback(`Blueprint SVG (${BP_SHEET_LABELS[bpModalSheet] || bpModalSheet}) siap diunduh.`)
  }
  $("btn-bp-dl-png").onclick = () => { void exportBlueprintCurrentPng() }
  const walkMmCanvas = document.getElementById("walk-minimap") as HTMLCanvasElement | null
  if (walkMmCanvas) {
    walkMmCanvas.onclick = ev => {
      if (!viewer3d) return
      const rect = walkMmCanvas.getBoundingClientRect()
      const mx = ev.clientX - rect.left
      const my = ev.clientY - rect.top
      const b = walkMinimapBounds
      const wxMm = b.minX + (mx - b.ox) / b.sc
      const wyMm = b.maxY - (my - b.oy) / b.sc
      viewer3d.teleportWalk(wxMm * 0.001, -wyMm * 0.001)
      setFeedback(`Kamera Walk dipindahkan ke (${(wxMm / 1000).toFixed(2)}m, ${(wyMm / 1000).toFixed(2)}m).`)
    }
  }
  const btnWalkPhys = document.getElementById("btn-walk-physics")
  if (btnWalkPhys) {
    btnWalkPhys.onclick = () => {
      if (!viewer3d) return
      viewer3d.walkCollision = !viewer3d.walkCollision
      viewer3d.render()
      setFeedback(viewer3d.walkCollision
        ? bi("Fisika Walk View AKTIF: tidak menembus dinding dan pintu tertutup.", "Walk View Physics ON: walls and closed doors block camera.")
        : bi("Mode Tembus (Ghost) aktif: kamera bebas melewati dinding.", "Ghost Mode ON: walk freely through walls."))
    }
  }
  const btnWalkFloor = document.getElementById("btn-walk-floor")
  if (btnWalkFloor) {
    btnWalkFloor.onclick = () => {
      if (!viewer3d || !doc.floors || doc.floors.length <= 1) return
      const elevsM = getFloorElevationsM(doc)
      const curFl = viewer3d.getWalkFloorIndex()
      const nextFl = (curFl + 1) % doc.floors.length
      const nextElevM = elevsM[nextFl] ?? (nextFl * 3.2)
      viewer3d.setWalkFloorElevation(nextElevM)
      setFeedback(bi(`Kamera Walk berpindah ke Lantai ${nextFl + 1} (+${nextElevM.toFixed(2)}m).`, `Walk camera moved to Floor ${nextFl + 1} (+${nextElevM.toFixed(2)}m).`))
    }
  }
  const btnWalkLights = document.getElementById("btn-walk-lights")
  if (btnWalkLights) {
    btnWalkLights.onclick = () => {
      if (!viewer3d) return
      const curLit = viewer3d.interiorLightsOn === true || (viewer3d.interiorLightsOn === null && isoSunHour >= 17.5)
      viewer3d.interiorLightsOn = !curLit
      viewer3d.scheduleRender(false)
      setFeedback(`Lampu ruangan 3D ${!curLit ? "dinyalakan" : "dimatikan"}.`)
    }
  }
  const btnWalkDoors = document.getElementById("btn-walk-doors")
  if (btnWalkDoors) {
    btnWalkDoors.onclick = () => {
      if (!viewer3d) return
      const nextOpen = !viewer3d.areMostDoorsOpen()
      viewer3d.toggleAllDoors(nextOpen)
      setFeedback(nextOpen ? "Seluruh pintu 3D dibuka (mode Walk)." : "Seluruh pintu 3D ditutup.")
    }
  }
  $("btn-bp-dl-pdf").onclick = () => {
    const sheets = getSelectedBpSheets()
    if (sheets.length === 0) {
      setFeedback("Pilih minimal 1 lembar kerja untuk diekspor ke PDF Blueprint.")
      return
    }
    const paper = $<HTMLSelectElement>("bp-paper-select").value === "A3" ? "A3" : "A4"
    const marginVal = (document.getElementById("bp-margin-select") as HTMLSelectElement | null)?.value || "std"
    const exportDoc = getBpPreviewDoc()
    const includeAllFloors = bpModalFloorScope === "all" && doc.floors.length > 1
    const flags: string[] = [...sheets]
    if (includeAllFloors) flags.push("all_floors")
    if (marginVal === "wide") flags.push("margin_wide")
    else if (marginVal === "tight") flags.push("margin_tight")
    const sheetsCsv = flags.join(",")
    const pdfBytes = engine.exportBlueprintPdf(exportDoc, sheetsCsv, effectiveBpStyle(), paper)
    const totalPages = sheets.length + (includeAllFloors && sheets.includes("plan") ? doc.floors.length - 1 : 0)
    downloadBlob(pdfBytes, `ortho-blueprint-${bpModalStyle}-${paper.toLowerCase()}.pdf`, "application/pdf")
    setFeedback(`Paket Blueprint PDF ${totalPages} halaman (${paper} ${bpModalStyle === "cyanotype" ? "Cyanotype" : "Hitam-Putih"}) siap diunduh (${(pdfBytes.length / 1024).toFixed(1)} KB).`)
  }

  $("layer-sgrid").onclick = () => { showStructGrid = !showStructGrid; syncStatusChips(); renderCanvas() }
  $("layer-fond").onclick = () => { showFoundation = !showFoundation; syncStatusChips(); renderCanvas() }
  $("layer-roof").onclick = () => { showRoofPlan = !showRoofPlan; syncStatusChips(); renderCanvas() }
  $("layer-rcp").onclick = () => { showRcp = !showRcp; syncStatusChips(); renderCanvas() }
  $("layer-cols").onclick = () => { showCols = !showCols; syncStatusChips(); renderCanvas() }
  $("layer-mep").onclick = () => { showMep = !showMep; syncStatusChips(); renderCanvas() }
  $("layer-furn").onclick = () => { showFurn = !showFurn; syncStatusChips(); renderCanvas() }
  $("layer-dims").onclick = () => { showDims = !showDims; syncStatusChips(); renderCanvas() }
  $("layer-notes").onclick = () => { showNotes = !showNotes; syncStatusChips(); renderCanvas() }
  $("layer-hatch").onclick = () => { showHatch = !showHatch; syncStatusChips(); renderCanvas() }
  $("layer-climate").onclick = () => { showClimate = !showClimate; syncStatusChips(); updatePanels(); renderCanvas() }
  $("layer-audit").onclick = () => { showAudit = !showAudit; syncStatusChips(); renderCanvas() }

  // Solo Layer Isolation presets (#114)
  const applySoloLayer = (mode: "all" | "struct" | "mep" | "arch") => {
    if (mode === "all") {
      showStructGrid = true; showFoundation = false; showRoofPlan = false; showRcp = false
      showCols = true; showMep = true; showFurn = true; showDims = true
      showNotes = true; showHatch = true; showAudit = true
    } else if (mode === "struct") {
      showStructGrid = true; showFoundation = true; showCols = true; showDims = true
      showRoofPlan = false; showRcp = false; showMep = false; showFurn = false
      showNotes = false; showHatch = false; showAudit = true
    } else if (mode === "mep") {
      showMep = true; showRcp = true; showDims = true; showAudit = true
      showStructGrid = false; showFoundation = false; showRoofPlan = false
      showCols = false; showFurn = false; showNotes = false; showHatch = false
    } else {
      showHatch = true; showFurn = true; showDims = true; showNotes = true
      showStructGrid = false; showFoundation = false; showRoofPlan = false
      showRcp = false; showCols = false; showMep = false; showAudit = false
    }
    for (const m of ["all", "struct", "mep", "arch"]) {
      document.getElementById(`layer-solo-${m}`)?.classList.toggle("active", m === mode)
    }
    syncStatusChips()
    renderCanvas()
    const lbl = mode === "all" ? bi("Semua layer standar", "All standard layers") : mode === "struct" ? bi("Solo Struktur (Grid As + Fondasi + Kolom)", "Solo Structure (Grid + Foundation + Columns)") : mode === "mep" ? bi("Solo MEP (Listrik, Plumbing & RCP)", "Solo MEP (Power, Plumbing & RCP)") : bi("Solo Arsitektur (Dinding, Furnitur & Dimensi)", "Solo Architecture (Walls, Furniture & Dims)")
    setFeedback(`Layer: ${lbl}.`)
  }
  document.getElementById("layer-solo-all")?.addEventListener("click", () => applySoloLayer("all"))
  document.getElementById("layer-solo-struct")?.addEventListener("click", () => applySoloLayer("struct"))
  document.getElementById("layer-solo-mep")?.addEventListener("click", () => applySoloLayer("mep"))
  document.getElementById("layer-solo-arch")?.addEventListener("click", () => applySoloLayer("arch"))

  $<HTMLSelectElement>("preset-select").onchange = e => {
    const name = (e.target as HTMLSelectElement).value
    clearSelection()
    active3DCamPreset = "exterior"
    viewer3d?.markCameraNeedsFrame()
    commitDoc(engine.preset(name), `Memuat preset '${name}'.`)
    fitToView()
  }

  $<HTMLSelectElement>("floor-select").onchange = e => {
    const idx = Number((e.target as HTMLSelectElement).value) || 0
    clearSelection()
    runCmd({ SwitchFloor: { floor_index: idx } })
    fitToView()
  }

  $("btn-add-floor").onclick = () => {
    const nextNum = Math.max(1, doc.floors.length) + 1
    clearSelection()
    runCmd({ AddFloor: { name: `Lantai ${nextNum}`, copy_structure: true } })
    fitToView()
  }

  $("btn-del-floor").onclick = () => {
    clearSelection()
    runCmd({ DeleteFloor: { floor_index: doc.active_floor } })
    fitToView()
  }

  $<HTMLSelectElement>("zone-select").onchange = e => {
    runCmd({
      SetProjectInfo: {
        title: doc.title,
        client_name: doc.client_name,
        architect_name: doc.architect_name,
        scale_denom: doc.scale_denom,
        zone: (e.target as HTMLSelectElement).value,
      },
    })
  }

  $<HTMLSelectElement>("scale-select").onchange = e => {
    runCmd({
      SetProjectInfo: {
        title: doc.title,
        client_name: doc.client_name,
        architect_name: doc.architect_name,
        scale_denom: Number((e.target as HTMLSelectElement).value) || 100,
        zone: doc.zone,
      },
    })
  }

  $("btn-theme").onclick = () => applyTheme(themeMode === "dark" ? "light" : "dark")
  document.getElementById("btn-lang")?.addEventListener("click", () => toggleAppLanguage())
  document.getElementById("btn-open-cmd-palette")?.addEventListener("click", () => { closeAllPopovers(); openCommandPalette() })
  document.getElementById("btn-cmd-palette-close")?.addEventListener("click", () => closeCommandPalette())
  const cmdPalInp = document.getElementById("cmd-palette-input") as HTMLInputElement | null
  if (cmdPalInp) {
    cmdPalInp.addEventListener("input", () => { cmdPaletteSelectedIdx = 0; renderCommandPaletteList() })
    cmdPalInp.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { e.preventDefault(); cmdPaletteSelectedIdx++; renderCommandPaletteList() }
      else if (e.key === "ArrowUp") { e.preventDefault(); cmdPaletteSelectedIdx = Math.max(0, cmdPaletteSelectedIdx - 1); renderCommandPaletteList() }
      else if (e.key === "Enter") { e.preventDefault(); executeSelectedPaletteItem() }
      else if (e.key === "Escape") { e.preventDefault(); closeCommandPalette() }
    })
  }
  const bindCustomTexInput = (id: string, slot: "wall" | "floor") => {
    const inp = document.getElementById(id) as HTMLInputElement | null
    if (!inp) return
    inp.onchange = () => {
      const f = inp.files?.[0]
      if (!f) return
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === "string") {
          applyCustomTextureDataUrl(slot, reader.result)
          setFeedback(bi(`Tekstur PBR kustom (${slot === "wall" ? "Dinding" : "Lantai"}) '${f.name}' diterapkan.`, `Custom PBR texture (${slot}) '${f.name}' applied.`))
        }
      }
      reader.readAsDataURL(f)
      inp.value = ""
    }
  }
  bindCustomTexInput("custom-tex-wall-input", "wall")
  bindCustomTexInput("custom-tex-floor-input", "floor")
  const btnToggleSb = document.getElementById("btn-toggle-sidebar")
  if (btnToggleSb) btnToggleSb.onclick = () => setInspectorCollapsed(!inspectorCollapsed)
  const btnRestoreSb = document.getElementById("btn-restore-sidebar")
  if (btnRestoreSb) btnRestoreSb.onclick = () => setInspectorCollapsed(false)
  $("btn-undo").onclick = doUndo
  $("btn-redo").onclick = doRedo
  $("btn-fit").onclick = fitToView
  $("btn-export-pdf").onclick = () => triggerExportPdf("A4")
  $("btn-export-pdf-a3").onclick = () => triggerExportPdf("A3")
  $("btn-export-png").onclick = triggerExportPng
  $("btn-export-svg").onclick = triggerExportSvg
  $("btn-export-dxf").onclick = triggerExportDxf
  $("btn-export-ifc").onclick = () => {
    closeAllPopovers()
    const ifc = engine.exportIfc(doc)
    downloadBlob(ifc, "ortho-model.ifc", "application/x-step;charset=utf-8")
    setFeedback(`Open-BIM IFC4 STEP selesai (${(ifc.length / 1024).toFixed(1)} KB), siap buka di Revit/ArchiCAD/FreeCAD.`)
  }
  $("btn-export-xlsx").onclick = () => {
    closeAllPopovers()
    const bytes = engine.exportXlsx(doc)
    downloadBlob(bytes, "ortho-rab-lengkap.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    setFeedback(`Excel XLSX 6-Sheet berumus (+ Interior 1:1) selesai (${(bytes.length / 1024).toFixed(1)} KB).`)
  }
  const expGalBtn = document.getElementById("btn-export-gallery")
  if (expGalBtn) expGalBtn.onclick = () => openGallery4Modal()
  $("btn-gallery-close").onclick = () => $("gallery-modal").classList.add("hidden")
  $("gallery-modal").onclick = e => { if (e.target === $("gallery-modal")) $("gallery-modal").classList.add("hidden") }
  $("btn-gallery-refresh").onclick = () => openGallery4Modal()
  $("btn-gallery-sheet-dl").onclick = () => { void exportGalleryContactSheetPng() }
  $("btn-export-showcase").onclick = () => {
    closeAllPopovers()
    const htmlStr = buildClientShowcaseHtml()
    const bytes = new TextEncoder().encode(htmlStr)
    downloadBlob(bytes, "ortho-showcase-klien.html", "text/html;charset=utf-8")
    setFeedback(`Client Showcase HTML mandiri siap diunduh (${(bytes.length / 1024).toFixed(1)} KB, bisa dibuka offline di HP/laptop klien).`)
  }
  $("btn-export-csv").onclick = triggerExportCsv
  $("btn-export-sched-csv").onclick = () => {
    const csv = engine.exportScheduleCsv(doc)
    downloadBlob(csv, "ortho-jadwal-kurva-s.csv", "text/csv;charset=utf-8")
    setFeedback(`Kurva-S CSV selesai (${(csv.length / 1024).toFixed(1)} KB), siap buka di Excel/Sheets.`)
  }
  $("btn-export-shop-csv").onclick = () => {
    const csv = engine.exportShoppingCsv(doc)
    downloadBlob(csv, "ortho-belanja-material-sni.csv", "text/csv;charset=utf-8")
    setFeedback(`Daftar Belanja Material SNI CSV selesai (${(csv.length / 1024).toFixed(1)} KB).`)
  }
  const switchRabSubtab = (which: "boq" | "shop" | "fin") => {
    $("rab-view-boq").classList.toggle("active", which === "boq")
    $("rab-view-shop").classList.toggle("active", which === "shop")
    $("rab-view-fin").classList.toggle("active", which === "fin")
    $("rab-pane-boq").classList.toggle("hidden", which !== "boq")
    $("rab-pane-shop").classList.toggle("hidden", which !== "shop")
    $("rab-pane-fin").classList.toggle("hidden", which !== "fin")
  }
  $("rab-view-boq").onclick = () => switchRabSubtab("boq")
  $("rab-view-shop").onclick = () => switchRabSubtab("shop")
  $("rab-view-fin").onclick = () => switchRabSubtab("fin")

  // Tab Aset sub-tabs: 50 Aset vs Built-in Millwork (m') vs Custom 3D (#076, #107)
  const switchAssetsSubtab = (which: "catalog" | "millwork" | "custom") => {
    $("assets-view-catalog").classList.toggle("active", which === "catalog")
    document.getElementById("assets-view-millwork")?.classList.toggle("active", which === "millwork")
    $("assets-view-custom").classList.toggle("active", which === "custom")
    $("assets-pane-catalog").classList.toggle("hidden", which !== "catalog")
    document.getElementById("assets-pane-millwork")?.classList.toggle("hidden", which !== "millwork")
    $("assets-pane-custom").classList.toggle("hidden", which !== "custom")
    if (which === "custom") renderCustomSolidsList()
    if (which === "millwork") renderMillworksList()
  }
  $("assets-view-catalog").onclick = () => switchAssetsSubtab("catalog")
  const mwTabBtn = document.getElementById("assets-view-millwork")
  if (mwTabBtn) mwTabBtn.onclick = () => switchAssetsSubtab("millwork")
  $("assets-view-custom").onclick = () => switchAssetsSubtab("custom")

  const updateMillworkPreview = () => {
    const kind = ($<HTMLSelectElement>("mw-kind")?.value || "KitchenSet") as MillworkKind
    const finish = ($<HTMLSelectElement>("mw-finish")?.value || "HplOak") as MillworkFinish
    const lenCm = Math.max(80, Math.min(800, Number($<HTMLInputElement>("mw-len")?.value) || 260))
    const hasUpper = Boolean((document.getElementById("mw-upper") as HTMLInputElement | null)?.checked)
    const baseRate = kind === "KitchenSet" ? 3_850_000 : kind === "Wardrobe" ? 2_950_000 : 2_450_000
    const finMul = (finish === "DucoWhite" || finish === "HplWalnut") ? 1.18 : 1.0
    const upMul = (kind === "KitchenSet" && hasUpper) ? 1.35 : 1.0
    const est = Math.round((lenCm / 100) * baseRate * finMul * upMul)
    const el = document.getElementById("mw-est-preview")
    if (el) el.textContent = `Estimasi: ${(lenCm / 100).toFixed(2)} m' ≈ Rp ${est.toLocaleString("id-ID")}`
  }
  for (const id of ["mw-kind", "mw-finish", "mw-len", "mw-upper"]) {
    document.getElementById(id)?.addEventListener("change", updateMillworkPreview)
    document.getElementById(id)?.addEventListener("input", updateMillworkPreview)
  }
  updateMillworkPreview()
  const btnMwPlace = document.getElementById("btn-mw-place")
  if (btnMwPlace) {
    btnMwPlace.onclick = () => {
      const kind = ($<HTMLSelectElement>("mw-kind")?.value || "KitchenSet") as MillworkKind
      const finish = ($<HTMLSelectElement>("mw-finish")?.value || "HplOak") as MillworkFinish
      const lenMm = Math.max(800, Math.min(8000, Math.round((Number($<HTMLInputElement>("mw-len")?.value) || 260) * 10)))
      const depMm = Math.max(300, Math.min(900, Math.round((Number($<HTMLInputElement>("mw-dep")?.value) || 60) * 10)))
      const hMm = Math.max(600, Math.min(3200, Math.round((Number($<HTMLInputElement>("mw-h")?.value) || 240) * 10)))
      const rotDeg = Number($<HTMLSelectElement>("mw-rot")?.value) || 0
      const hasUpper = Boolean((document.getElementById("mw-upper") as HTMLInputElement | null)?.checked)
      const label = $<HTMLInputElement>("mw-label")?.value.trim() || `${kind} ${(lenMm / 1000).toFixed(1)}m`
      const anchor = snap.rooms.length > 0 ? snap.rooms[0].centroid : { x: Math.round(doc.lot_width_mm * 0.5), y: Math.round(doc.lot_depth_mm * 0.5) }
      runCmd({
        PlaceMillwork: {
          pos: anchor,
          length_mm: lenMm,
          depth_mm: depMm,
          height_mm: hMm,
          rot_deg: rotDeg,
          kind,
          finish,
          has_upper: hasUpper,
          label,
        },
      })
      renderMillworksList()
      if (is3DVisible()) ensureViewer3dSynced(true)
    }
  }
  document.querySelectorAll<HTMLButtonElement>(".cs-tpl-btn").forEach(btn => {
    btn.onclick = () => {
      const tpl = CUSTOM_SOLID_TEMPLATES[btn.dataset.csTpl || "canopy"]
      if (!tpl) return
      $<HTMLInputElement>("cs-label").value = tpl.label
      $<HTMLSelectElement>("cs-kind").value = tpl.kind
      $<HTMLSelectElement>("cs-mat").value = tpl.mat
      $<HTMLInputElement>("cs-w").value = String(tpl.w)
      $<HTMLInputElement>("cs-d").value = String(tpl.d)
      $<HTMLInputElement>("cs-h").value = String(tpl.h)
      $<HTMLInputElement>("cs-z").value = String(tpl.z)
      $<HTMLInputElement>("cs-rot").value = String(tpl.rot)
      $<HTMLInputElement>("cs-use-rgb").checked = false
      setFeedback(`Template '${tpl.label}' siap dipasang (${tpl.w}x${tpl.d}x${tpl.h} cm @ Z=${tpl.z} cm).`)
    }
  })
  $("btn-cs-place-now").onclick = () => {
    const cx = Math.round(((snap.bounds.min_x + snap.bounds.max_x) * 0.5) / 50) * 50
    const cy = Math.round(((snap.bounds.min_y + snap.bounds.max_y) * 0.5) / 50) * 50
    placeCustomSolidAt({ x: cx || 3000, y: cy || 4000 })
  }
  $("btn-cs-place-mode").onclick = () => {
    placingCustomSolidMode = !placingCustomSolidMode
    if (placingCustomSolidMode && viewMode !== "2d") setViewMode("2d")
    $("btn-cs-place-mode").textContent = placingCustomSolidMode ? "Batal Mode Klik 2D (Esc)" : "Klik Titik di Kanvas 2D"
    setFeedback(placingCustomSolidMode ? "Klik titik mana saja di denah 2D untuk memasang objek custom 3D." : "Mode pasang objek custom dibatalkan.")
    renderCanvas()
  }
  $("btn-cse-save").onclick = () => {
    const cs = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
    if (!cs) return
    const useRgb = $<HTMLInputElement>("cse-use-rgb").checked
    runCmd({
      UpdateCustomSolid: {
        solid_id: cs.id,
        pos: cs.pos,
        width_mm: Math.max(40, Math.round((Number($<HTMLInputElement>("cse-w").value) || 100) * 10)),
        depth_mm: Math.max(40, Math.round((Number($<HTMLInputElement>("cse-d").value) || 40) * 10)),
        height_mm: Math.max(30, Math.round((Number($<HTMLInputElement>("cse-h").value) || 30) * 10)),
        z_mm: Math.round((Number($<HTMLInputElement>("cse-z").value) || 0) * 10),
        rot_deg: Math.round(Number($<HTMLInputElement>("cse-rot").value) || 0),
        kind: $<HTMLSelectElement>("cse-kind").value as CustomSolidKind,
        material: $<HTMLSelectElement>("cse-mat").value,
        color_rgb: useRgb ? hexToRgbU32($<HTMLInputElement>("cse-rgb").value) : 0,
        label: $<HTMLInputElement>("cse-label").value.trim() || cs.label,
      },
    })
  }
  $("btn-cse-rot").onclick = () => {
    const cs = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
    if (!cs) return
    runCmd({
      UpdateCustomSolid: {
        solid_id: cs.id, pos: cs.pos, width_mm: cs.width_mm, depth_mm: cs.depth_mm, height_mm: cs.height_mm,
        z_mm: cs.z_mm, rot_deg: (cs.rot_deg + 90) % 360, kind: cs.kind, material: cs.material, color_rgb: cs.color_rgb, label: cs.label,
      },
    })
  }
  $("btn-cse-dup").onclick = () => {
    const cs = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
    if (!cs) return
    runCmd({
      PlaceCustomSolid: {
        pos: { x: cs.pos.x + Math.max(400, cs.width_mm + 150), y: cs.pos.y },
        width_mm: cs.width_mm, depth_mm: cs.depth_mm, height_mm: cs.height_mm, z_mm: cs.z_mm, rot_deg: cs.rot_deg,
        kind: cs.kind, material: cs.material, color_rgb: cs.color_rgb, label: `${cs.label} Copy`,
      },
    })
  }
  $("btn-cse-del").onclick = () => {
    if (selectedCustomSolidId == null) return
    const id = selectedCustomSolidId
    selectedCustomSolidId = null
    runCmd({ DeleteCustomSolid: { solid_id: id } })
  }

  // Personal Custom Solid Assembly Library (#077)
  renderCustomSolidLibrary()
  $("btn-cs-save-lib").onclick = () => {
    const arr = doc.custom_solids || []
    if (arr.length === 0) {
      setFeedback("Belum ada objek custom 3D di lantai aktif untuk disimpan ke Library.", true)
      return
    }
    const nameInp = $<HTMLInputElement>("cs-lib-name")
    const name = (nameInp.value || "").trim() || `Rakitan Custom (${arr.length} objek)`
    let sumX = 0, sumY = 0
    for (const s of arr) { sumX += s.pos.x; sumY += s.pos.y }
    const cx = sumX / arr.length
    const cy = sumY / arr.length
    const asm: CustomSolidAssembly = {
      id: `cslib_${Date.now().toString(36)}`,
      name,
      createdAt: new Date().toISOString().slice(0, 10),
      items: arr.map(s => ({
        dx: Math.round(s.pos.x - cx),
        dy: Math.round(s.pos.y - cy),
        width_mm: s.width_mm,
        depth_mm: s.depth_mm,
        height_mm: s.height_mm,
        z_mm: s.z_mm,
        rot_deg: s.rot_deg,
        kind: s.kind,
        material: s.material,
        color_rgb: s.color_rgb,
        label: s.label,
      })),
    }
    const lib = [asm, ...loadCustomSolidLib()]
    saveCustomSolidLib(lib)
    nameInp.value = ""
    renderCustomSolidLibrary()
    setFeedback(`Rakitan '${name}' (${arr.length} objek) disimpan ke Library Pribadi.`)
  }
  $("btn-cs-export-lib").onclick = () => {
    const lib = loadCustomSolidLib()
    if (lib.length === 0) {
      setFeedback("Library rakitan pribadi masih kosong.", true)
      return
    }
    const payload = JSON.stringify({ format: "ortho-custom-library-v1", assemblies: lib }, null, 2)
    downloadBlob(new TextEncoder().encode(payload), "ortho-custom-library.json", "application/json")
  }
  const csLibImportInput = $<HTMLInputElement>("cs-lib-import-input")
  $("btn-cs-import-lib").onclick = () => csLibImportInput.click()
  csLibImportInput.onchange = async () => {
    const file = csLibImportInput.files?.[0]
    csLibImportInput.value = ""
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const incoming: CustomSolidAssembly[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.assemblies) ? parsed.assemblies : []
      const valid = incoming.filter(x => x && typeof x.name === "string" && Array.isArray(x.items) && x.items.length > 0)
      if (valid.length === 0) {
        setFeedback("File JSON tidak berisi rakitan custom Ortho yang valid.", true)
        return
      }
      const existing = loadCustomSolidLib()
      const merged = [...valid.map((v, i) => ({ ...v, id: `cslib_imp_${Date.now().toString(36)}_${i}` })), ...existing]
      saveCustomSolidLib(merged)
      renderCustomSolidLibrary()
      setFeedback(`${valid.length} rakitan custom berhasil diimpor ke Library Pribadi.`)
    } catch {
      setFeedback("Gagal membaca file JSON Library Custom.", true)
    }
  }
  const bindFinInput = (id: string, key: "targetJuta" | "dpPct" | "tenorYr" | "ratePct" | "feePct" | "contPct" | "ppnPct") => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null
    if (!el) return
    const handler = () => {
      const v = Number(el.value)
      if (Number.isFinite(v) && v >= 0) {
        finSimState[key] = v
        saveFinSimState()
        updatePanels()
      }
    }
    el.addEventListener("input", handler)
    el.addEventListener("change", handler)
  }
  bindFinInput("fin-target-juta", "targetJuta")
  bindFinInput("fin-dp-pct", "dpPct")
  bindFinInput("fin-tenor-yr", "tenorYr")
  bindFinInput("fin-rate-pct", "ratePct")
  bindFinInput("fin-fee-pct", "feePct")
  bindFinInput("fin-cont-pct", "contPct")
  bindFinInput("fin-ppn-pct", "ppnPct")
  document.getElementById("btn-export-proposal-html")?.addEventListener("click", () => exportCommercialProposalHtml())
  $("btn-export-proposal-pdf").onclick = () => triggerExportPdf("A4")
  $("btn-reset-prices").onclick = () => runCmd("ClearPriceOverrides")

  // RAB A/B Comparison Baseline controls
  $("btn-save-baseline").onclick = () => {
    const lineMap: Record<string, number> = {}
    for (const l of snap.rab.lines) lineMap[l.sku] = l.subtotal_idr
    rabBaseline = {
      label: doc.title.slice(0, 22),
      total_idr: snap.rab.total_idr,
      lines: lineMap,
    }
    try { localStorage.setItem("ortho_rab_baseline_v1", JSON.stringify(rabBaseline)) } catch {}
    updatePanels()
    setFeedback(`Baseline A disimpan: ${snap.rab.total_formatted} (${rabBaseline.label}).`)
  }
  $("btn-clear-baseline").onclick = () => {
    rabBaseline = null
    try { localStorage.removeItem("ortho_rab_baseline_v1") } catch {}
    updatePanels()
    setFeedback("Baseline A dihapus.")
  }

  // Custom AHSP Price Catalog CSV Export / Import
  $("btn-export-prices").onclick = () => {
    const rows = ["sku,category,label,unit,unit_price_idr"]
    for (const l of snap.rab.lines) {
      const safeLbl = `"${String(l.label).replace(/"/g, '""')}"`
      rows.push(`${l.sku},${l.category},${safeLbl},${l.unit},${l.unit_price_idr}`)
    }
    downloadBlob("\uFEFF" + rows.join("\r\n"), "ortho-harga-ahsp.csv", "text/csv;charset=utf-8")
    setFeedback(`Katalog harga AHSP (${snap.rab.lines.length} item) diekspor ke ortho-harga-ahsp.csv.`)
  }
  $("btn-import-prices").onclick = () => $("price-import-input").click()
  $<HTMLInputElement>("price-import-input").onchange = async e => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const txt = (await file.text()).replace(/^\uFEFF/, "")
      const pairs: { sku: string; price: number }[] = []
      if (file.name.toLowerCase().endsWith(".json")) {
        const parsed = JSON.parse(txt)
        if (Array.isArray(parsed)) {
          for (const it of parsed) {
            if (it?.sku && typeof it.unit_price_idr === "number") pairs.push({ sku: String(it.sku), price: Math.round(it.unit_price_idr) })
          }
        } else if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "number") pairs.push({ sku: k, price: Math.round(v) })
          }
        }
      } else {
        const lines = txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
        for (const ln of lines) {
          if (ln.toLowerCase().startsWith("sku,")) continue
          // Parse first field as SKU and last numeric field as unit_price_idr
          const firstComma = ln.indexOf(",")
          const lastComma = ln.lastIndexOf(",")
          if (firstComma > 0 && lastComma >= firstComma) {
            const sku = ln.slice(0, firstComma).replace(/^"|"$/g, "").trim()
            const rawPrice = ln.slice(lastComma + 1).replace(/[^0-9]/g, "")
            const price = Number(rawPrice)
            if (sku && Number.isFinite(price) && price > 0) pairs.push({ sku, price })
          }
        }
      }
      if (pairs.length === 0) {
        setFeedback("Tidak ada baris sku/harga valid di file AHSP.", true)
      } else {
        let cur = structuredClone(doc)
        let applied = 0
        for (const p of pairs) {
          const res = engine.apply(cur, { SetPriceOverride: { sku: p.sku, unit_price_idr: p.price } })
          if (res.ok) { cur = normalizeDoc(res.doc); applied++ }
        }
        if (applied > 0) commitDoc(cur, `Mengimpor ${applied} harga satuan AHSP dari '${file.name}'.`)
      }
    } catch {
      setFeedback("Gagal membaca file katalog harga AHSP (.csv / .json).", true)
    }
    ;(e.target as HTMLInputElement).value = ""
  }

  // Shareable Read-Only Client Link + Embedded Review Pins (#share=gz:...)
  const copyShareLink = async (prefixMsg: string) => {
    try {
      const hash = await encodeShareHash(doc, reviewPins)
      const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`
      history.replaceState(null, "", hash)
      let copied = false
      try {
        await navigator.clipboard.writeText(fullUrl)
        copied = true
      } catch {}
      const pinSuffix = reviewPins.length > 0 ? ` + ${reviewPins.length} pin review` : ""
      setFeedback(copied
        ? `${prefixMsg} disalin (${(hash.length / 1024).toFixed(1)} KB${pinSuffix}, siap kirim via WhatsApp).`
        : `${prefixMsg} dibuat di URL bar (${(hash.length / 1024).toFixed(1)} KB${pinSuffix}).`)
    } catch {
      setFeedback("Gagal membuat link share terkompresi.", true)
    }
  }
  $("btn-share-link").onclick = () => copyShareLink("Link pratinjau klien")
  $("btn-copy-reply-link").onclick = () => copyShareLink("Link balasan review klien")
  $("btn-pin-mode").onclick = () => setReviewPinMode(!reviewPinMode)
  const submitPendingPin = () => {
    if (!pendingPinPos) return
    const text = $<HTMLInputElement>("pin-text").value.trim()
    if (!text) { setFeedback("Isi catatan komentar terlebih dahulu.", true); return }
    const author = $<HTMLInputElement>("pin-author").value.trim() || (readOnlyShareMode ? "Klien" : "Arsitek")
    reviewPins.push({
      id: Date.now(),
      floor: doc.active_floor || 0,
      pos: pendingPinPos,
      author,
      text,
      resolved: false,
      createdAt: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    })
    saveReviewPinsLocal()
    setReviewPinMode(false)
    switchTab("lint")
    updatePanels()
    renderCanvas()
    setFeedback(`Pin review #${reviewPins.length} ditambahkan oleh ${author}.`)
  }
  $("btn-pin-save").onclick = submitPendingPin
  $("btn-pin-cancel").onclick = () => setReviewPinMode(false)
  $<HTMLInputElement>("pin-text").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); submitPendingPin() }
    else if (e.key === "Escape") { e.preventDefault(); setReviewPinMode(false) }
  })
  $("btn-clone-shared").onclick = () => {
    setReadOnlyMode(false)
    setReviewPinMode(false)
    history.replaceState(null, "", window.location.pathname)
    saveReviewPinsLocal()
    try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
    setFeedback("Denah dan catatan review diduplikasi ke ruang kerja lokal Anda, mode edit aktif.")
  }

  // Quick Room Module Stamp buttons in Properti tab
  document.querySelectorAll<HTMLButtonElement>(".stamp-quick-btn").forEach(btn => {
    btn.onclick = () => {
      fixtureKind = `mod:${btn.dataset.mod}`
      setViewMode("2d")
      setTool("fixture")
      setFeedback(`Klik di kanvas untuk menempelkan ${btn.textContent?.trim()}.`)
    }
  })

  // Parametric Auto-Layout Generator Modal
  const openGenModal = () => {
    $<HTMLInputElement>("gen-w").value = String(Math.max(5, Math.min(14, Math.round(doc.lot_width_mm / 100) / 10)))
    $<HTMLInputElement>("gen-d").value = String(Math.max(8, Math.min(22, Math.round(doc.lot_depth_mm / 100) / 10)))
    $("gen-modal").classList.remove("hidden")
    runGeneratorPreview()
  }
  const closeGenModal = () => $("gen-modal").classList.add("hidden")
  const runGeneratorPreview = () => {
    const lwM = Math.max(5, Math.min(14, Number($<HTMLInputElement>("gen-w").value) || 7))
    const ldM = Math.max(8, Math.min(22, Number($<HTMLInputElement>("gen-d").value) || 13))
    const beds = Number($<HTMLSelectElement>("gen-beds").value) || 2
    const floors = Number($<HTMLSelectElement>("gen-floors").value) || 1
    const hasCarport = $<HTMLInputElement>("gen-carport").checked
    lastGeneratedVariants = engine.generate({
      lot_width_mm: Math.round(lwM * 1000),
      lot_depth_mm: Math.round(ldM * 1000),
      bedrooms: beds,
      floors,
      has_carport: hasCarport,
      zone: doc.zone || "jabodetabek",
      roof_style: "pelana",
    })
    const resEl = $("gen-results")
    resEl.innerHTML = lastGeneratedVariants.map((v, idx) => {
      const m2 = (v.floor_m2_x100 / 100).toFixed(2)
      const diffTxt = rabBaseline
        ? (() => {
            const d = v.rab_total_idr - rabBaseline.total_idr
            return d === 0 ? "Sama dg A" : d > 0 ? `+Rp ${d.toLocaleString("id-ID")} vs A` : `-Rp ${Math.abs(d).toLocaleString("id-ID")} vs A`
          })()
        : `${v.cost_per_m2_formatted}/m2`
      return `
        <div class="gen-card">
          <div>
            <div class="gen-card-title">${v.doc.title}</div>
            <div class="gen-card-spec mono">${m2} m2 · ${v.room_count} Ruang · Atap ${v.doc.roof_style.toUpperCase()}</div>
          </div>
          <div>
            <div class="gen-card-rab mono">${v.rab_total_formatted}</div>
            <div class="gen-card-meta mono">
              <span>${diffTxt}</span>
              <span class="gen-badge-ok">${v.lint_errors} ERR / ${v.lint_warnings} W</span>
            </div>
          </div>
          <button type="button" class="btn-ink full mono gen-apply-btn" data-gen-idx="${idx}">Terapkan Opsi ${String.fromCharCode(65 + idx)}</button>
        </div>
      `
    }).join("")
    resEl.querySelectorAll<HTMLButtonElement>(".gen-apply-btn").forEach(btn => {
      btn.onclick = () => {
        const v = lastGeneratedVariants[Number(btn.dataset.genIdx)]
        if (!v) return
        clearSelection()
        commitDoc(normalizeDoc(structuredClone(v.doc)), `Menerapkan ${v.doc.title} (${v.rab_total_formatted}).`)
        closeGenModal()
        fitToView()
      }
    })
  }
  $("btn-generator").onclick = openGenModal
  $("btn-gen-close").onclick = closeGenModal
  $("btn-gen-run").onclick = runGeneratorPreview

  // Smart Copilot Command Drawer with Diff & RAB Preview (#039)
  let lastCopilotPlan: CopilotPlanResult | null = null
  const openCopilotModal = () => {
    $("copilot-modal").classList.remove("hidden")
    setTimeout(() => $<HTMLInputElement>("copilot-input").focus(), 10)
  }
  const closeCopilotModal = () => $("copilot-modal").classList.add("hidden")
  const renderCopilotPlanResult = (res: CopilotPlanResult) => {
    const outEl = $("copilot-preview")
    lastCopilotPlan = res.ok ? res : null
    if (!res.ok || !res.afterSnap) {
      outEl.innerHTML = `<div class="lint-card ${res.summary.includes("LULUS") ? "Info" : "Warning"}">${res.summary}</div>`
      return
    }
    const deltaCls = res.deltaRabIdr > 0 ? "up" : res.deltaRabIdr < 0 ? "down" : ""
    const climBefore = res.beforeSnap.climate?.overall_score ?? 0
    const climAfter = res.afterSnap.climate?.overall_score ?? 0
    const strBefore = (res.beforeSnap.structure?.floating_cols ?? 0) + (res.beforeSnap.structure?.long_spans ?? 0)
    const strAfter = (res.afterSnap.structure?.floating_cols ?? 0) + (res.afterSnap.structure?.long_spans ?? 0)
    outEl.innerHTML = `
      <div class="copilot-diff-card">
        <div class="copilot-kpi-row mono">
          <div class="copilot-kpi">
            <div class="k">SELISIH RAB (DELTA)</div>
            <div class="v ${deltaCls}">${formatCopilotDelta(res.deltaRabIdr)}</div>
            <div class="climate-sub">${res.beforeSnap.rab.total_formatted} &rarr; ${res.afterSnap.rab.total_formatted}</div>
          </div>
          <div class="copilot-kpi">
            <div class="k">AUDIT &amp; STRUKTUR</div>
            <div class="v">${res.afterSnap.lint.error_count} ERR · ${res.afterSnap.lint.warning_count} W</div>
            <div class="climate-sub">Struktur: ${strBefore} &rarr; ${strAfter} · ${res.afterSnap.pbg.passed ? "PBG OK" : "Cek PBG"}</div>
          </div>
          <div class="copilot-kpi">
            <div class="k">SKOR IKLIM TROPIS</div>
            <div class="v">${climBefore} &rarr; ${climAfter}/100</div>
            <div class="climate-sub">Ventilasi silang ${res.afterSnap.climate?.cross_vent_rooms ?? 0}/${res.afterSnap.climate?.total_rooms ?? 0}</div>
          </div>
        </div>
        <div class="micro-label mono">RENCANA AKSI (${res.steps.length} PERUBAHAN ATOMIK)</div>
        <ul class="copilot-steps">${res.steps.map(st => `<li>${st}</li>`).join("")}</ul>
        <div class="prop-row-2">
          <button id="btn-copilot-apply" type="button" class="btn-vermilion mono">Terapkan Perubahan (1 Undo)</button>
          <button id="btn-copilot-discard" type="button" class="btn-outline mono">Batal</button>
        </div>
      </div>
    `
    const bApp = document.getElementById("btn-copilot-apply")
    if (bApp) {
      bApp.onclick = () => {
        if (!lastCopilotPlan?.previewDoc) return
        clearSelection()
        commitDoc(lastCopilotPlan.previewDoc, `Copilot diterapkan: ${lastCopilotPlan.summary}`)
        fitToView()
        closeCopilotModal()
      }
    }
    const bDisc = document.getElementById("btn-copilot-discard")
    if (bDisc) bDisc.onclick = closeCopilotModal
  }
  const runCopilotSim = () => {
    const prompt = $<HTMLInputElement>("copilot-input").value.trim()
    renderCopilotPlanResult(simulateCopilotPrompt(prompt, doc, snap, engine, normalizeDoc))
  }
  const runCopilotAutoFix = () => {
    openCopilotModal()
    $<HTMLInputElement>("copilot-input").value = "Auto-Fix Semua Temuan Audit & Struktur"
    renderCopilotPlanResult(simulateCopilotAutoFix(doc, snap, engine, normalizeDoc))
  }
  $("btn-copilot").onclick = openCopilotModal
  $("btn-copilot-close").onclick = closeCopilotModal
  $("btn-copilot-sim").onclick = runCopilotSim
  const btnAutoFixCop = document.getElementById("btn-copilot-autofix")
  if (btnAutoFixCop) btnAutoFixCop.onclick = runCopilotAutoFix
  const btnAutoFixAud = document.getElementById("btn-audit-autofix")
  if (btnAutoFixAud) btnAutoFixAud.onclick = runCopilotAutoFix
  $<HTMLInputElement>("copilot-input").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); runCopilotSim() }
    else if (e.key === "Escape") { e.preventDefault(); closeCopilotModal() }
  })
  document.querySelectorAll<HTMLButtonElement>(".copilot-chip[data-prompt]").forEach(btn => {
    btn.onclick = () => {
      $<HTMLInputElement>("copilot-input").value = btn.dataset.prompt || ""
      runCopilotSim()
    }
  })
  $("gen-modal").addEventListener("click", e => {
    if (e.target === $("gen-modal")) closeGenModal()
  })

  // Multi-Project Workspace Manager & Revision History Modal
  const openProjectsModal = () => {
    $<HTMLInputElement>("proj-save-name").value = doc.title || "Proyek Baru"
    const revs = loadRevisions()
    $<HTMLInputElement>("rev-save-label").value = `Rev ${revs.length + 1}`
    renderProjectsModal()
    $("projects-modal").classList.remove("hidden")
  }
  const closeProjectsModal = () => $("projects-modal").classList.add("hidden")
  const renderProjectsModal = () => {
    const projs = loadSavedProjects()
    const projEl = $("proj-list")
    if (projs.length === 0) {
      projEl.innerHTML = `<div class="proj-empty mono">Belum ada proyek lokal tersimpan. Klik "+ Simpan Proyek Aktif" di atas.</div>`
    } else {
      projEl.innerHTML = projs.map(p => `
        <div class="proj-row">
          <div class="proj-info">
            <div class="proj-name">${p.name}</div>
            <div class="proj-meta mono">${p.areaM2} m2 · ${p.floorCount} Lt · ${p.rabFormatted} · ${p.updatedAt}</div>
          </div>
          <div class="proj-actions mono">
            <button type="button" class="btn-ink proj-open-btn" data-pid="${p.id}">Buka</button>
            <button type="button" class="btn-outline proj-dup-btn" data-pid="${p.id}">Duplikat</button>
            <button type="button" class="btn-flat proj-del-btn" data-pid="${p.id}">Hapus</button>
          </div>
        </div>
      `).join("")
      projEl.querySelectorAll<HTMLButtonElement>(".proj-open-btn").forEach(b => {
        b.onclick = () => {
          const item = loadSavedProjects().find(x => x.id === b.dataset.pid)
          if (!item) return
          clearSelection()
          commitDoc(normalizeDoc(structuredClone(item.doc)), `Membuka proyek '${item.name}'.`)
          closeProjectsModal()
          fitToView()
        }
      })
      projEl.querySelectorAll<HTMLButtonElement>(".proj-dup-btn").forEach(b => {
        b.onclick = () => {
          const all = loadSavedProjects()
          const item = all.find(x => x.id === b.dataset.pid)
          if (!item) return
          const copy: SavedProject = {
            ...structuredClone(item),
            id: `p_${Date.now()}`,
            name: `${item.name} (Salinan)`,
            updatedAt: new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }),
          }
          all.unshift(copy)
          saveSavedProjects(all)
          renderProjectsModal()
          setFeedback(`Proyek diduplikasi sebagai '${copy.name}'.`)
        }
      })
      projEl.querySelectorAll<HTMLButtonElement>(".proj-del-btn").forEach(b => {
        b.onclick = () => {
          saveSavedProjects(loadSavedProjects().filter(x => x.id !== b.dataset.pid))
          renderProjectsModal()
        }
      })
    }

    const revs = loadRevisions()
    const revEl = $("rev-list")
    if (revs.length === 0) {
      revEl.innerHTML = `<div class="proj-empty mono">Belum ada snapshot revisi. Simpan "Rev 1" sebelum mengubah desain besar.</div>`
    } else {
      revEl.innerHTML = revs.map(rv => {
        const diff = snap.rab.total_idr - rv.rabIdr
        const dTxt = diff === 0 ? "sama" : diff > 0 ? `+Rp ${diff.toLocaleString("id-ID")} saat ini` : `-Rp ${Math.abs(diff).toLocaleString("id-ID")} saat ini`
        return `
          <div class="proj-row">
            <div class="proj-info">
              <div class="proj-name">${rv.label} <span class="mono" style="font-size:10px;color:var(--muted)">(${rv.projectTitle})</span></div>
              <div class="proj-meta mono">${rv.rabFormatted} · ${dTxt} · ${rv.createdAt}</div>
            </div>
            <div class="proj-actions mono">
              <button type="button" class="btn-ink rev-rest-btn" data-rid="${rv.id}">Pulihkan</button>
              <button type="button" class="btn-flat rev-del-btn" data-rid="${rv.id}">Hapus</button>
            </div>
          </div>
        `
      }).join("")
      revEl.querySelectorAll<HTMLButtonElement>(".rev-rest-btn").forEach(b => {
        b.onclick = () => {
          const item = loadRevisions().find(x => x.id === b.dataset.rid)
          if (!item) return
          clearSelection()
          commitDoc(normalizeDoc(structuredClone(item.doc)), `Memulihkan snapshot '${item.label}'.`)
          closeProjectsModal()
          fitToView()
        }
      })
      revEl.querySelectorAll<HTMLButtonElement>(".rev-del-btn").forEach(b => {
        b.onclick = () => {
          saveRevisions(loadRevisions().filter(x => x.id !== b.dataset.rid))
          renderProjectsModal()
        }
      })
    }
  }
  $("btn-projects").onclick = openProjectsModal
  $("btn-open-projects-tab").onclick = openProjectsModal
  $("btn-proj-close").onclick = closeProjectsModal
  $("projects-modal").addEventListener("click", e => {
    if (e.target === $("projects-modal")) closeProjectsModal()
  })
  $("btn-proj-save").onclick = () => {
    const name = $<HTMLInputElement>("proj-save-name").value.trim() || doc.title || "Proyek Ortho"
    const all = loadSavedProjects()
    const entry: SavedProject = {
      id: `p_${Date.now()}`,
      name,
      updatedAt: new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }),
      floorCount: snap.rab.floor_count || 1,
      areaM2: (snap.rab.total_floor_m2_x100 / 100).toFixed(1),
      rabFormatted: snap.rab.total_formatted,
      doc: structuredClone(doc),
    }
    const existingIdx = all.findIndex(x => x.name.toLowerCase() === name.toLowerCase())
    if (existingIdx >= 0) all[existingIdx] = { ...entry, id: all[existingIdx].id }
    else all.unshift(entry)
    saveSavedProjects(all)
    renderProjectsModal()
    setFeedback(`Proyek '${name}' tersimpan di Workspace lokal (${all.length} proyek).`)
  }
  $("btn-rev-save").onclick = () => {
    const revs = loadRevisions()
    const label = $<HTMLInputElement>("rev-save-label").value.trim() || `Rev ${revs.length + 1}`
    revs.unshift({
      id: `r_${Date.now()}`,
      projectTitle: doc.title || "Proyek",
      label,
      createdAt: new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }),
      rabIdr: snap.rab.total_idr,
      rabFormatted: snap.rab.total_formatted,
      doc: structuredClone(doc),
    })
    saveRevisions(revs)
    $<HTMLInputElement>("rev-save-label").value = `Rev ${revs.length + 1}`
    renderProjectsModal()
    setFeedback(`Snapshot '${label}' (${snap.rab.total_formatted}) disimpan.`)
  }

  $("btn-save-json").onclick = () => { void saveProjectToDisk(false) }
  document.getElementById("btn-export-zip")?.addEventListener("click", () => {
    closeAllPopovers()
    void exportPortableOrthoZip()
  })
  document.getElementById("btn-open-snapshots")?.addEventListener("click", () => {
    closeAllPopovers()
    openSnapshotsModal()
  })
  document.getElementById("btn-snap-close")?.addEventListener("click", () => document.getElementById("snapshots-modal")?.classList.add("hidden"))
  document.getElementById("snapshots-modal")?.addEventListener("click", e => {
    if (e.target === document.getElementById("snapshots-modal")) document.getElementById("snapshots-modal")?.classList.add("hidden")
  })
  document.getElementById("btn-snap-save")?.addEventListener("click", () => saveRevisionSnapshot())
  document.getElementById("btn-snap-export-zip")?.addEventListener("click", () => { void exportPortableOrthoZip() })
  document.getElementById("btn-snap-clear-diff")?.addEventListener("click", () => setVisualDiffSnapshot(null))
  document.getElementById("btn-diff-close")?.addEventListener("click", () => setVisualDiffSnapshot(null))
  $("btn-load-json").onclick = () => { void openProjectFromDisk() }
  $<HTMLInputElement>("file-open-input").onchange = async e => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const lowName = file.name.toLowerCase()
      if (lowName.endsWith(".zip")) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const files = unpackOrthoZip(bytes)
        const dec = new TextDecoder("utf-8")
        const projBytes = files.get("project.ortho.json")
        if (!projBytes) throw new Error("project.ortho.json tidak ditemukan dalam bundel ZIP.")
        const parsed = normalizeDoc(JSON.parse(dec.decode(projBytes)) as PlanDoc)
        const snapBytes = files.get("snapshots.json")
        if (snapBytes) {
          try {
            const loadedSnaps = JSON.parse(dec.decode(snapBytes)) as RevisionSnapshot[]
            saveRevisionSnapshotsList(loadedSnaps)
          } catch {}
        }
        let restoredGlbs = 0
        for (const [fname, data] of files.entries()) {
          if (fname.startsWith("models/") && fname.endsWith(".glb")) {
            const aid = fname.slice("models/".length, -".glb".length)
            viewer3d?.registerAssetGlb(aid, data)
            restoredGlbs += 1
          }
        }
        const texMetaBytes = files.get("textures/meta.json")
        if (texMetaBytes) {
          try {
            const tm = JSON.parse(dec.decode(texMetaBytes))
            if (typeof tm.tileSizeM === "number") customTexTileSizeM = tm.tileSizeM
            if (typeof tm.wallDataUrl === "string") applyCustomTextureDataUrl("wall", tm.wallDataUrl)
            if (typeof tm.floorDataUrl === "string") applyCustomTextureDataUrl("floor", tm.floorDataUrl)
          } catch {}
        }
        clearSelection()
        commitDoc(parsed, `Bundel '${file.name}' dibuka (${parsed.walls.length} dinding${restoredGlbs > 0 ? `, ${restoredGlbs} aset GLB` : ""}).`)
        fitToView()
      } else {
        const txt = await file.text()
        if (lowName.endsWith(".dxf")) {
          const imported = normalizeDoc(engine.importDxf(txt))
          clearSelection()
          commitDoc(imported, `Impor DXF '${file.name}' berhasil (${imported.walls.length} dinding).`)
          fitToView()
        } else if (lowName.endsWith(".ifc")) {
          const imported = normalizeDoc(engine.importIfc(txt))
          clearSelection()
          commitDoc(imported, `Impor Open-BIM IFC4 '${file.name}' berhasil (${imported.walls.length} dinding, ${imported.columns.length} kolom).`)
          fitToView()
        } else {
          const parsed = normalizeDoc(JSON.parse(txt) as PlanDoc)
          clearSelection()
          commitDoc(parsed, `Membuka ${file.name}`)
          fitToView()
        }
      }
    } catch {
      setFeedback("File .ortho.json / .ortho.zip / .dxf / .ifc tidak valid.", true)
    }
    ;(e.target as HTMLInputElement).value = ""
  }

  $<HTMLInputElement>("trace-file-input").onchange = e => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      traceImg = img
      traceMmPerPx = Math.max(2, doc.lot_width_mm / Math.max(100, img.naturalWidth))
      traceOriginWorld = { x: 0, y: 0 }
      traceCalibMode = false
      traceCalibA = null
      traceCalibB = null
      setTool("trace")
      setFeedback(`Gambar referensi '${file.name}' dimuat. Klik Kalibrasi 2-Titik untuk skala presisi.`)
    }
    img.src = url
    ;(e.target as HTMLInputElement).value = ""
  }

  // Contextual Entity Editor Buttons
  $("btn-save-wall").onclick = () => {
    if (selectedWallId == null) return
    runCmd({
      UpdateWall: {
        wall_id: selectedWallId,
        kind: $<HTMLSelectElement>("wall-edit-kind").value,
        thickness_mm: Math.max(50, Number($<HTMLInputElement>("wall-edit-thick").value) || 150),
        height_mm: Math.max(500, Number($<HTMLInputElement>("wall-edit-height").value) || 3000),
      },
    })
    const bEl = document.getElementById("wall-edit-bulge") as HTMLInputElement | null
    if (bEl) {
      const bulgeMm = Math.round((Number(bEl.value) || 0) * 10)
      const curW = doc.walls.find(x => x.id === selectedWallId)
      if (curW && bulgeMm !== (curW.arc_bulge_mm || 0)) {
        runCmd({ SetWallArc: { wall_id: selectedWallId, bulge_mm: bulgeMm } })
      }
    }
  }
  const applyQuickArc = (cm: number) => {
    if (selectedWallId == null) return
    const bEl = document.getElementById("wall-edit-bulge") as HTMLInputElement | null
    if (bEl) bEl.value = String(cm)
    runCmd({ SetWallArc: { wall_id: selectedWallId, bulge_mm: cm * 10 } })
  }
  const btnArcFlat = document.getElementById("btn-wall-arc-flat")
  if (btnArcFlat) btnArcFlat.onclick = () => applyQuickArc(0)
  const btnArcPos = document.getElementById("btn-wall-arc-pos")
  if (btnArcPos) btnArcPos.onclick = () => applyQuickArc(50)
  const btnArcNeg = document.getElementById("btn-wall-arc-neg")
  if (btnArcNeg) btnArcNeg.onclick = () => applyQuickArc(-50)
  $("btn-del-wall").onclick = deleteSelectedEntity
  document.querySelectorAll<HTMLButtonElement>("#wall-finish-swatches .swatch-btn").forEach(btn => {
    btn.onclick = () => {
      if (selectedWallId == null) return
      runCmd({ SetWallFinish: { wall_id: selectedWallId, finish: btn.dataset.finish } })
    }
  })
  const wallPaintEditorInp = document.getElementById("wall-edit-paint") as HTMLInputElement | null
  if (wallPaintEditorInp) {
    wallPaintEditorInp.onchange = () => {
      if (selectedWallId == null) return
      const hex = wallPaintEditorInp.value.toUpperCase()
      runCmd({ SetWallPaint: { wall_id: selectedWallId, paint_rgb: hexToRgbU32(hex) } })
    }
  }
  $<HTMLSelectElement>("prop-roof-finish").onchange = e => {
    runCmd({ SetRoofFinish: { finish: (e.target as HTMLSelectElement).value } })
  }
  const applyPropRoofConfig = () => {
    const pitch_deg = Math.max(12, Math.min(40, Math.round(Number($<HTMLInputElement>("prop-roof-pitch")?.value) || 30)))
    const overhang_mm = Math.max(300, Math.min(1500, Math.round((Number($<HTMLInputElement>("prop-roof-overhang")?.value) || 85) * 10)))
    const courtyard_cut = Boolean($<HTMLInputElement>("prop-roof-courtyard")?.checked)
    runCmd({ SetRoofConfig: { pitch_deg, overhang_mm, courtyard_cut } })
  }
  const prp = document.getElementById("prop-roof-pitch")
  const pro = document.getElementById("prop-roof-overhang")
  const prc = document.getElementById("prop-roof-courtyard")
  if (prp) prp.onchange = applyPropRoofConfig
  if (pro) pro.onchange = applyPropRoofConfig
  if (prc) prc.onchange = applyPropRoofConfig
  const applyPropExteriorStyle = () => {
    const fence_style = ($<HTMLSelectElement>("prop-fence-style")?.value || "wood_slats")
    const driveway_style = ($<HTMLSelectElement>("prop-driveway-style")?.value || "stone")
    runCmd({ SetExteriorStyle: { fence_style, driveway_style } })
  }
  const pfn = document.getElementById("prop-fence-style")
  const pdv = document.getElementById("prop-driveway-style")
  const pst = document.getElementById("prop-stair-style") as HTMLSelectElement | null
  const pcn = document.getElementById("prop-canopy-style") as HTMLSelectElement | null
  if (pfn) pfn.onchange = applyPropExteriorStyle
  if (pdv) pdv.onchange = applyPropExteriorStyle
  if (pst) pst.onchange = () => runCmd({ SetStairStyle: { style: pst.value || "concrete" } })
  if (pcn) pcn.onchange = () => { runCmd({ SetCanopyStyle: { style: pcn.value || "hollow_glass" } }); if (is3DVisible()) ensureViewer3dSynced(true) }

  // Site & Outdoor Living Pro 1-Click Quick-Place Buttons (#108)
  document.getElementById("btn-site-add-pool")?.addEventListener("click", () => {
    const px = Math.round(doc.lot_width_mm * 0.5)
    const py = Math.max(1500, doc.lot_depth_mm - 1400)
    const pw = Math.min(4800, Math.max(2400, doc.lot_width_mm - 1400))
    runCmd({ PlaceFixture: { pos: { x: px, y: py }, width_mm: pw, depth_mm: 2200, rot_deg: 0, label: "Kolam Renang", kind: "SwimmingPool" } })
    if (is3DVisible()) ensureViewer3dSynced(true)
  })
  document.getElementById("btn-site-add-canopy")?.addEventListener("click", () => {
    const px = Math.round(doc.lot_width_mm * 0.72)
    const py = 2200
    runCmd({ PlaceFixture: { pos: { x: px, y: py }, width_mm: 3000, depth_mm: 4600, rot_deg: 0, label: "Kanopi Carport", kind: "CanopyCarport" } })
    if (is3DVisible()) ensureViewer3dSynced(true)
  })
  document.getElementById("btn-site-add-gate")?.addEventListener("click", () => {
    const px = Math.round(doc.lot_width_mm * 0.72)
    runCmd({ PlaceFixture: { pos: { x: px, y: 120 }, width_mm: 3000, depth_mm: 160, rot_deg: 0, label: "Gerbang Geser Depan", kind: "SlidingGate" } })
    if (is3DVisible()) ensureViewer3dSynced(true)
  })
  document.getElementById("btn-site-add-stepping")?.addEventListener("click", () => {
    const px = Math.round(doc.lot_width_mm * 0.25)
    runCmd({ PlaceFixture: { pos: { x: px, y: 1600 }, width_mm: 900, depth_mm: 2800, rot_deg: 0, label: "Jalan Setapak Batu", kind: "SteppingPath" } })
    if (is3DVisible()) ensureViewer3dSynced(true)
  })

  const opArchCb = document.getElementById("op-edit-arch-top") as HTMLInputElement | null
  if (opArchCb) {
    opArchCb.onchange = () => {
      if (selectedOpeningId == null) return
      runCmd({ SetOpeningArchTop: { opening_id: selectedOpeningId, arch_top: opArchCb.checked } })
    }
  }
  const wallPhaseSel = document.getElementById("wall-edit-phase") as HTMLSelectElement | null
  if (wallPhaseSel) {
    wallPhaseSel.onchange = () => {
      if (selectedWallId == null) return
      runCmd({ SetEntityPhase: { target_kind: "wall", entity_id: selectedWallId, phase: wallPhaseSel.value } })
    }
  }
  const opPhaseSel = document.getElementById("op-edit-phase") as HTMLSelectElement | null
  if (opPhaseSel) {
    opPhaseSel.onchange = () => {
      if (selectedOpeningId == null) return
      runCmd({ SetEntityPhase: { target_kind: "opening", entity_id: selectedOpeningId, phase: opPhaseSel.value } })
    }
  }
  const csPhaseSel = document.getElementById("cse-phase") as HTMLSelectElement | null
  if (csPhaseSel) {
    csPhaseSel.onchange = () => {
      if (selectedCustomSolidId == null) return
      runCmd({ SetEntityPhase: { target_kind: "custom_solid", entity_id: selectedCustomSolidId, phase: csPhaseSel.value } })
    }
  }
  const btnRenoEx = document.getElementById("btn-reno-mark-existing")
  if (btnRenoEx) {
    btnRenoEx.onclick = () => {
      runCmd({ SetEntityPhase: { target_kind: "all_existing", entity_id: 0, phase: "Existing" } })
    }
  }
  const btnRenoNew = document.getElementById("btn-reno-reset-new")
  if (btnRenoNew) {
    btnRenoNew.onclick = () => {
      runCmd({ SetEntityPhase: { target_kind: "all_existing", entity_id: 0, phase: "New" } })
    }
  }
  document.querySelectorAll<HTMLButtonElement>("#reno-view-strip [data-reno-view]").forEach(btn => {
    btn.onclick = () => {
      runCmd({ SetRenoView: { mode: btn.dataset.renoView || "after" } })
    }
  })

  $("btn-save-op").onclick = () => {
    if (selectedOpeningId == null) return
    const o = doc.openings.find(x => x.id === selectedOpeningId)
    if (!o) return
    const kindSel = ($<HTMLSelectElement>("op-edit-kind")?.value || "")
    const prevLeft = Boolean(o.kind?.DoorSingle?.swing_left)
    const prevOut = Boolean(o.kind?.DoorSingle?.swing_out || o.kind?.DoorDouble?.swing_out || o.kind?.DoorPivot?.swing_out)
    let nextKind: any = o.kind
    if (kindSel === "DoorSingle") nextKind = { DoorSingle: { swing_left: prevLeft, swing_out: prevOut } }
    else if (kindSel === "DoorDouble") nextKind = { DoorDouble: { swing_out: prevOut } }
    else if (kindSel === "DoorSliding") nextKind = "DoorSliding"
    else if (kindSel === "DoorBifold") nextKind = "DoorBifold"
    else if (kindSel === "DoorPivot") nextKind = { DoorPivot: { swing_out: prevOut } }
    else if (kindSel === "Archway") nextKind = "Archway"
    else if (kindSel === "Window") nextKind = { Window: { sill_mm: o.kind?.Window?.sill_mm ?? 900 } }
    else if (kindSel === "WindowCorner") nextKind = { WindowCorner: { sill_mm: o.kind?.WindowCorner?.sill_mm ?? 450 } }
    else if (kindSel === "Vent") nextKind = { Vent: { sill_mm: o.kind?.Vent?.sill_mm ?? 2100 } }
    else if (kindSel === "LouverVent") nextKind = { LouverVent: { sill_mm: o.kind?.LouverVent?.sill_mm ?? 1400 } }
    runCmd({
      UpdateOpening: {
        opening_id: o.id,
        code: $<HTMLInputElement>("op-edit-code").value.trim() || o.code,
        offset_mm: Math.max(0, Math.round((Number($<HTMLInputElement>("op-edit-offset").value) || 0) * 10)),
        width_mm: Math.max(300, Math.round((Number($<HTMLInputElement>("op-edit-w").value) || 80) * 10)),
        height_mm: Math.max(300, Math.round((Number($<HTMLInputElement>("op-edit-h").value) || 210) * 10)),
        kind: nextKind,
      },
    })
  }
  $("btn-flip-op").onclick = flipSelectedOpening
  $("btn-del-op").onclick = deleteSelectedEntity

  $("btn-save-fix").onclick = () => {
    if (selectedFixtureId == null) return
    const f = doc.fixtures.find(x => x.id === selectedFixtureId)
    if (!f) return
    const nextW = Math.max(200, Math.round((Number($<HTMLInputElement>("fix-edit-w").value) || 100) * 10))
    const nextD = Math.max(200, Math.round((Number($<HTMLInputElement>("fix-edit-d").value) || 100) * 10))
    const cat = resolveCatalogForFixture(f, assetCatalog)
    const chk = checkInteriorPlacement(doc, assetCatalog, {
      x_mm: f.pos.x,
      y_mm: f.pos.y,
      width_mm: cat && !cat.stretchable ? Math.max(nextW, cat.width_mm) : nextW,
      depth_mm: cat && !cat.stretchable ? Math.max(nextD, cat.depth_mm) : nextD,
      height_mm: cat?.height_mm || 1000,
      mount_z_mm: cat?.mount_z_mm || 0,
      rot_deg: f.rot_deg,
      mount: cat?.mount ?? "floor",
      label: $<HTMLInputElement>("fix-edit-label").value.trim() || f.label,
      fixtureId: f.id,
    }, f.id)
    if (!chk.ok) {
      setFeedback(`AREA MERAH: Ukuran baru '${f.label}' akan menyatu dengan ${chk.collidedLabel}.`, true)
      return
    }
    runCmd({
      UpdateFixture: {
        fixture_id: f.id,
        pos: f.pos,
        width_mm: nextW,
        depth_mm: nextD,
        rot_deg: f.rot_deg,
        label: $<HTMLInputElement>("fix-edit-label").value.trim() || f.label,
        kind: f.kind,
      },
    })
  }
  $("btn-rot-fix").onclick = rotateSelectedFixture
  $("btn-del-fix").onclick = deleteSelectedEntity

  $("btn-apply-props").onclick = () => {
    // Capture ALL form inputs BEFORE the first runCmd() triggers updatePanels()! (#101)
    const titleVal = $<HTMLInputElement>("prop-title").value.trim() || "Denah Rumah"
    const clientVal = $<HTMLInputElement>("prop-client").value.trim()
    const archVal = $<HTMLInputElement>("prop-arch").value.trim()
    const badgeVal = ($<HTMLInputElement>("prop-studio-badge")?.value || "").trim()
    const roadSide = ($<HTMLSelectElement>("prop-road-side")?.value || "front")
    const slopeMm = Math.round((Number($<HTMLInputElement>("prop-lot-slope")?.value) || 0) * 10)
    const lw = Math.max(2000, Math.round((Number($<HTMLInputElement>("prop-lot-w").value) || 600) * 10))
    const ld = Math.max(2000, Math.round((Number($<HTMLInputElement>("prop-lot-d").value) || 1200) * 10))
    const shape = $<HTMLSelectElement>("prop-lot-shape").value

    runCmd({
      SetProjectInfo: {
        title: titleVal,
        client_name: clientVal,
        architect_name: archVal,
        scale_denom: doc.scale_denom,
        zone: doc.zone,
      },
    })
    if (badgeVal !== (doc.studio_badge || "")) {
      runCmd({ SetStudioBadge: { badge: badgeVal } })
    }
    if (roadSide !== (doc.road_side || "front") || slopeMm !== (doc.slope_front_back_mm || 0)) {
      runCmd({ SetSiteContour: { road_side: roadSide, slope_front_back_mm: slopeMm } })
    }
    if (shape === "trapezoid") {
      runCmd({
        SetLotPolygon: {
          points: [
            { x: 0, y: 0 },
            { x: lw, y: 0 },
            { x: lw + 1500, y: ld },
            { x: 0, y: ld },
          ],
        },
      })
    } else if (shape === "ngantong") {
      runCmd({
        SetLotPolygon: {
          points: [
            { x: 0, y: 0 },
            { x: lw, y: 0 },
            { x: lw + 1000, y: ld },
            { x: -1000, y: ld },
          ],
        },
      })
    } else if (shape === "hook") {
      runCmd({
        SetLotPolygon: {
          points: [
            { x: 0, y: 0 },
            { x: Math.max(1500, lw - 1500), y: 0 },
            { x: lw, y: 1500 },
            { x: lw, y: ld },
            { x: 0, y: ld },
          ],
        },
      })
    } else {
      if (doc.lot_polygon && doc.lot_polygon.length > 0) runCmd({ SetLotPolygon: { points: [] } })
      if (lw !== doc.lot_width_mm || ld !== doc.lot_depth_mm) {
        runCmd({ SetLotSize: { width_mm: lw, depth_mm: ld } })
      }
    }
  }

  $("btn-save-room").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) return
    const elevCm = Math.round(Number($<HTMLInputElement>("room-edit-elev").value) || 0)
    const elevMm = elevCm * 10
    const ceilVal = (document.getElementById("room-edit-ceiling") as HTMLSelectElement | null)?.value ?? ""
    runCmd({
      SetRoomMeta: {
        anchor: r.centroid,
        name: $<HTMLInputElement>("room-edit-name").value.trim() || r.name,
        floor_sku: $<HTMLSelectElement>("room-edit-sku").value,
      },
    })
    if (elevMm !== (r.elevation_mm || 0)) {
      runCmd({
        SetRoomElevation: {
          anchor: r.centroid,
          elevation_mm: elevMm,
        },
      })
    }
    if (ceilVal !== (r.ceiling_style || "")) {
      runCmd({
        SetRoomCeiling: {
          anchor: r.centroid,
          ceiling_style: ceilVal,
        },
      })
      if (is3DVisible()) ensureViewer3dSynced(true)
    }
  }

  document.querySelectorAll<HTMLButtonElement>(".arch-theme-btn").forEach(btn => {
    btn.onclick = () => {
      const theme = btn.dataset.archTheme || "tropis_bali"
      if (runCmd({ ApplyArchTheme: { theme } })) {
        applyDocArchStylesToViewer()
        if (is3DVisible()) ensureViewer3dSynced(true)
      }
    }
  })

  $("btn-auto-furnish").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) {
      setFeedback("Klik salah satu ruangan di denah 2D terlebih dahulu untuk Auto-Furnish.", true)
      return
    }
    runAutoFurnishForRoom(r)
  }
  const btnRmVoid = document.getElementById("btn-room-toggle-void")
  if (btnRmVoid) {
    btnRmVoid.onclick = () => {
      const r = snap.rooms.find(x => x.id === selectedRoomId)
      if (r) toggleRoomMezzanineVoid(r)
    }
  }
  const btnRmSky = document.getElementById("btn-room-add-skylight")
  if (btnRmSky) {
    btnRmSky.onclick = () => {
      const r = snap.rooms.find(x => x.id === selectedRoomId)
      if (r) addSkylightToRoom(r)
    }
  }
  const afHouseBtn = document.getElementById("btn-autofurnish-house")
  if (afHouseBtn) afHouseBtn.onclick = () => runAutoFurnishWholeHouse()

  $("btn-room-paint-all").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) return
    applyRoomWallsPaintOrAccent(r, "paint_all", $<HTMLInputElement>("room-wall-paint").value)
  }
  $("btn-room-accent-fluted").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) return
    applyRoomWallsPaintOrAccent(r, "accent_fluted")
  }
  $("btn-room-accent-wood").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) return
    applyRoomWallsPaintOrAccent(r, "accent_wood")
  }

  $("btn-dim-inline-apply").onclick = applyDimInlineEdit
  $("btn-dim-inline-cancel").onclick = closeDimInlineEditor
  $<HTMLInputElement>("dim-inline-cm").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); applyDimInlineEdit() }
    else if (e.key === "Escape") { e.preventDefault(); closeDimInlineEditor() }
  })

  $("btn-present-tour").onclick = toggleFlyTour3D
  $("btn-present-exit").onclick = () => setPresentMode3D(false)
  $("btn-present-photo").onclick = () => {
    if (!viewer3d) return
    const dataUrl = viewer3d.capturePhotoPng(1920, 1080)
    if (!dataUrl) return
    const binStr = atob(dataUrl.split(",")[1] || "")
    const bytes = new Uint8Array(binStr.length)
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i)
    downloadBlob(bytes, "ortho-presentasi-hd-1080p.png", "image/png")
  }
  document.addEventListener("fullscreenchange", () => {
    if (presentMode3D) setTimeout(() => viewer3d?.render(), 50)
  })

  $<HTMLInputElement>("cmd-input").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      const inp = e.target as HTMLInputElement
      const val = inp.value.trim()
      inp.value = ""
      if (val) handleCommandLine(val)
    }
  })

  $("btn-dl-close").onclick = () => closeDownloadModal(true)
  $("btn-dl-cancel").onclick = () => closeDownloadModal(true)
  $("btn-dl-confirm").onclick = executePendingDownload
  $("download-modal").addEventListener("click", e => {
    if (e.target === $("download-modal")) closeDownloadModal(true)
  })
  $<HTMLInputElement>("dl-filename-input").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); executePendingDownload() }
  })

  $("toggle-ortho").onclick = () => { orthoLock = !orthoLock; if (orthoLock) polarLock = false; syncStatusChips() }
  $("toggle-polar").onclick = () => { polarLock = !polarLock; if (polarLock) orthoLock = false; syncStatusChips() }
  $("toggle-osnap").onclick = () => { osnapEnabled = !osnapEnabled; syncStatusChips() }
  $("toggle-grid").onclick = () => { showGrid = !showGrid; syncStatusChips(); renderCanvas() }
  const splitRange = document.getElementById("v3d-split-range") as HTMLInputElement | null
  if (splitRange) splitRange.oninput = () => syncSplitCompareOverlay()

  const setRabScope = (withInterior: boolean) => {
    includeInteriorRab = withInterior
    $("rab-mode-bldg").classList.toggle("active", !withInterior)
    $("rab-mode-full").classList.toggle("active", withInterior)
    updatePanels()
    setFeedback(withInterior ? "RAB mencakup estimasi Bangunan + Paket Interior 1:1." : "RAB menampilkan biaya Konstruksi Bangunan Saja.")
  }
  const btnRabBldg = document.getElementById("rab-mode-bldg")
  const btnRabFull = document.getElementById("rab-mode-full")
  if (btnRabBldg) btnRabBldg.onclick = () => setRabScope(false)
  if (btnRabFull) btnRabFull.onclick = () => setRabScope(true)

  // Schedule sub-toggle: Timeline vs Kurva-S & Termin vs Realisasi Lapangan
  const setSchedView = (mode: "plan" | "curve" | "track") => {
    $("sched-view-plan").classList.toggle("active", mode === "plan")
    document.getElementById("sched-view-curve")?.classList.toggle("active", mode === "curve")
    $("sched-view-track").classList.toggle("active", mode === "track")
    $("sched-pane-plan").classList.toggle("hidden", mode !== "plan")
    document.getElementById("sched-pane-curve")?.classList.toggle("hidden", mode !== "curve")
    $("sched-pane-track").classList.toggle("hidden", mode !== "track")
    if (mode === "track") renderFieldTracker()
  }
  const btnScPlan = document.getElementById("sched-view-plan")
  const btnScCurve = document.getElementById("sched-view-curve")
  const btnScTrack = document.getElementById("sched-view-track")
  if (btnScPlan) btnScPlan.onclick = () => setSchedView("plan")
  if (btnScCurve) btnScCurve.onclick = () => setSchedView("curve")
  if (btnScTrack) btnScTrack.onclick = () => setSchedView("track")

  // Audit sub-tab switcher (Ringkas | PBG | Iklim | Struktur | Listrik)
  document.querySelectorAll<HTMLButtonElement>("#audit-subtabs [data-audit-pane]").forEach(btn => {
    btn.onclick = () => setAuditPane(btn.dataset.auditPane as any)
  })
  const btnResetTrack = document.getElementById("btn-reset-track")
  if (btnResetTrack) {
    btnResetTrack.onclick = () => {
      saveFieldRealization({})
      renderFieldTracker()
      setFeedback("Catatan realisasi progres & biaya lapangan direset.")
    }
  }

  // Drag & Drop 1:1 Modular 3D Assets directly onto 2D Canvas AND 3D WebGL Viewport with Live Red/Green Footprint Boxes!
  const vpWrap = document.querySelector<HTMLElement>(".viewport-wrap")
  const bindDropTarget = (el: HTMLElement, is3D: boolean) => {
    el.addEventListener("dragover", e => {
      if (e.dataTransfer?.types.includes("text/ortho-asset")) {
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        vpWrap?.classList.add("drop-active")
        const aid = draggingCatalogAssetId
        const item = aid ? assetCatalog.find(x => x.id === aid) : null
        if (!item) return
        if (is3D && viewer3d) {
          const floorElevMm = doc.floor_elevation_mm || 0
          const hit = viewer3d.screenToWorldFloor(e.clientX, e.clientY, (floorElevMm + item.mount_z_mm) * 0.001)
          if (hit) {
            const placed = snapAssetToArchitecture(doc, { x: hit.x_mm, y: hit.y_mm }, item, fixtureRotDeg)
            const cand: FootprintBox = {
              x_mm: placed.pos.x,
              y_mm: placed.pos.y,
              width_mm: item.width_mm,
              depth_mm: item.depth_mm,
              height_mm: item.height_mm,
              mount_z_mm: item.mount_z_mm,
              rot_deg: placed.rot_deg,
              mount: item.mount,
              label: item.name,
            }
            const check = checkInteriorPlacement(doc, assetCatalog, cand)
            pushFootprintOverlays3D(cand, check, floorElevMm)
            let zMm = floorElevMm + item.mount_z_mm
            if (item.mount === "ceiling") zMm = floorElevMm + 3045 - item.height_mm
            viewer3d.setGhostAsset({
              fixtureId: -999,
              assetId: item.id,
              url: item.model_url,
              x_m: placed.pos.x * 0.001,
              y_m: zMm * 0.001,
              z_m: -placed.pos.y * 0.001,
              rot_rad: (placed.rot_deg * Math.PI) / 180,
              sx: 1,
              sy: 1,
              sz: 1,
            })
            setFeedback(check.ok
              ? `AREA HIJAU (Kosong): lepas untuk memasang '${item.name}'.`
              : `AREA MERAH: ${check.reason}`, !check.ok)
          }
        } else if (!is3D) {
          const rect = canvas.getBoundingClientRect()
          const rawPt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
          const placed = snapAssetToArchitecture(doc, rawPt, item, fixtureRotDeg)
          const aligned = placed.snappedWall ? { pos: placed.pos, guideX: null, guideY: null } : snapAlignWithFurniture(doc, placed.pos)
          const cand: FootprintBox = {
            x_mm: aligned.pos.x,
            y_mm: aligned.pos.y,
            width_mm: item.width_mm,
            depth_mm: item.depth_mm,
            height_mm: item.height_mm,
            mount_z_mm: item.mount_z_mm,
            rot_deg: placed.rot_deg,
            mount: item.mount,
            label: item.name,
          }
          const check = checkInteriorPlacement(doc, assetCatalog, cand)
          drag2DAssetPreview = { item, pos: aligned.pos, rot_deg: placed.rot_deg, check, guideX: aligned.guideX, guideY: aligned.guideY }
          renderCanvas()
        }
      }
    })
    el.addEventListener("dragleave", () => {
      vpWrap?.classList.remove("drop-active")
      drag2DAssetPreview = null
      viewer3d?.setFootprintOverlays([])
      viewer3d?.setGhostAsset(null)
      if (!is3D) renderCanvas()
    })
    el.addEventListener("drop", e => {
      vpWrap?.classList.remove("drop-active")
      const aid = e.dataTransfer?.getData("text/ortho-asset") || draggingCatalogAssetId
      if (!aid) return
      e.preventDefault()
      dropCatalogAssetAt(aid, e.clientX, e.clientY, is3D)
    })
  }
  bindDropTarget(canvas, false)
  bindDropTarget($("cad-canvas-3d"), true)

  // Custom 1:1 .GLB Asset Importer
  const customGlbInput = $<HTMLInputElement>("custom-glb-input")
  $("btn-import-custom-glb").onclick = () => customGlbInput.click()
  customGlbInput.onchange = async () => {
    const file = customGlbInput.files?.[0]
    customGlbInput.value = ""
    if (!file) return
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes.length < 28 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) {
      setFeedback("File bukan Binary glTF 2.0 (.glb) yang valid.", true)
      return
    }
    const dims = inspectGlbDimensionsMm(bytes)
    const id = `custom_${Date.now().toString(36)}`
    const cleanName = file.name.replace(/\.glb$/i, "").slice(0, 26)
    customGlbBuffers.set(id, bytes)
    if (viewer3d) viewer3d.registerAssetGlb(id, bytes)
    assetCatalog.unshift({
      id,
      fixtureKind: "IndoorPlant",
      name: cleanName,
      category: "Kustom",
      width_mm: dims.width_mm,
      depth_mm: dims.depth_mm,
      height_mm: dims.height_mm,
      mount: "floor",
      mount_z_mm: 0,
      wall_snap: true,
      stretchable: false,
      model_url: "",
      accent: "#C92A0E",
      isCustom: true,
    })
    activeAssetCategory = "Kustom"
    renderAssetCatalog()
    setFeedback(`Aset kustom '${cleanName}' dimuat 1:1 (${Math.round(dims.width_mm / 10)}x${Math.round(dims.depth_mm / 10)}x${Math.round(dims.height_mm / 10)} cm). Drag ke 2D atau 3D!`)
  }

  // 1-Click Material Quality Spec Presets (#045)
  document.querySelectorAll<HTMLButtonElement>("#rab-spec-strip button[data-spec]").forEach(btn => {
    btn.onclick = () => {
      if (readOnlyShareMode) { setFeedback("Mode Pratinjau Klien (Read-Only): klik Duplikat & Edit terlebih dahulu."); return }
      const tier = btn.dataset.spec as "ekonomis" | "standar" | "premium"
      applySpecPreset(tier)
      document.querySelectorAll<HTMLButtonElement>("#rab-spec-strip button").forEach(b => b.classList.toggle("active", b === btn))
    }
  })
}

function applySpecPreset(tier: "ekonomis" | "standar" | "premium") {
  let cur = normalizeDoc(structuredClone(doc))
  const vMap = new Map(cur.vertices.map(v => [v.id, v.pos]))
  let minY = Infinity
  for (const w of cur.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (a && b && Math.abs(a.y - b.y) <= 200) {
      const y = (a.y + b.y) * 0.5
      if (y < minY) minY = y
    }
  }
  const frontIds = new Set<number>()
  for (const w of cur.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (a && b && Math.abs(a.y - b.y) <= 200 && Math.abs((a.y + b.y) * 0.5 - minY) <= 350) {
      frontIds.add(w.id)
    }
  }

  let frontIdx = 0
  for (const w of [...cur.walls]) {
    if (w.kind === "SiteBoundary" || w.kind === "Partition90") continue
    const nextKind = tier === "ekonomis" ? "Brick150" : "Hebel100"
    const nextThick = tier === "ekonomis" ? 150 : 100
    const upd = engine.apply(cur, {
      UpdateWall: { wall_id: w.id, kind: nextKind, thickness_mm: nextThick, height_mm: w.height_mm },
    })
    if (upd.ok) cur = normalizeDoc(upd.doc)
    let nextFin = "PlasterWhite"
    if (tier === "standar") nextFin = frontIds.has(w.id) ? "WarmCream" : "PlasterWhite"
    if (tier === "premium") {
      if (frontIds.has(w.id)) {
        nextFin = frontIdx % 2 === 0 ? "AndesiteStone" : "WoodSlats"
        frontIdx++
      } else {
        nextFin = "WarmCream"
      }
    }
    const finRes = engine.apply(cur, { SetWallFinish: { wall_id: w.id, finish: nextFin } })
    if (finRes.ok) cur = normalizeDoc(finRes.doc)
  }

  const roofFin = tier === "ekonomis" ? "terracotta" : tier === "standar" ? "charcoal" : "slate"
  const rRes = engine.apply(cur, { SetRoofFinish: { finish: roofFin } })
  if (rRes.ok) cur = normalizeDoc(rRes.doc)

  const tmpSnap = engine.evaluate(cur)
  for (const rm of tmpSnap.rooms) {
    const rn = rm.name.toLowerCase()
    if (rm.floor_sku === "floor_void" || rm.floor_sku === "floor_paving" || rm.floor_sku === "floor_rumput") continue
    if (rn.includes("mandi") || rn.includes("wc") || rn.includes("toilet") || rn.includes("teras") || rn.includes("balkon") || rn.includes("carport") || rn.includes("taman")) continue
    let sku = "floor_granit_60"
    if (tier === "ekonomis") sku = "floor_keramik_40"
    else if (tier === "premium" && (rn.includes("kamar") || rn.includes("suite") || rn.includes("bedroom"))) sku = "floor_parket_oak"
    const mRes = engine.apply(cur, { SetRoomMeta: { anchor: rm.centroid, name: rm.name, floor_sku: sku } })
    if (mRes.ok) cur = normalizeDoc(mRes.doc)
  }

  const label = tier === "ekonomis" ? "Ekonomis (Bata Merah + Keramik 40x40)" : tier === "standar" ? "Standar (Hebel + Granit 60x60 + Charcoal)" : "Premium (Andesit + Kisi Kayu + Parket Oak + Slate)"
  commitDoc(cur, `Paket spesifikasi ${label} diterapkan (1 langkah Undo).`)
}

type FieldStageMap = Record<string, { pct: number; actualIdr: number }>

function fieldTrackKey(): string {
  return `ortho_realization_v1::${(doc?.title || "default").trim().toLowerCase()}`
}

function loadFieldRealization(): FieldStageMap {
  try {
    const raw = localStorage.getItem(fieldTrackKey())
    return raw ? (JSON.parse(raw) as FieldStageMap) : {}
  } catch { return {} }
}

function saveFieldRealization(data: FieldStageMap) {
  try { localStorage.setItem(fieldTrackKey(), JSON.stringify(data)) } catch {}
}

function renderFieldTracker() {
  const sumEl = document.getElementById("track-summary-box")
  const listEl = document.getElementById("track-stages-list")
  if (!sumEl || !listEl || !snap?.schedule) return
  const sc = snap.schedule
  const saved = loadFieldRealization()
  const fmtRp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`

  let weightedPct = 0
  let totalActual = 0
  let earnedBudget = 0
  let overStages = 0
  for (const t of sc.tasks) {
    const entry = saved[t.code] || { pct: 0, actualIdr: 0 }
    const pct = Math.max(0, Math.min(100, Number(entry.pct) || 0))
    const act = Math.max(0, Number(entry.actualIdr) || 0)
    weightedPct += (pct * t.weight_pct_x10) / 1000
    totalActual += act
    earnedBudget += (t.cost_idr * pct) / 100
    if (act > t.cost_idr && t.cost_idr > 0) overStages++
  }
  const variance = totalActual - earnedBudget
  const isOver = totalActual > snap.rab.total_idr || (earnedBudget > 0 && variance > earnedBudget * 0.05)
  const badgeCls = isOver ? "warn" : "ok"
  const badgeTxt = totalActual === 0
    ? "BELUM ADA REALISASI TERCATAT"
    : isOver
    ? `WASPADA OVERBUDGET (+${fmtRp(Math.max(0, variance))})`
    : `TERKENDALI / HEMAT (${variance <= 0 ? "-" : "+"}${fmtRp(Math.abs(variance))})`

  sumEl.innerHTML = `
    <div class="pbg-badge mono ${badgeCls}">${badgeTxt}</div>
    <div class="shop-split-nums mono" style="margin-top:6px">
      <div><strong style="color:var(--ink)">PROGRES AKTUAL</strong><div>${weightedPct.toFixed(1)}% dari 100%</div></div>
      <div style="text-align:right"><strong style="color:${isOver ? "var(--accent-fg)" : "var(--ok)"}">REALISASI BIAYA</strong><div>${fmtRp(totalActual)}</div></div>
    </div>
    <div class="shop-kpi-row mono">
      <span>ANGGARAN RAB: ${snap.rab.total_formatted}</span>
      <span>TAHAP OVER: ${overStages}</span>
    </div>
  `

  listEl.innerHTML = sc.tasks.map(t => {
    const entry = saved[t.code] || { pct: 0, actualIdr: 0 }
    const pct = Math.max(0, Math.min(100, Number(entry.pct) || 0))
    const act = Math.max(0, Number(entry.actualIdr) || 0)
    const diff = act - t.cost_idr
    const varTxt = act === 0 ? "Belum ada pengeluaran" : diff > 0 ? `Over +${fmtRp(diff)}` : `Sisa ${fmtRp(Math.abs(diff))}`
    const varCls = diff > 0 ? "track-var-over" : "track-var-ok"
    return `
      <div class="track-row">
        <div class="gantt-head">
          <span><span class="mono" style="color:var(--accent-fg)">${t.code}</span> ${t.name}</span>
          <span class="mono ${varCls}" style="font-size:10px">${varTxt}</span>
        </div>
        <div class="gantt-meta mono">
          <span>Anggaran RAB: ${t.cost_formatted}</span>
          <span>Bobot ${(t.weight_pct_x10 / 10).toFixed(1)}%</span>
        </div>
        <div class="track-inputs mono">
          <label>
            <span>PROGRES %</span>
            <input type="number" class="trk-pct" data-tcode="${t.code}" min="0" max="100" step="5" value="${pct}" />
          </label>
          <label>
            <span>BIAYA AKTUAL (IDR)</span>
            <input type="number" class="trk-idr" data-tcode="${t.code}" min="0" step="500000" value="${act}" />
          </label>
        </div>
      </div>
    `
  }).join("")

  const commitFieldInput = (code: string, pct: number, actualIdr: number) => {
    const map = loadFieldRealization()
    map[code] = { pct: Math.max(0, Math.min(100, pct)), actualIdr: Math.max(0, Math.round(actualIdr)) }
    saveFieldRealization(map)
    renderFieldTracker()
  }
  listEl.querySelectorAll<HTMLInputElement>(".trk-pct").forEach(inp => {
    inp.onchange = () => {
      const code = inp.dataset.tcode!
      const cur = loadFieldRealization()[code] || { pct: 0, actualIdr: 0 }
      commitFieldInput(code, Number(inp.value) || 0, cur.actualIdr)
    }
  })
  listEl.querySelectorAll<HTMLInputElement>(".trk-idr").forEach(inp => {
    inp.onchange = () => {
      const code = inp.dataset.tcode!
      const cur = loadFieldRealization()[code] || { pct: 0, actualIdr: 0 }
      commitFieldInput(code, cur.pct, Number(inp.value) || 0)
    }
  })
}

function renderMillworksList() {
  const listEl = document.getElementById("mw-installed-list")
  const cntEl = document.getElementById("mw-count")
  const items = doc.millworks || []
  if (cntEl) cntEl.textContent = String(items.length)
  if (!listEl) return
  if (items.length === 0) {
    listEl.innerHTML = `<div class="asset-hint">Belum ada Millwork built-in di lantai aktif.</div>`
    return
  }
  listEl.innerHTML = items.map(mw => `
    <div class="ledger-item">
      <div>
        <div style="font-weight:700">${mw.label}</div>
        <div class="mono" style="font-size:10px;color:var(--ink-soft)">${mw.kind} · ${(mw.length_mm / 1000).toFixed(2)}m x ${Math.round(mw.depth_mm / 10)}cm · ${mw.finish}${mw.has_upper ? " + Atas" : ""}</div>
      </div>
      <button type="button" class="btn-outline mono" data-mw-del="${mw.id}" style="padding:3px 7px;font-size:10px">Hapus</button>
    </div>
  `).join("")
  listEl.querySelectorAll<HTMLButtonElement>("[data-mw-del]").forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.dataset.mwDel)
      runCmd({ DeleteMillwork: { millwork_id: id } })
      renderMillworksList()
      if (is3DVisible()) ensureViewer3dSynced(true)
    }
  })
}

interface RevisionSnapshot {
  id: string
  name: string
  savedAt: string
  floorM2: number
  rabIdr: number
  lintErrors: number
  wallCount: number
  doc: PlanDoc
}

const SNAP_STORAGE_KEY = "ortho_diff_snapshots_v1"
let activeDiffSnapshot: RevisionSnapshot | null = null

function loadRevisionSnapshotsList(): RevisionSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAP_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as RevisionSnapshot[]).filter(x => x && typeof x === "object" && x.doc) : []
  } catch {
    return []
  }
}

function saveRevisionSnapshotsList(list: RevisionSnapshot[]) {
  try {
    localStorage.setItem(SNAP_STORAGE_KEY, JSON.stringify(list.slice(0, 20)))
  } catch {}
}

function setVisualDiffSnapshot(s: RevisionSnapshot | null) {
  activeDiffSnapshot = s
  const banner = document.getElementById("diff-banner-2d")
  const txt = document.getElementById("diff-banner-text")
  if (banner) banner.classList.toggle("hidden", !s)
  if (s && txt) {
    const dRab = snap.rab.total_idr - s.rabIdr
    const sign = dRab >= 0 ? "+" : "-"
    txt.textContent = `DIFF 2D vs '${s.name}': Merah=Dihapus · Hijau=Baru · RAB ${sign}Rp ${Math.abs(dRab).toLocaleString("id-ID")}`
  }
  if (s && viewMode !== "2d" && viewMode !== "split") setViewMode("2d")
  renderCanvas()
}

function saveRevisionSnapshot() {
  const inp = document.getElementById("snap-name-input") as HTMLInputElement | null
  const list = loadRevisionSnapshotsList()
  const name = inp?.value.trim() || `Rev ${list.length + 1} - ${doc.title}`
  const item: RevisionSnapshot = {
    id: `rev_${Date.now()}`,
    name,
    savedAt: new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }),
    floorM2: Number((snap.rab.total_floor_m2_x100 / 100).toFixed(2)),
    rabIdr: snap.rab.total_idr,
    lintErrors: snap.lint.error_count,
    wallCount: doc.walls.length,
    doc: JSON.parse(JSON.stringify(doc)) as PlanDoc,
  }
  list.unshift(item)
  saveRevisionSnapshotsList(list)
  if (inp) inp.value = ""
  renderSnapshotsModalList()
  setFeedback(`Revisi '${name}' disimpan (Rp ${item.rabIdr.toLocaleString("id-ID")}).`)
}

function renderSnapshotsModalList() {
  const list = loadRevisionSnapshotsList()
  const el = document.getElementById("snap-list")
  const info = document.getElementById("snap-foot-info")
  if (info) info.textContent = `${list.length} revisi tersimpan untuk proyek ini`
  if (!el) return
  if (list.length === 0) {
    el.innerHTML = `<div class="asset-hint" style="padding:12px 0">Belum ada snapshot revisi. Simpan revisi saat ini untuk membandingkan Visual Diff 2D &amp; selisih RAB.</div>`
    return
  }
  el.innerHTML = list.map(s => {
    const sRab = Number(s.rabIdr ?? 0)
    const sM2 = Number(s.floorM2 ?? 0)
    const sErr = Number(s.lintErrors ?? 0)
    const sWalls = Number(s.wallCount ?? (s.doc?.walls?.length || 0))
    const dRab = snap.rab.total_idr - sRab
    const dSign = dRab >= 0 ? "+" : "-"
    const dWall = doc.walls.length - sWalls
    const isDiff = activeDiffSnapshot?.id === s.id
    return `
      <div class="snap-card">
        <div class="snap-card-head">
          <strong>${s.name || "Revisi"}</strong>
          <span class="mono" style="font-size:10px;color:var(--ink-soft)">${s.savedAt || ""}</span>
        </div>
        <div class="snap-delta mono">
          ${sM2.toFixed(2)} m2 · Rp ${sRab.toLocaleString("id-ID")} · ${sErr} ERR
          <br />Selisih Sekarang: <strong>${dSign}Rp ${Math.abs(dRab).toLocaleString("id-ID")}</strong> · Dinding ${dWall >= 0 ? "+" : ""}${dWall}
        </div>
        <div class="snap-actions">
          <button type="button" class="${isDiff ? "btn-vermilion" : "btn-ink"} mono" data-snap-diff="${s.id}" style="padding:4px 8px;font-size:10.5px">${isDiff ? "Matikan Diff" : "Visual Diff 2D"}</button>
          <button type="button" class="btn-outline mono" data-snap-restore="${s.id}" style="padding:4px 8px;font-size:10.5px">Pulihkan</button>
          <button type="button" class="btn-outline mono" data-snap-del="${s.id}" style="padding:4px 8px;font-size:10.5px">Hapus</button>
        </div>
      </div>
    `
  }).join("")

  el.querySelectorAll<HTMLButtonElement>("[data-snap-diff]").forEach(btn => {
    btn.onclick = () => {
      const s = list.find(x => x.id === btn.dataset.snapDiff)
      if (!s) return
      setVisualDiffSnapshot(activeDiffSnapshot?.id === s.id ? null : s)
      document.getElementById("snapshots-modal")?.classList.add("hidden")
    }
  })
  el.querySelectorAll<HTMLButtonElement>("[data-snap-restore]").forEach(btn => {
    btn.onclick = () => {
      const s = list.find(x => x.id === btn.dataset.snapRestore)
      if (!s) return
      setVisualDiffSnapshot(null)
      clearSelection()
      commitDoc(normalizeDoc(JSON.parse(JSON.stringify(s.doc)) as PlanDoc), `Revisi '${s.name}' dipulihkan.`)
      document.getElementById("snapshots-modal")?.classList.add("hidden")
      fitToView()
    }
  })
  el.querySelectorAll<HTMLButtonElement>("[data-snap-del]").forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.snapDel
      const next = list.filter(x => x.id !== id)
      saveRevisionSnapshotsList(next)
      if (activeDiffSnapshot?.id === id) setVisualDiffSnapshot(null)
      renderSnapshotsModalList()
    }
  })
}

function openSnapshotsModal() {
  renderSnapshotsModalList()
  document.getElementById("snapshots-modal")?.classList.remove("hidden")
}

async function exportPortableOrthoZip() {
  const enc = new TextEncoder()
  const entries: { name: string; data: Uint8Array }[] = [
    { name: "project.ortho.json", data: enc.encode(JSON.stringify(doc, null, 2)) },
    { name: "snapshots.json", data: enc.encode(JSON.stringify(loadRevisionSnapshotsList(), null, 2)) },
  ]
  if (customTexWallDataUrl || customTexFloorDataUrl) {
    entries.push({
      name: "textures/meta.json",
      data: enc.encode(JSON.stringify({
        tileSizeM: customTexTileSizeM,
        wallDataUrl: customTexWallDataUrl,
        floorDataUrl: customTexFloorDataUrl,
      })),
    })
  }
  const zipBytes = packOrthoZip(entries)
  const slug = (doc.title || "ortho-proyek").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ortho-proyek"
  downloadBlob(zipBytes, `${slug}.ortho.zip`, "application/zip")
  setFeedback(bi(`Bundel portabel '${slug}.ortho.zip' siap diunduh (${(zipBytes.length / 1024).toFixed(1)} KB).`, `Portable bundle '${slug}.ortho.zip' ready (${(zipBytes.length / 1024).toFixed(1)} KB).`))
}

// 2D CAD Copy / Paste / Duplicate (Ctrl+C, Ctrl+V, Ctrl+D) across stories (#114)
type CadClipboardEntry =
  | { kind: "wall"; floor: number; pa: PtMm; pb: PtMm; thickness_mm: number; height_mm: number; wall_kind: string; arc_bulge_mm: number }
  | { kind: "fixture"; floor: number; fixture: PlanDoc["fixtures"][number] }
  | { kind: "column"; floor: number; col: PlanDoc["columns"][number] }
  | { kind: "custom_solid"; floor: number; solid: CustomSolid }
  | { kind: "millwork"; floor: number; mw: Millwork }

let cadClipboard: CadClipboardEntry | null = null

function copySelectedToClipboard(): boolean {
  if (selectedFixtureId != null) {
    const f = doc.fixtures.find(x => x.id === selectedFixtureId)
    if (f) {
      cadClipboard = { kind: "fixture", floor: doc.active_floor, fixture: JSON.parse(JSON.stringify(f)) }
      setFeedback(bi(`Disalin: '${f.label || f.kind}' (Ctrl+V untuk tempel, lintas lantai didukung).`, `Copied: '${f.label || f.kind}' (Ctrl+V to paste, cross-floor supported).`))
      return true
    }
  }
  if (selectedWallId != null) {
    const w = doc.walls.find(x => x.id === selectedWallId)
    const pa = w ? doc.vertices.find(v => v.id === w.a)?.pos : null
    const pb = w ? doc.vertices.find(v => v.id === w.b)?.pos : null
    if (w && pa && pb) {
      cadClipboard = { kind: "wall", floor: doc.active_floor, pa: { ...pa }, pb: { ...pb }, thickness_mm: w.thickness_mm, height_mm: w.height_mm, wall_kind: w.kind, arc_bulge_mm: w.arc_bulge_mm || 0 }
      setFeedback(bi(`Disalin: Dinding #${w.id} (Ctrl+V untuk tempel).`, `Copied: Wall #${w.id} (Ctrl+V to paste).`))
      return true
    }
  }
  if (selectedColumnId != null) {
    const c = doc.columns.find(x => x.id === selectedColumnId)
    if (c) {
      cadClipboard = { kind: "column", floor: doc.active_floor, col: JSON.parse(JSON.stringify(c)) }
      setFeedback(bi(`Disalin: Kolom #${c.id} (Ctrl+V untuk tempel).`, `Copied: Column #${c.id} (Ctrl+V to paste).`))
      return true
    }
  }
  if (selectedCustomSolidId != null) {
    const s = (doc.custom_solids || []).find(x => x.id === selectedCustomSolidId)
    if (s) {
      cadClipboard = { kind: "custom_solid", floor: doc.active_floor, solid: JSON.parse(JSON.stringify(s)) }
      setFeedback(bi(`Disalin: Custom 3D '${s.label}' (Ctrl+V untuk tempel).`, `Copied: Custom 3D '${s.label}' (Ctrl+V to paste).`))
      return true
    }
  }
  const mws = doc.millworks || []
  if (mws.length > 0 && selectedFixtureId == null && selectedWallId == null && selectedColumnId == null && selectedCustomSolidId == null) {
    return false
  }
  return false
}

function pasteFromClipboard(forceOffsetMm?: number): boolean {
  if (!cadClipboard) return false
  const sameFloor = cadClipboard.floor === doc.active_floor
  const off = forceOffsetMm !== undefined ? forceOffsetMm : (sameFloor ? 600 : 0)
  if (cadClipboard.kind === "wall") {
    const a = { x: cadClipboard.pa.x + off, y: cadClipboard.pa.y + off }
    const b = { x: cadClipboard.pb.x + off, y: cadClipboard.pb.y + off }
    if (Math.abs(cadClipboard.arc_bulge_mm) >= 10) {
      runCmd({ AddArcWall: { a, b, bulge_mm: cadClipboard.arc_bulge_mm, thickness_mm: cadClipboard.thickness_mm, height_mm: cadClipboard.height_mm, kind: cadClipboard.wall_kind } })
    } else {
      runCmd({ AddWall: { a, b, thickness_mm: cadClipboard.thickness_mm, height_mm: cadClipboard.height_mm, kind: cadClipboard.wall_kind } })
    }
    return true
  }
  if (cadClipboard.kind === "fixture") {
    const f = cadClipboard.fixture
    const pos = { x: f.pos.x + off, y: f.pos.y + off }
    runCmd({ PlaceFixture: { pos, width_mm: f.width_mm, depth_mm: f.depth_mm, rot_deg: f.rot_deg, label: f.label, kind: f.kind, asset_id: f.asset_id || "" } })
    return true
  }
  if (cadClipboard.kind === "column") {
    const c = cadClipboard.col
    runCmd({ PlaceColumn: { pos: { x: c.pos.x + off, y: c.pos.y + off }, kind: c.kind } })
    return true
  }
  if (cadClipboard.kind === "custom_solid") {
    const s = cadClipboard.solid
    runCmd({ PlaceCustomSolid: { pos: { x: s.pos.x + off, y: s.pos.y + off }, width_mm: s.width_mm, depth_mm: s.depth_mm, height_mm: s.height_mm, z_mm: s.z_mm, rot_deg: s.rot_deg, kind: s.kind, material: s.material, color_rgb: s.color_rgb, label: s.label } })
    return true
  }
  return false
}

function duplicateSelectedEntity() {
  if (copySelectedToClipboard()) {
    pasteFromClipboard(600)
  } else {
    setFeedback(bi("Pilih dinding, furnitur, kolom, atau objek 3D terlebih dahulu untuk duplikat (Ctrl+D).", "Select a wall, fixture, column, or 3D solid first to duplicate (Ctrl+D)."))
  }
}

// Command Palette (Ctrl+Shift+P) (#114)
interface CmdPaletteAction {
  id: string
  cat: string
  labelId: string
  labelEn: string
  kbd?: string
  run: () => void
}
let cmdPaletteSelectedIdx = 0
let cmdPaletteFiltered: CmdPaletteAction[] = []

function getCommandPaletteActions(): CmdPaletteAction[] {
  return [
    { id: "v-2d", cat: "VIEW", labelId: "Mode Drafting 2D", labelEn: "Switch to 2D Drafting", kbd: "2", run: () => setViewMode("2d") },
    { id: "v-elev", cat: "VIEW", labelId: "Tampak & Potongan 4 Sisi", labelEn: "4-Side Elevations & Sections", kbd: "4", run: () => setViewMode("elev") },
    { id: "v-iso", cat: "VIEW", labelId: "Preview Isometrik 2.5D", labelEn: "2.5D Isometric Cutaway", kbd: "3", run: () => setViewMode("iso") },
    { id: "v-3d", cat: "VIEW", labelId: "Viewport 3D PBR Real-Time", labelEn: "Real-Time 3D PBR Viewport", kbd: "5", run: () => setViewMode("3d") },
    { id: "v-split", cat: "VIEW", labelId: "Layar Belah Live 2D + 3D", labelEn: "Live Split-Screen 2D + 3D", kbd: "6", run: () => setViewMode("split") },
    { id: "v-bp", cat: "VIEW", labelId: "Toggle Mode Blueprint Cyanotype", labelEn: "Toggle Blueprint Cyanotype Mode", run: () => setBlueprintViewMode(!blueprintViewMode) },
    { id: "v-sunpath", cat: "3D", labelId: "Toggle Busur Matahari 3D & Kompas", labelEn: "Toggle 3D Sun Path Arc & Compass", run: () => { if (!is3DVisible()) setViewMode("3d"); if (viewer3d) { viewer3d.showSunPath = !viewer3d.showSunPath; viewer3d.render(); renderToolOptions() } } },
    { id: "v-hotspots", cat: "3D", labelId: "Toggle Pin Info Ruang 3D (Luas, AC, Lux)", labelEn: "Toggle 3D Room Info Hotspots (Area, AC, Lux)", run: () => { if (!is3DVisible()) setViewMode("3d"); show3DHotspots = !show3DHotspots; last3DHotspotSig = ""; viewer3d?.render(); renderToolOptions() } },
    { id: "v-timelapse", cat: "3D", labelId: "Putar / Stop Timelapse Bayangan (06:00-18:00)", labelEn: "Play / Pause Shadow Study Timelapse", run: () => { if (!is3DVisible()) setViewMode("3d"); toggleSunTimelapse() } },
    { id: "t-autofurn", cat: "INTERIOR", labelId: "Auto-Furnish 1-Klik Seluruh Rumah", labelEn: "1-Click Auto-Furnish Whole Home", run: () => document.getElementById("btn-autofurnish-house")?.click() },
    { id: "t-autogen", cat: "DESIGN", labelId: "Buka Generator Auto Denah", labelEn: "Open Parametric Auto Plan Generator", run: () => document.getElementById("btn-generator")?.click() },
    { id: "t-bpstudio", cat: "EXPORT", labelId: "Buka Blueprint Studio (7 Lembar DED)", labelEn: "Open Blueprint Studio (7 DED Sheets)", run: () => openBlueprintModal() },
    { id: "t-snaps", cat: "PROJECT", labelId: "Riwayat Revisi & Visual Diff 2D", labelEn: "Revision Snapshots & 2D Visual Diff", run: () => openSnapshotsModal() },
    { id: "t-gallery", cat: "RENDER", labelId: "Render Galeri 4 Sudut Klien (HD)", labelEn: "Render 4-Angle Client Gallery (HD)", run: () => openGallery4Modal() },
    { id: "a-hvac", cat: "AUDIT", labelId: "Buka Audit AC (BTU/PK), Toren & Septic", labelEn: "Open HVAC (BTU/PK), Water Tank & Septic Audit", run: () => { switchTab("lint"); setAuditPane("hvac") } },
    { id: "a-struct", cat: "AUDIT", labelId: "Buka Audit Struktur SNI 2847", labelEn: "Open SNI 2847 Structural Audit", run: () => { switchTab("lint"); setAuditPane("struct") } },
    { id: "a-light", cat: "AUDIT", labelId: "Buka Audit Cahaya SNI 03-6575 (Lux)", labelEn: "Open SNI 03-6575 Lighting Lux Audit", run: () => { switchTab("lint"); setAuditPane("lighting") } },
    { id: "e-prop", cat: "EXPORT", labelId: "Ekspor Proposal Penawaran & Termin (.HTML)", labelEn: "Export Commercial Proposal & Termin (.HTML)", run: () => exportCommercialProposalHtml() },
    { id: "e-pdf", cat: "EXPORT", labelId: "Ekspor Paket Gambar Kerja 12 Lembar (PDF)", labelEn: "Export 12-Sheet Construction PDF", run: () => triggerExportPdf("A4") },
    { id: "e-xlsx", cat: "EXPORT", labelId: "Ekspor Excel RAB 6-Sheet (.XLSX)", labelEn: "Export 6-Sheet Excel BOQ (.XLSX)", run: () => document.getElementById("btn-export-xlsx")?.click() },
    { id: "e-ifc", cat: "EXPORT", labelId: "Ekspor Open-BIM IFC4 (.IFC)", labelEn: "Export Open-BIM IFC4 (.IFC)", run: () => document.getElementById("btn-export-ifc")?.click() },
    { id: "e-zip", cat: "PROJECT", labelId: "Simpan Bundel Portabel (.ortho.zip)", labelEn: "Save Portable Bundle (.ortho.zip)", run: () => { void exportPortableOrthoZip() } },
    { id: "c-dup", cat: "CAD", labelId: "Duplikat Objek Terpilih", labelEn: "Duplicate Selected Entity", kbd: "Ctrl+D", run: () => duplicateSelectedEntity() },
    { id: "u-sidebar", cat: "UI", labelId: "Sembunyikan / Tampilkan Sidebar Kanan", labelEn: "Toggle Right Inspector Sidebar", kbd: "Ctrl+B", run: () => setInspectorCollapsed(!inspectorCollapsed) },
    { id: "u-lang", cat: "UI", labelId: "Ganti Bahasa (Indonesia / English)", labelEn: "Switch Language (Indonesian / English)", run: () => toggleAppLanguage() },
    { id: "u-theme", cat: "UI", labelId: "Ganti Tema Gelap / Terang", labelEn: "Toggle Dark / Light Theme", run: () => applyTheme(themeMode === "dark" ? "light" : "dark") },
  ]
}

function renderCommandPaletteList() {
  const listEl = document.getElementById("cmd-palette-list")
  const inp = document.getElementById("cmd-palette-input") as HTMLInputElement | null
  if (!listEl) return
  const q = (inp?.value || "").trim().toLowerCase()
  const all = getCommandPaletteActions()
  cmdPaletteFiltered = q
    ? all.filter(a => `${a.cat} ${a.labelId} ${a.labelEn} ${a.kbd || ""}`.toLowerCase().includes(q))
    : all
  if (cmdPaletteSelectedIdx >= cmdPaletteFiltered.length) cmdPaletteSelectedIdx = Math.max(0, cmdPaletteFiltered.length - 1)
  listEl.innerHTML = cmdPaletteFiltered.length === 0
    ? `<div class="rab-row"><span class="rab-lbl">${bi("Tidak ada perintah yang cocok.", "No matching commands.")}</span></div>`
    : cmdPaletteFiltered.map((a, idx) => `
        <button type="button" class="cmd-pal-item ${idx === cmdPaletteSelectedIdx ? "selected" : ""}" data-pal-idx="${idx}" role="option">
          <span><span class="cmd-pal-cat mono" style="margin-right:8px">[${a.cat}]</span>${getLang() === "en" ? a.labelEn : a.labelId}</span>
          ${a.kbd ? `<kbd class="cmd-pal-kbd mono">${a.kbd}</kbd>` : ""}
        </button>
      `).join("")
  listEl.querySelectorAll<HTMLButtonElement>("[data-pal-idx]").forEach(btn => {
    btn.onclick = () => {
      cmdPaletteSelectedIdx = Number(btn.dataset.palIdx) || 0
      executeSelectedPaletteItem()
    }
  })
}

function executeSelectedPaletteItem() {
  const item = cmdPaletteFiltered[cmdPaletteSelectedIdx]
  if (!item) return
  closeCommandPalette()
  item.run()
}

function openCommandPalette() {
  closeAllPopovers()
  const modal = document.getElementById("cmd-palette-modal")
  const inp = document.getElementById("cmd-palette-input") as HTMLInputElement | null
  if (!modal) return
  modal.classList.remove("hidden")
  cmdPaletteSelectedIdx = 0
  if (inp) { inp.value = ""; setTimeout(() => inp.focus(), 10) }
  renderCommandPaletteList()
}

function closeCommandPalette() {
  document.getElementById("cmd-palette-modal")?.classList.add("hidden")
}

// Full ID / EN Bilingual Switcher (#115)
function toggleAppLanguage(forceLang?: Lang) {
  const next: Lang = forceLang || (getLang() === "id" ? "en" : "id")
  applyLanguageToDom(next)
  last3DHotspotSig = ""
  renderToolOptions()
  updatePanels()
  renderAssetCatalog()
  renderCanvas()
  viewer3d?.render()
  if (!$("blueprint-modal").classList.contains("hidden")) renderBlueprintModalPreview()
  setFeedback(next === "en" ? "Language switched to English (EN)." : "Bahasa diubah ke Bahasa Indonesia (ID).")
}

function switchTab(name: string) {
  document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach(b => {
    const active = b.dataset.tab === name
    b.classList.toggle("active", active)
    b.setAttribute("aria-selected", String(active))
  })
  document.querySelectorAll<HTMLElement>(".tab-pane").forEach(p => p.classList.toggle("active", p.id === `tab-${name}`))
}

async function boot() {
  try {
    hydrateIcons(document)
    applyLanguageToDom(getLang())
    setFeedback(bi("Memuat mesin Blood WebAssembly (ortho.wasm)...", "Loading Blood WebAssembly kernel (ortho.wasm)..."))
    engine = await OrthoEngine.load("/ortho.wasm")
    const shared = await decodeShareHash(window.location.hash)
    if (shared) {
      doc = shared.doc
      reviewPins = shared.pins
      setReadOnlyMode(true)
    } else {
      reviewPins = loadReviewPinsLocal()
      const saved = localStorage.getItem("ortho_autosave_v1")
      if (saved) {
        try {
          const parsed = normalizeDoc(JSON.parse(saved) as PlanDoc)
          if (parsed.rev === 1 && (parsed.columns.length === 0 || parsed.mep_nodes.length === 0) && parsed.title.includes("Tipe 45")) {
            doc = engine.preset("tipe45")
          } else {
            doc = parsed
          }
        } catch {
          doc = engine.preset("tipe45")
        }
      } else {
        doc = engine.preset("tipe45")
      }
    }
    try {
      const savedTheme = localStorage.getItem("ortho_theme_v1")
      if (savedTheme === "dark" || savedTheme === "light") applyTheme(savedTheme)
    } catch {}
    try {
      if (localStorage.getItem("ortho_inspector_collapsed") === "1") setInspectorCollapsed(true, false)
    } catch {}
    try {
      const savedBase = localStorage.getItem("ortho_rab_baseline_v1")
      if (savedBase) rabBaseline = JSON.parse(savedBase) as RabBaseline
    } catch {}
    customBlocks = loadCustomBlocks()
    renderCustomBlocksPanel()
    renderAssetCatalog()
    void fetchAssetCatalog().then(list => {
      const customs = assetCatalog.filter(a => a.isCustom)
      assetCatalog = [...customs, ...list]
      renderAssetCatalog()
      if (is3DVisible()) ensureViewer3dSynced(false)
    })
    bindEvents()
    syncStatusChips()
    renderToolOptions()
    recomputeAndRender()
    fitToView()
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {})
    }
    setFeedback(readOnlyShareMode
      ? "Mode Pratinjau Klien (Read-Only) dimuat dari link share."
      : "Ortho v5.0 siap (Blood 0.0.26 Wasm, Dual 2D+3D, Blueprint Studio, Kuas 3D, Galeri 4 Sudut, & 50 Aset 1:1).")
  } catch (err) {
    setFeedback(`Gagal memuat ortho.wasm: ${err}`, true)
    console.error(err)
  }
}

boot()
