export interface PtMm { x: number; y: number }

export interface Vertex { id: number; pos: PtMm }
export type WallFinish =
  | "PlasterWhite"
  | "WarmCream"
  | "ExposedConcrete"
  | "TerracottaBrick"
  | "WoodSlats"
  | "FlutedPanel"
  | "AndesiteStone"

export type BuildPhase = "New" | "Existing" | "Demolish"

export interface Wall {
  id: number
  a: number
  b: number
  thickness_mm: number
  height_mm: number
  kind: string
  finish?: WallFinish
  paint_rgb?: number
  phase?: BuildPhase
  arc_bulge_mm?: number
}
export type OpeningKind =
  | { DoorSingle: { swing_left: boolean; swing_out: boolean } }
  | { DoorDouble: { swing_out: boolean } }
  | { DoorPivot: { swing_out: boolean } }
  | "DoorSliding" | "DoorBifold" | "Archway"
  | { Window: { sill_mm: number } } | { WindowCorner: { sill_mm: number } }
  | { Vent: { sill_mm: number } } | { LouverVent: { sill_mm: number } }

export function openingCommand(wall_id: number, offset_mm: number, width_mm: number, height_mm: number, kind: OpeningKind) {
  const code = typeof kind === "string"
    ? { DoorSliding: "PS1", DoorBifold: "PL1", Archway: "A1" }[kind]
    : "DoorSingle" in kind ? (width_mm >= 900 ? "P1" : width_mm <= 700 ? "P3" : "P2")
    : "DoorDouble" in kind ? "PG1" : "DoorPivot" in kind ? "PP1"
    : "Window" in kind ? "J1" : "WindowCorner" in kind ? "JS1"
    : "LouverVent" in kind ? "JL1" : "BV1"
  return { PlaceOpening: { wall_id, offset_mm, width_mm, height_mm, code, kind } }
}

export interface Opening {
  id: number
  wall_id: number
  offset_mm: number
  width_mm: number
  height_mm: number
  code: string
  kind: any
  arch_top?: boolean
  phase?: BuildPhase
}
export type CustomSolidKind =
  | "Box"
  | "Cylinder"
  | "Arch"
  | "Wedge"
  | "Slats"
  | "Skylight"
  | "WallNiche"
export interface CustomSolid {
  id: number
  pos: PtMm
  width_mm: number
  depth_mm: number
  height_mm: number
  z_mm: number
  rot_deg: number
  kind: CustomSolidKind
  material: string
  color_rgb: number
  label: string
  phase?: BuildPhase
}
export interface Fixture {
  id: number
  pos: PtMm
  width_mm: number
  depth_mm: number
  rot_deg: number
  label: string
  kind: string
  asset_id?: string
  mirrored_x?: boolean
}
export type MillworkKind = "KitchenSet" | "Wardrobe" | "TvBackdrop"
export type MillworkFinish = "HplOak" | "HplWalnut" | "DucoWhite" | "SlateDark"
export interface Millwork {
  mirrored_x?: boolean
  id: number
  pos: PtMm
  length_mm: number
  depth_mm: number
  height_mm: number
  rot_deg: number
  kind: MillworkKind
  finish: MillworkFinish
  has_upper: boolean
  label: string
  phase?: BuildPhase
}
export interface RoomMeta {
  anchor: PtMm
  name: string
  floor_sku: string
  elevation_mm?: number
  ceiling_style?: string
}
export interface Column {
  id: number
  pos: PtMm
  width_mm: number
  depth_mm: number
  height_mm: number
  kind: "Praktis150" | "Struktur200" | "Struktur250"
}
export interface ManualDim {
  id: number
  a: PtMm
  b: PtMm
  offset_mm: number
  label_override: string
}
export interface Note {
  id: number
  pos: PtMm
  text: string
  kind: "Text" | "Elevation"
}
export interface PriceOverride {
  sku: string
  unit_price_idr: number
}
export type MepNodeKind =
  | "LightPoint"
  | "SwitchSingle"
  | "SwitchDouble"
  | "Outlet"
  | "McbPanel"
  | "WaterTap"
  | "FloorDrain"
  | "SepticTank"
