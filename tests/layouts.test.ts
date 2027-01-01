// Reproduce the audit grid against the built Blood module, including inactive floors.
import { expect, test } from "bun:test"
import { openingCommand, type OpeningKind, OrthoEngine } from "../web/wasm_bridge"
import { simulateCopilotPrompt } from "../web/copilot"

const url = URL.createObjectURL(new Blob([await Bun.file("web/public/ortho.wasm").arrayBuffer()]))
const engine = await OrthoEngine.load(url)
URL.revokeObjectURL(url)
const brief = { lot_width_mm: 6000, lot_depth_mm: 12000, floors: 2, bedrooms: 3, has_carport: true, zone: "bali", roof_style: "limasan" }

test("112 briefs preserve required rooms, levels, site and parking or report no match", () => {
  let matched = 0, checked = 0, levels = 0
  for (const [width, depth] of [[5,8], [6,10], [6,12], [7,13], [8.5,12.5], [10,14], [14,22]]) {
    for (const floors of [1, 2]) for (const bedrooms of [1, 2, 3, 4]) for (const has_carport of [true, false]) {
      const spec = { ...brief, lot_width_mm: width * 1000, lot_depth_mm: depth * 1000, bedrooms, floors, has_carport }
      const options = engine.generate(spec)
      expect(options.length).toBeLessThanOrEqual(3)
      if (!options.length) {
        expect(engine.layoutFailure(spec)).toContain("Belum ditemukan")
        continue
      }
      matched++
      for (const v of options) {
        checked++
        expect(v.doc.lot_width_mm).toBe(spec.lot_width_mm)
        expect(v.doc.lot_depth_mm).toBe(spec.lot_depth_mm)
        expect(v.doc.roof_style).toBe(spec.roof_style)
        expect(v.doc.zone).toBe(spec.zone)
        expect(v.doc.floors.length).toBe(floors)
        expect(v.doc.fixtures.filter(f => f.kind === "CarportCar").length).toBe(+has_carport)
        let beds = 0, rooms = 0, warnings = 0
        for (let floor_index = 0; floor_index < floors; floor_index++) {
          const res = engine.apply(v.doc, { SwitchFloor: { floor_index } })
          expect(res.ok).toBe(true)
          const floor = engine.evaluate(res.doc)
          levels++
          expect(floor.lint.placement_conflicts).toEqual([])
          expect(floor.lint.diagnostics.filter(d => d.code === "ARCH004")).toEqual([])
          for (const room of floor.rooms.filter(r => r.name.startsWith("Kamar Tidur"))) {
            const exteriorWindows = res.doc.openings.filter(o =>
              typeof o.kind === "object" && "Window" in o.kind && room.wall_ids.includes(o.wall_id) &&
              floor.rooms.filter(r => r.wall_ids.includes(o.wall_id)).length === 1)
            expect(exteriorWindows.reduce((sum, o) => sum + o.width_mm * o.height_mm, 0) * 10).toBeGreaterThanOrEqual(room.area_mm2)
          }
          expect(floor.lint.diagnostics.filter(d => d.severity === "Error")).toEqual([])
          beds += floor.rooms.filter(r => r.name.startsWith("Kamar Tidur")).length
          rooms += floor.rooms.length
          warnings += floor.lint.warning_count
        }
        expect(beds).toBe(bedrooms)
        expect(v.bedroom_count).toBe(beds)
        expect(v.room_count).toBe(rooms)
        expect(v.lint_warnings).toBe(warnings)
        expect(v.lint_errors).toBe(0)
      }
    }
  }
  console.log({ briefs: 112, matched, noMatch: 112 - matched, checked, levels })
  expect(matched).toBeGreaterThanOrEqual(70)
}, 60000)

test("no silent resizing or fallback to an unrelated plan", () => {
  const doc = engine.preset("tipe45")
  const before = engine.evaluate(doc)
  const simulate = (prompt: string) => simulateCopilotPrompt(prompt, doc, before, engine, d => d)
  const full = simulate("buat rumah 25x25 3 kamar 2 lantai")
  expect(full.ok).toBe(true)
  expect(full.previewDoc?.lot_width_mm).toBe(25000)
  expect(full.previewDoc?.lot_depth_mm).toBe(25000)
  expect(simulate("buat rumah 5x8 4 kamar 1 lantai atap limasan").previewDoc).toBeNull()
  expect(simulate("buat rumah 10x14 13 kamar 1 lantai").ok).toBe(false)
  expect(engine.generate({ ...brief, lot_width_mm: 5999 })[0].doc.lot_width_mm).toBe(5999)
  expect(engine.generate(brief)).toEqual(engine.generate(brief))
  expect(engine.generate(brief)).toHaveLength(3)
  expect(engine.generate({ ...brief, floors: 1 })).toHaveLength(0)
})

test("every opening command is decodable, and invalid changes leave the host intact", () => {
  const a = {x: 0, y: 0}, b = {x: 3000, y: 0}
  const base = engine.apply(engine.preset("empty"), { AddWall: {a,b,thickness_mm:120,height_mm:3000,kind:"Hebel100"} }).doc
  const wall = base.walls[0]
  const kinds: OpeningKind[] = [
    { DoorSingle: { swing_left:false, swing_out:false } }, { DoorDouble: { swing_out:false } },
    { DoorPivot: { swing_out:false } }, "DoorSliding", "DoorBifold", "Archway",
    { Window: { sill_mm:800 } }, { WindowCorner: { sill_mm:800 } },
    { Vent: { sill_mm:1800 } }, { LouverVent: { sill_mm:1400 } }
  ]
  for (const kind of kinds) {
    const result = engine.apply(base, openingCommand(wall.id, 400, 900, 1100, kind))
    expect(result.ok).toBe(true)
    expect(result.doc.openings[0].kind).toEqual(kind)
    expect(result.doc.openings[0].code.length).toBeGreaterThan(0)
  }
  const doc = engine.apply(base, openingCommand(wall.id, 400, 900, 2100, kinds[0])).doc
  for (const cmd of [
    openingCommand(wall.id, 0, 4800, 2100, kinds[0]),
    openingCommand(wall.id, 1500, 900, 0, kinds[0]),
    openingCommand(wall.id, 1500, 900, 1200, { Window: {sill_mm:1900} }),
    openingCommand(wall.id, 1500, 900, 1200, { Window: {sill_mm:-1} }),
    { MoveVertex: {vertex_id:wall.b, to:{x:600,y:0}} },
    { UpdateWall: {wall_id:wall.id,thickness_mm:120,height_mm:2000,kind:"Hebel100"} },
    { UpdateWall: {wall_id:wall.id,thickness_mm:120,height_mm:3000,kind:"SiteBoundary"} },
  ]) {
    const r = engine.apply(doc, cmd)
    expect(r.ok).toBe(false)
    expect(r.doc).toEqual(doc)
  }
})

test("active and inactive ISO layers use the same story heights", () => {
  const doc = engine.preset("tipe70")
  for (const layer of [doc, ...doc.floors]) for (const w of layer.walls) {
    if (w.kind !== "SiteBoundary") w.height_mm = 3400
  }
  for (const layer of doc.floors) layer.floor_height_mm = 3400
  for (const floor_index of [1,0]) {
    const next = engine.apply(doc, { SwitchFloor: { floor_index } }).doc
    expect(engine.evaluate(next).floors_iso.map(fl => fl.floor_height_mm)).toEqual([3400,3400])
  }
})
