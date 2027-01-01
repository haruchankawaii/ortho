import { expect, test } from "bun:test"
import { OrthoEngine, openingCommand, type OpeningKind, type PlanDoc } from "../web/wasm_bridge"
import { buildAssetInstances3D, checkInteriorPlacement, autoFurnishWholeHouse, DEFAULT_ASSET_CATALOG as catalog } from "../web/assets_catalog"

const url = URL.createObjectURL(new Blob([await Bun.file("web/public/ortho.wasm").arrayBuffer()]))
const engine = await OrthoEngine.load(url)
URL.revokeObjectURL(url)
const point = (x: number, y: number) => ({ x, y })
const blank = () => engine.preset("blank")
function apply(doc: PlanDoc, cmd: any) {
  const result = engine.apply(doc, cmd)
  expect(result.ok, result.message).toBe(true)
  return result.doc
}
function reject(doc: PlanDoc, cmd: any) {
  const result = engine.apply(doc, cmd)
  expect(result.ok).toBe(false)
  expect(result.doc).toEqual(doc)
  return result.message
}
function opening(kind: OpeningKind = { DoorSingle: { swing_left: false, swing_out: false } }) {
  const doc = apply(blank(), { AddWall: { a: point(0, 0), b: point(6000, 0), thickness_mm: 120, height_mm: 3000, kind: "Hebel100" } })
  return apply(doc, openingCommand(doc.walls[0].id, 1200, 900, typeof kind === "object" && "WindowCorner" in kind ? 1000 : 2100, kind))
}
const cabinet = (x: number, y: number, rot_deg = 0) => ({
  pos: point(x, y), width_mm: 900, depth_mm: 600, rot_deg, kind: "TvConsole", label: "Tangga", asset_id: "tv_console",
})
function preview(doc: PlanDoc, f: ReturnType<typeof cabinet>, id?: number) {
  return checkInteriorPlacement(doc, catalog, {
    x_mm: f.pos.x, y_mm: f.pos.y, width_mm: f.width_mm, depth_mm: f.depth_mm, rot_deg: f.rot_deg,
    mount: "floor", mount_z_mm: 0, height_mm: 1350, label: f.label, fixtureKind: f.kind, assetId: f.asset_id,
  }, id)
}

test("audit cases are red in preview, refused on commit and diagnosed on import", () => {
  const doc = opening()
  for (const [x, y, type, actual] of [[1650, 480, "door", 120], [3000, 340, "wall", -20], [3000, 359, "wall", -1]] as const) {
    const f = cabinet(x, y)
    const check = preview(doc, f)
    expect(check.ok).toBe(false)
    expect(check.reason).not.toContain("Hijau")
    expect(check.conflict).toMatchObject({ kind: type, actual_mm: actual, floor_index: 0 })
    expect(check.conflict!.area).toHaveLength(4)
    expect(reject(doc, { PlaceFixture: f })).toContain(check.conflict!.message)
    const imported = { ...doc, fixtures: [{ id: 300, ...f }] }
    expect(engine.evaluate(imported).lint.placement_conflicts).toEqual([{ ...check.conflict!, object_id: 300 }])
    expect(check.conflict!.shift_valid).toBe(true)
    const delta = check.conflict!.shift
    const shifted = cabinet(x + delta.x, y + delta.y)
    expect(preview(doc, shifted).ok).toBe(true)
    apply(doc, { PlaceFixture: shifted })
  }
  expect(preview(doc, cabinet(3000, 360)).ok).toBe(true)
  expect(preview(doc, cabinet(3000, 360, 15)).ok).toBe(false)
})

test("asset id, rotation, copy and attempted wall moves are atomic", () => {
  let doc = opening()
  const asset = { ...cabinet(3000, 360), kind: "IndoorPlant", asset_id: "garden_lamp_bollard", width_mm: 240, depth_mm: 240 }
  doc = apply(doc, { PlaceFixture: asset })
  expect(doc.fixtures).toHaveLength(1)
  expect(doc.fixtures[0].asset_id).toBe(asset.asset_id)
  const fixture_id = doc.fixtures[0].id
  reject(doc, { SetFixtureAsset: { fixture_id, asset_id: "fish_pond_koi" } })
  reject(doc, { MoveFixture: { fixture_id, to: point(1550, 470), rot_deg: 15 } })
  reject(doc, { MoveWall: { wall_id: doc.walls[0].id, dx: 0, dy: 200 } })
  const copy = { fixture_ids: [fixture_id], wall_ids: [], column_ids: [], note_ids: [], mep_node_ids: [], mode: "copy", dx: 10, dy: 0, rot_deg: 0, count: 1 }
  reject(doc, { TransformSelection: copy })
  const copied = apply(doc, { TransformSelection: { ...copy, dx: 1000 } })
  expect(copied.fixtures[1].asset_id).toBe(asset.asset_id)
  expect(engine.evaluate(copied).lint.placement_conflicts).toEqual([])
})