export interface MepNode {
  id: number
  pos: PtMm
  kind: MepNodeKind
  circuit: string
}
export type MepRunKind = "Wire" | "CleanWater" | "WasteWater"
export interface MepRun {
  id: number
  a: PtMm
  b: PtMm
  kind: MepRunKind
}

export interface FloorLayer {
  name: string
  elevation_mm: number
  floor_height_mm: number
  vertices: Vertex[]
  walls: Wall[]
  openings: Opening[]
  fixtures: Fixture[]
  custom_solids?: CustomSolid[]
  millworks?: Millwork[]
  room_metas: RoomMeta[]
  columns: Column[]
  manual_dims: ManualDim[]
  notes: Note[]
  mep_nodes: MepNode[]
  mep_runs: MepRun[]
}

export interface CameraBookmark {
  id: number
  name: string
  mode: "orbit" | "walk"
  yaw_mrad: number
  pitch_mrad: number
  dist_mm: number
  tx_mm: number
  ty_mm: number
  tz_mm: number
}

export interface PlanDoc {
  schema_version: number
  rev: number
  title: string
  client_name: string
  architect_name: string
  studio_badge?: string
  scale_denom: number
  north_deg: number
  roof_style: string
  roof_finish?: string
  roof_pitch_deg?: number
  roof_overhang_mm?: number
  roof_courtyard_cut?: boolean
  gable_style?: string
  gable_color_hex?: string
  frame_color?: string
  ceiling_style?: string
  fence_style?: string
  driveway_style?: string
  canopy_style?: "hollow_glass" | "alderon" | "pergola_wood"
  stair_style?: "concrete" | "floating" | "industrial"
  reno_view?: "after" | "before" | "all"
  section_cut_y_mm?: number
  section_cut_x_mm?: number
  lot_width_mm: number
  lot_depth_mm: number
  lot_polygon?: PtMm[]
  road_side?: string
  slope_front_back_mm?: number
  zone: string
  next_id: number
  active_floor: number
  floor_name: string
  floor_elevation_mm: number
  vertices: Vertex[]
  walls: Wall[]
  openings: Opening[]
  fixtures: Fixture[]
  custom_solids?: CustomSolid[]
  millworks?: Millwork[]
  room_metas: RoomMeta[]
  columns: Column[]
  manual_dims: ManualDim[]
  notes: Note[]
  price_overrides: PriceOverride[]
  mep_nodes: MepNode[]
  mep_runs: MepRun[]
  floors: FloorLayer[]
  camera_bookmarks?: CameraBookmark[]
}

export interface RoomFace {
  id: number
  name: string
  floor_sku: string
  elevation_mm?: number
  ceiling_style?: string
  polygon: PtMm[]
  wall_ids: number[]
  centroid: PtMm
  area_mm2: number
  perimeter_mm: number
  is_exterior: boolean
}

export interface SegMm { x0: number; y0: number; x1: number; y1: number }

export interface FloorIsoData {
  name: string
  elevation_mm: number
  floor_height_mm: number
  is_active: boolean
  wall_polys: { wall_id: number; kind: string; corners: PtMm[] }[]
  opening_renders: EvalSnapshot["opening_renders"]
  rooms: RoomFace[]
  columns: Column[]
}

export interface ElevRect {
  x: number
  z: number
  w: number
  h: number
  kind: string
  label: string
  arch_top?: boolean
}
export interface ElevPoly {
  pts: PtMm[]
  kind: string
  label: string
}
export interface ElevLevel {
  z_mm: number
  label: string
}
export interface ElevationDrawing {
  title: string
  min_x: number
  max_x: number
  max_z: number
  cut_y_mm: number
  rects: ElevRect[]
  polys: ElevPoly[]
  levels: ElevLevel[]
}
export interface ElevationPack {
  roof_style: string
  front: ElevationDrawing
  back: ElevationDrawing
  left: ElevationDrawing
  right: ElevationDrawing
  section_aa: ElevationDrawing
  section_bb: ElevationDrawing
}

