import { OrthoEngine, PlanDoc, EvalSnapshot, PtMm, SnapResult, RoomFace } from "./wasm_bridge"

type Tool = "select" | "wall" | "door" | "window" | "vent" | "fixture" | "offset" | "measure" | "delete"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

let engine: OrthoEngine
let doc: PlanDoc
let snap: EvalSnapshot
const undoStack: PlanDoc[] = []
const redoStack: PlanDoc[] = []

// Camera: screenX = camX + worldX * zoom, screenY = camY - worldY * zoom (+Y up!)
let camX = 160
let camY = 640
let zoom = 0.055 // pixels per millimeter (0.055 px/mm = 55 px per meter)

// Drafting state
let tool: Tool = "select"
let orthoLock = true
let osnapEnabled = true
let showGrid = true
let wallKind = "Hebel100"
let wallThickMm = 150
let doorWidthMm = 800
let doorSwingLeft = false
let doorSwingOut = false
let winWidthMm = 1200
let ventWidthMm = 600
let fixtureKind = "BedQueen"
let fixtureRotDeg = 0
let offsetDistMm = 3000

let wallAnchor: PtMm | null = null
let measureStart: PtMm | null = null
let offsetSourceWallId: number | null = null
let draggingVertexId: number | null = null
let panning = false
let panLast = { x: 0, y: 0 }
let spaceHeld = false

let pointerWorld: PtMm = { x: 0, y: 0 }
let currentSnap: SnapResult = { pos: { x: 0, y: 0 }, kind: "Grid", wall_id: null, vertex_id: null, offset_on_wall_mm: null }
let selectedRoomId: number | null = null
let highlightPoint: PtMm | null = null

const canvas = $<HTMLCanvasElement>("cad-canvas")
const ctx = canvas.getContext("2d")!

function worldToScreen(p: PtMm): { x: number; y: number } {
  return { x: camX + p.x * zoom, y: camY - p.y * zoom }
}

function screenToWorld(sx: number, sy: number): PtMm {
  return { x: Math.round((sx - camX) / zoom), y: Math.round((camY - sy) / zoom) }
}

function setFeedback(msg: string, isErr = false) {
  const el = $("cmd-feedback")
  el.textContent = msg
  el.style.color = isErr ? "#E63312" : "#5C5C57"
}

function commitDoc(next: PlanDoc, message?: string) {
  undoStack.push(structuredClone(doc))
  if (undoStack.length > 60) undoStack.shift()
  redoStack.length = 0
  doc = next
  recomputeAndRender()
  if (message) setFeedback(message)
}

function runCmd(cmd: any): boolean {
  const res = engine.apply(doc, cmd)
  if (!res.ok) {
    setFeedback(res.message, true)
    return false
  }
  commitDoc(res.doc, res.message)
  return true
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

function setTool(next: Tool) {
  tool = next
  wallAnchor = null
  measureStart = null
  offsetSourceWallId = null
  draggingVertexId = null
  document.querySelectorAll<HTMLButtonElement>(".tool-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tool === next)
  })
  renderToolOptions()
  renderCanvas()
}