test("corner windows, sliding doors and real 3D mount heights use the same profile", () => {
  const win = opening({ WindowCorner: { sill_mm: 900 } })
  const box = { pos: point(1650, 220), width_mm: 200, depth_mm: 200, height_mm: 900 }
  expect(engine.checkPlacement(win, box)).toBeNull()
  expect(engine.checkPlacement(win, { ...box, height_mm: 901 })?.kind).toBe("window")
  expect(engine.checkPlacement(win, { ...box, z_mm: 1900 })).toBeNull()
  const door = opening("DoorSliding")
  expect(engine.checkPlacement(door, box)?.kind).toBe("door")
  const plant = apply(blank(), { PlaceFixture: { ...cabinet(1500, 1500), kind: "Wardrobe", asset_id: "wardrobe" } })
  const ac = { ...cabinet(1500, 1500), kind: "AcSplit", asset_id: "ac_split" }
  expect(preview(plant, ac).ok).toBe(true)
  apply(plant, { PlaceFixture: ac })
  const heater = { ...ac, asset_id: "water_heater" }
  expect(preview(plant, heater).ok).toBe(false)
  reject(plant, { PlaceFixture: heater })
})

test("all room modules and furnished presets remain usable", () => {
  for (const module of ["bedroom_30x30", "kitchen_25x20", "bathroom_15x20"]) {
    const doc = apply(blank(), { PlaceRoomModule: { module, origin: point(1000, 1000) } })
    expect(engine.evaluate(doc).lint.placement_conflicts).toEqual([])
    reject(doc, { PlaceRoomModule: { module, origin: point(1100, 1100) } })
  }
  for (const key of ["studio", "tipe36", "tipe45", "tipe70", "ruko2lt", "hook8x14", "villa"]) {
    const doc = engine.preset(key)
    for (let i = 0; i < Math.max(1, doc.floors.length); i++) {
      const layer = i ? apply(doc, { SwitchFloor: { floor_index: i } }) : doc
      expect(engine.evaluate(layer).lint.placement_conflicts).toEqual([])
    }
  }
  const doc = engine.preset("tipe45")
  const result = autoFurnishWholeHouse(doc, engine.evaluate(doc).rooms, catalog, (cur, cmd) => engine.apply(cur, cmd))
  expect(result.totalPlaced).toBeGreaterThan(0)
  expect(engine.evaluate(result.doc).lint.placement_conflicts).toEqual([])
})

test("placing a stair below an occupied landing fails before writing a void or allocating an id", () => {
  let doc = apply(blank(), { AddFloor: { name: "Up", copy_structure: false } })
  doc = apply(doc, { PlaceFixture: cabinet(3000, 5650) })
  doc = apply(doc, { SwitchFloor: { floor_index: 0 } })
  const stair = { ...cabinet(3000, 4000), kind: "StairsStraight", asset_id: "", width_mm: 1000, depth_mm: 2800 }
  const check = preview(doc, stair)
  expect(check.ok).toBe(false)
  expect(check.conflict?.floor_index).toBe(1)
  expect(reject(doc, { PlaceFixture: stair })).toContain(check.conflict!.message)
  const free = { ...stair, pos: point(1500, 4000) }
  expect(preview(doc, free).ok).toBe(true)
  const placed = apply(doc, { PlaceFixture: free })
  const up = apply(placed, { SwitchFloor: { floor_index: 1 } })
  reject(up, { PlaceFixture: cabinet(1500, 4000) })
})