export interface GridAxis {
  label: string
  coord_mm: number
  start_mm: number
  end_mm: number
  is_vertical: boolean
}
export interface StripFooting {
  a: PtMm
  b: PtMm
  width_mm: number
  sloof_w_mm: number
}
export interface Footplat {
  pos: PtMm
  width_mm: number
  depth_mm: number
  label: string
}
export interface FoundationPlan {
  x_axes: GridAxis[]
  y_axes: GridAxis[]
  strips: StripFooting[]
  footplats: Footplat[]
  total_strip_len_mm: number
  footplat_count: number
}

export interface RoofLine {
  a: PtMm
  b: PtMm
  kind: "eave" | "ridge" | "hip" | "truss" | "slope_arrow" | string
}
export interface RoofPlan {
  roof_style: string
  overhang_mm: number
  pitch_deg: number
  eave_min_x: number
  eave_min_y: number
  eave_max_x: number
  eave_max_y: number
  lines: RoofLine[]
  roof_area_m2_x100: number
  c75_bars: number
  reng_bars: number
  listplank_m_x100: number
}

export interface ScheduleTask {
  code: string
  name: string
  cost_idr: number
  cost_formatted: string
  weight_pct_x10: number
  start_week: number
  duration_weeks: number
  end_week: number
  crew_summary: string
}
export interface SCurvePoint {
  week: number
  weekly_pct_x10: number
  cumulative_pct_x10: number
  cumulative_idr: number
  cumulative_formatted: string
}
export interface ScheduleReport {
  total_weeks: number
  estimated_months_x10: number
  recommended_crew: string
  tasks: ScheduleTask[]
  scurve: SCurvePoint[]
}

export interface PbgReport {
  lot_area_m2_x100: number
  ground_footprint_m2_x100: number
  total_floor_m2_x100: number
  green_area_m2_x100: number
  front_setback_mm: number
  kdb_pct_x10: number
  klb_x100: number
  kdh_pct_x10: number
  kdb_ok: boolean
  klb_ok: boolean
  kdh_ok: boolean
  gsb_ok: boolean
  passed: boolean
  limits: { max_kdb_pct: number; max_klb_x100: number; min_kdh_pct: number; min_gsb_mm: number }
  issues: { code: string; severity: string; message: string }[]
}

export interface AirflowVector {
  a: PtMm
  b: PtMm
  room_name: string
}
export interface RoomClimate {
  room_id: number
  room_name: string
  area_m2_x100: number
  window_area_m2_x100: number
  wfr_pct_x10: number
  has_cross_vent: boolean
  west_exposure_pct: number
  comfort_score: number
  status: string
  advice: string
}
export interface ClimateReport {
  overall_score: number
  avg_wfr_pct_x10: number
  cross_vent_rooms: number
  total_rooms: number
  rooms: RoomClimate[]
  airflows: AirflowVector[]
}

export interface StructDiag {
  code: string
  severity: string
  message: string
  at: PtMm
}
export interface StructReport {
  passed: boolean
  max_span_mm: number
  rec_beam: string
  rec_column?: string
  rec_secondary_beam?: string
  rec_slab?: string
  rec_footplat?: string
  floating_cols: number
  long_spans: number
  diagnostics: StructDiag[]
}

export interface ShoppingItem {
  group: string
  name: string
  qty_display: string
  unit: string
  est_cost_idr: number
  est_cost_formatted: string
  notes: string
}
export interface ShoppingListReport {
  material_total_idr: number
  material_formatted: string
  labor_total_idr: number
  labor_formatted: string
  material_pct: number
  labor_pct: number
  rebar_total_kg: number
  cement_sacks: number
  items: ShoppingItem[]
}

export interface MepCircuitGroup {
  group_no: number
  name: string
  mcb_amp: number
  points: number
  load_va: number
  cable_spec: string
}

