import type { EvalSnapshot, OrthoEngine, PlanDoc } from "./wasm_bridge"

export interface CopilotPlanResult {
  ok: boolean
  summary: string
  steps: string[]
  previewDoc: PlanDoc | null
  replacesProject?: boolean
  beforeSnap: EvalSnapshot
  afterSnap: EvalSnapshot | null
  deltaRabIdr: number
}

function fmtSignedIdr(delta: number): string {
  const abs = Math.abs(Math.round(delta)).toLocaleString("id-ID")
  if (delta > 0) return `+Rp ${abs}`
  if (delta < 0) return `-Rp ${abs}`
  return "Rp 0"
}

export function formatCopilotDelta(delta: number): string {
  return fmtSignedIdr(delta)
}

function findFrontStructuralWallIds(doc: PlanDoc): number[] {
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  let minY = Infinity
  const candidates: { id: number; y: number }[] = []
  for (const w of doc.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    if (Math.abs(a.y - b.y) <= 200) {
      const y = (a.y + b.y) * 0.5
      if (y < minY) minY = y
      candidates.push({ id: w.id, y })
    }
  }
  return candidates.filter(c => Math.abs(c.y - minY) <= 350).map(c => c.id)
}

/**
 * Deterministic Indonesian Architectural NLP Planner:
 * Parses multi-step natural language design requests into exact Blood Wasm EditCmds,
 * executes them on a cloned sandbox PlanDoc, and returns the exact RAB, PBG & Climate diff preview.
 */
