/**
 * Ortho Bilingual Internationalization (Indonesian `id` / English `en`) (#115).
 * Instant client-side DOM & dynamic template translation with localStorage persistence.
 */

export type Lang = "id" | "en"

const LANG_KEY = "ortho_lang_v1"

let currentLang: Lang = (() => {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === "en" || saved === "id") return saved
  } catch {}
  return "id"
})()

export function getLang(): Lang {
  return currentLang
}

export function setLangState(lang: Lang) {
  currentLang = lang
  try { localStorage.setItem(LANG_KEY, lang) } catch {}
  document.documentElement.lang = lang
}

/** Inline bilingual selector: returns Indonesian or English copy based on active language. */
export function bi(idText: string, enText: string): string {
  return currentLang === "en" ? enText : idText
}

/** Update text inside the last label <span> of a button (preserving bespoke SVG icon spans). */
function setBtnLabel(id: string, text: string, title?: string) {
  const el = document.getElementById(id)
  if (!el) return
  if (title !== undefined) el.title = title
  const spans = Array.from(el.children).filter(c => c.tagName === "SPAN" && !c.hasAttribute("data-ico") && !c.classList.contains("ico-caret") && !c.classList.contains("tab-count"))
  if (spans.length > 0) {
    spans[0].textContent = text
  } else {
    // Check nested .pop-item-main > span:last-child
    const main = el.querySelector(".pop-item-main")
    if (main) {
      const inner = Array.from(main.children).filter(c => c.tagName === "SPAN" && !c.hasAttribute("data-ico") && !c.classList.contains("pop-ico"))
      if (inner.length > 0) { inner[0].textContent = text; return }
    }
    if (!el.querySelector("[data-ico]") && !el.querySelector("svg")) {
      el.textContent = text
    }
  }
}

function setSelectorText(selector: string, text: string) {
  const el = document.querySelector(selector)
  if (el) el.textContent = text
}