export interface MepPowerReport {
  light_count: number
  outlet_count: number
  ac_count: number
  heavy_count: number
  water_taps: number
  floor_drains: number
  total_va: number
  pln_va: number
  main_mcb_amp: number
  wire_len_m_x10: number
  clean_pipe_m_x10: number
  waste_pipe_m_x10: number
  groups: MepCircuitGroup[]
}

export interface BbsRow {
  code: string
  element: string
  bar_dia: string
  shape_note: string
  cut_len_m_x100: number
  pieces: number
  total_len_m_x100: number
  bars_12m: number
  weight_kg_x10: number
}

export interface BbsReport {
  total_bars_12m: number
  total_weight_kg: number
  d12_bars: number
  d10_bars: number
  d8_bars: number
  rows: BbsRow[]
}

export interface RoomLightingInfo {
  room_id: number
  room_name: string
  area_m2_x100: number
  ceiling_style: string
  light_points: number
  estimated_lux: number
  target_lux: number
  pass: boolean
  recommendation: string
}

export interface LightingReport {
  standard: string
  rooms: RoomLightingInfo[]
  total_light_points: number
  avg_lux: number
  pass_count: number
  fail_count: number
}

export interface RoomHvacInfo {
  room_id: number
  room_name: string
  area_m2_x100: number
  btu_needed: number
  recommended_pk: string
  pk_x10: number
  estimated_watt: number
  note: string
}

export interface HvacWaterReport {
  standard: string
  rooms: RoomHvacInfo[]
  total_btu: number
  total_ac_pk_x10: number
  total_ac_watt: number
  bedroom_count: number
  occupant_est: number
  water_tank_liters: number
  water_heater_liters: number
  septic_count: number
  septic_ok: boolean
  septic_note: string
}

export interface EvalSnapshot {
  rev: number
  bounds: { min_x: number; min_y: number; max_x: number; max_y: number }
  wall_polys: { wall_id: number; kind: string; corners: PtMm[] }[]
  wall_hatches: SegMm[]
  opening_renders: {
    opening_id: number
    wall_id: number
    code: string
    kind: any
    p_start: PtMm
    p_end: PtMm
    hinge: PtMm
    leaf_tip: PtMm
    swing_radius_mm: number
    arc_start_deg: number
    arc_end_deg: number
    thickness_mm: number
  }[]
  fixture_symbols: { fixture_id: number; segments: SegMm[] }[]
  millwork_symbols?: { millwork_id: number; segments: SegMm[] }[]
  underlay_wall_polys: { wall_id: number; kind: string; corners: PtMm[] }[]
  underlay_columns: Column[]
  floors_iso: FloorIsoData[]
  elevation: ElevationPack
  foundation: FoundationPlan
  roof_plan: RoofPlan
  rooms: RoomFace[]
  auto_dims: {
    a: PtMm
    b: PtMm
    ext_a: PtMm
    ext_b: PtMm
    label: string
    is_horizontal: boolean
    is_total: boolean
  }[]
  lint: {
    error_count: number
    warning_count: number
    placement_conflicts: PlacementConflict[]
    diagnostics: { code: string; severity: string; message: string; at: PtMm; related_id: number }[]
  }
  pbg: PbgReport
  climate: ClimateReport
  structure?: StructReport
  mep_power?: MepPowerReport
  lighting?: LightingReport
  hvac_water?: HvacWaterReport
  rab: {
    zone: string
    zone_label: string
    floor_count: number
    total_floor_m2_x100: number
    total_wall_net_m2_x100: number
    total_idr: number
    total_formatted: string
    cost_per_m2_idr: number
    cost_per_m2_formatted: string
    combined_total_idr: number
    combined_cost_per_m2_idr: number
    interior: {
      total_idr: number
      total_units: number
      items: {
        asset_id: string
        name: string
        category: string
        count: number
        unit_price_idr: number
        default_unit_price_idr: number
        is_overridden: boolean
        subtotal_idr: number
      }[]
    }
    lines: {
      category: string
      sku: string
      label: string
      qty_display: string
      unit: string
      unit_price_idr: number
      default_unit_price_idr: number
      is_overridden: boolean
      subtotal_idr: number
      subtotal_formatted: string
    }[]
    schedule: {
      code: string
      kind_label: string
      width_mm: number
      height_mm: number
      sill_mm: number
      count: number
    }[]
  }
  shopping: ShoppingListReport
  bbs?: BbsReport
  schedule: ScheduleReport
}