function renderToolOptions() {
  const hint = $("tool-hint")
  const extra = $("tool-extra-controls")
  extra.innerHTML = ""

  if (tool === "select") {
    hint.textContent = "Mode Select: klik ruangan untuk ubah nama dan material lantai, atau geser titik sudut dinding."
  } else if (tool === "wall") {
    hint.textContent = "Wall: klik titik berantai atau ketik panjang (cm) di CMD. Klik kanan / Esc untuk selesai."
    extra.innerHTML = `
      <select id="opt-wall-kind">
        <option value="Hebel100" ${wallKind === "Hebel100" ? "selected" : ""}>Hebel 10cm</option>
        <option value="Brick150" ${wallKind === "Brick150" ? "selected" : ""}>Bata Merah 15cm</option>
        <option value="Concrete200" ${wallKind === "Concrete200" ? "selected" : ""}>Beton 20cm</option>
        <option value="Partition90" ${wallKind === "Partition90" ? "selected" : ""}>Partisi Gypsum</option>
        <option value="SiteBoundary" ${wallKind === "SiteBoundary" ? "selected" : ""}>Batas Lahan</option>
      </select>
      <input id="opt-wall-thick" type="number" value="${wallThickMm}" step="10" style="width:66px" title="Tebal (mm)" /> mm
    `
    $<HTMLSelectElement>("opt-wall-kind").onchange = e => {
      wallKind = (e.target as HTMLSelectElement).value
      wallThickMm = wallKind === "Brick150" ? 150 : wallKind === "Concrete200" ? 200 : wallKind === "Partition90" ? 90 : wallKind === "SiteBoundary" ? 50 : 120
      $<HTMLInputElement>("opt-wall-thick").value = String(wallThickMm)
    }
    $<HTMLInputElement>("opt-wall-thick").onchange = e => {
      wallThickMm = Math.max(50, Number((e.target as HTMLInputElement).value) || 150)
    }
  } else if (tool === "door") {
    hint.textContent = "Door: arahkan ke dinding lalu klik untuk pasang pintu. Tekan R untuk balik arah ayun."
    extra.innerHTML = `Lebar: <input id="opt-door-w" type="number" value="${doorWidthMm / 10}" step="10" style="width:58px" /> cm
      <button id="opt-flip-door" type="button" class="btn-outline">Balik Ayun (R)</button>`
    $<HTMLInputElement>("opt-door-w").onchange = e => { doorWidthMm = Math.max(600, (Number((e.target as HTMLInputElement).value) || 80) * 10) }
    $("opt-flip-door").onclick = () => {
      if (!doorSwingLeft && !doorSwingOut) doorSwingLeft = true
      else if (doorSwingLeft && !doorSwingOut) { doorSwingLeft = false; doorSwingOut = true }
      else if (!doorSwingLeft && doorSwingOut) doorSwingLeft = true
      else { doorSwingLeft = false; doorSwingOut = false }
      renderCanvas()
    }
  } else if (tool === "window") {
    hint.textContent = "Window: klik pada dinding luar untuk memasang jendela kaca."
    extra.innerHTML = `Lebar: <input id="opt-win-w" type="number" value="${winWidthMm / 10}" step="10" style="width:58px" /> cm`
    $<HTMLInputElement>("opt-win-w").onchange = e => { winWidthMm = Math.max(400, (Number((e.target as HTMLInputElement).value) || 120) * 10) }
  } else if (tool === "vent") {
    hint.textContent = "Vent: klik dinding kamar mandi atau dapur untuk pasang bovenlight."
    extra.innerHTML = `Lebar: <input id="opt-vent-w" type="number" value="${ventWidthMm / 10}" step="10" style="width:58px" /> cm`
    $<HTMLInputElement>("opt-vent-w").onchange = e => { ventWidthMm = Math.max(300, (Number((e.target as HTMLInputElement).value) || 60) * 10) }
  } else if (tool === "fixture") {
    hint.textContent = "Furniture: klik di kanvas untuk menaruh simbol. Tekan R untuk putar 90 derajat."
    extra.innerHTML = `
      <select id="opt-fix-kind">
        <option value="BedQueen" ${fixtureKind === "BedQueen" ? "selected" : ""}>Kasur Queen (160x200)</option>
        <option value="BedSingle" ${fixtureKind === "BedSingle" ? "selected" : ""}>Kasur Single (100x200)</option>
        <option value="Sofa3Seat" ${fixtureKind === "Sofa3Seat" ? "selected" : ""}>Sofa 3-Seat</option>
        <option value="DiningTable4" ${fixtureKind === "DiningTable4" ? "selected" : ""}>Meja Makan 4</option>
        <option value="KitchenStove" ${fixtureKind === "KitchenStove" ? "selected" : ""}>Kompor</option>
        <option value="KitchenSink" ${fixtureKind === "KitchenSink" ? "selected" : ""}>Kitchen Sink</option>
        <option value="ToiletSeated" ${fixtureKind === "ToiletSeated" ? "selected" : ""}>Kloset Duduk</option>
        <option value="ShowerTray" ${fixtureKind === "ShowerTray" ? "selected" : ""}>Shower 90x90</option>
        <option value="CarportCar" ${fixtureKind === "CarportCar" ? "selected" : ""}>Carport Mobil</option>
      </select>
      <button id="opt-rot-fix" type="button" class="btn-outline">Putar ${fixtureRotDeg} deg (R)</button>
    `
    $<HTMLSelectElement>("opt-fix-kind").onchange = e => { fixtureKind = (e.target as HTMLSelectElement).value }
    $("opt-rot-fix").onclick = () => { fixtureRotDeg = (fixtureRotDeg + 90) % 360; renderToolOptions(); renderCanvas() }
  } else if (tool === "offset") {
    hint.textContent = offsetSourceWallId
      ? "Offset: klik sisi kiri/kanan dinding sumber untuk menduplikasi dinding sejajar."
      : "Offset: klik dinding yang ingin diduplikasi sejajar."
    extra.innerHTML = `Jarak: <input id="opt-off-d" type="number" value="${offsetDistMm / 10}" step="25" style="width:62px" /> cm`
    $<HTMLInputElement>("opt-off-d").onchange = e => { offsetDistMm = Math.max(200, (Number((e.target as HTMLInputElement).value) || 300) * 10) }
  } else if (tool === "measure") {
    hint.textContent = "Measure (DI): klik dua titik snap untuk mengukur jarak & sudut."
  } else if (tool === "delete") {
    hint.textContent = "Trim / Delete: klik dinding, pintu/jendela, atau furnitur untuk menghapusnya."
  }
}

function recomputeAndRender() {
  snap = engine.evaluate(doc)
  try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
  updatePanels()
  renderCanvas()
}