/** Apply full ID / EN language translations across static DOM elements cleanly without reload. */
export function applyLanguageToDom(lang: Lang = currentLang) {
  setLangState(lang)
  const en = lang === "en"

  // Language switcher badge
  const langBtn = document.getElementById("btn-lang")
  if (langBtn) {
    langBtn.textContent = en ? "EN" : "ID"
    langBtn.title = en ? "Switch language to Bahasa Indonesia (ID)" : "Ganti bahasa ke English (EN)"
    langBtn.setAttribute("aria-label", langBtn.title)
  }

  // Topbar buttons & tooltips
  setBtnLabel("btn-menu-file", en ? "File" : "File")
  setBtnLabel("btn-save-json", en ? "Save to Disk (.ortho.json)" : "Simpan ke Disk (.ortho.json)")
  setBtnLabel("btn-export-zip", en ? "Save Portable Bundle (.ortho.zip)" : "Simpan Bundel Portabel (.ortho.zip)")
  setBtnLabel("btn-load-json", en ? "Open .ortho.json / .ortho.zip / .dxf / .ifc" : "Buka .ortho.json / .ortho.zip / .dxf / .ifc")
  setBtnLabel("btn-open-snapshots", en ? "Revision History & 2D Visual Diff" : "Riwayat Revisi & Visual Diff 2D")
  setBtnLabel("btn-projects", en ? "Project & Revision Manager" : "Manajer Proyek & Revisi")
  setBtnLabel("btn-share-link", en ? "Share Client Link (Read-Only)" : "Bagikan Link Klien (Read-Only)")
  setBtnLabel("btn-open-cmd-palette", en ? "Command Palette (Quick Actions)" : "Command Palette (Aksi Cepat)")

  setBtnLabel("btn-generator", en ? "Auto Plan" : "Auto Denah", en ? "Generate 3 parametric floorplan variants from lot size" : "Buat 3 variasi denah otomatis dari ukuran lahan")
  setBtnLabel("btn-open-blueprint-top", en ? "Blueprint Studio" : "Blueprint Studio", en ? "Open Blueprint Studio: preview & export 7-sheet 2D and 3D line blueprints without loose furniture" : "Buka Blueprint Studio: Pratinjau & ekspor 7 lembar Blueprint 2D dan garis 3D tanpa perabotan")
  setBtnLabel("btn-export-pdf", en ? "Export PDF" : "Export PDF", en ? "Download 12-Sheet Construction Drawing Package (PDF A4)" : "Unduh Paket Gambar Kerja PBG/IMB 12 Lembar (PDF A4)")

  // Export dropdown
  setBtnLabel("btn-open-blueprint-menu", en ? "Blueprint Studio (2D + 3D Lines)" : "Blueprint Studio (2D + Garis 3D)")
  setBtnLabel("btn-export-pdf-a3", en ? "PDF 12 Sheets (A3 Landscape)" : "PDF 12 Lembar (A3 Landscape)")
  setBtnLabel("btn-export-svg", en ? "Precision Print Vector" : "Vektor Cetak Presisi")
  setBtnLabel("btn-export-dxf", en ? "AutoCAD DXF R12" : "AutoCAD DXF R12")
  setBtnLabel("btn-export-ifc", en ? "Open-BIM IFC4 (Revit/ArchiCAD)" : "Open-BIM IFC4 (Revit/ArchiCAD)")
  setBtnLabel("btn-export-gallery", en ? "4-Angle 3D Render Gallery (HD)" : "Galeri Render 3D 4 Sudut (HD)")
  setBtnLabel("btn-export-showcase", en ? "Standalone Client Showcase (Offline)" : "Client Showcase Mandiri (Offline)")
  setBtnLabel("btn-export-png", en ? "HD PNG Image (WhatsApp Ready)" : "Gambar PNG HD (Siap WhatsApp)")
  setBtnLabel("btn-export-xlsx", en ? "Excel BOQ + Interior 6-Sheet" : "Excel RAB + Interior 6-Sheet")
  setBtnLabel("btn-export-csv", en ? "BOQ & Openings Schedule" : "Tabel RAB & Bukaan")

  // Viewport mode bar
  setBtnLabel("view-2d", "2D", en ? "2D Drafting Mode (2)" : "Mode Drafting 2D (2)")
  setBtnLabel("view-elev", en ? "Elevations" : "Tampak", en ? "4-Side Elevations & Sections A-A / B-B (4)" : "Tampak 4 Sisi dan Potongan A-A / B-B (4)")
  setBtnLabel("view-iso", "ISO", en ? "2.5D Isometric Cutaway Preview (3)" : "Preview Isometrik 2.5D (3)")
  setBtnLabel("view-3d", "3D", en ? "Real-Time WebGL 3D & Walkthrough Viewport (5)" : "Viewport 3D Real-Time WebGL dan Walkthrough (5)")
  setBtnLabel("view-split", "2D+3D", en ? "Live Split-Screen 2D + 3D Sync (6)" : "Layar Belah Live 2D + 3D Real-Time Sync (6)")
  setBtnLabel("btn-blueprint-view", "Blueprint", en ? "Cyanotype Blueprint Mode: technical 2D, Elevation, ISO & 3D line view without furniture" : "Mode Blueprint Cyanotype: gambar teknis 2D, Tampak, ISO & 3D garis tanpa perabotan")
  setBtnLabel("btn-bp-preview-bar", en ? "Print Preview" : "Pratinjau Lembar")
  setBtnLabel("layer-climate", en ? "Climate" : "Iklim", en ? "Tropical Daylight (WFR) & Cross-Ventilation Simulation" : "Simulasi Pencahayaan Alami (WFR) dan Ventilasi Silang Tropis")
  setBtnLabel("btn-menu-layers", en ? "Layers" : "Layer")

  // Layer popover items & Solo isolation buttons
  setBtnLabel("layer-solo-all", en ? "All" : "Semua")
  setBtnLabel("layer-solo-struct", en ? "Solo Struct" : "Solo Struktur")
  setBtnLabel("layer-solo-mep", "Solo MEP")
  setBtnLabel("layer-solo-arch", en ? "Solo Arch" : "Solo Arsitektur")
  setBtnLabel("layer-sgrid", en ? "Axis Grid (A-1)" : "Grid As (A-1)")
  setBtnLabel("layer-fond", en ? "Foundation Plan" : "Denah Fondasi")
  setBtnLabel("layer-roof", en ? "Roof Framing" : "Rencana Atap")
  setBtnLabel("layer-rcp", en ? "Ceiling (RCP)" : "Plafon (RCP)")
  setBtnLabel("layer-cols", en ? "Structural Columns" : "Kolom Struktur")
  setBtnLabel("layer-mep", en ? "MEP Power & Plumbing" : "MEP Listrik & Air")
  setBtnLabel("layer-furn", en ? "Furniture" : "Furnitur")
  setBtnLabel("layer-dims", en ? "Auto Dimensions" : "Dimensi Otomatis")
  setBtnLabel("layer-notes", en ? "Elevations & Notes" : "Elevasi & Catatan")
  setBtnLabel("layer-hatch", en ? "Wall Hatching" : "Arsiran Dinding")
  setBtnLabel("layer-audit", en ? "Audit Markers" : "Tanda Audit")

  // HUD Spec strip labels
  const hudKeys = document.querySelectorAll(".viewport-hud .hud-k")
  if (hudKeys.length >= 3) {
    hudKeys[0].textContent = en ? "AREA" : "LUAS"
    hudKeys[1].textContent = en ? "EST. COST (BOQ)" : "ESTIMASI RAB"
    hudKeys[2].textContent = "AUDIT"
  }

  // Right Inspector tabs
  const tabMap: Record<string, string> = {
    rab: en ? "BOQ" : "RAB",
    sched: en ? "Schedule" : "Jadwal",
    assets: en ? "Assets" : "Aset",
    lint: "Audit",
    props: "Info",
  }
  document.querySelectorAll<HTMLButtonElement>(".inspector .tab-btn").forEach(btn => {
    const key = btn.dataset.tab || ""
    if (!tabMap[key]) return
    const labelSpan = Array.from(btn.children).find(c => c.tagName === "SPAN" && !c.hasAttribute("data-ico") && !c.classList.contains("tab-count"))
    if (labelSpan) labelSpan.textContent = tabMap[key]
  })

  // RAB sub-toggles & buttons
  setBtnLabel("rab-mode-bldg", en ? "Building Only" : "Bangunan Saja")
  setBtnLabel("rab-mode-full", en ? "+ 1:1 Interior" : "+ Interior 1:1")
  setBtnLabel("rab-view-boq", en ? "BOQ Detail" : "Rincian RAB")
  setBtnLabel("rab-view-shop", en ? "Shopping" : "Belanja")
  setBtnLabel("rab-view-fin", en ? "Finance" : "KPR")
  setBtnLabel("btn-save-baseline", en ? "Save Option A" : "Simpan Opsi A")
  setBtnLabel("btn-clear-baseline", en ? "Clear A" : "Hapus A")
  setBtnLabel("btn-export-prices", en ? "Export Prices" : "Ekspor Harga")
  setBtnLabel("btn-import-prices", en ? "Import Prices" : "Impor Harga")
  setBtnLabel("btn-export-proposal-html", en ? "Export Commercial Proposal (.HTML)" : "Ekspor Proposal Penawaran (.HTML)")

  // Schedule sub-toggles
  setBtnLabel("sched-view-plan", "Timeline")
  setBtnLabel("sched-view-curve", en ? "S-Curve" : "Kurva-S")
  setBtnLabel("sched-view-track", en ? "Actuals" : "Realisasi")

  // Assets sub-toggles
  setBtnLabel("assets-view-catalog", en ? "50 Assets" : "50 Aset")
  setBtnLabel("assets-view-millwork", "Built-in m'")
  setBtnLabel("assets-view-custom", "Custom 3D")
  setBtnLabel("btn-autofurnish-house", en ? "Furnish Home" : "Isi Rumah")
  setBtnLabel("btn-mw-place", en ? "+ Place at Floor Center" : "+ Pasang di Tengah Lantai Aktif")

  // Audit sub-tabs & button
  setBtnLabel("btn-audit-autofix", en ? "Auto-Fix All Findings" : "Auto-Fix Semua Temuan")
  const auditLabels: Record<string, string> = {
    summary: en ? "Summary" : "Ringkas",
    pbg: "PBG",
    climate: en ? "Climate" : "Iklim",
    lighting: en ? "Lighting" : "Cahaya",
    struct: en ? "Struct" : "Struktur",
    mep: en ? "Power" : "Listrik",
    hvac: en ? "HVAC" : "HVAC/Air",
  }
  document.querySelectorAll<HTMLButtonElement>("#audit-subtabs [data-audit-pane]").forEach(btn => {
    const k = btn.dataset.auditPane || ""
    if (auditLabels[k]) btn.textContent = auditLabels[k]
  })

  // Restore sidebar pill
  setBtnLabel("btn-restore-sidebar", en ? "Inspector" : "Panel")

  // Command bar placeholder
  const cmdInp = document.getElementById("cmd-input") as HTMLInputElement | null
  if (cmdInp) {
    cmdInp.placeholder = en
      ? "Command: W 400<0 | REC 300x400 | COL | D | L | O 250 | Ctrl+Shift+P"
      : "Perintah: W 400<0 | REC 300x400 | COL | D | L | O 250 | Ctrl+Shift+P"
  }

  // Modals (Download, Snapshots, Blueprint, Gallery, Command Palette)
  setSelectorText("#dl-modal-title", en ? "Save File to Device?" : "Simpan File ke Perangkat?")
  setBtnLabel("btn-dl-cancel", en ? "Cancel" : "Batal")
  setBtnLabel("btn-dl-confirm", en ? "Download File" : "Unduh Berkas")
  setSelectorText("#snap-modal-title", en ? "Design Snapshots (Option A vs B)" : "Snapshot Desain (Opsi A vs B)")
  setBtnLabel("btn-snap-save", en ? "+ Save Revision" : "+ Simpan Revisi")
  setBtnLabel("btn-snap-clear-diff", en ? "Close 2D Diff" : "Matikan Diff 2D")
  setSelectorText("#bp-modal-title", en ? "Blueprint Package Preview & Export" : "Pratinjau & Ekspor Paket Blueprint")
  setBtnLabel("btn-bp-style-cyan", en ? "Cyanotype Blue" : "Biru Cyanotype")
  setBtnLabel("btn-bp-style-mono", en ? "Monochrome" : "Hitam-Putih")
  setBtnLabel("btn-bp-dl-svg", en ? "Download SVG" : "Unduh SVG")
  setBtnLabel("btn-bp-dl-png", en ? "Download HD PNG" : "Unduh PNG HD")
  setBtnLabel("btn-bp-dl-pdf", en ? "Download PDF Pack" : "Unduh Paket PDF")
  setSelectorText("#gallery-modal-title", en ? "4-Angle Client Render Gallery" : "Galeri Render 4 Sudut Klien")
  setBtnLabel("btn-gallery-refresh", en ? "Re-Render" : "Render Ulang")
  setBtnLabel("btn-gallery-sheet-dl", en ? "Download 2x2 HD Sheet (PNG)" : "Unduh Lembar 2x2 HD (PNG)")
  setSelectorText("#cmd-palette-title", en ? "Command Palette (Ctrl+Shift+P)" : "Command Palette (Ctrl+Shift+P)")
  const cpInp = document.getElementById("cmd-palette-input") as HTMLInputElement | null
  if (cpInp) {
    cpInp.placeholder = en
      ? "Type a tool, view, audit, or export action..."
      : "Ketik perintah, mode tampilan, audit, atau ekspor..."
  }

  // Generic data-i18n attributes
  document.querySelectorAll<HTMLElement>("[data-i18n-id][data-i18n-en]").forEach(el => {
    el.textContent = en ? (el.dataset.i18nEn || "") : (el.dataset.i18nId || "")
  })
}