export interface SnapResult {
  pos: PtMm
  kind: string
  wall_id: number | null
  vertex_id: number | null
  offset_on_wall_mm: number | null
}

export interface LayoutSpec {
  lot_width_mm: number
  lot_depth_mm: number
  bedrooms: number
  floors: number
  has_carport: boolean
  zone: string
  roof_style: string
}

export interface GeneratedVariantOut {
  bedroom_count: number
  doc: PlanDoc
  room_count: number
  floor_m2_x100: number
  lint_errors: number
  lint_warnings: number
  rab_total_idr: number
  rab_total_formatted: string
  cost_per_m2_formatted: string
}

type WasmFn = (outPtr: number, outCap: number, inPtr: number, inLen: number) => number

interface OrthoExports {
  memory: WebAssembly.Memory
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  ortho_wasm_preset: WasmFn
  ortho_wasm_evaluate: WasmFn
  ortho_wasm_apply: WasmFn
  ortho_wasm_snap: WasmFn
  ortho_wasm_parse_cmd: WasmFn
  ortho_wasm_export_pdf: WasmFn
  ortho_wasm_export_svg: WasmFn
  ortho_wasm_export_png: WasmFn
  ortho_wasm_export_dxf: WasmFn
  ortho_wasm_export_csv: WasmFn
  ortho_wasm_export_xlsx: WasmFn
  ortho_wasm_export_schedule_csv: WasmFn
  ortho_wasm_export_shopping_csv: WasmFn
  ortho_wasm_export_obj: WasmFn
  ortho_wasm_export_glb: WasmFn
  ortho_wasm_export_glb_shell: WasmFn
  ortho_wasm_export_glb_xray: WasmFn
  ortho_wasm_export_blueprint_svg: WasmFn
  ortho_wasm_export_blueprint_pdf: WasmFn
  ortho_wasm_export_ifc: WasmFn
  ortho_wasm_import_dxf: WasmFn
  ortho_wasm_import_ifc: WasmFn
  ortho_wasm_layout_failure: WasmFn
  ortho_wasm_placement: WasmFn
  ortho_wasm_generate: WasmFn
}

const OUT_CAP = 6 * 1024 * 1024
const MAX_OUT_CAP = 32 * 1024 * 1024
const NEED_SPACE = 0x80000000 // write_bytes in ortho_wasm/bridge.blood
const IN_CAP = 1 * 1024 * 1024   // 1 MiB input buffer

export class EngineError extends Error {
  constructor(readonly code: "capacity" | "invalid" | "trap", message: string, options?: ErrorOptions) {
    super(message, options)
  }
}

export interface PlacementBox {
  id?: number
  pos: PtMm
  width_mm: number
  depth_mm: number
  height_mm: number
  z_mm?: number
  rot_deg?: number
  front_mm?: number
  stair?: boolean
  shell?: boolean
}

export interface PlacementConflict {
  floor_index: number
  object_id: number
  obstacle_id: number
  kind: string
  message: string
  profile: string
  area: PtMm[]
  actual_mm: number
  required_mm: number
  shift: PtMm
  shift_valid: boolean
}

// The editor loads one engine. Preview and apply must use the same compiled
// module, including after the wrapper recovers a retired WASM instance.
let placementEngine: OrthoEngine | undefined
export function previewPlacement(doc: PlanDoc, candidate: PlacementBox, fixture?: Fixture) {
  if (!placementEngine) throw new Error("Mesin penempatan belum siap")
  return placementEngine.checkPlacement(doc, candidate, fixture)
}

export class OrthoEngine {
  private mod: WebAssembly.Module
  private api!: OrthoExports
  private outAddr = 0
  private outCap = OUT_CAP
  private inAddr = 0
  private enc = new TextEncoder()
  private dec = new TextDecoder()

