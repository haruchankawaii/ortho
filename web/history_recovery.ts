/**
 * Modular IndexedDB Auto-Recovery & Visual Undo/Redo Timeline Stack (#123, #126).
 * Extracted out of web/app.ts to keep history persistence cleanly decoupled.
 */

export interface AutoRecoveryRecord {
  id: string
  savedAt: number
  title: string
  preset: string
  docJson: string
}

export interface HistoryTimelineEntry {
  id: number
  label: string
  ts: number
  docJson: string
  rev: number
}

const IDB_NAME = "ortho_recovery_db_v1"
const IDB_STORE = "autosave"
const IDB_KEY = "latest"
const LS_FALLBACK_KEY = "ortho_autosave_fallback_v1"

function openRecoveryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function saveAutoRecovery(record: Omit<AutoRecoveryRecord, "id">): Promise<void> {
  const full: AutoRecoveryRecord = { id: IDB_KEY, ...record }
  try {
    const db = await openRecoveryDb()
    if (db) {
      await new Promise<void>(resolve => {
        try {
          const tx = db.transaction(IDB_STORE, "readwrite")
          tx.objectStore(IDB_STORE).put(full)
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); resolve() }
        } catch {
          db.close()
          resolve()
        }
      })
      return
    }
  } catch {
    // Fall through to localStorage fallback
  }
  try {
    if (record.docJson.length < 1_500_000) {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(full))
    }
  } catch {
    // Ignore storage quota errors silently
  }
}

export async function loadAutoRecovery(): Promise<AutoRecoveryRecord | null> {
  try {
    const db = await openRecoveryDb()
    if (db) {
      const rec = await new Promise<AutoRecoveryRecord | null>(resolve => {
        try {
          const tx = db.transaction(IDB_STORE, "readonly")
          const req = tx.objectStore(IDB_STORE).get(IDB_KEY)
          req.onsuccess = () => { db.close(); resolve((req.result as AutoRecoveryRecord) || null) }
          req.onerror = () => { db.close(); resolve(null) }
        } catch {
          db.close()
          resolve(null)
        }
      })
      if (rec && rec.docJson) return rec
    }
  } catch {
    // Fallback below
  }
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AutoRecoveryRecord
      if (parsed && parsed.docJson) return parsed
    }
  } catch {
    // Ignore malformed fallback
  }
  return null
}

export async function clearAutoRecovery(): Promise<void> {
  try {
    const db = await openRecoveryDb()
    if (db) {
      await new Promise<void>(resolve => {
        try {
          const tx = db.transaction(IDB_STORE, "readwrite")
          tx.objectStore(IDB_STORE).delete(IDB_KEY)
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); resolve() }
        } catch {
          db.close()
          resolve()
        }
      })
    }
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(LS_FALLBACK_KEY)
  } catch {
    // Ignore
  }
}