export function simulateCopilotPrompt(
  promptRaw: string,
  baseDoc: PlanDoc,
  beforeSnap: EvalSnapshot,
  engine: OrthoEngine,
  normalizeDoc: (d: PlanDoc) => PlanDoc,
): CopilotPlanResult {
  const prompt = promptRaw.trim()
  const low = prompt.toLowerCase()
  if (!low) {
    return { ok: false, summary: "Masukkan instruksi desain arsitektur.", steps: [], previewDoc: null, beforeSnap, afterSnap: null, deltaRabIdr: 0 }
  }
  if (low.includes("auto fix") || low.includes("autofix") || low.includes("auto-fix") || low.includes("perbaiki semua") || low.includes("perbaiki audit")) {
    return simulateCopilotAutoFix(baseDoc, beforeSnap, engine, normalizeDoc)
  }

  let cur = normalizeDoc(structuredClone(baseDoc))
  const steps: string[] = []
  const apply = (cmd: any, label: string) => {
    const res = engine.apply(cur, cmd)
    if (res.ok) {
      cur = normalizeDoc(res.doc)
      steps.push(label)
    }
  }

  // 1. Preset load or Parametric Full House Generation
  let replacesProject = false
  const genMatch = low.match(/(?:buat|desain|generate)\s+(?:rumah|denah)\s+(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/)
  if (genMatch) {
    const lwM = Number(genMatch[1].replace(",", "."))
    const ldM = Number(genMatch[2].replace(",", "."))
    const bedM = low.match(/(\d+)\s*(?:kamar(?!\s+mandi)|kt\b)/)
    const flM = low.match(/(\d+)\s*(?:lantai|lt\b)/)
    const beds = bedM ? Number(bedM[1]) : 2
    const floors = flM ? Number(flM[1]) : 1
    const hasCarport = !low.includes("tanpa carport")
    const zone = low.includes("bali") ? "bali"
      : low.includes("jateng") || low.includes("jogja") || low.includes("diy") ? "jateng"
      : low.includes("jatim") || low.includes("surabaya") ? "jatim"
      : low.includes("sumatera") || low.includes("medan") ? "sumatera"
      : cur.zone || "jabodetabek"
    const spec = {
      lot_width_mm: Math.round(lwM * 1000),
      lot_depth_mm: Math.round(ldM * 1000),
      bedrooms: beds,
      floors,
      has_carport: hasCarport,
      zone,
      roof_style: low.includes("miring") ? "miring" : low.includes("limasan") ? "limasan" : low.includes("datar") ? "datar" : "pelana",
    }
    const vars = engine.generate(spec)
    if (!vars.length) {
      return { ok: false, summary: engine.layoutFailure(spec), steps: [], previewDoc: null, beforeSnap, afterSnap: null, deltaRabIdr: 0 }
    }
    replacesProject = true
    cur = normalizeDoc(vars[0].doc)
    steps.push(`Generate denah parametrik ${lwM}x${ldM}m, ${beds} kamar tidur, ${floors} lantai (${zone})`)
  } else if (low.includes("preset ")) {
    const pMap: [string, string][] = [
      ["villa", "villa"], ["ruko", "ruko2lt"], ["hook", "hook8x14"],
      ["tipe 70", "tipe70"], ["tipe70", "tipe70"], ["tipe 45", "tipe45"], ["tipe45", "tipe45"], ["tipe 36", "tipe36"], ["tipe36", "tipe36"],
    ]
    for (const [kw, key] of pMap) {
      if (low.includes(kw)) {
        replacesProject = true
        cur = normalizeDoc(engine.preset(key))
        steps.push(`Muat preset '${key}'`)
        break
      }
    }
  }

  // 2. Roof Style
  if (low.includes("miring") || low.includes("mono-pitch") || low.includes("monopitch")) {
    apply({ SetRoofStyle: { style: "miring" } }, "Ubah profil atap menjadi Atap Miring (Mono-Pitch 12°)")
  } else if (low.includes("limasan")) {
    apply({ SetRoofStyle: { style: "limasan" } }, "Ubah profil atap menjadi Atap Limasan")
  } else if (low.includes("atap datar") || low.includes("dak beton") || low.includes("flat roof")) {
    apply({ SetRoofStyle: { style: "datar" } }, "Ubah profil atap menjadi Dak Datar + Parapet")
  } else if (low.includes("pelana")) {
    apply({ SetRoofStyle: { style: "pelana" } }, "Ubah profil atap menjadi Atap Pelana")
  }

  // 3. Roof Finish / Color
  if (low.includes("charcoal") || low.includes("atap hitam") || low.includes("atap gelap")) {
    apply({ SetRoofFinish: { finish: "charcoal" } }, "Ganti warna/material atap menjadi Charcoal Modern")
  } else if (low.includes("slate") || low.includes("atap abu")) {
    apply({ SetRoofFinish: { finish: "slate" } }, "Ganti warna/material atap menjadi Slate Minimalis")
  } else if (low.includes("terracotta") || low.includes("genteng merah")) {
    apply({ SetRoofFinish: { finish: "terracotta" } }, "Ganti warna/material atap menjadi Terracotta Tropis")
  }

  // 4. Wall Facade / Cladding Finish
  const finishChoice: [string, string, string][] = [
    ["bata ekspos", "TerracottaBrick", "Bata Ekspos Terracotta"],
    ["bata merah", "TerracottaBrick", "Bata Ekspos Terracotta"],
    ["kisi kayu", "WoodSlats", "Kisi Kayu Jati (Wood Slats)"],
    ["dinding kayu", "WoodSlats", "Kisi Kayu Jati (Wood Slats)"],
    ["andesit", "AndesiteStone", "Batu Alam Andesit"],
    ["batu alam", "AndesiteStone", "Batu Alam Andesit"],
    ["beton ekspos", "ExposedConcrete", "Beton Ekspos Industrial"],
    ["cat cream", "WarmCream", "Cat Warm Cream"],
    ["cat krem", "WarmCream", "Cat Warm Cream"],
    ["cat putih", "PlasterWhite", "Cat Plaster Putih"],
  ]
  for (const [kw, finishCode, finishLbl] of finishChoice) {
    if (low.includes(kw) && !low.includes(`lantai ${kw}`) && !low.includes("lantai batu alam")) {
      const targetWalls = low.includes("semua dinding")
        ? cur.walls.filter(w => w.kind !== "SiteBoundary").map(w => w.id)
        : findFrontStructuralWallIds(cur)
      let cnt = 0
      for (const wid of targetWalls) {
        const res = engine.apply(cur, { SetWallFinish: { wall_id: wid, finish: finishCode } })
        if (res.ok) { cur = normalizeDoc(res.doc); cnt++ }
      }
      if (cnt > 0) {
        steps.push(`Terapkan cladding ${finishLbl} pada ${cnt} dinding ${low.includes("semua dinding") ? "struktur" : "fasad depan"}`)
      }
      break
    }
  }

  // 4b. 1-Click Quality Spec Package Shortcuts (#045)
  if (low.includes("spek ekonomis") || low.includes("paket ekonomis")) {
    for (const w of [...cur.walls]) {
      if (w.kind === "SiteBoundary" || w.kind === "Partition90") continue
      const u = engine.apply(cur, { UpdateWall: { wall_id: w.id, kind: "Brick150", thickness_mm: 150, height_mm: w.height_mm } })
      if (u.ok) cur = normalizeDoc(u.doc)
      const f = engine.apply(cur, { SetWallFinish: { wall_id: w.id, finish: "PlasterWhite" } })
      if (f.ok) cur = normalizeDoc(f.doc)
    }
    apply({ SetRoofFinish: { finish: "terracotta" } }, "Paket Spesifikasi Ekonomis (Bata Merah + Keramik 40x40 + Atap Terracotta)")
    const tmp = engine.evaluate(cur)
    for (const r of tmp.rooms) {
      const rn = r.name.toLowerCase()
      if (rn.includes("mandi") || r.floor_sku === "floor_void" || r.floor_sku === "floor_paving" || r.floor_sku === "floor_rumput") continue
      const m = engine.apply(cur, { SetRoomMeta: { anchor: r.centroid, name: r.name, floor_sku: "floor_keramik_40" } })
      if (m.ok) cur = normalizeDoc(m.doc)
    }
  } else if (low.includes("spek premium") || low.includes("paket premium")) {
    const fronts = new Set(findFrontStructuralWallIds(cur))
    let fi = 0
    for (const w of [...cur.walls]) {
      if (w.kind === "SiteBoundary" || w.kind === "Partition90") continue
      const u = engine.apply(cur, { UpdateWall: { wall_id: w.id, kind: "Hebel100", thickness_mm: 100, height_mm: w.height_mm } })
      if (u.ok) cur = normalizeDoc(u.doc)
      const fin = fronts.has(w.id) ? (fi++ % 2 === 0 ? "AndesiteStone" : "WoodSlats") : "WarmCream"
      const f = engine.apply(cur, { SetWallFinish: { wall_id: w.id, finish: fin } })
      if (f.ok) cur = normalizeDoc(f.doc)
    }
    apply({ SetRoofFinish: { finish: "slate" } }, "Paket Spesifikasi Premium (Hebel + Fasad Andesit/Kayu + Parket Oak + Atap Slate)")
    const tmp = engine.evaluate(cur)
    for (const r of tmp.rooms) {
      const rn = r.name.toLowerCase()
      if (rn.includes("mandi") || r.floor_sku === "floor_void" || r.floor_sku === "floor_paving" || r.floor_sku === "floor_rumput") continue
      const sku = rn.includes("kamar") || rn.includes("suite") ? "floor_parket_oak" : "floor_granit_60"
      const m = engine.apply(cur, { SetRoomMeta: { anchor: r.centroid, name: r.name, floor_sku: sku } })
      if (m.ok) cur = normalizeDoc(m.doc)
    }
  } else if (low.includes("spek standar") || low.includes("paket standar")) {
    for (const w of [...cur.walls]) {
      if (w.kind === "SiteBoundary" || w.kind === "Partition90") continue
      const u = engine.apply(cur, { UpdateWall: { wall_id: w.id, kind: "Hebel100", thickness_mm: 100, height_mm: w.height_mm } })
      if (u.ok) cur = normalizeDoc(u.doc)
      const f = engine.apply(cur, { SetWallFinish: { wall_id: w.id, finish: "PlasterWhite" } })
      if (f.ok) cur = normalizeDoc(f.doc)
    }
    apply({ SetRoofFinish: { finish: "charcoal" } }, "Paket Spesifikasi Standar (Hebel + Granit 60x60 + Atap Charcoal)")
    const tmp = engine.evaluate(cur)
    for (const r of tmp.rooms) {
      const rn = r.name.toLowerCase()
      if (rn.includes("mandi") || r.floor_sku === "floor_void" || r.floor_sku === "floor_paving" || r.floor_sku === "floor_rumput") continue
      const m = engine.apply(cur, { SetRoomMeta: { anchor: r.centroid, name: r.name, floor_sku: "floor_granit_60" } })
      if (m.ok) cur = normalizeDoc(m.doc)
    }
  }

  // 5. Room Floor Material Upgrades
  const floorSku = low.includes("parket") || low.includes("vinyl") || low.includes("kayu oak")
    ? { sku: "floor_parket_oak", lbl: "Parket Kayu Oak / Vinyl SPC" }
    : low.includes("lantai granit") || low.includes("granit 60")
    ? { sku: "floor_granit_60", lbl: "Granit Tile 60x60" }
    : low.includes("lantai batu alam")
    ? { sku: "floor_teras_batu", lbl: "Batu Alam Teras" }
    : null
  if (floorSku) {
    const tmpSnap = engine.evaluate(cur)
    const onlyBedroom = low.includes("kamar") && !low.includes("semua")
    const onlyLiving = (low.includes("tamu") || low.includes("keluarga")) && !low.includes("semua")
    let updatedRooms = 0
    for (const r of tmpSnap.rooms) {
      const rn = r.name.toLowerCase()
      if (rn.includes("mandi")) continue
      if (onlyBedroom && !rn.includes("kamar") && !rn.includes("suite") && !rn.includes("bedroom")) continue
      if (onlyLiving && !rn.includes("keluarga") && !rn.includes("tamu") && !rn.includes("living")) continue
      const res = engine.apply(cur, { SetRoomMeta: { anchor: r.centroid, name: r.name, floor_sku: floorSku.sku } })
      if (res.ok) { cur = normalizeDoc(res.doc); updatedRooms++ }
    }
    if (updatedRooms > 0) steps.push(`Ubah lantai ${updatedRooms} ruang menjadi ${floorSku.lbl}`)
  }

  // 6. Tropical Facade Fixtures & Circulation
  if (low.includes("kanopi") || low.includes("carport canopy")) {
    const car = cur.fixtures.find(f => f.kind === "CarportCar")
    const pos = car ? { x: car.pos.x, y: Math.max(1700, car.pos.y) } : { x: Math.round(cur.lot_width_mm * 0.72), y: 1800 }
    apply({ PlaceFixture: { pos, width_mm: 3000, depth_mm: 3200, rot_deg: 0, label: "Kanopi Carport", kind: "CanopyCarport" } },
      "Pasang Kanopi Carport Rangka Hollow + Alderon (3.0x3.2m)")
  }
  if (low.includes("roster")) {
    const pos = { x: Math.round(cur.lot_width_mm * 0.25), y: Math.max(1500, (beforeSnap.bounds.min_y || 3500) - 200) }
    apply({ PlaceFixture: { pos, width_mm: 1800, depth_mm: 180, rot_deg: 0, label: "Roster Tropis", kind: "RosterWall" } },
      "Pasang Dinding Roster Beton Tropis di fasad depan")
  }
  if (low.includes("railing") || low.includes("balkon kaca")) {
    const pos = { x: Math.round(cur.lot_width_mm * 0.5), y: Math.max(3500, beforeSnap.bounds.min_y) }
    apply({ PlaceFixture: { pos, width_mm: 2400, depth_mm: 120, rot_deg: 0, label: "Railing Balkon", kind: "BalconyRailing" } },
      "Pasang Railing Balkon Kaca Tempered + Handrail Kayu")
  }
  if (low.includes("tangga l") || low.includes("tangga u")) {
    const kind = low.includes("tangga u") ? "StairsU" : "StairsL"
    const pos = { x: Math.round(cur.lot_width_mm * 0.72), y: Math.round(cur.lot_depth_mm * 0.52) }
    apply({ PlaceFixture: { pos, width_mm: 0, depth_mm: 0, rot_deg: 0, label: kind === "StairsU" ? "Tangga U" : "Tangga L", kind } },
      `Pasang ${kind === "StairsU" ? "Tangga U" : "Tangga L"} (+ Auto-Void SNI)`)
  }

  // 7. Structure, Multi-Story & Region
  if (low.includes("tambah lantai") || low.includes("lantai 2") && !genMatch) {
    const nextNum = Math.max(1, cur.floors.length) + 1
    apply({ AddFloor: { name: `Lantai ${nextNum}`, copy_structure: true } }, `Tambah ${`Lantai ${nextNum}`} (salin struktur & kolom)`)
  }
  if (low.includes("auto kolom") || low.includes("pasang kolom") || low.includes("kolom otomatis")) {
    apply({ AutoPlaceColumns: { kind: cur.floors.length > 1 ? "Struktur200" : "Praktis150" } },
      "Auto-tempatkan kolom struktur pada seluruh sudut & pertemuan T dinding")
  }
  const regionMap: [string, string, string][] = [
    ["bali", "bali", "Bali"],
    ["jateng", "jateng", "Jateng / DIY"], ["jogja", "jateng", "Jateng / DIY"],
    ["jatim", "jatim", "Jawa Timur"], ["surabaya", "jatim", "Jawa Timur"],
    ["sumatera", "sumatera", "Sumatera"],
    ["jabodetabek", "jabodetabek", "Jabodetabek"], ["jakarta", "jabodetabek", "Jabodetabek"],
  ]
  if (!genMatch && (low.includes("wilayah") || low.includes("harga") || low.includes("daerah") || low.includes("kota"))) {
    for (const [kw, zCode, zLbl] of regionMap) {
      if (low.includes(kw)) {
        apply({
          SetProjectInfo: {
            title: cur.title,
            client_name: cur.client_name,
            architect_name: cur.architect_name,
            lot_width_mm: cur.lot_width_mm,
            lot_depth_mm: cur.lot_depth_mm,
            zone: zCode,
            scale_denom: cur.scale_denom,
          },
        }, `Ubah indeks harga RAB ke wilayah ${zLbl}`)
        break
      }
    }
  }

  if (steps.length === 0) {
    return {
      ok: false,
      summary: "Belum ada aksi yang cocok. Coba contoh: 'ganti atap miring charcoal + pasang kanopi carport' atau 'ubah dinding depan batu andesit + lantai kamar parket oak'.",
      steps: [],
      previewDoc: null,
      beforeSnap,
      afterSnap: null,
      deltaRabIdr: 0,
    }
  }

  const afterSnap = engine.evaluate(cur)
  const deltaRabIdr = afterSnap.rab.total_idr - beforeSnap.rab.total_idr
  return {
    ok: true,
    summary: `${steps.length} aksi disimulasikan, RAB ${fmtSignedIdr(deltaRabIdr)}`,
    steps,
    previewDoc: cur,
    replacesProject,
    beforeSnap,
    afterSnap,
    deltaRabIdr,
  }
}

/**
 * Smart Copilot v2 Deterministic Auto-Fix Engine (#056):
 * Automatically fixes floating columns (STR001), long spans/missing corner columns (STR002/003),
 * door-furniture collisions (ARCH001), missing MEP light/outlet/drain (ARCH007/008),
 * steep stairs (ARCH009), dark rooms (WFR < 10%), and unrouted MEP paths in 1 atomic Undo.
 */
export function simulateCopilotAutoFix(
  baseDoc: PlanDoc,
  beforeSnap: EvalSnapshot,
  engine: OrthoEngine,
  normalizeDoc: (d: PlanDoc) => PlanDoc,
): CopilotPlanResult {
  let cur = normalizeDoc(structuredClone(baseDoc))
  const steps: string[] = []
  let snapNow = beforeSnap

  const apply = (cmd: any, label: string): boolean => {
    const res = engine.apply(cur, cmd)
    if (res.ok) {
      cur = normalizeDoc(res.doc)
      steps.push(label)
      return true
    }
    return false
  }

  // 1. STR001: Floating column on upper floor -> add supporting Struktur200 directly underneath on floor below
  const str001 = (snapNow.structure?.diagnostics || []).filter(d => d.code === "STR001")
  if (str001.length > 0 && cur.floors.length > 1) {
    const origFloor = cur.active_floor
    const targetBelow = origFloor > 0 ? origFloor - 1 : 0
    const sw = engine.apply(cur, { SwitchFloor: { floor_index: targetBelow } })
    if (sw.ok) {
      cur = normalizeDoc(sw.doc)
      for (const dg of str001) {
        apply(
          { PlaceColumn: { pos: dg.at, width_mm: 200, depth_mm: 200, height_mm: 3200, kind: "Struktur200" } },
          `STR001: Tambah kolom tumpuan K1 20x20 di lantai ${targetBelow + 1} (${Math.round(dg.at.x / 10)}, ${Math.round(dg.at.y / 10)} cm)`,
        )
      }
      const swBack = engine.apply(cur, { SwitchFloor: { floor_index: origFloor } })
      if (swBack.ok) cur = normalizeDoc(swBack.doc)
    }
    snapNow = engine.evaluate(cur)
  }

  // 2. STR002 / STR003: Long spans > 4.5m or missing corner columns -> AutoPlaceColumns
  const needCols = (snapNow.structure?.long_spans || 0) > 0 ||
    (snapNow.structure?.diagnostics || []).some(d => d.code === "STR003")
  if (needCols) {
    const colKind = cur.floors.length > 1 ? "Struktur200" : "Praktis150"
    if (apply({ AutoPlaceColumns: { kind: colKind, max_span_mm: 3500 } }, `STR002/003: Auto-tempatkan kolom ${colKind} pada sudut & bentang > 3.5m`)) {
      snapNow = engine.evaluate(cur)
    }
  }

  // 3. ARCH001: Door swing colliding with furniture -> nudge colliding fixture 55cm away
  const arch001 = snapNow.lint.diagnostics.filter(d => d.code === "ARCH001")
  for (const dg of arch001) {
    let bestFix: typeof cur.fixtures[0] | null = null
    let bestD = 2200
    for (const f of cur.fixtures) {
      const dist = Math.hypot(f.pos.x - dg.at.x, f.pos.y - dg.at.y)
      if (dist < bestD) { bestD = dist; bestFix = f }
    }
    if (bestFix) {
      const vx = bestFix.pos.x - dg.at.x
      const vy = bestFix.pos.y - dg.at.y
      const len = Math.hypot(vx, vy) || 1
      const nx = Math.round((bestFix.pos.x + (vx / len) * 550) / 50) * 50
      const ny = Math.round((bestFix.pos.y + (vy / len) * 550) / 50) * 50
      apply(
        { MoveFixture: { fixture_id: bestFix.id, to: { x: nx, y: ny }, rot_deg: bestFix.rot_deg } },
        `ARCH001: Geser '${bestFix.label}' 55cm agar bebas dari ayunan pintu`,
      )
    }
  }

  // 3b. INT001: Overlapping interior furniture -> nudge colliding fixture away into open space (#066)
  const int001 = snapNow.lint.diagnostics.filter(d => d.code === "INT001")
  for (const dg of int001) {
    const f = cur.fixtures.find(x => x.id === dg.related_id)
    if (!f) continue
    const offsets: [number, number][] = [
      [750, 0], [-750, 0], [0, 750], [0, -750], [1100, 0], [-1100, 0], [0, 1100], [0, -1100],
    ]
    for (const [dx, dy] of offsets) {
      const candPos = { x: f.pos.x + dx, y: f.pos.y + dy }
      const testRes = engine.apply(cur, { MoveFixture: { fixture_id: f.id, to: candPos, rot_deg: f.rot_deg } })
      if (!testRes.ok) continue
      const testDoc = normalizeDoc(testRes.doc)
      const testSnap = engine.evaluate(testDoc)
      const stillCollides = testSnap.lint.diagnostics.some(x => x.code === "INT001" && x.related_id === f.id)
      if (!stillCollides) {
        cur = testDoc
        snapNow = testSnap
        steps.push(`INT001: Pisahkan '${f.label}' ke area kosong agar tidak menyatu`)
        break
      }
    }
  }

  // 4. ARCH007 / ARCH008: Missing lights, outlets, or bathroom floor drain
  let addedMep = false
  for (const dg of snapNow.lint.diagnostics) {
    const lowMsg = dg.message.toLowerCase()
    if (dg.code === "ARCH008") {
      if (apply({ PlaceMepNode: { pos: { x: dg.at.x + 250, y: dg.at.y + 250 }, kind: "FloorDrain", circuit: "AK" } },
        "ARCH008: Tambah titik Floor Drain (FD) pada kamar mandi")) addedMep = true
    } else if (dg.code === "ARCH007") {
      if (lowMsg.includes("lampu")) {
        if (apply({ PlaceMepNode: { pos: dg.at, kind: "LightPoint", circuit: "G1" } },
          "ARCH007: Tambah titik Lampu LED (LP) di pusat ruang")) addedMep = true
      }
      if (lowMsg.includes("stop kontak") || lowMsg.includes("outlet")) {
        if (apply({ PlaceMepNode: { pos: { x: dg.at.x + 300, y: dg.at.y }, kind: "Outlet", circuit: "P1" } },
          "ARCH007: Tambah Stop Kontak (SK) di ruang utama")) addedMep = true
      }
    }
  }

  // 5. ARCH009: Dangerously steep straight stairs -> extend run length to 300cm SNI
  const hasArch009 = snapNow.lint.diagnostics.some(d => d.code === "ARCH009")
  if (hasArch009) {
    for (const f of [...cur.fixtures]) {
      if (f.kind === "StairsStraight" && Math.max(f.width_mm, f.depth_mm) < 2800) {
        const wNew = f.width_mm >= f.depth_mm ? 3000 : f.width_mm
        const dNew = f.depth_mm > f.width_mm ? 3000 : f.depth_mm
        apply(
          { UpdateFixture: { fixture_id: f.id, pos: f.pos, width_mm: wNew, depth_mm: dNew, rot_deg: f.rot_deg, label: f.label, kind: f.kind } },
          `ARCH009: Perpanjang jalur tangga '${f.label}' ke 300cm agar kemiringan sesuai SNI`,
        )
      }
    }
  }

  // 6. Climate WFR < 10% (Dark habitable room) -> widen window or place 120x140 window on exterior wall
  snapNow = engine.evaluate(cur)
  const vMap = new Map(cur.vertices.map(v => [v.id, v.pos]))
  for (const cr of (snapNow.climate?.rooms || [])) {
    if (cr.wfr_pct_x10 >= 100) continue
    const rn = cr.room_name.toLowerCase()
    if (rn.includes("mandi") || rn.includes("wc") || rn.includes("gudang") || rn.includes("void")) continue
    const rFace = snapNow.rooms.find(r => r.name === cr.room_name)
    if (!rFace) continue
    // First try widening an existing window on this room's walls
    const existingWin = cur.openings.find(o => rFace.wall_ids.includes(o.wall_id) && o.kind?.Window && o.width_mm < 1500)
    if (existingWin) {
      apply(
        {
          UpdateOpening: {
            opening_id: existingWin.id,
            offset_mm: Math.max(150, existingWin.offset_mm - 150),
            width_mm: 1600,
            height_mm: Math.max(1400, existingWin.height_mm),
            code: existingWin.code,
            kind: existingWin.kind,
          },
        },
        `Iklim WFR: Lebarkan jendela ${existingWin.code} di '${cr.room_name}' menjadi 160x140cm`,
      )
      continue
    }
    // Otherwise add a fresh 120x140 window on the longest wall of this room with no opening
    let bestWall: typeof cur.walls[0] | null = null
    let bestLen = 1400
    for (const wid of rFace.wall_ids) {
      const w = cur.walls.find(x => x.id === wid)
      if (!w || w.kind === "SiteBoundary") continue
      if (cur.openings.some(o => o.wall_id === w.id)) continue
      const pa = vMap.get(w.a), pb = vMap.get(w.b)
      if (!pa || !pb) continue
      const wl = Math.hypot(pb.x - pa.x, pb.y - pa.y)
      if (wl > bestLen) { bestLen = wl; bestWall = w }
    }
    if (bestWall) {
      const off = Math.max(200, Math.round((bestLen - 1200) * 0.5))
      apply(
        { PlaceOpening: { wall_id: bestWall.id, offset_mm: off, width_mm: 1200, height_mm: 1400, code: "J1", kind: { Window: { sill_mm: 850 } } } },
        `Iklim WFR: Tambah jendela J1 120x140cm pada '${cr.room_name}' (WFR >= 10% SNI)`,
      )
    }
  }

  // 7. Auto-route orthogonal MEP wires/pipes if nodes were added or runs are missing
  if (addedMep || (cur.mep_nodes.length >= 2 && cur.mep_runs.length === 0)) {
    apply("AutoRouteMep", "MEP Auto-Route: Hubungkan jalur kabel & pipa air ortogonal otomatis")
  }

  if (steps.length === 0) {
    return {
      ok: false,
      summary: "Semua audit Struktur SNI, Arsitektur, MEP, dan Iklim sudah LULUS (0 temuan perlu diperbaiki).",
      steps: [],
      previewDoc: null,
      beforeSnap,
      afterSnap: null,
      deltaRabIdr: 0,
    }
  }

  const afterSnap = engine.evaluate(cur)
  const deltaRabIdr = afterSnap.rab.total_idr - beforeSnap.rab.total_idr
  return {
    ok: true,
    summary: `Auto-Fix: ${steps.length} perbaikan disimulasikan, RAB ${fmtSignedIdr(deltaRabIdr)}`,
    steps,
    previewDoc: cur,
    beforeSnap,
    afterSnap,
    deltaRabIdr,
  }
}
