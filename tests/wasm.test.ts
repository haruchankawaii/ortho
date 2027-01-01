// Run with bun test tests/wasm.test.ts after building web/public/ortho.wasm.
import { expect, test } from "bun:test"
import { OrthoEngine, type PlanDoc } from "../web/wasm_bridge"

async function loadEngine() {
  const url = URL.createObjectURL(new Blob([await Bun.file("web/public/ortho.wasm").arrayBuffer()]))
  try {
    return await OrthoEngine.load(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

test("large model exports retry with enough space and leave the engine usable", async () => {
  const engine = await loadEngine()
  const doc = engine.preset("villa")
  const car = doc.fixtures.find(f => f.kind === "CarportCar")!
  for (let i = 0; i < 240; i++) {
    doc.fixtures.push({ ...car, id: doc.next_id++, pos: { x: 1000 + i % 20 * 2500, y: 1000 + Math.floor(i / 20) * 5000 } })
  }
  const glb = engine.exportGlb(doc)
  const view = new DataView(glb.buffer)
  expect(glb.length).toBeGreaterThan(6 * 1024 * 1024)
  expect(view.getUint32(0, true)).toBe(0x46546c67)
  expect(view.getUint32(8, true)).toBe(glb.length)
  const jsonLength = view.getUint32(12, true)
  expect(JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))).meshes.length).toBeGreaterThan(0)
  const obj = engine.exportObj(doc)
  expect(obj.length).toBeGreaterThan(glb.length)
  expect(obj.includes("\nv ") && obj.includes("\nf ")).toBe(true)
  expect(engine.evaluate(engine.preset("tipe45")).rooms.length).toBe(5)
}, 30000)

test("invalid data, capacity and traps never return empty downloads", async () => {
  const engine = await loadEngine()
  const doc = engine.preset("tipe45")
  expect(() => engine.exportGlb({ ...doc, walls: "bad" } as unknown as PlanDoc)).toThrow(expect.objectContaining({ code: "invalid" }))
  expect(() => engine.exportObj({ ...doc, title: "x".repeat(1024 * 1024) })).toThrow(expect.objectContaining({ code: "capacity" }))
  // Simulate an oversized response and an escaping trap at the ABI boundary.
  const call = (fn: () => number) => (engine as any).callRaw(fn, "")
  expect(() => call(() => 0x80000000 | (33 << 20))).toThrow(expect.objectContaining({ code: "capacity" }))
  expect(() => call(() => { throw new WebAssembly.RuntimeError("trap") })).toThrow(expect.objectContaining({ code: "trap" }))
  expect(engine.exportGlb(doc).length).toBeGreaterThan(0)
})
