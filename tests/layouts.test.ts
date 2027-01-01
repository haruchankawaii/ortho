// Reproduce the audit grid against the built Blood module, including inactive floors.
import { expect, test } from "bun:test"
import { OrthoEngine } from "../web/wasm_bridge"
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