/** Human-readable command label for the Visual Undo/Redo Timeline. */
export function describeEditCmd(cmd: any, isEn: boolean): string {
  if (!cmd || typeof cmd !== "object") return isEn ? "Edit Plan" : "Ubah Denah"
  const key = Object.keys(cmd)[0] || ""
  const map: Record<string, [string, string]> = {
    AddWall: ["Tambah Dinding", "Add Wall"],
    AddWallRect: ["Tambah Ruang Persegi", "Add Room Rectangle"],
    AddArcWall: ["Tambah Dinding Lengkung", "Add Curved Wall"],
    MoveWall: ["Geser Dinding", "Move Wall"],
    SetWallLength: ["Ubah Panjang Dinding", "Resize Wall Length"],
    SetWallArc: ["Ubah Lengkung Dinding", "Curve Wall"],
    SetWallFinish: ["Ganti Material Dinding", "Change Wall Finish"],
    SetWallPaint: ["Cat Dinding", "Paint Wall"],
    DeleteWall: ["Hapus Dinding", "Delete Wall"],
    TrimWallAt: ["Potong Dinding (Trim)", "Trim Wall"],
    FilletWalls: ["Sambung Sudut (Fillet)", "Fillet Corner"],
    FilletWallsRadius: ["Fillet Sudut Radius", "Fillet Corner Radius"],
    PlaceOpening: ["Pasang Pintu / Jendela", "Place Door / Window"],
    UpdateOpening: ["Ubah Bukaan", "Update Opening"],
    DeleteOpening: ["Hapus Bukaan", "Delete Opening"],
    SetOpeningArchTop: ["Ubah Lengkungan Atas Bukaan", "Toggle Opening Arch Top"],
    PlaceFixture: ["Pasang Furnitur / Aset", "Place Furniture / Asset"],
    MoveFixture: ["Geser Furnitur", "Move Furniture"],
    RotateFixture: ["Putar Furnitur", "Rotate Furniture"],
    DeleteFixture: ["Hapus Furnitur", "Delete Furniture"],
    SetFixtureAsset: ["Ganti Model 3D Aset", "Swap 3D Asset Model"],
    PlaceMillwork: ["Pasang Built-in Millwork", "Place Built-in Millwork"],
    DeleteMillwork: ["Hapus Built-in Millwork", "Delete Built-in Millwork"],
    PlaceCustomSolid: ["Tambah Objek Custom 3D", "Add Custom 3D Object"],
    UpdateCustomSolid: ["Ubah Objek Custom 3D", "Update Custom 3D Object"],
    DeleteCustomSolid: ["Hapus Objek Custom 3D", "Delete Custom 3D Object"],
    PlaceColumn: ["Pasang Kolom", "Place Column"],
    AutoPlaceColumns: ["Auto-Pasang Kolom Struktur", "Auto-Place Structural Columns"],
    DeleteColumn: ["Hapus Kolom", "Delete Column"],
    SetRoomFloor: ["Ganti Lantai / Void Ruang", "Change Room Floor / Void"],
    SetRoomCeiling: ["Ganti Plafon Ruang", "Change Room Ceiling"],
    SetRoomElevation: ["Ubah Elevasi Ruang", "Change Room Elevation"],
    RenameRoom: ["Ubah Nama Ruang", "Rename Room"],
    SetRoofStyle: ["Ganti Tipe Atap", "Change Roof Style"],
    SetRoofFinish: ["Ganti Material Atap", "Change Roof Finish"],
    SetRoofConfig: ["Ubah Kemiringan / Overstek Atap", "Update Roof Config"],
    SetCanopyStyle: ["Ganti Gaya Kanopi", "Change Canopy Style"],
    SetStairStyle: ["Ganti Gaya Tangga", "Change Stair Style"],
    SetExteriorStyle: ["Ganti Pagar / Driveway", "Change Exterior Style"],
    ApplyArchTheme: ["Terapkan Tema Arsitektur", "Apply Architectural Theme"],
    SetEntityPhase: ["Ubah Fase Renovasi", "Change Renovation Phase"],
    PlaceMepNode: ["Tambah Titik MEP", "Place MEP Node"],
    AutoRouteMep: ["Auto-Rute Jalur MEP", "Auto-Route MEP Runs"],
    AddFloor: ["Tambah Lantai Baru", "Add Story Floor"],
    SwitchFloor: ["Pindah Lantai Aktif", "Switch Active Floor"],
    DeleteFloor: ["Hapus Lantai", "Delete Story Floor"],
    TransformSelection: ["Transformasi Seleksi", "Transform Selection"],
    MirrorPlan: ["Cerminkan Denah", "Mirror Plan"],
    SetInteriorPrice: ["Ubah Harga Interior", "Edit Interior Price"],
    SetPriceOverride: ["Ubah Harga Satuan RAB", "Override RAB Unit Price"],
    SetSiteContour: ["Ubah Kontur / Sisi Jalan", "Update Site Contour"],
    SetLotPolygon: ["Ubah Poligon Kavling", "Edit Lot Polygon"],
    PlaceRoomModule: ["Pasang Modul Ruang Instan", "Place Room Module"],
    AddManualDim: ["Tambah Dimensi Manual", "Add Manual Dimension"],
    AddNote: ["Tambah Catatan / Elevasi", "Add Note / Elevation"],
  }
  const hit = map[key]
  if (hit) return isEn ? hit[1] : hit[0]
  return key || (isEn ? "Edit Plan" : "Ubah Denah")
}

export class VisualHistoryStack {
  private entries: HistoryTimelineEntry[] = []
  private cursor = -1
  private nextId = 1
  private readonly limit = 40

  public reset(label: string, docJson: string, rev: number) {
    this.entries = [{ id: this.nextId++, label, ts: Date.now(), docJson, rev }]
    this.cursor = 0
  }

  public push(label: string, docJson: string, rev: number) {
    if (this.cursor >= 0 && this.entries[this.cursor]?.docJson === docJson) return
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1)
    }
    this.entries.push({ id: this.nextId++, label, ts: Date.now(), docJson, rev })
    if (this.entries.length > this.limit) {
      this.entries.shift()
    }
    this.cursor = this.entries.length - 1
  }

  public canUndo(): boolean { return this.cursor > 0 }
  public canRedo(): boolean { return this.cursor >= 0 && this.cursor < this.entries.length - 1 }

  public stepUndo(): HistoryTimelineEntry | null {
    if (!this.canUndo()) return null
    this.cursor -= 1
    return this.entries[this.cursor]
  }

  public stepRedo(): HistoryTimelineEntry | null {
    if (!this.canRedo()) return null
    this.cursor += 1
    return this.entries[this.cursor]
  }

  public jumpTo(index: number): HistoryTimelineEntry | null {
    if (index < 0 || index >= this.entries.length) return null
    this.cursor = index
    return this.entries[this.cursor]
  }

  public getAll(): { entries: HistoryTimelineEntry[]; cursor: number } {
    return { entries: this.entries, cursor: this.cursor }
  }
}
