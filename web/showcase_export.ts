/**
 * Standalone HTML Document Builders (Client Showcase & Commercial Proposal).
 * Extracted from web/app.ts (#126) for clean frontend modularization.
 */
import { PlanDoc, EvalSnapshot } from "./wasm_bridge"
import { bi, getLang, translateCeilingStyle, translateFloorSku, translateRabCategory } from "./i18n"

const esc = (s: string) => s
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")

export interface ProposalStageTerm {
  no: number
  title: string
  desc: string
  pct: number
  amountIdr: number
}

export interface ProposalTermsInput {
  baseSubIdr: number
  feePct: number
  feeIdr: number
  contPct: number
  contIdr: number
  ppnPct: number
  ppnIdr: number
  grandTotalIdr: number
  stages: ProposalStageTerm[]
}

export function buildCommercialProposalHtml(
  doc: PlanDoc,
  snap: EvalSnapshot,
  prop: ProposalTermsInput,
  includeInterior: boolean,
): string {
  const floorM2 = (snap.rab.total_floor_m2_x100 / 100).toFixed(2)
  const dateStr = new Date().toLocaleDateString(getLang() === "en" ? "en-US" : "id-ID", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
  const fmt = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`
  const rowsHtml = snap.rab.lines.map((l, idx) =>
    `<tr><td class="mono">${idx + 1}</td><td>${translateRabCategory(l.category)}</td><td>${l.label}</td><td class="num mono">${l.qty_display} ${l.unit}</td><td class="num mono">${fmt(l.unit_price_idr)}</td><td class="num mono">${fmt(l.subtotal_idr)}</td></tr>`
  ).join("")
  const interiorRows = includeInterior ? snap.rab.interior.items.map((item, idx) =>
    `<tr><td class="mono">${snap.rab.lines.length + idx + 1}</td><td>Interior</td><td>${esc(item.name)}</td><td class="num mono">${item.count} unit</td><td class="num mono">${fmt(item.unit_price_idr)}</td><td class="num mono">${fmt(item.subtotal_idr)}</td></tr>`
  ).join("") : ""
  const terminRows = prop.stages.map(s =>
    `<tr><td class="mono">0${s.no}</td><td><strong>${s.title}</strong><div class="sub">${s.desc}</div></td><td class="num mono">${s.pct}%</td><td class="num mono"><strong>${fmt(s.amountIdr)}</strong></td></tr>`
  ).join("")
  const hvacNote = snap.hvac_water
    ? `${bi("Total AC", "Total AC")}: ${(snap.hvac_water.total_ac_pk_x10 / 10).toFixed(1)} PK (${snap.hvac_water.total_ac_watt} W) | ${bi("Toren Air", "Water Tank")}: ${snap.hvac_water.water_tank_liters} L | Water Heater: ${snap.hvac_water.water_heater_liters} L`
    : ""
  return `<!DOCTYPE html>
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
    <tbody>${rowsHtml}${interiorRows}</tbody>
  </table>
  <div class="summary-box">
    <div class="sum-row"><span>${includeInterior ? bi("Subtotal Bangunan + Interior", "Building + Interior Subtotal") : bi("Subtotal RAB Konstruksi", "Construction BOQ Subtotal")}</span><span class="mono">${fmt(prop.baseSubIdr)}</span></div>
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
}

export function renderClientShowcaseDocument(params: {
  doc: PlanDoc
  snap: EvalSnapshot
  svgFloor: string
  hero3dDataUrl: string
  pano360DataUrl: string
  galleryShots: { title: string; slug: string; dataUrl: string }[]
}): string {
  const { doc, snap, svgFloor, hero3dDataUrl, pano360DataUrl, galleryShots } = params
  const en = getLang() === "en"
  const tx = (idS: string, enS: string) => (en ? enS : idS)
  const bldgIdr = snap.rab.total_idr
  const intBoq = snap.rab.interior
  const comboIdr = snap.rab.combined_total_idr
  const areaM2 = (snap.rab.total_floor_m2_x100 / 100).toFixed(2)
  const stories = snap.rab.floor_count || 1
  const pbg = snap.pbg
  const sched = snap.schedule
  const hv = snap.hvac_water
  const lt = snap.lighting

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
  const intRows = intBoq.items.length > 0
    ? intBoq.items.map(it => `
      <tr>
        <td>${esc(it.name)}</td>
        <td class="mono">${esc(it.category)}</td>
        <td class="mono r">${it.count} ${tx("unit", "pcs")}</td>
        <td class="mono r">Rp ${it.subtotal_idr.toLocaleString("id-ID")}</td>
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
      <h2 class="mono">${tx("BOQ Paket Interior 1:1", "1:1 Interior Furniture BOQ")} (${intBoq.total_units} ${tx("Unit", "Pcs")})</h2>
      <table>
        <thead><tr><th>${tx("Aset 1:1", "1:1 Asset")}</th><th>${tx("Kategori", "Category")}</th><th class="r">Qty</th><th class="r">Subtotal</th></tr></thead>
        <tbody>${intRows}</tbody>
      </table>
    </div>
  </section>

  <footer class="mono">
    <span>${tx("Dihasilkan offline oleh Ortho v5.3 (Blood 0.0.27 Architectural Kernel)", "Generated offline by Ortho v5.3 (Blood 0.0.27 Architectural Kernel)")}</span>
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
  var INT_UNITS = ${intBoq.total_units};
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