const RAB_CAT_EN: Record<string, string> = {
  "Fondasi": "Foundation",
  "Struktur": "Structure",
  "Dinding": "Walls",
  "Lantai": "Flooring",
  "Plafon": "Ceiling",
  "Atap": "Roofing",
  "Pintu & Jendela": "Doors & Windows",
  "Finishing": "Finishing",
  "Fasad": "Facade",
  "MEP": "MEP",
  "Bongkaran": "Demolition",
  "Custom 3D": "Custom 3D",
  "Built-in": "Built-In Millwork",
  "Interior": "Interior",
}

export function translateRabCategory(cat: string): string {
  if (currentLang !== "en") return cat
  return RAB_CAT_EN[cat] || cat
}

const FLOOR_SKU_LABELS: Record<string, [string, string]> = {
  floor_granit_60: ["Granit Tile 60x60", "60x60 Granite Tile"],
  floor_parket_oak: ["Parket Kayu Oak", "Oak Hardwood Parquet"],
  floor_vinyl_spc: ["Vinyl SPC Herringbone", "SPC Herringbone Vinyl"],
  floor_terrazzo: ["Terrazzo Poles", "Polished Terrazzo"],
  floor_travertine: ["Marmer Travertine", "Travertine Marble"],
  floor_keramik_40: ["Keramik 40x40", "40x40 Ceramic Tile"],
  floor_keramik_km_30: ["Keramik Anti-Slip KM", "Anti-Slip Bath Ceramic"],
  floor_teras_batu: ["Batu Alam Teras", "Natural Terrace Stone"],
  floor_paving: ["Paving Block", "Driveway Pavers"],
  floor_rumput: ["Taman Rumput", "Garden Lawn"],
  floor_void: ["Void / Mezzanine", "Void / Mezzanine Opening"],
}