  private constructor(mod: WebAssembly.Module, instance: WebAssembly.Instance) {
    this.mod = mod
    this.bindInstance(instance)
  }

  private bindInstance(instance: WebAssembly.Instance) {
    this.api = instance.exports as unknown as OrthoExports
    this.outCap = OUT_CAP
    this.outAddr = this.api.blood_alloc(this.outCap, 8) >>> 0
    this.inAddr = this.api.blood_alloc(IN_CAP, 8) >>> 0
    if (!this.outAddr || !this.inAddr) throw new EngineError("capacity", "Memori untuk mesin Ortho tidak cukup.")
  }

  /**
   * Blood 0.0.27+ retires freestanding wasm32 instances after any escaping trap
   * (rejecting subsequent re-entry including blood_alloc/blood_free). Recreating
   * a fresh instance from the cached WebAssembly.Module recovers cleanly in < 1ms.
   */
  private recoverAfterTrap() {
    const fresh = new WebAssembly.Instance(this.mod, {})
    this.bindInstance(fresh)
  }

  static async load(url = "/ortho.wasm"): Promise<OrthoEngine> {
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`Gagal memuat ${url}: HTTP ${resp.status}`)
    const bytes = await resp.arrayBuffer()
    const mod = await WebAssembly.compile(bytes)
    const instance = await WebAssembly.instantiate(mod, {})
    placementEngine = new OrthoEngine(mod, instance)
    return placementEngine
  }

  private callRaw(fn: WasmFn, payload: string): Uint8Array {
    const input = this.enc.encode(payload)
    if (input.length > IN_CAP) throw new EngineError("capacity", "Masukan melebihi batas 1 MiB. Kurangi ukuran proyek atau berkas impor.")
    try {
      new Uint8Array(this.api.memory.buffer, this.inAddr, input.length).set(input)
      let written = fn(this.outAddr, this.outCap, this.inAddr, input.length) >>> 0
      if (written & NEED_SPACE) {
        const required = written & (NEED_SPACE - 1)
        if (required <= this.outCap || required > MAX_OUT_CAP) {
          throw new EngineError("capacity", "Hasil melebihi batas 32 MiB. Kurangi jumlah objek lalu coba lagi.")
        }
        const larger = this.api.blood_alloc(required, 8) >>> 0
        if (!larger) throw new EngineError("capacity", "Memori tidak cukup. Kurangi jumlah objek lalu coba lagi.")
        this.api.blood_free(this.outAddr, this.outCap)
        this.outAddr = larger
        this.outCap = required
        written = fn(this.outAddr, this.outCap, this.inAddr, input.length) >>> 0
      }
      if (written > this.outCap) throw new EngineError("capacity", "Kapasitas hasil tidak cukup. Kurangi jumlah objek lalu coba lagi.")
      if (!written) throw new EngineError("invalid", "Data tidak valid atau hasil kosong. Periksa isi proyek dan pengaturan ekspor.")
      // Memory can grow during either call. Copy before the next operation reuses it.
      return new Uint8Array(this.api.memory.buffer, this.outAddr, written).slice()
    } catch (err) {
      if (err instanceof EngineError) throw err
      this.recoverAfterTrap()
      throw new EngineError("trap", "Operasi terhenti. Mesin Ortho sudah dimuat ulang, silakan coba lagi.", { cause: err })
    }
  }

  private callJson<T>(fn: WasmFn, payload: string): T {
    const raw = this.callRaw(fn, payload)
    return JSON.parse(this.dec.decode(raw)) as T
  }

  preset(name: string): PlanDoc {
    return this.callJson<PlanDoc>(this.api.ortho_wasm_preset, name)
  }

  evaluate(doc: PlanDoc): EvalSnapshot {
    return this.callJson<EvalSnapshot>(this.api.ortho_wasm_evaluate, JSON.stringify(doc))
  }

  checkPlacement(doc: PlanDoc, candidate: PlacementBox, fixture?: Fixture): PlacementConflict | null {
    return this.callJson(this.api.ortho_wasm_placement, JSON.stringify({ doc, candidate, fixture }))
  }

  apply(doc: PlanDoc, cmd: any): { ok: boolean; message: string; doc: PlanDoc } {
    // Keep old callers and saved command histories compatible. Attaching
    // the model separately would validate a different volume first.
    if (cmd.PlaceFixture?.asset_id || cmd.PlaceFixture?.mirrored_x) {
      cmd = { PlaceAsset: { ...cmd.PlaceFixture, asset_id: cmd.PlaceFixture.asset_id ?? "", mirrored_x: !!cmd.PlaceFixture.mirrored_x } }
    }
    return this.callJson(this.api.ortho_wasm_apply, JSON.stringify({ doc, cmd }))
  }

  snap(req: {
    doc: PlanDoc
    cursor: PtMm
    ortho_anchor: PtMm | null
    ortho_lock: boolean
    osnap_enabled: boolean
    grid_mm: number
    radius_mm: number
  }): SnapResult {
    return this.callJson<SnapResult>(this.api.ortho_wasm_snap, JSON.stringify(req))
  }

  parseCmd(line: string, anchor: PtMm | null, cursorDeg: number): any {
    return this.callJson(this.api.ortho_wasm_parse_cmd, JSON.stringify({ line, anchor, cursor_deg: cursorDeg }))
  }

  exportPdf(doc: PlanDoc, paper: "A4" | "A3" | "A4_EN" | "A3_EN" = "A4"): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_pdf, JSON.stringify({ doc, paper }))
  }

  exportSvg(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_svg, JSON.stringify(doc)))
  }

  exportPng(doc: PlanDoc, widthPx = 2000): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_png, JSON.stringify({ doc, width_px: widthPx }))
  }

  exportDxf(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_dxf, JSON.stringify(doc)))
  }

  exportCsv(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_csv, JSON.stringify(doc)))
  }

  exportXlsx(doc: PlanDoc): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_xlsx, JSON.stringify(doc))
  }

  exportScheduleCsv(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_schedule_csv, JSON.stringify(doc)))
  }

  exportShoppingCsv(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_shopping_csv, JSON.stringify(doc)))
  }

  exportObj(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_obj, JSON.stringify(doc)))
  }

  exportGlb(doc: PlanDoc): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_glb, JSON.stringify(doc))
  }

  exportGlbShell(doc: PlanDoc): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_glb_shell, JSON.stringify(doc))
  }

  exportGlbXray(doc: PlanDoc): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_glb_xray, JSON.stringify(doc))
  }

  exportBlueprintSvg(doc: PlanDoc, sheet = "plan", style: "cyanotype" | "mono" | "cyanotype_en" | "mono_en" = "cyanotype"): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_blueprint_svg, JSON.stringify({ doc, sheet, style })))
  }

  exportBlueprintPdf(doc: PlanDoc, sheets = "plan,iso3d,elevations,structure,mep,renovation", style: "cyanotype" | "mono" | "cyanotype_en" | "mono_en" = "cyanotype", paper: "A4" | "A3" = "A4"): Uint8Array {
    return this.callRaw(this.api.ortho_wasm_export_blueprint_pdf, JSON.stringify({ doc, sheets, style, paper }))
  }

  exportIfc(doc: PlanDoc): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_export_ifc, JSON.stringify(doc)))
  }

  importDxf(dxfText: string): PlanDoc {
    return this.callJson<PlanDoc>(this.api.ortho_wasm_import_dxf, dxfText)
  }

  importIfc(ifcText: string): PlanDoc {
    return this.callJson<PlanDoc>(this.api.ortho_wasm_import_ifc, ifcText)
  }

  layoutFailure(spec: LayoutSpec): string {
    return this.dec.decode(this.callRaw(this.api.ortho_wasm_layout_failure, JSON.stringify(spec)))
  }

  generate(spec: LayoutSpec): GeneratedVariantOut[] {
    return this.callJson<GeneratedVariantOut[]>(this.api.ortho_wasm_generate, JSON.stringify(spec))
  }
}