test("a free threshold on each side does not permit a dead-end corridor", () => {
  let doc = apply(blank(), { AddWallRect: { a: point(0, 0), b: point(1600, 6000), thickness_mm: 120, height_mm: 3000, kind: "Hebel100" } })
  for (const i of [0, 2]) doc = apply(doc, openingCommand(doc.walls[i].id, 350, 900, 2100, "DoorSliding"))
  const f = { ...cabinet(501, 3000), width_mm: 880 }
  const conflict = preview(doc, f).conflict!
  expect(conflict).toMatchObject({ kind: "passage", actual_mm: 599, required_mm: 600 })
  expect(reject(doc, { PlaceFixture: f })).toContain(conflict.message)
  const imported = { ...doc, fixtures: [{ ...f, id: doc.next_id }] }
  expect(engine.evaluate(imported).lint.placement_conflicts[0]).toEqual({ ...conflict, object_id: doc.next_id })
  const clear = { ...f, pos: point(500, 3000) }
  expect(preview(doc, clear).ok).toBe(true)
  apply(doc, { PlaceFixture: clear })
})

test("an explicit mezzanine void has no floor, a stair doesn't erase the whole upper room", () => {
  const rect = { AddWallRect: { a: point(0, 0), b: point(6000, 6000), thickness_mm: 120, height_mm: 3000, kind: "Hebel100" } }
  let doc = apply(blank(), rect)
  doc = apply(doc, { AddFloor: { name: "Up", copy_structure: true } })
  const voidDoc = apply(doc, { SetRoomMeta: { anchor: point(3000, 3000), name: "Mezzanine", floor_sku: "floor_void" } })
  const tv = cabinet(4500, 2000)
  expect(preview(voidDoc, tv).conflict?.kind).toBe("void")
  reject(voidDoc, { PlaceFixture: tv })
  doc = apply(doc, { SwitchFloor: { floor_index: 0 } })
  doc = apply(doc, { PlaceFixture: { ...cabinet(1500, 3000), width_mm: 1000, depth_mm: 2800, kind: "StairsStraight", asset_id: "" } })
  const up = apply(doc, { SwitchFloor: { floor_index: 1 } })
  expect(engine.evaluate(up).rooms[0].floor_sku).not.toBe("floor_void")
  apply(up, { PlaceFixture: tv })
  reject(up, { PlaceFixture: cabinet(1500, 3000) })
})

test("mirror preserves asymmetric 3D assets, placement and every storey on the round trip", () => {
  const base = apply(engine.preset("tipe70"), { SwitchFloor: { floor_index: 1 } })
  for (const horizontal of [true, false]) {
    const cmd = { MirrorPlan: { horizontal } }
    const once = apply(base, cmd)
    expect(once.active_floor).toBe(1)
    for (const [i, layer] of base.floors.entries()) {
      for (const [j, f] of layer.fixtures.entries()) {
        const g = once.floors[i].fixtures[j]
        expect(g.pos).toEqual(horizontal ? point(base.lot_width_mm - f.pos.x, f.pos.y) : point(f.pos.x, base.lot_depth_mm - f.pos.y))
        expect(g.mirrored_x).toBe(true)
      }
      const floor = apply(once, { SwitchFloor: { floor_index: i } })
      expect(engine.evaluate(floor).lint.placement_conflicts).toEqual([])
    }
    const twice = apply(once, cmd)
    expect({ ...twice, rev: base.rev }).toEqual(base)
  }
  const item = { ...cabinet(1600, 3000, 15), width_mm: 2480, depth_mm: 1640, kind: "Sofa3Seat", asset_id: "sofa_l_shape" }
  const doc = apply(blank(), { PlaceFixture: item })
  const once = apply(doc, { MirrorPlan: { horizontal: true } })
  const inst = buildAssetInstances3D(once, [], catalog)[0]
  expect(inst.sx).toBe(-1)
  expect(inst.rot_rad).toBeCloseTo(345 * Math.PI / 180)
  expect(inst.x_m).toBeCloseTo(4.4)
  const copy = apply(once, { PlaceFixture: { ...item, mirrored_x: true, pos: point(1600, 8000) } })
  expect(copy.fixtures[1].mirrored_x).toBe(true)
})

test("ceiling-mounted objects use actual storey height, including short floors", () => {
  const doc = opening()
  const light = { ...cabinet(3500, 1000), kind: "PendantLamp", asset_id: "pendant_lamp", width_mm: 420, depth_mm: 420 }
  const installed = apply(doc, { PlaceFixture: light })
  expect(buildAssetInstances3D(installed, [], catalog)[0].y_m).toBeCloseTo(2.225)
  const box = { pos: light.pos, width_mm: 420, depth_mm: 420, height_mm: 2225 }
  expect(engine.checkPlacement(installed, box)).toBeNull()
  expect(engine.checkPlacement(installed, { ...box, height_mm: 2226 })?.kind).toBe("volume")
})