export function translateFloorSku(sku: string): string {
  const pair = FLOOR_SKU_LABELS[sku]
  if (!pair) return sku
  return currentLang === "en" ? pair[1] : pair[0]
}

export function translateCeilingStyle(style: string): string {
  const s = style || "drop_cove"
  if (currentLang === "en") {
    if (s === "flat") return "Flat Gypsum"
    if (s === "wood") return "Teak Wood Slats"
    if (s === "coffered") return "Coffered + LED"
    return "Drop Ceiling + LED"
  }
  if (s === "flat") return "Gypsum Rata"
  if (s === "wood") return "Kisi Kayu Jati"
  if (s === "coffered") return "Coffered + LED"
  return "Drop Ceiling + LED"
}

/** Translate standard Indonesian Blood diagnostic messages into English when active language is EN (#121). */
export function translateDiagMsg(code: string, msg: string): string {
  if (currentLang !== "en") return msg
  const reps: [string, string][] = [
    ["Pintu ", "Door "],
    ["Jendela ", "Window "],
    ["Ruang ", "Room "],
    ["Kamar ", "Bedroom "],
    ["Tangga ", "Staircase "],
    [" bertabrakan dengan ", " collides with "],
    [" menghalangi bukaan pintu ", " blocks door swing "],
    [" tidak memiliki akses pintu atau bukaan ke ruang lain.", " has no door or opening access to other rooms."],
    [" tidak memiliki jendela atau ventilasi luar (minimal 1 bukaan alami).", " has no exterior window or vent (at least 1 natural opening required)."],
    [" belum memiliki titik lampu atau stop kontak MEP.", " has no MEP light point or electrical outlet yet."],
    [" belum memiliki Floor Drain (FD) air kotor.", " is missing a wastewater Floor Drain (FD)."],
    [" terlalu sempit (< 2.5 m2).", " is too narrow (< 2.5 m2)."],
    [" terlalu curam", " is too steep"],
    [" tidak terhubung langsung ke lantai atas", " is not aligned with upper floor opening"],
  ]
  let out = msg
  for (const [idS, enS] of reps) {
    if (out.includes(idS)) out = out.split(idS).join(enS)
  }
  return out
}