function updatePanels() {
  const areaStr = `${(snap.rab.total_floor_m2_x100 / 100).toFixed(2)} m²`
  const wallStr = `${(snap.rab.total_wall_net_m2_x100 / 100).toFixed(2)} m²`

  $("hud-area").textContent = areaStr
  $("hud-rab").textContent = snap.rab.total_formatted
  const lChip = $("hud-lint-chip")
  const lTxt = $("hud-lint")
  lChip.classList.remove("has-err", "has-warn")
  if (snap.lint.error_count > 0) {
    lChip.classList.add("has-err")
    lTxt.textContent = `${snap.lint.error_count} ERR · ${snap.lint.warning_count} WARN`
  } else if (snap.lint.warning_count > 0) {
    lChip.classList.add("has-warn")
    lTxt.textContent = `OK · ${snap.lint.warning_count} WARN`
  } else {
    lTxt.textContent = "PASS (0 ERR)"
  }

  // RAB tab
  $("rab-total").textContent = snap.rab.total_formatted
  $("rab-per-m2").textContent = `${snap.rab.cost_per_m2_formatted}/m²`
  $("rab-zone-lbl").textContent = snap.rab.zone_label
  $("rab-floor-m2").textContent = areaStr
  $("rab-wall-m2").textContent = wallStr

  const linesEl = $("rab-lines")
  linesEl.innerHTML = snap.rab.lines.map(l => `
    <div class="rab-row">
      <div class="rab-row-top">
        <span class="rab-cat">${l.category}</span>
        <span class="rab-sub-amt mono">${l.subtotal_formatted}</span>
      </div>
      <div class="rab-lbl">${l.label}</div>
      <div class="rab-qty mono">${l.qty_display} ${l.unit} x Rp ${l.unit_price_idr.toLocaleString("id-ID")}</div>
    </div>
  `).join("")

  const schedEl = $("rab-schedule")
  schedEl.innerHTML = snap.rab.schedule.length
    ? snap.rab.schedule.map(s => `
      <div class="sched-row">
        <div><span class="sched-code mono">${s.code}</span>${s.kind_label}</div>
        <div class="mono">${s.width_mm / 10}x${s.height_mm / 10} cm / <strong>${s.count}x</strong></div>
      </div>
    `).join("")
    : `<div class="rab-qty">Belum ada pintu atau jendela.</div>`

  // Linter tab
  const badge = $("lint-badge")
  const totalIssues = snap.lint.error_count + snap.lint.warning_count
  badge.textContent = String(totalIssues)
  badge.className = "tab-count mono" + (snap.lint.error_count > 0 ? " err" : snap.lint.warning_count > 0 ? " warn" : "")

  const lintEl = $("lint-list")
  if (snap.lint.diagnostics.length === 0) {
    lintEl.innerHTML = `<div class="lint-ok">PASS: Semua aturan arsitektur dan aksesibilitas terpenuhi (0 error, 0 warning).</div>`
  } else {
    lintEl.innerHTML = snap.lint.diagnostics.map((d, idx) => `
      <button type="button" class="lint-card ${d.severity}" data-lint-idx="${idx}">
        <div class="lint-card-head"><span>${d.code}</span><span>${d.severity.toUpperCase()}</span></div>
        <div>${d.message}</div>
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

  // Properties & Rooms tab
  $<HTMLInputElement>("prop-title").value = doc.title
  $<HTMLInputElement>("prop-client").value = doc.client_name
  $<HTMLInputElement>("prop-arch").value = doc.architect_name
  $<HTMLInputElement>("prop-lot-w").value = String(doc.lot_width_mm / 10)
  $<HTMLInputElement>("prop-lot-d").value = String(doc.lot_depth_mm / 10)
  $<HTMLSelectElement>("zone-select").value = doc.zone
  $<HTMLSelectElement>("scale-select").value = String(doc.scale_denom)

  const roomsEl = $("rooms-list")
  roomsEl.innerHTML = snap.rooms.map(r => `
    <button type="button" class="room-row ${r.id === selectedRoomId ? "selected" : ""}" data-room-id="${r.id}">
      <span>${r.name}</span>
      <strong class="mono">${(r.area_mm2 / 1_000_000).toFixed(2)} m2</strong>
    </button>
  `).join("")
  roomsEl.querySelectorAll<HTMLElement>(".room-row").forEach(el => {
    el.onclick = () => selectRoom(Number(el.dataset.roomId))
  })
}

function selectRoom(id: number | null) {
  selectedRoomId = id
  const editor = $("room-editor")
  const r = snap.rooms.find(x => x.id === id)
  if (!r) {
    editor.classList.add("hidden")
  } else {
    editor.classList.remove("hidden")
    $<HTMLInputElement>("room-edit-name").value = r.name
    $<HTMLSelectElement>("room-edit-sku").value = r.floor_sku
  }
  updatePanels()
  renderCanvas()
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

function renderCanvas() {
  const dpr = window.devicePixelRatio || 1
  const rect = canvas.getBoundingClientRect()
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // Swiss archival matte drafting paper substrate
  ctx.fillStyle = "#F4F4F0"
  ctx.fillRect(0, 0, rect.width, rect.height)

  // 1. Subtle Archival Drafting Grid (1m major, 20cm/50cm minor)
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
      ctx.strokeStyle = x % 1000 === 0 ? "rgba(17,17,17,0.085)" : "rgba(17,17,17,0.035)"
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, rect.height); ctx.stroke()
    }
    for (let y = startY; y <= endY; y += minorStep) {
      const sy = Math.round(camY - y * zoom) + 0.5
      ctx.strokeStyle = y % 1000 === 0 ? "rgba(17,17,17,0.085)" : "rgba(17,17,17,0.035)"
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(rect.width, sy); ctx.stroke()
    }
  }

  // Lot boundary rectangle (dashed Swiss ink)
  const l0 = worldToScreen({ x: 0, y: 0 })
  const l1 = worldToScreen({ x: doc.lot_width_mm, y: doc.lot_depth_mm })
  ctx.save()
  ctx.strokeStyle = "rgba(17,17,17,0.32)"
  ctx.setLineDash([5, 4])
  ctx.lineWidth = 1
  ctx.strokeRect(l0.x, l1.y, l1.x - l0.x, l0.y - l1.y)
  ctx.restore()

  // 2. Auto-detected Rooms (Swiss studio paper fills)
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
      ctx.fillStyle = "rgba(230, 51, 18, 0.10)"
    } else if (r.floor_sku === "floor_keramik_km_30") {
      ctx.fillStyle = "#E8EEF2"
    } else {
      ctx.fillStyle = "#FFFFFF"
    }
    ctx.fill()
  }

  // 3. Fixtures (crisp architectural ink drafting)
  for (const f of doc.fixtures) {
    const c = worldToScreen(f.pos)
    const w = f.width_mm * zoom
    const d = f.depth_mm * zoom
    ctx.save()
    ctx.translate(c.x, c.y)
    ctx.rotate((-f.rot_deg * Math.PI) / 180)
    ctx.fillStyle = "rgba(244, 244, 240, 0.9)"
    ctx.strokeStyle = "#8C8C84"
    ctx.lineWidth = 1
    ctx.fillRect(-w / 2, -d / 2, w, d)
    ctx.strokeRect(-w / 2, -d / 2, w, d)
    ctx.strokeStyle = "rgba(17,17,17,0.14)"
    ctx.beginPath()
    ctx.moveTo(-w / 2, -d / 2); ctx.lineTo(w / 2, d / 2)
    ctx.stroke()
    if (w > 28 && d > 18) {
      ctx.fillStyle = "#5C5C57"
      ctx.font = '500 9.5px "Helvetica Neue", Arial, sans-serif'
      ctx.textAlign = "center"
      ctx.fillText(f.label, 0, 3)
    }
    ctx.restore()
  }

  // 4. Walls (Monolithic Swiss Carbon Ink cut walls)
  for (const wp of snap.wall_polys) {
    if (wp.corners.length < 4) continue
    ctx.beginPath()
    wp.corners.forEach((pt, idx) => {
      const s = worldToScreen(pt)
      if (idx === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    })
    ctx.closePath()
    if (wp.kind === "SiteBoundary") {
      ctx.strokeStyle = "rgba(17,17,17,0.32)"
      ctx.lineWidth = 1
      ctx.stroke()
    } else {
      ctx.fillStyle = wp.wall_id === offsetSourceWallId ? "#E63312" : wp.kind === "Partition90" ? "#767670" : "#141414"
      ctx.fill()
      ctx.strokeStyle = "#111111"
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }

  // 5. Openings (Swiss Vermilion doors & arcs, Cobalt glazing)
  for (const op of snap.opening_renders) {
    const s0 = worldToScreen(op.p_start)
    const s1 = worldToScreen(op.p_end)
    const isDoor = op.kind && (op.kind.DoorSingle !== undefined || op.kind.DoorDouble !== undefined)
    const isWin = op.kind && (op.kind.Window !== undefined || op.kind.Vent !== undefined)
    if (isDoor) {
      const h = worldToScreen(op.hinge)
      const tip = worldToScreen(op.leaf_tip)
      ctx.strokeStyle = "#E63312"
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(tip.x, tip.y); ctx.stroke()

      const a0 = (op.arc_start_deg * Math.PI) / 180
      const a1 = (op.arc_end_deg * Math.PI) / 180
      let diff = a1 - a0
      if (diff > Math.PI) diff -= Math.PI * 2
      if (diff < -Math.PI) diff += Math.PI * 2
      ctx.save()
      ctx.strokeStyle = "rgba(230, 51, 18, 0.55)"
      ctx.setLineDash([3, 3])
      ctx.lineWidth = 1.1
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
      ctx.strokeStyle = "#0F4C81"
      ctx.lineWidth = 3.5
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.strokeStyle = "#FFFFFF"
      ctx.lineWidth = 1.1
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
    } else {
      ctx.save()
      ctx.strokeStyle = "#5C5C57"
      ctx.setLineDash([4, 3])
      ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.restore()
    }
    ctx.fillStyle = isDoor ? "#E63312" : "#0F4C81"
    ctx.font = '700 9.5px "IBM Plex Mono", Consolas, monospace'
    ctx.textAlign = "center"
    ctx.fillText(op.code, (s0.x + s1.x) * 0.5, (s0.y + s1.y) * 0.5 - 6)
  }

  // 6. Auto-Dimensions (Crisp black technical dimension chains + paper halo)
  for (const dm of snap.auto_dims) {
    const a = worldToScreen(dm.a), b = worldToScreen(dm.b)
    const ea = worldToScreen(dm.ext_a), eb = worldToScreen(dm.ext_b)
    ctx.strokeStyle = "rgba(17,17,17,0.22)"
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(ea.x, ea.y); ctx.lineTo(a.x, a.y)
    ctx.moveTo(eb.x, eb.y); ctx.lineTo(b.x, b.y)
    ctx.stroke()

    ctx.strokeStyle = dm.is_total ? "#111111" : "#5C5C57"
    ctx.lineWidth = dm.is_total ? 1.2 : 0.9
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    for (const t of [a, b]) {
      ctx.beginPath(); ctx.moveTo(t.x - 4, t.y + 4); ctx.lineTo(t.x + 4, t.y - 4); ctx.stroke()
    }
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5
    const tx = dm.is_horizontal ? mx : mx - 22
    const ty = dm.is_horizontal ? my - 7 : my + 4
    ctx.fillStyle = "#F4F4F0"
    ctx.fillRect(tx - 16, ty - 9, 32, 12)
    ctx.fillStyle = dm.is_total ? "#111111" : "#3E3E3A"
    ctx.font = `${dm.is_total ? "700" : "500"} 10.5px "IBM Plex Mono", Consolas, monospace`
    ctx.textAlign = "center"
    ctx.fillText(dm.label, tx, ty)
  }

  // 7. Room Labels (Swiss neo-grotesque uppercase + tabular area with clean paper halo)
  for (const r of snap.rooms) {
    const c = worldToScreen(r.centroid)
    const nameUp = r.name.toUpperCase()
    const areaTxt = `${(r.area_mm2 / 1_000_000).toFixed(2)} m2`
    ctx.font = '700 10.5px "Helvetica Neue", Arial, sans-serif'
    const tw = Math.max(ctx.measureText(nameUp).width, 54) + 10
    ctx.fillStyle = r.floor_sku === "floor_keramik_km_30" ? "rgba(232,238,242,0.88)" : "rgba(255,255,255,0.88)"
    ctx.fillRect(c.x - tw * 0.5, c.y - 14, tw, 29)
    ctx.fillStyle = "#111111"
    ctx.textAlign = "center"
    ctx.fillText(nameUp, c.x, c.y - 2)
    ctx.fillStyle = "#5C5C57"
    ctx.font = '600 10px "IBM Plex Mono", Consolas, monospace'
    ctx.fillText(areaTxt, c.x, c.y + 11)
  }

  // 8. Wall Vertex Grips (in Select mode)
  if (tool === "select") {
    for (const v of doc.vertices) {
      const s = worldToScreen(v.pos)
      ctx.fillStyle = v.id === draggingVertexId ? "#E63312" : "#FFFFFF"
      ctx.strokeStyle = "#111111"
      ctx.lineWidth = 1.2
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6)
      ctx.strokeRect(s.x - 3, s.y - 3, 6, 6)
    }
  }

  // 9. Linter Diagnostic Badges on Canvas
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

  if (highlightPoint) {
    const s = worldToScreen(highlightPoint)
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = 2
    ctx.strokeRect(s.x - 18, s.y - 18, 36, 36)
  }

  // 10. Interactive Rubber-Band Preview & OSNAP Indicator
  const sp = worldToScreen(currentSnap.pos)

  if (tool === "wall" && wallAnchor) {
    const a = worldToScreen(wallAnchor)
    ctx.save()
    ctx.strokeStyle = "#E63312"
    ctx.lineWidth = Math.max(2, wallThickMm * zoom)
    ctx.globalAlpha = 0.28
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    ctx.globalAlpha = 1
    ctx.lineWidth = 1.4
    ctx.setLineDash([5, 4])
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sp.x, sp.y); ctx.stroke()
    const dx = currentSnap.pos.x - wallAnchor.x
    const dy = currentSnap.pos.y - wallAnchor.y
    const lenMm = Math.round(Math.hypot(dx, dy))
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
    drawTooltip((a.x + sp.x) * 0.5, (a.y + sp.y) * 0.5 - 16, `${(lenMm / 1000).toFixed(2)} m / ${deg} deg`)
    ctx.restore()
  }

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

  // OSNAP Geometric Marker (Swiss ink + vermilion)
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
}

function drawTooltip(x: number, y: number, text: string) {
  ctx.font = '700 10.5px "IBM Plex Mono", Consolas, monospace'
  const w = ctx.measureText(text).width + 14
  ctx.fillStyle = "#111111"
  ctx.fillRect(x - w / 2, y - 12, w, 20)
  ctx.fillStyle = "#FFFFFF"
  ctx.textAlign = "center"
  ctx.fillText(text, x, y + 2)
}

function downloadBlob(data: Uint8Array | string, filename: string, mime: string) {
  const blob = new Blob([data], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function handleCommandLine(raw: string) {
  const anchor = wallAnchor ?? currentSnap.pos
  const cursorDeg = wallAnchor
    ? (Math.atan2(currentSnap.pos.y - wallAnchor.y, currentSnap.pos.x - wallAnchor.x) * 180) / Math.PI
    : 0
  const parsed = engine.parseCmd(raw, anchor, cursorDeg)
  if (parsed.SelectTool) {
    const t = parsed.SelectTool.tool as Tool
    if (t === "door") doorWidthMm = parsed.SelectTool.param_mm
    if (t === "window") winWidthMm = parsed.SelectTool.param_mm
    if (t === "vent") ventWidthMm = parsed.SelectTool.param_mm
    if (t === "offset") offsetDistMm = parsed.SelectTool.param_mm
    setTool(t)
    setFeedback(`Tool aktif: ${t.toUpperCase()}`)
  } else if (parsed.AddWallSegment) {
    const { a, b } = parsed.AddWallSegment
    if (runCmd({ AddWall: { a, b, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
      wallAnchor = b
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
    setFeedback("Dibatalkan.")
  } else if (parsed.Export) {
    const fmt = parsed.Export.format
    if (fmt === "pdf") triggerExportPdf("A4")
    else if (fmt === "png") triggerExportPng()
    else if (fmt === "svg") triggerExportSvg()
    else if (fmt === "dxf") triggerExportDxf()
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
  setFeedback(`Membuat Paket Tukang PDF (${paper}) di Blood Wasm...`)
  const bytes = engine.exportPdf(doc, paper)
  downloadBlob(bytes, `ortho-denah-${paper.toLowerCase()}.pdf`, "application/pdf")
  setFeedback(`PDF ${paper} selesai (${(bytes.length / 1024).toFixed(1)} KB).`)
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

function syncStatusChips() {
  const o = $("toggle-ortho")
  o.classList.toggle("active", orthoLock)
  o.textContent = `F8 ORTHO: ${orthoLock ? "ON" : "OFF"}`
  const s = $("toggle-osnap")
  s.classList.toggle("active", osnapEnabled)
  s.textContent = `F3 OSNAP: ${osnapEnabled ? "ON" : "OFF"}`
  const g = $("toggle-grid")
  g.classList.toggle("active", showGrid)
  g.textContent = `GRID: ${showGrid ? "ON" : "OFF"}`
}

function bindEvents() {
  window.addEventListener("resize", () => renderCanvas())

  canvas.addEventListener("contextmenu", e => {
    e.preventDefault()
    if (tool === "wall" && wallAnchor) {
      wallAnchor = null
      setFeedback("Rantai dinding selesai.")
      renderCanvas()
    } else {
      setTool("select")
    }
  })

  canvas.addEventListener("wheel", e => {
    e.preventDefault()
    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    const before = screenToWorld(sx, sy)
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14
    zoom = Math.max(0.012, Math.min(0.45, zoom * factor))
    camX = sx - before.x * zoom
    camY = sy + before.y * zoom
    renderCanvas()
  }, { passive: false })

  canvas.addEventListener("mousedown", e => {
    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    highlightPoint = null

    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      panning = true
      panLast = { x: e.clientX, y: e.clientY }
      return
    }
    if (e.button !== 0) return

    const worldPt = currentSnap.pos

    if (tool === "select") {
      // Check vertex grip drag first
      for (const v of doc.vertices) {
        const vs = worldToScreen(v.pos)
        if (Math.hypot(vs.x - sx, vs.y - sy) <= 10) {
          draggingVertexId = v.id
          return
        }
      }
      // Check room click
      const hitRoom = snap.rooms.find(rm => pointInPoly(pointerWorld, rm.polygon))
      selectRoom(hitRoom ? hitRoom.id : null)
      if (hitRoom) {
        switchTab("props")
      }
      return
    }

    if (tool === "wall") {
      if (!wallAnchor) {
        wallAnchor = worldPt
        setFeedback(`Titik awal dinding: (${worldPt.x / 10}, ${worldPt.y / 10} cm). Klik titik berikut atau ketik panjang di CMD.`)
      } else {
        if (runCmd({ AddWall: { a: wallAnchor, b: worldPt, thickness_mm: wallThickMm, height_mm: 3000, kind: wallKind } })) {
          wallAnchor = worldPt
        }
      }
      renderCanvas()
      return
    }

    if (tool === "door" || tool === "window" || tool === "vent") {
      if (currentSnap.wall_id == null || currentSnap.offset_on_wall_mm == null) {
        setFeedback("Arahkan kursor tepat ke sebuah dinding terlebih dahulu.", true)
        return
      }
      const width = tool === "door" ? doorWidthMm : tool === "window" ? winWidthMm : ventWidthMm
      const height = tool === "door" ? 2100 : tool === "window" ? 1300 : 400
      const offset = Math.max(0, currentSnap.offset_on_wall_mm - Math.round(width / 2))
      const code = tool === "door" ? (width >= 900 ? "P1" : width <= 700 ? "P3" : "P2") : tool === "window" ? "J1" : "BV1"
      const kind = tool === "door"
        ? { DoorSingle: { swing_left: doorSwingLeft, swing_out: doorSwingOut } }
        : tool === "window"
        ? { Window: { sill_mm: 850 } }
        : { Vent: { sill_mm: 2100 } }
      runCmd({ PlaceOpening: { wall_id: currentSnap.wall_id, offset_mm: offset, width_mm: width, height_mm: height, code, kind } })
      return
    }

    if (tool === "fixture") {
      runCmd({ PlaceFixture: { pos: worldPt, width_mm: 0, depth_mm: 0, rot_deg: fixtureRotDeg, label: fixtureKind, kind: fixtureKind } })
      return
    }

    if (tool === "offset") {
      if (offsetSourceWallId == null) {
        if (currentSnap.wall_id != null) {
          offsetSourceWallId = currentSnap.wall_id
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
          const dx = vb.pos.x - va.pos.x
          const dy = vb.pos.y - va.pos.y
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

    if (tool === "delete") {
      // Check opening click first
      for (const op of snap.opening_renders) {
        const mx = (op.p_start.x + op.p_end.x) * 0.5
        const my = (op.p_start.y + op.p_end.y) * 0.5
        if (Math.hypot(pointerWorld.x - mx, pointerWorld.y - my) < 400) {
          runCmd({ DeleteOpening: { opening_id: op.opening_id } })
          return
        }
      }
      // Check fixture click
      for (const f of doc.fixtures) {
        if (Math.hypot(pointerWorld.x - f.pos.x, pointerWorld.y - f.pos.y) < Math.max(f.width_mm, f.depth_mm) * 0.55) {
          runCmd({ DeleteFixture: { fixture_id: f.id } })
          return
        }
      }
      // Otherwise delete hovered wall
      if (currentSnap.wall_id != null) {
        runCmd({ DeleteWall: { wall_id: currentSnap.wall_id } })
      }
    }
  })

  window.addEventListener("mousemove", e => {
    if (panning) {
      camX += e.clientX - panLast.x
      camY += e.clientY - panLast.y
      panLast = { x: e.clientX, y: e.clientY }
      renderCanvas()
      return
    }
    const r = canvas.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    if (sx < 0 || sy < 0 || sx > r.width || sy > r.height) return

    pointerWorld = screenToWorld(sx, sy)
    const snapRadiusMm = Math.max(120, Math.round(14 / zoom))
    currentSnap = engine.snap({
      doc,
      cursor: pointerWorld,
      ortho_anchor: wallAnchor ?? measureStart,
      ortho_lock: orthoLock,
      osnap_enabled: osnapEnabled,
      grid_mm: zoom > 0.08 ? 50 : 100,
      radius_mm: snapRadiusMm,
    })

    if (draggingVertexId != null) {
      const res = engine.apply(doc, { MoveVertex: { vertex_id: draggingVertexId, to: currentSnap.pos } })
      if (res.ok) {
        doc = res.doc
        snap = engine.evaluate(doc)
        updatePanels()
      }
    }

    $("status-coords").textContent = `X: ${currentSnap.pos.x}  Y: ${currentSnap.pos.y} mm`
    $("status-snap").textContent = `SNAP: ${currentSnap.kind.toUpperCase()}`
    renderCanvas()
  })

  window.addEventListener("mouseup", () => {
    if (panning) panning = false
    if (draggingVertexId != null) {
      draggingVertexId = null
      try { localStorage.setItem("ortho_autosave_v1", JSON.stringify(doc)) } catch {}
      setFeedback("Titik sudut dinding diperbarui (RAB & luas otomatis dihitung ulang).")
    }
  })

  window.addEventListener("keydown", e => {
    if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
      spaceHeld = true
      canvas.style.cursor = "grab"
      return
    }
    if (e.key === "F8") { e.preventDefault(); orthoLock = !orthoLock; syncStatusChips(); return }
    if (e.key === "F3") { e.preventDefault(); osnapEnabled = !osnapEnabled; syncStatusChips(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); return }

    if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT") {
      if (e.key === "Escape") (document.activeElement as HTMLElement).blur()
      return
    }

    const k = e.key.toLowerCase()
    if (k === "escape") setTool("select")
    else if (k === "s") setTool("select")
    else if (k === "w") setTool("wall")
    else if (k === "d") setTool("door")
    else if (k === "j") setTool("window")
    else if (k === "v") setTool("vent")
    else if (k === "f") setTool("fixture")
    else if (k === "o") setTool("offset")
    else if (k === "m") setTool("measure")
    else if (k === "t") setTool("delete")
    else if (k === "z") fitToView()
    else if (k === "g") { showGrid = !showGrid; syncStatusChips(); renderCanvas() }
    else if (k === "r") {
      if (tool === "fixture") { fixtureRotDeg = (fixtureRotDeg + 90) % 360; renderToolOptions() }
      else if (tool === "door") { doorSwingLeft = !doorSwingLeft; renderCanvas() }
    } else if (k === "/" || (k >= "0" && k <= "9") || k === "@") {
      const inp = $<HTMLInputElement>("cmd-input")
      inp.focus()
      if (k !== "/") {
        inp.value = e.key
        e.preventDefault()
      }
    }
  })

  window.addEventListener("keyup", e => {
    if (e.code === "Space") { spaceHeld = false; canvas.style.cursor = "crosshair" }
  })

  // UI controls
  document.querySelectorAll<HTMLButtonElement>(".tool-btn").forEach(b => {
    b.onclick = () => setTool(b.dataset.tool as Tool)
  })
  document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach(b => {
    b.onclick = () => switchTab(b.dataset.tab!)
  })

  $<HTMLSelectElement>("preset-select").onchange = e => {
    const name = (e.target as HTMLSelectElement).value
    commitDoc(engine.preset(name), `Memuat preset '${name}'.`)
    selectRoom(null)
    fitToView()
  }

  $<HTMLSelectElement>("zone-select").onchange = e => {
    const zone = (e.target as HTMLSelectElement).value
    runCmd({
      SetProjectInfo: {
        title: doc.title,
        client_name: doc.client_name,
        architect_name: doc.architect_name,
        scale_denom: doc.scale_denom,
        zone,
      },
    })
  }

  $<HTMLSelectElement>("scale-select").onchange = e => {
    const scale_denom = Number((e.target as HTMLSelectElement).value) || 100
    runCmd({
      SetProjectInfo: {
        title: doc.title,
        client_name: doc.client_name,
        architect_name: doc.architect_name,
        scale_denom,
        zone: doc.zone,
      },
    })
  }

  $("btn-undo").onclick = doUndo
  $("btn-redo").onclick = doRedo
  $("btn-fit").onclick = fitToView
  $("btn-export-pdf").onclick = () => triggerExportPdf("A4")
  $("btn-export-pdf-a3").onclick = () => triggerExportPdf("A3")
  $("btn-export-png").onclick = triggerExportPng
  $("btn-export-svg").onclick = triggerExportSvg
  $("btn-export-dxf").onclick = triggerExportDxf

  $("btn-save-json").onclick = () => {
    downloadBlob(JSON.stringify(doc, null, 2), "proyek.ortho.json", "application/json")
    setFeedback("Disimpan ke proyek.ortho.json")
  }
  $("btn-load-json").onclick = () => $("file-open-input").click()
  $<HTMLInputElement>("file-open-input").onchange = async e => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as PlanDoc
      commitDoc(parsed, `Membuka ${file.name}`)
      fitToView()
    } catch {
      setFeedback("File .ortho.json tidak valid.", true)
    }
  }

  $("btn-apply-props").onclick = () => {
    runCmd({
      SetProjectInfo: {
        title: $<HTMLInputElement>("prop-title").value.trim() || "Denah Rumah",
        client_name: $<HTMLInputElement>("prop-client").value.trim(),
        architect_name: $<HTMLInputElement>("prop-arch").value.trim(),
        scale_denom: doc.scale_denom,
        zone: doc.zone,
      },
    })
    const lw = Math.max(2000, Math.round((Number($<HTMLInputElement>("prop-lot-w").value) || 600) * 10))
    const ld = Math.max(2000, Math.round((Number($<HTMLInputElement>("prop-lot-d").value) || 1200) * 10))
    if (lw !== doc.lot_width_mm || ld !== doc.lot_depth_mm) {
      runCmd({ SetLotSize: { width_mm: lw, depth_mm: ld } })
    }
  }

  $("btn-save-room").onclick = () => {
    const r = snap.rooms.find(x => x.id === selectedRoomId)
    if (!r) return
    runCmd({
      SetRoomMeta: {
        anchor: r.centroid,
        name: $<HTMLInputElement>("room-edit-name").value.trim() || r.name,
        floor_sku: $<HTMLSelectElement>("room-edit-sku").value,
      },
    })
  }

  $<HTMLInputElement>("cmd-input").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      const inp = e.target as HTMLInputElement
      const val = inp.value.trim()
      inp.value = ""
      if (val) handleCommandLine(val)
    }
  })

  $("toggle-ortho").onclick = () => { orthoLock = !orthoLock; syncStatusChips() }
  $("toggle-osnap").onclick = () => { osnapEnabled = !osnapEnabled; syncStatusChips() }
  $("toggle-grid").onclick = () => { showGrid = !showGrid; syncStatusChips(); renderCanvas() }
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
    setFeedback("Memuat mesin Blood WebAssembly (ortho.wasm)...")
    engine = await OrthoEngine.load("/ortho.wasm")
    const saved = localStorage.getItem("ortho_autosave_v1")
    if (saved) {
      try { doc = JSON.parse(saved) as PlanDoc } catch { doc = engine.preset("tipe45") }
    } else {
      doc = engine.preset("tipe45")
    }
    bindEvents()
    syncStatusChips()
    renderToolOptions()
    recomputeAndRender()
    fitToView()
    setFeedback("Ortho siap (Blood Wasm aktif).")
  } catch (err) {
    setFeedback(`Gagal memuat ortho.wasm: ${err}`, true)
    console.error(err)
  }
}

boot()
