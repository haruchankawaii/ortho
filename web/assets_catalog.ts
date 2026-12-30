import type { Fixture, PlanDoc, PtMm, RoomFace } from "./wasm_bridge"
import type { AssetInstance3D } from "./viewer3d"

export interface AssetCatalogItem {
  id: string
  fixtureKind: string
  name: string
  category: string
  width_mm: number
  depth_mm: number
  height_mm: number
  mount: "floor" | "wall" | "ceiling"
  mount_z_mm: number
  wall_snap: boolean
  stretchable: boolean
  model_url: string
  accent: string
  price_idr?: number
  isCustom?: boolean
  nonBlocking?: boolean
}

export interface InteriorBoqLine {
  assetId: string
  name: string
  category: string
  count: number
  unitPriceIdr: number
  defaultPriceIdr: number
  subtotalIdr: number
  isOverridden: boolean
}

export interface InteriorBoqReport {
  lines: InteriorBoqLine[]
  totalIdr: number
  totalUnits: number
}

/** Realistic Indonesian interior & sanitary unit pricing (IDR) per 1:1 asset (personal vehicles = 0). */
export const DEFAULT_INTERIOR_PRICES_IDR: Record<string, number> = {
  bed_king: 6_500_000,
  bed_queen: 5_200_000,
  bed_single: 3_400_000,
  wardrobe: 5_400_000,
  work_desk: 2_650_000,
  vanity_mirror: 2_950_000,
  sofa_3seat: 6_800_000,
  coffee_table_rug: 2_450_000,
  tv_console: 4_850_000,
  bookshelf_credenza: 3_600_000,
  dining_table_4: 4_900_000,
  floor_lamp: 1_150_000,
  indoor_plant: 450_000,
  palm_pot: 650_000,
  kitchen_stove: 4_200_000,
  kitchen_sink: 3_100_000,
  kitchen_island: 8_500_000,
  fridge_double: 6_200_000,
  laundry_washer: 5_400_000,
  toilet_seated: 2_650_000,
  washbasin: 1_950_000,
  shower_tray: 3_450_000,
  bathtub_freestanding: 7_200_000,
  water_heater: 2_850_000,
  ac_split: 4_250_000,
  pendant_lamp: 1_250_000,
  outdoor_lounge: 4_400_000,
  pergola_wood: 9_500_000,
  scooter_motorbike: 0,
  carport_car: 0,
  kitchen_l_set: 16_500_000,
  sofa_l_shape: 11_800_000,
  tv_wall_panel: 9_400_000,
  dining_table_6: 7_600_000,
  bunk_bed: 6_200_000,
  foyer_shoe_bench: 4_100_000,
  study_desk_shelf: 3_850_000,
  indoor_dry_garden: 3_200_000,
  mini_gazebo: 14_500_000,
  vertical_garden: 2_850_000,
  car_suv_modern: 0,
  motorcycle_scooter: 0,
  fish_pond_koi: 8_500_000,
  outdoor_patio_set: 5_800_000,
  bbq_grill_station: 6_400_000,
  pergola_louvre_alu: 12_800_000,
  tree_frangipani: 1_850_000,
  tree_palm_tropical: 1_450_000,
  garden_lamp_bollard: 650_000,
  fence_wood_slat_panel: 2_400_000,
}

/** Compute grouped 1:1 Interior Furniture BOQ across all floors of a PlanDoc (#065). */
export function computeInteriorBoq(
  doc: PlanDoc,
  catalog: AssetCatalogItem[],
  overrides: Record<string, number> = {},
): InteriorBoqReport {
  const allFixtures: Fixture[] = []
  if (doc.floors && doc.floors.length > 1) {
    doc.floors.forEach((fl, idx) => {
      const fList = idx === doc.active_floor ? doc.fixtures : fl.fixtures
      for (const f of fList) allFixtures.push(f)
    })
  } else {
    for (const f of doc.fixtures) allFixtures.push(f)
  }

  const grouped = new Map<string, { assetId: string; name: string; category: string; count: number; defaultPriceIdr: number }>()
  for (const f of allFixtures) {
    if (!f.asset_id && PARAMETRIC_ARCH_KINDS.has(f.kind)) {
      continue
    }
    const cat = resolveCatalogForFixture(f, catalog)
    const aid = f.asset_id || cat?.id || f.kind.toLowerCase()
    const defP = cat?.price_idr ?? DEFAULT_INTERIOR_PRICES_IDR[aid] ?? 1_500_000
    if (defP <= 0 && !(overrides[aid] > 0)) continue
    const prev = grouped.get(aid)
    if (prev) {
      prev.count += 1
    } else {
      grouped.set(aid, {
        assetId: aid,
        name: cat?.name || f.label || f.kind,
        category: cat?.category || "Interior",
        count: 1,
        defaultPriceIdr: defP,
      })
    }
  }

  const lines: InteriorBoqLine[] = []
  let totalIdr = 0
  let totalUnits = 0
  for (const g of grouped.values()) {
    const hasOv = overrides[g.assetId] !== undefined && overrides[g.assetId] >= 0 && overrides[g.assetId] !== g.defaultPriceIdr
    const unitPriceIdr = hasOv ? overrides[g.assetId] : g.defaultPriceIdr
    const subtotalIdr = unitPriceIdr * g.count
    totalIdr += subtotalIdr
    totalUnits += g.count
    lines.push({
      assetId: g.assetId,
      name: g.name,
      category: g.category,
      count: g.count,
      unitPriceIdr,
      defaultPriceIdr: g.defaultPriceIdr,
      subtotalIdr,
      isOverridden: hasOv,
    })
  }
  lines.sort((a, b) => b.subtotalIdr - a.subtotalIdr)
  return { lines, totalIdr, totalUnits }
}

export interface FootprintBox {
  x_mm: number
  y_mm: number
  width_mm: number
  depth_mm: number
  height_mm: number
  mount_z_mm: number
  rot_deg: number
  mount: "floor" | "wall" | "ceiling"
  label: string
  fixtureId?: number
}

export interface DoorSwingZone {
  code: string
  corners: [number, number][]
  center: PtMm
}

export interface CollisionCheckResult {
  ok: boolean
  reason: string
  collidedLabel: string | null
  doorWarning: string | null
  occupied: FootprintBox[]
  doorZones: DoorSwingZone[]
  stairZones: { label: string; corners: [number, number][] }[]
}

export const DEFAULT_ASSET_CATALOG: AssetCatalogItem[] = [
  { id: "bed_king", fixtureKind: "BedKing", name: "Kasur King 180x200", category: "Kamar Tidur", width_mm: 1800, depth_mm: 2000, height_mm: 1030, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_king.glb", accent: "#445349" },
  { id: "bed_queen", fixtureKind: "BedQueen", name: "Kasur Queen 160x200", category: "Kamar Tidur", width_mm: 1600, depth_mm: 2000, height_mm: 1000, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_queen.glb", accent: "#4A5664" },
  { id: "bed_single", fixtureKind: "BedSingle", name: "Kasur Single 100x200", category: "Kamar Tidur", width_mm: 1000, depth_mm: 2000, height_mm: 940, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bed_single.glb", accent: "#5A6D63" },
  { id: "wardrobe", fixtureKind: "Wardrobe", name: "Lemari Pakaian 3 Pintu", category: "Kamar Tidur", width_mm: 1600, depth_mm: 600, height_mm: 2200, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/wardrobe.glb", accent: "#8D6A43" },
  { id: "work_desk", fixtureKind: "WorkDesk", name: "Meja Kerja & Kursi", category: "Kamar Tidur", width_mm: 1300, depth_mm: 1070, height_mm: 1200, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/work_desk.glb", accent: "#6B5439" },
  { id: "vanity_mirror", fixtureKind: "WorkDesk", name: "Meja Rias & Cermin", category: "Kamar Tidur", width_mm: 1100, depth_mm: 550, height_mm: 1620, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/vanity_mirror.glb", accent: "#A6824A" },
  { id: "sofa_3seat", fixtureKind: "Sofa3Seat", name: "Sofa 3-Seater Tropis", category: "Ruang Tamu", width_mm: 2100, depth_mm: 850, height_mm: 820, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/sofa_3seat.glb", accent: "#B36A4C" },
  { id: "coffee_table_rug", fixtureKind: "DiningTable4", name: "Meja Kopi & Karpet", category: "Ruang Tamu", width_mm: 1400, depth_mm: 900, height_mm: 580, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/coffee_table_rug.glb", accent: "#8B6948" },
  { id: "tv_console", fixtureKind: "TvConsole", name: "Credenza & TV 55\"", category: "Ruang Tamu", width_mm: 1800, depth_mm: 450, height_mm: 1350, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/tv_console.glb", accent: "#3B281B" },
  { id: "bookshelf_credenza", fixtureKind: "Wardrobe", name: "Rak Buku Arsitektural", category: "Ruang Tamu", width_mm: 1600, depth_mm: 400, height_mm: 1850, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/bookshelf_credenza.glb", accent: "#6E5236" },
  { id: "dining_table_4", fixtureKind: "DiningTable4", name: "Meja Makan + 4 Kursi", category: "Ruang Tamu", width_mm: 1200, depth_mm: 1440, height_mm: 930, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/dining_table_4.glb", accent: "#9A7448" },
  { id: "floor_lamp", fixtureKind: "IndoorPlant", name: "Lampu Lantai Brass", category: "Ruang Tamu", width_mm: 420, depth_mm: 440, height_mm: 1600, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/floor_lamp.glb", accent: "#B88C3A" },
  { id: "indoor_plant", fixtureKind: "IndoorPlant", name: "Tanaman Pot Indoor", category: "Ruang Tamu", width_mm: 600, depth_mm: 600, height_mm: 1370, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/indoor_plant.glb", accent: "#2E6A30" },
  { id: "palm_pot", fixtureKind: "IndoorPlant", name: "Palem Tropis Pot Bali", category: "Ruang Tamu", width_mm: 950, depth_mm: 990, height_mm: 1610, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/palm_pot.glb", accent: "#246B2E" },
  { id: "kitchen_stove", fixtureKind: "KitchenStove", name: "Kitchen Set Kompor", category: "Dapur", width_mm: 750, depth_mm: 550, height_mm: 2260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/kitchen_stove.glb", accent: "#493322" },
  { id: "kitchen_sink", fixtureKind: "KitchenSink", name: "Kitchen Set Sink", category: "Dapur", width_mm: 800, depth_mm: 550, height_mm: 2260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/kitchen_sink.glb", accent: "#5A4230" },
  { id: "kitchen_island", fixtureKind: "DiningTable4", name: "Kitchen Island + 2 Bar", category: "Dapur", width_mm: 1800, depth_mm: 860, height_mm: 970, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: true, model_url: "/assets/models/kitchen_island.glb", accent: "#6E4B2E" },
  { id: "fridge_double", fixtureKind: "FridgeDouble", name: "Kulkas 2 Pintu", category: "Dapur", width_mm: 780, depth_mm: 700, height_mm: 1800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/fridge_double.glb", accent: "#6E767E" },
  { id: "laundry_washer", fixtureKind: "FridgeDouble", name: "Mesin Cuci Front-Load", category: "Dapur", width_mm: 640, depth_mm: 640, height_mm: 870, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/laundry_washer.glb", accent: "#5B6470" },
  { id: "toilet_seated", fixtureKind: "ToiletSeated", name: "Kloset Duduk Modern", category: "Kamar Mandi", width_mm: 450, depth_mm: 700, height_mm: 800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/toilet_seated.glb", accent: "#5E7B8C" },
  { id: "washbasin", fixtureKind: "Washbasin", name: "Wastafel & Cermin", category: "Kamar Mandi", width_mm: 550, depth_mm: 450, height_mm: 1800, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/washbasin.glb", accent: "#745434" },
  { id: "shower_tray", fixtureKind: "ShowerTray", name: "Shower Kaca Rainfall", category: "Kamar Mandi", width_mm: 900, depth_mm: 900, height_mm: 2100, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/shower_tray.glb", accent: "#436B78" },
  { id: "bathtub_freestanding", fixtureKind: "ShowerTray", name: "Bathtub Oval + Keran", category: "Kamar Mandi", width_mm: 1700, depth_mm: 800, height_mm: 880, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/bathtub_freestanding.glb", accent: "#4D6D7A" },
  { id: "water_heater", fixtureKind: "AcSplit", name: "Water Heater (+1.85m)", category: "Elektronik", width_mm: 400, depth_mm: 360, height_mm: 530, mount: "wall", mount_z_mm: 1850, wall_snap: true, stretchable: false, model_url: "/assets/models/water_heater.glb", accent: "#5A6572" },
  { id: "ac_split", fixtureKind: "AcSplit", name: "AC Split (+2.35m)", category: "Elektronik", width_mm: 900, depth_mm: 220, height_mm: 290, mount: "wall", mount_z_mm: 2350, wall_snap: true, stretchable: false, model_url: "/assets/models/ac_split.glb", accent: "#3A4958" },
  { id: "pendant_lamp", fixtureKind: "PendantLamp", name: "Lampu Gantung Plafon", category: "Elektronik", width_mm: 420, depth_mm: 420, height_mm: 620, mount: "ceiling", mount_z_mm: 2380, wall_snap: false, stretchable: false, model_url: "/assets/models/pendant_lamp.glb", accent: "#C99846" },
  { id: "outdoor_lounge", fixtureKind: "Sofa3Seat", name: "Sofa Teras Kayu Jati", category: "Eksterior", width_mm: 1500, depth_mm: 780, height_mm: 780, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/outdoor_lounge.glb", accent: "#7A5534" },
  { id: "pergola_wood", fixtureKind: "CanopyCarport", name: "Pergola Kayu Teras", category: "Eksterior", width_mm: 3000, depth_mm: 2600, height_mm: 2610, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: true, nonBlocking: true, model_url: "/assets/models/pergola_wood.glb", accent: "#6E4A2A" },
  { id: "scooter_motorbike", fixtureKind: "CarportCar", name: "Skuter Motor (1:1)", category: "Eksterior", width_mm: 750, depth_mm: 1850, height_mm: 1180, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/scooter_motorbike.glb", accent: "#476B60" },
  { id: "carport_car", fixtureKind: "CarportCar", name: "Mobil SUV (1:1)", category: "Eksterior", width_mm: 1800, depth_mm: 4200, height_mm: 1480, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: true, model_url: "/assets/models/carport_car.glb", accent: "#5A6572" },
  { id: "kitchen_l_set", fixtureKind: "KitchenStove", name: "Kitchen Set Sudut L", category: "Dapur", width_mm: 2210, depth_mm: 1510, height_mm: 2260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/kitchen_l_set.glb", accent: "#5E3B23" },
  { id: "sofa_l_shape", fixtureKind: "Sofa3Seat", name: "Sofa L-Shape Sudut", category: "Ruang Tamu", width_mm: 2480, depth_mm: 1640, height_mm: 820, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/sofa_l_shape.glb", accent: "#A66A4A" },
  { id: "tv_wall_panel", fixtureKind: "TvConsole", name: "Backdrop TV Wall-Panel", category: "Ruang Tamu", width_mm: 2190, depth_mm: 420, height_mm: 2200, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/tv_wall_panel.glb", accent: "#6E4A2D" },
  { id: "dining_table_6", fixtureKind: "DiningTable4", name: "Meja Makan + 6 Kursi", category: "Ruang Tamu", width_mm: 1800, depth_mm: 1540, height_mm: 920, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/dining_table_6.glb", accent: "#8B623B" },
  { id: "bunk_bed", fixtureKind: "BedSingle", name: "Ranjang Tingkat Anak", category: "Kamar Tidur", width_mm: 2040, depth_mm: 1065, height_mm: 1720, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/bunk_bed.glb", accent: "#4F6B7A" },
  { id: "foyer_shoe_bench", fixtureKind: "Wardrobe", name: "Rak Sepatu & Bangku Foyer", category: "Ruang Tamu", width_mm: 1280, depth_mm: 419, height_mm: 1850, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/foyer_shoe_bench.glb", accent: "#7C5835" },
  { id: "study_desk_shelf", fixtureKind: "WorkDesk", name: "Meja Belajar + Rak Buku", category: "Kamar Tidur", width_mm: 1400, depth_mm: 720, height_mm: 1778, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/study_desk_shelf.glb", accent: "#6B5036" },
  { id: "indoor_dry_garden", fixtureKind: "IndoorPlant", name: "Taman Kering Indoor", category: "Eksterior", width_mm: 1600, depth_mm: 1000, height_mm: 1540, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/indoor_dry_garden.glb", accent: "#2E6A34" },
  { id: "mini_gazebo", fixtureKind: "CanopyCarport", name: "Gazebo Mini Belakang", category: "Eksterior", width_mm: 2400, depth_mm: 2400, height_mm: 2550, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/mini_gazebo.glb", accent: "#70482A" },
  { id: "vertical_garden", fixtureKind: "IndoorPlant", name: "Vertical Garden Dinding", category: "Eksterior", width_mm: 1800, depth_mm: 225, height_mm: 2150, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/vertical_garden.glb", accent: "#27642A" },
  { id: "car_suv_modern", fixtureKind: "CarportCar", name: "Mobil SUV Modern 1:1", category: "Eksterior", width_mm: 1895, depth_mm: 4420, height_mm: 1620, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/car_suv_modern.glb", accent: "#5A6572" },
  { id: "motorcycle_scooter", fixtureKind: "CarportCar", name: "Motor Matic 1:1", category: "Eksterior", width_mm: 680, depth_mm: 1720, height_mm: 1195, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/motorcycle_scooter.glb", accent: "#3B625A" },
  { id: "fish_pond_koi", fixtureKind: "IndoorPlant", name: "Kolam Ikan Koi Minimalis", category: "Eksterior", width_mm: 2200, depth_mm: 1400, height_mm: 460, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/fish_pond_koi.glb", accent: "#187B8A" },
  { id: "outdoor_patio_set", fixtureKind: "DiningTable4", name: "Set Meja Kursi Teras Rotan", category: "Eksterior", width_mm: 1692, depth_mm: 1692, height_mm: 820, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/outdoor_patio_set.glb", accent: "#8C633C" },
  { id: "bbq_grill_station", fixtureKind: "KitchenStove", name: "Stasiun BBQ Taman Outdoor", category: "Eksterior", width_mm: 1500, depth_mm: 670, height_mm: 1260, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: false, model_url: "/assets/models/bbq_grill_station.glb", accent: "#3D4248" },
  { id: "pergola_louvre_alu", fixtureKind: "CanopyCarport", name: "Pergola Kisi Aluminium", category: "Eksterior", width_mm: 3250, depth_mm: 2650, height_mm: 2650, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: true, nonBlocking: true, model_url: "/assets/models/pergola_louvre_alu.glb", accent: "#2A2E34" },
  { id: "tree_frangipani", fixtureKind: "IndoorPlant", name: "Pohon Kamboja Bali 1:1", category: "Eksterior", width_mm: 1782, depth_mm: 1638, height_mm: 2386, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/tree_frangipani.glb", accent: "#2F6B32" },
  { id: "tree_palm_tropical", fixtureKind: "IndoorPlant", name: "Pohon Palem Tropis 1:1", category: "Eksterior", width_mm: 1690, depth_mm: 1055, height_mm: 2706, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/tree_palm_tropical.glb", accent: "#2B7030" },
  { id: "garden_lamp_bollard", fixtureKind: "IndoorPlant", name: "Lampu Taman Bollard 3000K", category: "Eksterior", width_mm: 240, depth_mm: 240, height_mm: 780, mount: "floor", mount_z_mm: 0, wall_snap: false, stretchable: false, model_url: "/assets/models/garden_lamp_bollard.glb", accent: "#C99846" },
  { id: "fence_wood_slat_panel", fixtureKind: "RosterWall", name: "Modul Pagar Kisi Kayu 2m", category: "Eksterior", width_mm: 2000, depth_mm: 200, height_mm: 1650, mount: "floor", mount_z_mm: 0, wall_snap: true, stretchable: true, model_url: "/assets/models/fence_wood_slat_panel.glb", accent: "#6E4A2A" },
]

export async function fetchAssetCatalog(): Promise<AssetCatalogItem[]> {
  try {
    const resp = await fetch("/assets/catalog.json")
    if (resp.ok) {
      const data = await resp.json()
      if (Array.isArray(data) && data.length > 0) return data as AssetCatalogItem[]
    }
  } catch {
    // Fallback to built-in manifest when offline
  }
  return [...DEFAULT_ASSET_CATALOG]
}

/** Read real-world 1:1 dimensions (in mm) directly from a custom uploaded `.GLB` file header. */
export function inspectGlbDimensionsMm(glb: Uint8Array): { width_mm: number; depth_mm: number; height_mm: number } {
  try {
    if (glb.length < 28) return { width_mm: 1000, depth_mm: 1000, height_mm: 1000 }
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
    const jsonLen = dv.getUint32(12, true)
    const gltf = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)))
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const m of gltf.meshes ?? []) {
      for (const p of m.primitives ?? []) {
        const acc = gltf.accessors?.[p.attributes?.POSITION]
        if (acc?.min && acc?.max) {
          minX = Math.min(minX, acc.min[0]); maxX = Math.max(maxX, acc.max[0])
          minY = Math.min(minY, acc.min[1]); maxY = Math.max(maxY, acc.max[1])
          minZ = Math.min(minZ, acc.min[2]); maxZ = Math.max(maxZ, acc.max[2])
        }
      }
    }
    if (Number.isFinite(minX)) {
      return {
        width_mm: Math.max(200, Math.round((maxX - minX) * 1000)),
        depth_mm: Math.max(200, Math.round((maxZ - minZ) * 1000)),
        height_mm: Math.max(150, Math.round((maxY - minY) * 1000)),
      }
    }
  } catch {
    // Ignore malformed custom header
  }
  return { width_mm: 1000, depth_mm: 1000, height_mm: 1000 }
}

/** Crisp Swiss architectural isometric-style SVG glyph for each catalog asset card. */
export function assetSvgPreview(item: AssetCatalogItem): string {
  const c = item.accent || "#4A4A46"
  const id = item.id
  if (id === "kitchen_island") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="9" width="44" height="17" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <circle cx="22" cy="32" r="4.5" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.24"/>
      <circle cx="42" cy="32" r="4.5" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.24"/>
    </svg>`
  }
  if (id === "coffee_table_rug") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="6" width="48" height="30" stroke="${c}" stroke-dasharray="3 2" stroke-width="1.2" fill="${c}" fill-opacity="0.10"/>
      <rect x="16" y="12" width="32" height="18" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.24"/>
      <circle cx="40" cy="21" r="2.5" fill="currentColor"/>
    </svg>`
  }
  if (id === "bookshelf_credenza") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="6" width="44" height="30" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.12"/>
      <line x1="10" y1="14" x2="54" y2="14" stroke="currentColor" stroke-width="1.2"/>
      <line x1="10" y1="22" x2="54" y2="22" stroke="currentColor" stroke-width="1.2"/>
      <rect x="10" y="26" width="44" height="10" fill="${c}" fill-opacity="0.32"/>
    </svg>`
  }
  if (id === "laundry_washer") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="18" y="6" width="28" height="30" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/>
      <line x1="18" y1="12" x2="46" y2="12" stroke="currentColor" stroke-width="1.2"/>
      <circle cx="32" cy="24" r="8" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.28"/>
    </svg>`
  }
  if (id === "vanity_mirror") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <circle cx="32" cy="14" r="8" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.14"/>
      <rect x="14" y="23" width="36" height="9" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.2"/>
      <circle cx="32" cy="36" r="3.5" stroke="currentColor" stroke-width="1.2"/>
    </svg>`
  }
  if (id === "bathtub_freestanding") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="9" y="10" width="46" height="22" rx="11" stroke="currentColor" stroke-width="1.6" fill="${c}" fill-opacity="0.14"/>
      <rect x="13" y="13" width="38" height="16" rx="8" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="44" cy="21" r="2" fill="currentColor"/>
    </svg>`
  }
  if (id === "water_heater") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="20" y="8" width="24" height="24" rx="5" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <circle cx="32" cy="20" r="3.5" stroke="${c}" stroke-width="1.4"/>
      <line x1="27" y1="32" x2="27" y2="37" stroke="currentColor" stroke-width="1.5"/>
      <line x1="37" y1="32" x2="37" y2="37" stroke="currentColor" stroke-width="1.5"/>
    </svg>`
  }
  if (id === "pergola_wood") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="7" width="44" height="28" stroke="currentColor" stroke-width="1.6" fill="${c}" fill-opacity="0.10"/>
      <path d="M18 7v28M26 7v28M34 7v28M42 7v28M50 7v28" stroke="${c}" stroke-width="1.4"/>
    </svg>`
  }
  if (id === "scooter_motorbike") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="24" y="6" width="16" height="30" rx="6" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <line x1="16" y1="12" x2="48" y2="12" stroke="currentColor" stroke-width="1.8"/>
    </svg>`
  }
  if (id === "floor_lamp") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <circle cx="32" cy="21" r="10" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.20"/>
      <circle cx="32" cy="21" r="3.5" fill="${c}"/>
    </svg>`
  }
  if (id === "kitchen_l_set") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <path d="M10 7H54V18H24V35H10Z" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <circle cx="36" cy="12.5" r="3" stroke="currentColor" stroke-width="1.2"/>
      <circle cx="44" cy="12.5" r="3" stroke="currentColor" stroke-width="1.2"/>
      <rect x="13" y="22" width="8" height="10" stroke="currentColor" stroke-width="1.1"/>
    </svg>`
  }
  if (id === "sofa_l_shape") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <path d="M9 8H55V22H26V35H9Z" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <rect x="9" y="8" width="46" height="5" fill="${c}" fill-opacity="0.45"/>
      <line x1="26" y1="13" x2="26" y2="22" stroke="currentColor" stroke-width="1.1"/>
      <line x1="40" y1="13" x2="40" y2="22" stroke="currentColor" stroke-width="1.1"/>
    </svg>`
  }
  if (id === "tv_wall_panel") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="6" width="48" height="24" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.14"/>
      <path d="M12 6v24M16 6v24M20 6v24" stroke="${c}" stroke-width="1.3"/>
      <rect x="26" y="10" width="24" height="14" fill="currentColor"/>
      <rect x="10" y="31" width="44" height="6" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.28"/>
    </svg>`
  }
  if (id === "dining_table_6") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="13" width="44" height="16" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <rect x="13" y="6" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="28" y="6" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="43" y="6" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="13" y="31" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="28" y="31" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="43" y="31" width="8" height="5" stroke="currentColor" stroke-width="1.1"/>
    </svg>`
  }
  if (id === "bunk_bed") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="8" width="44" height="26" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <rect x="13" y="11" width="12" height="20" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>
      <line x1="42" y1="34" x2="42" y2="39" stroke="${c}" stroke-width="1.8"/>
      <line x1="50" y1="34" x2="50" y2="39" stroke="${c}" stroke-width="1.8"/>
      <line x1="42" y1="37" x2="50" y2="37" stroke="${c}" stroke-width="1.4"/>
    </svg>`
  }
  if (id === "foyer_shoe_bench") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="12" y="10" width="40" height="22" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <path d="M18 10v8M26 10v8M34 10v8M42 10v8M48 10v8" stroke="${c}" stroke-width="1.2"/>
      <line x1="12" y1="22" x2="52" y2="22" stroke="currentColor" stroke-width="1.4"/>
    </svg>`
  }
  if (id === "study_desk_shelf") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="8" width="44" height="18" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <line x1="10" y1="14" x2="54" y2="14" stroke="${c}" stroke-width="1.3"/>
      <rect x="24" y="16" width="16" height="5" fill="currentColor"/>
      <circle cx="32" cy="33" r="5" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.22"/>
    </svg>`
  }
  if (id === "indoor_dry_garden") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="48" height="26" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.12"/>
      <rect x="13" y="22" width="10" height="7" stroke="currentColor" stroke-width="1.1"/>
      <rect x="27" y="21" width="10" height="7" stroke="currentColor" stroke-width="1.1"/>
      <rect x="41" y="22" width="10" height="7" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="24" cy="15" r="5" fill="${c}" fill-opacity="0.45"/>
      <circle cx="42" cy="15" r="4" fill="${c}" fill-opacity="0.35"/>
    </svg>`
  }
  if (id === "mini_gazebo") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="14" y="5" width="36" height="32" stroke="currentColor" stroke-width="1.6" fill="${c}" fill-opacity="0.16"/>
      <line x1="14" y1="5" x2="50" y2="37" stroke="${c}" stroke-width="1.2"/>
      <line x1="50" y1="5" x2="14" y2="37" stroke="${c}" stroke-width="1.2"/>
      <rect x="26" y="15" width="12" height="12" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>
    </svg>`
  }
  if (id === "vertical_garden") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="7" width="44" height="28" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/>
      <circle cx="20" cy="15" r="4.5" fill="${c}" fill-opacity="0.5"/>
      <circle cx="32" cy="15" r="4.5" fill="${c}" fill-opacity="0.35"/>
      <circle cx="44" cy="15" r="4.5" fill="${c}" fill-opacity="0.5"/>
      <circle cx="20" cy="27" r="4.5" fill="${c}" fill-opacity="0.35"/>
      <circle cx="32" cy="27" r="4.5" fill="${c}" fill-opacity="0.5"/>
      <circle cx="44" cy="27" r="4.5" fill="${c}" fill-opacity="0.35"/>
    </svg>`
  }
  const k = item.fixtureKind
  if (k === "BedKing" || k === "BedQueen" || k === "BedSingle") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="6" width="44" height="30" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/>
      <rect x="10" y="6" width="44" height="5" fill="${c}" fill-opacity="0.45"/>
      <rect x="14" y="13" width="${k === "BedSingle" ? 36 : 16}" height="8" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>
      ${k === "BedSingle" ? "" : `<rect x="34" y="13" width="16" height="8" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>`}
      <line x1="10" y1="24" x2="54" y2="24" stroke="${c}" stroke-width="1.6"/>
    </svg>`
  }
  if (k === "Sofa3Seat") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="10" width="48" height="22" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <rect x="8" y="10" width="7" height="22" fill="${c}" fill-opacity="0.35"/>
      <rect x="49" y="10" width="7" height="22" fill="${c}" fill-opacity="0.35"/>
      <rect x="15" y="10" width="34" height="7" fill="${c}" fill-opacity="0.45"/>
      <line x1="26" y1="17" x2="26" y2="32" stroke="currentColor" stroke-width="1.1"/>
      <line x1="38" y1="17" x2="38" y2="32" stroke="currentColor" stroke-width="1.1"/>
    </svg>`
  }
  if (k === "DiningTable4") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="16" y="13" width="32" height="16" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <rect x="20" y="6" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="35" y="6" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="20" y="31" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
      <rect x="35" y="31" width="9" height="5" stroke="currentColor" stroke-width="1.2"/>
    </svg>`
  }
  if (k === "Wardrobe" || k === "TvConsole") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="12" width="44" height="18" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <line x1="25" y1="12" x2="25" y2="30" stroke="currentColor" stroke-width="1.1"/>
      <line x1="39" y1="12" x2="39" y2="30" stroke="currentColor" stroke-width="1.1"/>
      ${k === "TvConsole" ? `<rect x="18" y="8" width="28" height="3" fill="currentColor"/>` : `<line x1="10" y1="12" x2="25" y2="30" stroke="currentColor" stroke-width="0.9"/>`}
    </svg>`
  }
  if (k === "WorkDesk") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="12" y="10" width="40" height="16" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.18"/>
      <rect x="22" y="12" width="16" height="4" fill="currentColor"/>
      <circle cx="30" cy="31" r="5" stroke="currentColor" stroke-width="1.3" fill="${c}" fill-opacity="0.25"/>
    </svg>`
  }
  if (k === "KitchenStove" || k === "KitchenSink" || k === "FridgeDouble") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="16" y="8" width="32" height="26" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      ${k === "KitchenStove"
        ? `<circle cx="26" cy="21" r="5" stroke="currentColor" stroke-width="1.3"/><circle cx="39" cy="21" r="4" stroke="currentColor" stroke-width="1.3"/>`
        : k === "KitchenSink"
        ? `<rect x="22" y="13" width="20" height="15" stroke="currentColor" stroke-width="1.2"/><circle cx="32" cy="11" r="2" fill="currentColor"/>`
        : `<line x1="16" y1="28" x2="48" y2="28" stroke="currentColor" stroke-width="1.4"/><line x1="32" y1="28" x2="32" y2="34" stroke="currentColor" stroke-width="1.4"/>`}
    </svg>`
  }
  if (k === "ToiletSeated" || k === "Washbasin" || k === "ShowerTray") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      ${k === "ToiletSeated"
        ? `<rect x="23" y="6" width="18" height="9" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.2"/><ellipse cx="32" cy="25" rx="8" ry="11" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.12"/>`
        : k === "Washbasin"
        ? `<rect x="18" y="10" width="28" height="22" stroke="currentColor" stroke-width="1.4" fill="${c}" fill-opacity="0.16"/><ellipse cx="32" cy="22" rx="9" ry="7" stroke="currentColor" stroke-width="1.2" fill="var(--surface)"/>`
        : `<rect x="18" y="7" width="28" height="28" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.14"/><line x1="18" y1="7" x2="46" y2="35" stroke="currentColor" stroke-width="0.9"/><line x1="46" y1="7" x2="18" y2="35" stroke="currentColor" stroke-width="0.9"/>`}
    </svg>`
  }
  if (k === "AcSplit") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="12" width="44" height="12" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.16"/>
      <line x1="14" y1="21" x2="50" y2="21" stroke="currentColor" stroke-width="1.5"/>
      <path d="M20 27v6M32 27v7M44 27v6" stroke="${c}" stroke-width="1.4" stroke-dasharray="2 2"/>
    </svg>`
  }
  if (k === "PendantLamp") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <line x1="32" y1="4" x2="32" y2="16" stroke="currentColor" stroke-width="1.5"/>
      <path d="M20 28L32 15L44 28Z" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.28"/>
      <circle cx="32" cy="29" r="3.5" fill="${c}"/>
    </svg>`
  }
  if (k === "IndoorPlant") {
    return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <circle cx="32" cy="21" r="11" stroke="${c}" stroke-width="1.5" fill="${c}" fill-opacity="0.22"/>
      <circle cx="32" cy="21" r="5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M32 8v26M19 21h26M23 12l18 18M41 12L23 30" stroke="${c}" stroke-width="1.2"/>
    </svg>`
  }
  return `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
    <rect x="10" y="11" width="44" height="20" rx="4" stroke="currentColor" stroke-width="1.5" fill="${c}" fill-opacity="0.2"/>
    <rect x="20" y="14" width="22" height="14" stroke="currentColor" stroke-width="1.2"/>
  </svg>`
}

/**
 * Smart 1:1 Architectural Wall-Alignment & Floor Snapping:
 * When dropping a wall-snapped asset near a structural wall (<= 850mm), automatically
 * rotates its back (+Y local) flush against the wall, clamps cleanly inside wall corners,
 * and offsets flush inside the room without protruding through wall corners or doors.
 */
export function snapAssetToArchitecture(
  doc: PlanDoc,
  rawPt: PtMm,
  item: AssetCatalogItem,
  fallbackRotDeg: number,
): { pos: PtMm; rot_deg: number; snappedWall: boolean } {
  const q = (v: number) => Math.round(v / 50) * 50
  if (!item.wall_snap) {
    return { pos: { x: q(rawPt.x), y: q(rawPt.y) }, rot_deg: fallbackRotDeg, snappedWall: false }
  }

  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  let bestDist = 850
  let bestPos: PtMm | null = null
  let bestRot = fallbackRotDeg

  for (const w of doc.walls) {
    if (w.kind === "SiteBoundary") continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const dx = b.x - a.x, dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 300) continue
    const ux = dx / len, uy = dy / len
    const rawT = ((rawPt.x - a.x) * dx + (rawPt.y - a.y) * dy) / (len * len)
    const minMargin = Math.min(0.45, (item.width_mm * 0.5 + 95) / len)
    const t = Math.max(minMargin, Math.min(1 - minMargin, rawT))
    const px = a.x + dx * t
    const py = a.y + dy * t
    const dist = Math.hypot(rawPt.x - px, rawPt.y - py)
    if (dist < bestDist) {
      bestDist = dist
      // Normal pointing from wall toward the drop side (room interior)
      let nx = -uy, ny = ux
      const side = (rawPt.x - px) * nx + (rawPt.y - py) * ny
      if (side < 0) { nx = -nx; ny = -ny }
      // Place center cleanly away from wall face so asset back (+Y local) sits flush against wall!
      const clearance = w.thickness_mm * 0.5 + item.depth_mm * 0.5 + (item.mount === "wall" ? 10 : 28)
      bestPos = { x: q(px + nx * clearance), y: q(py + ny * clearance) }
      // Local +Y (back) points into the wall (-nx, -ny), local -Y (front) points into room (+nx, +ny):
      // Under CCW rotation by rot: local (0, 1) -> (-sin, cos) == (-nx, -ny) => sin = nx, cos = -ny
      const rad = Math.atan2(nx, -ny)
      const deg = Math.round(((rad * 180) / Math.PI) / 15) * 15
      bestRot = ((deg % 360) + 360) % 360
    }
  }

  if (bestPos) {
    return { pos: bestPos, rot_deg: bestRot, snappedWall: true }
  }
  return { pos: { x: q(rawPt.x), y: q(rawPt.y) }, rot_deg: fallbackRotDeg, snappedWall: false }
}

function pointInPoly(pt: PtMm, poly: PtMm[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y
    const xj = poly[j].x, yj = poly[j].y
    const intersect = (yi > pt.y) !== (yj > pt.y) && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/** Canonical primary 1:1 asset id for each fixtureKind (prevents Batch 2 variants from hijacking default preset kinds!). */
const CANONICAL_ASSET_BY_KIND: Record<string, string> = {
  BedKing: "bed_king",
  BedQueen: "bed_queen",
  BedSingle: "bed_single",
  Wardrobe: "wardrobe",
  WorkDesk: "work_desk",
  Sofa3Seat: "sofa_3seat",
  DiningTable4: "dining_table_4",
  TvConsole: "tv_console",
  IndoorPlant: "indoor_plant",
  KitchenStove: "kitchen_stove",
  KitchenSink: "kitchen_sink",
  FridgeDouble: "fridge_double",
  ToiletSeated: "toilet_seated",
  Washbasin: "washbasin",
  ShowerTray: "shower_tray",
  AcSplit: "ac_split",
  PendantLamp: "pendant_lamp",
  CarportCar: "carport_car",
}

/** Build all real-scale 1:1 Multi-GLB AssetInstance3D transforms across all stories of a PlanDoc. */
export function buildAssetInstances3D(
  doc: PlanDoc,
  activeRooms: RoomFace[],
  catalog: AssetCatalogItem[],
): AssetInstance3D[] {
  const out: AssetInstance3D[] = []

  const processFloor = (fixtures: Fixture[], floorElevMm: number, floorHeightMm: number, rooms: RoomFace[]) => {
    // Compute structural room bounds on ground floor so outdoor 1:1 assets rest flush on carport/lawn/sidewalk/road
    let minRoomY = Infinity
    let maxRoomY = -Infinity
    let minRoomX = Infinity
    let maxRoomX = -Infinity
    for (const rm of rooms) {
      for (const pt of rm.polygon) {
        if (pt.y < minRoomY) minRoomY = pt.y
        if (pt.y > maxRoomY) maxRoomY = pt.y
        if (pt.x < minRoomX) minRoomX = pt.x
        if (pt.x > maxRoomX) maxRoomX = pt.x
      }
    }
    const hasRooms = rooms.length > 0 && Number.isFinite(minRoomY)
    const cxB = hasRooms ? (minRoomX + maxRoomX) * 0.5 : (doc.lot_width_mm || 6000) * 0.5
    const carportOnLeft = fixtures.some(fx => (fx.kind === "CarportCar" || fx.kind === "CanopyCarport") && fx.pos.x < cxB)
    const splitX = hasRooms ? (carportOnLeft ? minRoomX + (maxRoomX - minRoomX) * 0.54 : minRoomX + (maxRoomX - minRoomX) * 0.48) : cxB

    for (const f of fixtures) {
      const item = resolveCatalogForFixture(f, catalog)
      if (!item) continue
      // Respect room split-level elevation_mm (#044) & ground outdoor assets flush to exterior datum
      let roomSplitMm = 0
      let insideRoom = false
      for (const rm of rooms) {
        if (rm.polygon.length >= 3 && pointInPoly(f.pos, rm.polygon)) {
          insideRoom = true
          if ((rm.elevation_mm || 0) !== 0) roomSplitMm = rm.elevation_mm || 0
          break
        }
      }
      let zMm = floorElevMm + roomSplitMm + item.mount_z_mm
      if (floorElevMm === 0 && !insideRoom && item.mount === "floor") {
        if (f.pos.y < -1850) {
          zMm = -215 // Asphalt road surface
        } else if (f.pos.y < -600) {
          zMm = -165 // Concrete sidewalk surface
        } else if (hasRooms && f.pos.y < minRoomY - 82) {
          const onCarportSide = carportOnLeft ? (f.pos.x <= splitX) : (f.pos.x >= splitX)
          if (onCarportSide) {
            zMm = -135 // Front carport driveway paving
          } else if (f.pos.y >= minRoomY - 950) {
            zMm = -30 // Front concrete veranda terrace
          } else {
            zMm = -185 // Front garden lawn
          }
        } else if (hasRooms) {
          zMm = -185 // Side or rear lot lawn
        }
      }
      if (item.mount === "ceiling") {
        zMm = floorElevMm + Math.max(2400, floorHeightMm) - 155 - item.height_mm
      }
      const sx = item.stretchable && item.width_mm > 0 ? Math.max(0.5, Math.min(2.4, f.width_mm / item.width_mm)) : 1.0
      const sz = item.stretchable && item.depth_mm > 0 ? Math.max(0.5, Math.min(2.4, f.depth_mm / item.depth_mm)) : 1.0
      out.push({
        fixtureId: f.id,
        assetId: item.id,
        url: item.model_url,
        x_m: f.pos.x * 0.001,
        y_m: zMm * 0.001,
        z_m: -f.pos.y * 0.001,
        rot_rad: (f.rot_deg * Math.PI) / 180,
        sx,
        sy: 1.0,
        sz,
      })
    }
  }

  if (doc.floors && doc.floors.length > 1) {
    let cumMm = 0
    doc.floors.forEach((fl, idx) => {
      const fList = idx === doc.active_floor ? doc.fixtures : fl.fixtures
      const wList = idx === doc.active_floor ? doc.walls : fl.walls
      let storyH = fl.floor_height_mm || 3200
      for (const w of wList || []) {
        if (w.kind !== "SiteBoundary" && (w.height_mm || 0) > storyH) storyH = w.height_mm
      }
      const rawElev = idx === doc.active_floor ? (doc.floor_elevation_mm || fl.elevation_mm || 0) : (fl.elevation_mm || 0)
      const effElev = idx === 0 ? rawElev : Math.max(rawElev, cumMm)
      const rms = idx === doc.active_floor ? activeRooms : []
      processFloor(fList, effElev, Math.max(2400, storyH), rms)
      cumMm = effElev + Math.max(2400, storyH)
    })
  } else {
    let storyH = 3200
    for (const w of doc.walls || []) {
      if (w.kind !== "SiteBoundary" && (w.height_mm || 0) > storyH) storyH = w.height_mm
    }
    processFloor(doc.fixtures, doc.floor_elevation_mm || 0, Math.max(2400, storyH), activeRooms)
  }

  return out
}

/** Parametric architectural fixture kinds rendered dynamically by the Blood 3D shell when `asset_id` is empty. */
export const PARAMETRIC_ARCH_KINDS = new Set([
  "StairsStraight",
  "StairsL",
  "StairsU",
  "CanopyCarport",
  "BalconyRailing",
  "RosterWall",
  "SlidingGate",
  "SwimmingPool",
])

const NON_BLOCKING_FIXTURE_KINDS = new Set([
  "CanopyCarport",
  "BalconyRailing",
  "RosterWall",
  "SlidingGate",
  "SwimmingPool",
])

/** Resolve catalog item metadata for a placed fixture (exact asset_id first, then canonical kind; never double-overlay parametric shell fixtures). */
export function resolveCatalogForFixture(f: Fixture, catalog: AssetCatalogItem[]): AssetCatalogItem | undefined {
  if (f.asset_id) {
    const exact = catalog.find(c => c.id === f.asset_id)
    if (exact) return exact
  }
  if (!f.asset_id && PARAMETRIC_ARCH_KINDS.has(f.kind)) {
    return undefined
  }
  const canonicalId = CANONICAL_ASSET_BY_KIND[f.kind]
  if (canonicalId) {
    const primary = catalog.find(c => c.id === canonicalId)
    if (primary) return primary
  }
  return catalog.find(c => c.fixtureKind === f.kind)
}

/** True rendered 1:1 3D footprint in mm (guards non-stretchable GLBs from protruding outside their collision box). */
export function effectiveFootprintMm(f: Fixture, cat?: AssetCatalogItem): { width_mm: number; depth_mm: number } {
  const fw = f.width_mm || cat?.width_mm || 800
  const fd = f.depth_mm || cat?.depth_mm || 600
  if (cat && !cat.stretchable) {
    return {
      width_mm: Math.max(fw, cat.width_mm),
      depth_mm: Math.max(fd, cat.depth_mm),
    }
  }
  return { width_mm: fw, depth_mm: fd }
}

/** Check if any fixture in `doc` (optionally limited to `checkIds`) overlaps another fixture or wall. */
export function findFixtureOverlapInDoc(
  doc: PlanDoc,
  catalog: AssetCatalogItem[],
  checkIds?: Set<number>,
): string | null {
  for (const f of doc.fixtures) {
    if (checkIds && !checkIds.has(f.id)) continue
    if (NON_BLOCKING_FIXTURE_KINDS.has(f.kind)) continue
    const cat = resolveCatalogForFixture(f, catalog)
    if (cat?.nonBlocking) continue
    const eff = effectiveFootprintMm(f, cat)
    const chk = checkInteriorPlacement(doc, catalog, {
      x_mm: f.pos.x,
      y_mm: f.pos.y,
      width_mm: eff.width_mm,
      depth_mm: eff.depth_mm,
      height_mm: cat?.height_mm || 1000,
      mount_z_mm: cat?.mount_z_mm || 0,
      rot_deg: f.rot_deg,
      mount: cat?.mount ?? "floor",
      label: f.label || cat?.name || f.kind,
      fixtureId: f.id,
    }, f.id)
    if (!chk.ok) return `'${f.label || f.kind}' bertabrakan dengan ${chk.collidedLabel}`
  }
  return null
}

/** Compute 4 world-space millimeter corners of an oriented 2D bounding box (with optional edge inset). */
export function obbCornersMm(
  cx: number,
  cy: number,
  wMm: number,
  dMm: number,
  rotDeg: number,
  insetMm = 0,
): [number, number][] {
  const hw = Math.max(20, wMm * 0.5 - insetMm)
  const hd = Math.max(20, dMm * 0.5 - insetMm)
  const rad = (rotDeg * Math.PI) / 180
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [
    [cx + (-hw * c - -hd * s), cy + (-hw * s + -hd * c)],
    [cx + (hw * c - -hd * s), cy + (hw * s + -hd * c)],
    [cx + (hw * c - hd * s), cy + (hw * s + hd * c)],
    [cx + (-hw * c - hd * s), cy + (-hw * s + hd * c)],
  ]
}

function projectPoly(pts: [number, number][], ax: number, ay: number): [number, number] {
  let lo = Infinity, hi = -Infinity
  for (const [px, py] of pts) {
    const p = px * ax + py * ay
    if (p < lo) lo = p
    if (p > hi) hi = p
  }
  return [lo, hi]
}

/** Exact 2D Separating Axis Theorem (SAT) overlap test between two convex polygons. */
function polysOverlapSAT(a: [number, number][], b: [number, number][]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i]
      const p1 = poly[(i + 1) % poly.length]
      const ex = p1[0] - p0[0]
      const ey = p1[1] - p0[1]
      const len = Math.hypot(ex, ey)
      if (len < 1e-6) continue
      const ax = -ey / len
      const ay = ex / len
      const [a0, a1] = projectPoly(a, ax, ay)
      const [b0, b1] = projectPoly(b, ax, ay)
      if (a1 <= b0 || b1 <= a0) return false
    }
  }
  return true
}

/** Compute 2D passage & sweep clearance zones of EVERY door & archway on the active floor (#063). */
export function computeDoorSwingZones(doc: PlanDoc): DoorSwingZone[] {
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  const wMap = new Map(doc.walls.map(w => [w.id, w]))
  const zones: DoorSwingZone[] = []
  for (const o of doc.openings) {
    const k = o.kind as any
    if (!k) continue
    const isHinged = Boolean(k.DoorSingle || k.DoorDouble || k.DoorPivot)
    const isPassable = isHinged || k === "DoorSliding" || k === "DoorBifold" || k === "Archway" || Boolean(k.DoorSliding || k.DoorBifold || k.Archway)
    if (!isPassable) continue
    const w = wMap.get(o.wall_id)
    if (!w) continue
    const pa = vMap.get(w.a), pb = vMap.get(w.b)
    if (!pa || !pb) continue
    const dx = pb.x - pa.x, dy = pb.y - pa.y
    const len = Math.hypot(dx, dy)
    if (len < 100) continue
    const ux = dx / len, uy = dy / len
    const nx = -uy, ny = ux
    const rotDeg = (Math.atan2(uy, ux) * 180) / Math.PI
    const sMid = o.offset_mm + o.width_mm * 0.5
    const baseOff = w.thickness_mm * 0.5

    if (isHinged) {
      const swingOut = Boolean(k.DoorSingle?.swing_out ?? k.DoorDouble?.swing_out ?? k.DoorPivot?.swing_out)
      const signN = swingOut ? -1 : 1
      const depth = k.DoorDouble ? Math.round(o.width_mm * 0.56) : Math.round(o.width_mm * 0.94)
      const cx = pa.x + ux * sMid + nx * signN * (baseOff + depth * 0.5)
      const cy = pa.y + uy * sMid + ny * signN * (baseOff + depth * 0.5)
      zones.push({
        code: o.code || "P",
        corners: obbCornersMm(cx, cy, o.width_mm, depth, rotDeg, 16),
        center: { x: Math.round(cx), y: Math.round(cy) },
      })
      // Also guard the opposite threshold approach side (550mm clearance so furniture never seals a doorway shut!)
      const oppDepth = 550
      const ox = pa.x + ux * sMid - nx * signN * (baseOff + oppDepth * 0.5)
      const oy = pa.y + uy * sMid - ny * signN * (baseOff + oppDepth * 0.5)
      zones.push({
        code: o.code || "P",
        corners: obbCornersMm(ox, oy, o.width_mm, oppDepth, rotDeg, 20),
        center: { x: Math.round(ox), y: Math.round(oy) },
      })
    } else {
      // Sliding door, Bi-Fold, or Archway: clear 600mm passage corridor on BOTH sides
      const passDepth = 600
      for (const signN of [1, -1]) {
        const cx = pa.x + ux * sMid + nx * signN * (baseOff + passDepth * 0.5)
        const cy = pa.y + uy * sMid + ny * signN * (baseOff + passDepth * 0.5)
        zones.push({
          code: o.code || "A",
          corners: obbCornersMm(cx, cy, o.width_mm, passDepth, rotDeg, 20),
          center: { x: Math.round(cx), y: Math.round(cy) },
        })
      }
    }
  }
  return zones
}

/** Compute stairwell footprint + entry/exit landing clearance zones across current floor and floor below! */
export function computeStairExclusionZones(doc: PlanDoc): { label: string; corners: [number, number][] }[] {
  const zones: { label: string; corners: [number, number][] }[] = []
  const addStair = (fx: Fixture, extraRunMm: number, label: string) => {
    const w = Math.max(850, fx.width_mm)
    const d = Math.max(1600, fx.depth_mm) + extraRunMm
    zones.push({
      label,
      corners: obbCornersMm(fx.pos.x, fx.pos.y, w + 80, d, fx.rot_deg || 0, 0),
    })
  }
  // 1. Active floor staircases (+ 700mm entry/exit landing clearance on both ends!)
  for (const f of doc.fixtures) {
    if (f.kind === "StairsStraight" || f.kind === "StairsL" || f.kind === "StairsU") {
      addStair(f, 1300, f.label || "Area Tangga")
    }
  }
  // 2. On upper floors, project lower floor rising staircase stairwell voids + landing clearance!
  if (doc.active_floor > 0 && doc.floors && doc.floors[doc.active_floor - 1]) {
    const below = doc.floors[doc.active_floor - 1]
    for (const f of below.fixtures || []) {
      if (f.kind === "StairsStraight" || f.kind === "StairsL" || f.kind === "StairsU") {
        addStair(f, 1200, "Void & Akses Tangga")
      }
    }
  }
  return zones
}

/** Compute window/vent wall clearance boxes so tall furniture (wardrobes, TV walls, AC) never block windows! */
function computeWindowZones(doc: PlanDoc): { code: string; sillMm: number; corners: [number, number][] }[] {
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  const wMap = new Map(doc.walls.map(w => [w.id, w]))
  const out: { code: string; sillMm: number; corners: [number, number][] }[] = []
  for (const o of doc.openings) {
    const k = o.kind as any
    if (!k) continue
    const sill = k.Window?.sill_mm ?? k.WindowCorner?.sill_mm ?? k.Vent?.sill_mm ?? k.LouverVent?.sill_mm
    if (sill === undefined) continue
    const w = wMap.get(o.wall_id)
    if (!w) continue
    const pa = vMap.get(w.a), pb = vMap.get(w.b)
    if (!pa || !pb) continue
    const dx = pb.x - pa.x, dy = pb.y - pa.y
    const len = Math.hypot(dx, dy)
    if (len < 100) continue
    const ux = dx / len, uy = dy / len
    const rotDeg = (Math.atan2(uy, ux) * 180) / Math.PI
    const sMid = o.offset_mm + o.width_mm * 0.5
    const cx = pa.x + ux * sMid
    const cy = pa.y + uy * sMid
    out.push({
      code: o.code || "J",
      sillMm: Number(sill) || 800,
      corners: obbCornersMm(cx, cy, o.width_mm, w.thickness_mm + 520, rotDeg, 10),
    })
  }
  return out
}

/** Smart 2D Magnetic Alignment with neighboring furniture, room centers, wall midpoints & opposite openings (#063, #124). */
export function snapAlignWithFurniture(
  doc: PlanDoc,
  pos: PtMm,
  ignoreFixtureId?: number,
  rooms?: { centroid: PtMm; is_exterior?: boolean }[],
): { pos: PtMm; guideX: number | null; guideY: number | null; guideLabelX?: string; guideLabelY?: string } {
  let bestDx = 125
  let bestDy = 125
  let outX = pos.x
  let outY = pos.y
  let guideX: number | null = null
  let guideY: number | null = null
  let guideLabelX: string | undefined
  let guideLabelY: string | undefined

  const tryAxis = (x: number | null, y: number | null, lbl: string, tolBoost = 0) => {
    if (x !== null) {
      const dx = Math.abs(x - pos.x)
      if (dx < bestDx + tolBoost) { bestDx = dx; outX = Math.round(x); guideX = Math.round(x); guideLabelX = lbl }
    }
    if (y !== null) {
      const dy = Math.abs(y - pos.y)
      if (dy < bestDy + tolBoost) { bestDy = dy; outY = Math.round(y); guideY = Math.round(y); guideLabelY = lbl }
    }
  }

  for (const f of doc.fixtures) {
    if (ignoreFixtureId !== undefined && f.id === ignoreFixtureId) continue
    if (NON_BLOCKING_FIXTURE_KINDS.has(f.kind)) continue
    tryAxis(f.pos.x, f.pos.y, f.label || f.kind)
  }

  // Room geometric center axes (makes centering sofas, dining tables, beds & pendant lamps effortless!)
  if (rooms && rooms.length > 0) {
    for (const rm of rooms) {
      if (rm.is_exterior) continue
      tryAxis(rm.centroid.x, rm.centroid.y, "AS RUANG", -10)
    }
  }

  // Wall midpoints & opening centers (helps center TV units, beds, or doors against walls/openings)
  const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
  for (const w of doc.walls) {
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 600) continue
    const mx = (a.x + b.x) * 0.5
    const my = (a.y + b.y) * 0.5
    if (Math.abs(b.y - a.y) < 50) tryAxis(mx, null, "TENGAH DINDING", -25)
    else if (Math.abs(b.x - a.x) < 50) tryAxis(null, my, "TENGAH DINDING", -25)
  }
  for (const op of doc.openings) {
    const w = doc.walls.find(x => x.id === op.wall_id)
    if (!w) continue
    const a = vMap.get(w.a), b = vMap.get(w.b)
    if (!a || !b) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 1) continue
    const frac = (op.offset_mm + op.width_mm * 0.5) / len
    const ox = a.x + (b.x - a.x) * frac
    const oy = a.y + (b.y - a.y) * frac
    tryAxis(ox, oy, op.code || "BUKAAN", -20)
  }

  return { pos: { x: outX, y: outY }, guideX, guideY, guideLabelX, guideLabelY }
}

/**
 * Interior 1:1 Footprint Collision & Clearance Check:
 * Prevents 3D meshes and furniture from overlapping/merging while allowing floors to be changed
 * freely at any time without depending on red/green zones.
 */
export function checkInteriorPlacement(
  doc: PlanDoc,
  catalog: AssetCatalogItem[],
  candidate: FootprintBox,
  ignoreFixtureId?: number,
): CollisionCheckResult {
  const occupied: FootprintBox[] = []
  const doorZones = candidate.mount === "floor" ? computeDoorSwingZones(doc) : []
  // Strict anti-merge guard: expand candidate & existing furniture boxes by +10mm per side (20mm gap, zero penetration!)
  const candVerts = obbCornersMm(candidate.x_mm, candidate.y_mm, candidate.width_mm, candidate.depth_mm, candidate.rot_deg, -10)

  let collidedLabel: string | null = null
  let doorWarning: string | null = null

  // 1. Collect all same-mount existing fixtures on the active floor & check SAT OBB overlap
  for (const f of doc.fixtures) {
    if (ignoreFixtureId !== undefined && f.id === ignoreFixtureId) continue
    if (NON_BLOCKING_FIXTURE_KINDS.has(f.kind)) continue
    const cat = resolveCatalogForFixture(f, catalog)
    if (cat?.nonBlocking) continue
    const fMount = cat?.mount ?? "floor"
    if (fMount !== candidate.mount) continue
    const eff = effectiveFootprintMm(f, cat)
    const fBox: FootprintBox = {
      x_mm: f.pos.x,
      y_mm: f.pos.y,
      width_mm: eff.width_mm,
      depth_mm: eff.depth_mm,
      height_mm: cat?.height_mm || 1000,
      mount_z_mm: cat?.mount_z_mm || 0,
      rot_deg: f.rot_deg,
      mount: fMount,
      label: f.label || cat?.name || f.kind,
      fixtureId: f.id,
    }
    occupied.push(fBox)

    if (!collidedLabel) {
      // For wall-mounted items, only collide if vertical heights overlap too
      if (fMount === "wall") {
        const zOverlap =
          candidate.mount_z_mm < fBox.mount_z_mm + fBox.height_mm &&
          fBox.mount_z_mm < candidate.mount_z_mm + candidate.height_mm
        if (!zOverlap) continue
      }
      const fVerts = obbCornersMm(fBox.x_mm, fBox.y_mm, fBox.width_mm, fBox.depth_mm, fBox.rot_deg, -10)
      if (polysOverlapSAT(candVerts, fVerts)) {
        collidedLabel = fBox.label
      }
    }
  }

  // 2. Guard against overlapping stairwell/void zones (applies to floor AND ceiling items like PendantLamps!)
  const stairZones = computeStairExclusionZones(doc)
  if (!collidedLabel && (candidate.mount === "floor" || candidate.mount === "ceiling")) {
    const isStairSelf = candidate.label.toLowerCase().includes("tangga")
    if (!isStairSelf) {
      const stairCheckVerts = obbCornersMm(candidate.x_mm, candidate.y_mm, candidate.width_mm, candidate.depth_mm, candidate.rot_deg, 15)
      for (const sz of stairZones) {
        if (polysOverlapSAT(stairCheckVerts, sz.corners)) {
          collidedLabel = sz.label
          break
        }
      }
    }
  }

  // 2b. For floor-mounted interior furniture, also guard against overlapping structural columns & cutting through walls
  if (candidate.mount === "floor") {
    for (const col of doc.columns) {
      const cBox: FootprintBox = {
        x_mm: col.pos.x,
        y_mm: col.pos.y,
        width_mm: col.width_mm,
        depth_mm: col.depth_mm,
        height_mm: col.height_mm,
        mount_z_mm: 0,
        rot_deg: 0,
        mount: "floor",
        label: `Kolom ${col.kind === "Praktis150" ? "KP" : "K1"}`,
      }
      if (!collidedLabel) {
        const cVerts = obbCornersMm(cBox.x_mm, cBox.y_mm, cBox.width_mm, cBox.depth_mm, 0, 15)
        if (polysOverlapSAT(candVerts, cVerts)) {
          collidedLabel = cBox.label
        }
      }
    }

    if (!collidedLabel) {
      const vMap = new Map(doc.vertices.map(v => [v.id, v.pos]))
      // Slightly larger 38mm inset against walls so wall-snapped beds/sofas sit flush cleanly without false alarms
      const candWallVerts = obbCornersMm(candidate.x_mm, candidate.y_mm, candidate.width_mm, candidate.depth_mm, candidate.rot_deg, 38)
      for (const w of doc.walls) {
        if (w.kind === "SiteBoundary") continue
        const pa = vMap.get(w.a), pb = vMap.get(w.b)
        if (!pa || !pb) continue
        const dx = pb.x - pa.x, dy = pb.y - pa.y
        const len = Math.hypot(dx, dy)
        if (len < 100) continue
        const cx = (pa.x + pb.x) * 0.5
        const cy = (pa.y + pb.y) * 0.5
        const rotDeg = (Math.atan2(dy, dx) * 180) / Math.PI
        const wVerts = obbCornersMm(cx, cy, len, Math.max(80, w.thickness_mm - 20), rotDeg, 0)
        if (polysOverlapSAT(candWallVerts, wVerts)) {
          collidedLabel = `Dinding #${w.id}`
          break
        }
      }
    }
  }

  // 3. Check door/archway passage clearance & tall-item window overlap warning
  if (!collidedLabel && candidate.mount === "floor" && doorZones.length > 0) {
    const doorCheckVerts = obbCornersMm(candidate.x_mm, candidate.y_mm, candidate.width_mm, candidate.depth_mm, candidate.rot_deg, 25)
    for (const dz of doorZones) {
      if (polysOverlapSAT(doorCheckVerts, dz.corners)) {
        doorWarning = `Menghalangi akses pintu ${dz.code}`
        break
      }
    }
  }
  if (!collidedLabel && !doorWarning && (candidate.mount === "wall" || candidate.height_mm > 1050)) {
    const winZones = computeWindowZones(doc)
    const winCheckVerts = obbCornersMm(candidate.x_mm, candidate.y_mm, candidate.width_mm, candidate.depth_mm, candidate.rot_deg, 15)
    for (const wz of winZones) {
      if (candidate.mount_z_mm + candidate.height_mm > wz.sillMm + 120 && polysOverlapSAT(winCheckVerts, wz.corners)) {
        doorWarning = `Menutup jendela ${wz.code}`
        break
      }
    }
  }

  if (collidedLabel) {
    return {
      ok: false,
      reason: `Area Merah: bertabrakan dengan ${collidedLabel}`,
      collidedLabel,
      doorWarning,
      occupied,
      doorZones,
      stairZones,
    }
  }
  return {
    ok: true,
    reason: doorWarning ? `Area Hijau (${doorWarning})` : "Area Hijau: kosong, siap ditempatkan",
    collidedLabel: null,
    doorWarning,
    occupied,
    doorZones,
    stairZones,
  }
}

export type AutoFurnishStyle = "japandi" | "tropis" | "industrial" | "keluarga"

export interface AutoFurnishResult {
  doc: PlanDoc
  placed: string[]
  skipped: string[]
  roomCategory: string
}

export interface AutoFurnishHouseResult {
  doc: PlanDoc
  totalPlaced: number
  roomsFurnished: number
  summary: string[]
}

/** Classify a room's name, area & selected interior theme into a curated 1:1 50-asset kit (#068, #098). */
function pickAutoFurnishKit(roomName: string, areaM2: number, style: AutoFurnishStyle = "japandi"): { category: string; assetIds: string[] } {
  const n = roomName.toLowerCase()
  if (n.includes("mandi") || n.includes("wc") || n.includes("toilet") || n.includes("bath") || n.includes("km")) {
    const base = areaM2 >= 5.8
      ? ["bathtub_freestanding", "toilet_seated", "washbasin", "water_heater"]
      : ["toilet_seated", "shower_tray", "washbasin", "water_heater"]
    if (style === "tropis") base.push("indoor_plant")
    return { category: "Kamar Mandi", assetIds: base }
  }
  if (n.includes("dapur") || n.includes("kitchen") || n.includes("pantry")) {
    if (style === "industrial") {
      return {
        category: "Dapur Industrial",
        assetIds: ["kitchen_stove", "kitchen_sink", "kitchen_island", "fridge_double", "laundry_washer", "pendant_lamp"],
      }
    }
    if (style === "tropis") {
      return {
        category: "Dapur Tropis",
        assetIds: areaM2 >= 10.0
          ? ["kitchen_l_set", "kitchen_island", "fridge_double", "dining_table_6", "dining_table_4", "pendant_lamp"]
          : ["kitchen_l_set", "kitchen_stove", "kitchen_sink", "fridge_double", "dining_table_4", "pendant_lamp"],
      }
    }
    if (style === "keluarga") {
      return {
        category: "Dapur Keluarga",
        assetIds: ["kitchen_l_set", "kitchen_stove", "kitchen_sink", "fridge_double", "laundry_washer", "dining_table_4", "pendant_lamp"],
      }
    }
    return {
      category: "Dapur Japandi",
      assetIds: areaM2 >= 9.5
        ? ["kitchen_l_set", "kitchen_stove", "kitchen_sink", "fridge_double", "kitchen_island", "dining_table_4", "pendant_lamp"]
        : ["kitchen_l_set", "kitchen_stove", "kitchen_sink", "fridge_double", "dining_table_4", "pendant_lamp"],
    }
  }
  if (n.includes("tidur") || n.includes("suite") || n.includes("master") || n.includes("bedroom") || /\bkt\b/.test(n)) {
    const isMaster = n.includes("utama") || n.includes("master") || n.includes("suite") || areaM2 >= 11.5
    const isKids = n.includes("anak") || (style === "keluarga" && !isMaster && (n.includes("2") || n.includes("3") || areaM2 < 9.5))
    if (isKids) {
      return {
        category: "Kamar Tidur Anak",
        assetIds: ["bunk_bed", "bed_single", "study_desk_shelf", "wardrobe", "ac_split", "pendant_lamp"],
      }
    }
    const bedId = isMaster ? "bed_king" : areaM2 >= 7.5 ? "bed_queen" : "bed_single"
    if (style === "tropis") {
      return {
        category: "Kamar Tidur Tropis",
        assetIds: [bedId, "wardrobe", "vanity_mirror", "palm_pot", "ac_split", "pendant_lamp"],
      }
    }
    if (style === "industrial") {
      return {
        category: "Kamar Tidur Industrial",
        assetIds: [bedId, "wardrobe", "work_desk", "bookshelf_credenza", "ac_split", "pendant_lamp"],
      }
    }
    return {
      category: "Kamar Tidur Japandi",
      assetIds: [bedId, "wardrobe", isMaster ? "vanity_mirror" : "study_desk_shelf", "work_desk", "ac_split", "pendant_lamp"],
    }
  }
  if (n.includes("makan") || n.includes("dining")) {
    return {
      category: "Ruang Makan",
      assetIds: areaM2 >= 9.0
        ? ["dining_table_6", "dining_table_4", "bookshelf_credenza", "pendant_lamp", "indoor_plant"]
        : ["dining_table_4", "bookshelf_credenza", "pendant_lamp", "indoor_plant"],
    }
  }
  if (n.includes("kerja") || n.includes("office") || n.includes("belajar") || n.includes("studio")) {
    return {
      category: "Ruang Kerja",
      assetIds: ["study_desk_shelf", "work_desk", "bookshelf_credenza", "floor_lamp", "ac_split", "indoor_plant"],
    }
  }
  if (n.includes("foyer") || n.includes("serambi") || n.includes("masuk")) {
    return {
      category: "Foyer",
      assetIds: ["foyer_shoe_bench", "indoor_plant", "pendant_lamp"],
    }
  }
  if (n.includes("teras") || n.includes("balkon") || n.includes("patio") || n.includes("taman") || n.includes("garden")) {
    if (style === "tropis") {
      return {
        category: "Taman & Teras Tropis",
        assetIds: ["outdoor_patio_set", "outdoor_lounge", "fish_pond_koi", "palm_pot", "vertical_garden", "garden_lamp_bollard"],
      }
    }
    if (style === "industrial") {
      return {
        category: "Teras Industrial",
        assetIds: ["bbq_grill_station", "outdoor_patio_set", "garden_lamp_bollard"],
      }
    }
    return {
      category: "Teras / Outdoor",
      assetIds: ["outdoor_lounge", "outdoor_patio_set", "palm_pot", "indoor_plant"],
    }
  }
  if (n.includes("carport") || n.includes("garasi") || n.includes("parkir")) {
    return {
      category: "Carport",
      assetIds: ["car_suv_modern", "motorcycle_scooter"],
    }
  }
  if (style === "tropis") {
    return {
      category: "Ruang Keluarga Tropis",
      assetIds: ["sofa_3seat", "coffee_table_rug", "tv_wall_panel", "tv_console", "indoor_dry_garden", "palm_pot", "floor_lamp", "ac_split", "pendant_lamp"],
    }
  }
  if (style === "industrial") {
    return {
      category: "Ruang Keluarga Industrial",
      assetIds: ["sofa_l_shape", "sofa_3seat", "coffee_table_rug", "tv_console", "bookshelf_credenza", "floor_lamp", "ac_split", "pendant_lamp"],
    }
  }
  if (style === "keluarga") {
    return {
      category: "Ruang Keluarga Lengkap",
      assetIds: ["sofa_l_shape", "sofa_3seat", "coffee_table_rug", "tv_wall_panel", "tv_console", "dining_table_6", "dining_table_4", "foyer_shoe_bench", "ac_split", "pendant_lamp"],
    }
  }
  return {
    category: "Ruang Keluarga Japandi",
    assetIds: ["sofa_l_shape", "sofa_3seat", "coffee_table_rug", "tv_wall_panel", "tv_console", "foyer_shoe_bench", "indoor_dry_garden", "floor_lamp", "indoor_plant", "ac_split", "pendant_lamp"],
  }
}

/** Semantic furniture role group so larger themed variants fall back cleanly to compact siblings without duplicating roles. */
function assetRoleGroup(aid: string): string | null {
  if (aid.startsWith("bed_") || aid === "bunk_bed") return "bed"
  if (aid === "sofa_3seat" || aid === "sofa_l_shape" || aid === "outdoor_lounge") return "sofa"
  if (aid === "tv_console" || aid === "tv_wall_panel") return "tv"
  if (aid === "dining_table_4" || aid === "dining_table_6") return "dining"
  if (aid === "kitchen_l_set" || aid === "kitchen_stove") return "cook"
  if (aid === "work_desk" || aid === "study_desk_shelf" || aid === "vanity_mirror") return "desk"
  if (aid === "shower_tray" || aid === "bathtub_freestanding") return "bath"
  return null
}

function boxInsideRoomPoly(
  cx: number,
  cy: number,
  wMm: number,
  dMm: number,
  rotDeg: number,
  poly: PtMm[],
  insetMm = 60,
): boolean {
  if (poly.length < 3) return false
  if (!pointInPoly({ x: cx, y: cy }, poly)) return false
  const corners = obbCornersMm(cx, cy, wMm, dMm, rotDeg, insetMm)
  for (const [x, y] of corners) {
    if (!pointInPoly({ x, y }, poly)) return false
  }
  return true
}

/**
 * 1-Click Auto-Furnish Room Pro (#068, #098):
 * Automatically furnishes a room with a curated themed 1:1 asset kit using strict SAT OBB Area Merah/Hijau
 * collision detection and Door Swing clearance zones so zero furniture ever overlaps or blocks doors.
 */
export function autoFurnishRoom(
  startDoc: PlanDoc,
  room: RoomFace,
  catalog: AssetCatalogItem[],
  applyCmd: (cur: PlanDoc, cmd: any) => { ok: boolean; doc?: PlanDoc },
  style: AutoFurnishStyle = "japandi",
): AutoFurnishResult {
  const areaM2 = (room.area_m2_x100 || 0) / 100
  const kit = pickAutoFurnishKit(room.name || "", areaM2, style)
  let curDoc = structuredClone(startDoc)
  const placed: string[] = []
  const skipped: string[] = []

  if (!room.polygon || room.polygon.length < 3) {
    return { doc: curDoc, placed, skipped: kit.assetIds, roomCategory: kit.category }
  }

  // Detect assets & semantic roles already placed inside this room so Auto-Furnish complements rather than duplicates
  const existingAssetIds = new Set<string>()
  const existingRoles = new Set<string>()
  for (const f of curDoc.fixtures) {
    if (pointInPoly(f.pos, room.polygon)) {
      const cat = resolveCatalogForFixture(f, catalog)
      const aid = f.asset_id || cat?.id || ""
      if (aid) {
        existingAssetIds.add(aid)
        const role = assetRoleGroup(aid)
        if (role) existingRoles.add(role)
      }
    }
  }

  // Room bounding box & inner polygon edges (oriented toward room interior)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of room.polygon) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }

  const edges: { a: PtMm; b: PtMm; len: number; ux: number; uy: number; inX: number; inY: number }[] = []
  for (let i = 0; i < room.polygon.length; i++) {
    const a = room.polygon[i]
    const b = room.polygon[(i + 1) % room.polygon.length]
    const dx = b.x - a.x, dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 600) continue
    const ux = dx / len, uy = dy / len
    let inX = -uy, inY = ux
    const midX = (a.x + b.x) * 0.5
    const midY = (a.y + b.y) * 0.5
    if (!pointInPoly({ x: midX + inX * 140, y: midY + inY * 140 }, room.polygon)) {
      inX = -inX
      inY = -inY
    }
    edges.push({ a, b, len, ux, uy, inX, inY })
  }
  edges.sort((e1, e2) => e2.len - e1.len)

  const q50 = (v: number) => Math.round(v / 50) * 50
  const winZones = computeWindowZones(curDoc)
  const stairZones = computeStairExclusionZones(curDoc)
  const frontVec = (rotDeg: number): [number, number] => {
    const rad = (rotDeg * Math.PI) / 180
    return [Math.sin(rad), -Math.cos(rad)]
  }

  // Track placed interior anchor pieces so coffee tables face sofas, TVs oppose sofas, and lamps center over focal anchors!
  let sofaAnchor: { pos: PtMm; rot_deg: number; depth_mm: number } | null = null
  let coffeeAnchor: { pos: PtMm } | null = null
  let diningAnchor: { pos: PtMm } | null = null
  let bedAnchor: { pos: PtMm } | null = null
  for (const f of curDoc.fixtures) {
    if (!pointInPoly(f.pos, room.polygon)) continue
    if (f.kind === "Sofa3Seat" || f.asset_id === "sofa_l_shape") {
      sofaAnchor = { pos: f.pos, rot_deg: f.rot_deg, depth_mm: f.depth_mm || 850 }
    } else if (f.kind === "DiningTable4" || f.asset_id === "dining_table_6") {
      diningAnchor = { pos: f.pos }
    } else if (f.kind === "BedKing" || f.kind === "BedQueen" || f.kind === "BedSingle") {
      bedAnchor = { pos: f.pos }
    }
  }

  for (const aid of kit.assetIds) {
    const item = catalog.find(c => c.id === aid)
    if (!item) continue

    const role = assetRoleGroup(aid)
    if (existingAssetIds.has(aid) || (role && existingRoles.has(role))) {
      continue
    }
    if (aid === "kitchen_sink" && existingAssetIds.has("kitchen_l_set")) {
      continue
    }

    const candidates: { pos: PtMm; rot_deg: number; score: number }[] = []

    if (item.mount === "ceiling") {
      const focal = diningAnchor?.pos || coffeeAnchor?.pos || bedAnchor?.pos || room.centroid
      candidates.push(
        { pos: { x: q50(focal.x), y: q50(focal.y) }, rot_deg: 0, score: 120 },
        { pos: { x: q50(room.centroid.x), y: q50(room.centroid.y) }, rot_deg: 0, score: 100 },
        { pos: { x: q50(room.centroid.x + 350), y: q50(room.centroid.y) }, rot_deg: 0, score: 80 },
        { pos: { x: q50(room.centroid.x - 350), y: q50(room.centroid.y) }, rot_deg: 0, score: 80 },
        { pos: { x: q50(room.centroid.x), y: q50(room.centroid.y + 350) }, rot_deg: 0, score: 80 },
        { pos: { x: q50(room.centroid.x), y: q50(room.centroid.y - 350) }, rot_deg: 0, score: 80 },
      )
    } else if (aid === "coffee_table_rug" && sofaAnchor) {
      // Semantically center coffee table & rug directly in front of the placed sofa!
      const [fx, fy] = frontVec(sofaAnchor.rot_deg)
      const dist = sofaAnchor.depth_mm * 0.5 + item.depth_mm * 0.5 + 380
      for (const extraD of [0, -100, 140, -180]) {
        const px = q50(sofaAnchor.pos.x + fx * (dist + extraD))
        const py = q50(sofaAnchor.pos.y + fy * (dist + extraD))
        candidates.push({ pos: { x: px, y: py }, rot_deg: sofaAnchor.rot_deg, score: 250 - Math.abs(extraD) * 0.2 })
      }
      candidates.push({ pos: { x: q50(room.centroid.x), y: q50(room.centroid.y) }, rot_deg: sofaAnchor.rot_deg, score: 80 })
    } else if (item.wall_snap) {
      const fracs = [0.5, 0.34, 0.66, 0.22, 0.78, 0.16, 0.84]
      const isDesk = role === "desk"
      const isTv = role === "tv"
      for (const ed of edges) {
        const pushIn = item.depth_mm * 0.5 + (item.mount === "wall" ? 110 : 140)
        for (const t of fracs) {
          const probe: PtMm = {
            x: ed.a.x + ed.ux * (ed.len * t) + ed.inX * Math.min(260, pushIn),
            y: ed.a.y + ed.uy * (ed.len * t) + ed.inY * Math.min(260, pushIn),
          }
          const snapped = snapAssetToArchitecture(curDoc, probe, item, 0)
          let score = 100 - Math.abs(t - 0.5) * 30 + Math.min(40, ed.len * 0.006)
          // Check if candidate sits in front of a window
          const candVerts = obbCornersMm(snapped.pos.x, snapped.pos.y, item.width_mm, item.depth_mm, snapped.rot_deg, 15)
          let hitsWin = false
          for (const wz of winZones) {
            if (polysOverlapSAT(candVerts, wz.corners)) { hitsWin = true; break }
          }
          if (hitsWin) {
            // Desks enjoy natural window light; tall furniture & beds strongly avoid blocking windows
            score += isDesk ? 40 : (item.height_mm > 1050 || item.mount === "wall" ? -400 : -90)
          } else if (!isDesk) {
            score += 45
          }
          // TV Console / Backdrop strongly prefers the wall OPPOSITE and facing the Sofa!
          if (isTv && sofaAnchor) {
            const [sfX, sfY] = frontVec(sofaAnchor.rot_deg)
            const [tfX, tfY] = frontVec(snapped.rot_deg)
            const opposeDot = sfX * tfX + sfY * tfY
            const toTvX = snapped.pos.x - sofaAnchor.pos.x
            const toTvY = snapped.pos.y - sofaAnchor.pos.y
            const inFrontDist = toTvX * sfX + toTvY * sfY
            if (opposeDot < -0.7 && inFrontDist > 1200) {
              const lateralOff = Math.abs(toTvX * -sfY + toTvY * sfX)
              score += 240 - Math.min(120, lateralOff * 0.08)
            } else if (opposeDot > 0.7) {
              score -= 140
            }
          }
          candidates.push({ pos: snapped.pos, rot_deg: snapped.rot_deg, score })
        }
      }
      candidates.sort((a, b) => b.score - a.score)
    } else {
      const isCornerDecor = aid === "floor_lamp" || aid === "indoor_plant" || aid === "palm_pot" || aid === "indoor_dry_garden" || aid === "garden_lamp_bollard"
      const rots = item.width_mm === item.depth_mm ? [0] : [0, 90, 180, 270]
      // Floor lamp & indoor plant look best flanking beside the sofa if present
      if (isCornerDecor && sofaAnchor) {
        const [fx, fy] = frontVec(sofaAnchor.rot_deg)
        const rx = -fy, ry = fx
        for (const side of [-1, 1]) {
          const px = q50(sofaAnchor.pos.x + rx * side * 1320 + fx * 60)
          const py = q50(sofaAnchor.pos.y + ry * side * 1320 + fy * 60)
          candidates.push({ pos: { x: px, y: py }, rot_deg: 0, score: 190 })
        }
      }
      const gridFracs = isCornerDecor
        ? [
            [0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84],
            [0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76],
            [0.5, 0.22], [0.5, 0.78], [0.22, 0.5], [0.78, 0.5],
          ]
        : [
            [0.5, 0.5], [0.5, 0.42], [0.5, 0.58], [0.42, 0.5], [0.58, 0.5],
            [0.36, 0.38], [0.64, 0.38], [0.36, 0.62], [0.64, 0.62],
            [0.5, 0.3], [0.5, 0.7], [0.3, 0.5], [0.7, 0.5],
          ]
      for (const [fx, fy] of gridFracs) {
        const px = q50(minX + (maxX - minX) * fx)
        const py = q50(minY + (maxY - minY) * fy)
        for (const rot_deg of rots) {
          candidates.push({ pos: { x: px, y: py }, rot_deg, score: 80 })
        }
      }
    }

    let placedThis = false
    for (const cand of candidates) {
      if (cand.score < -150) continue
      const inset = item.mount === "wall" ? 80 : 75
      if (!boxInsideRoomPoly(cand.pos.x, cand.pos.y, item.width_mm, item.depth_mm, cand.rot_deg, room.polygon, inset)) {
        continue
      }
      // Strictly reject ceiling lamps or decor inside stairwell void polygons
      if (stairZones.length > 0) {
        const cVerts = obbCornersMm(cand.pos.x, cand.pos.y, item.width_mm, item.depth_mm, cand.rot_deg, 10)
        if (stairZones.some(sz => polysOverlapSAT(cVerts, sz.corners))) continue
      }
      const chk = checkInteriorPlacement(curDoc, catalog, {
        x_mm: cand.pos.x,
        y_mm: cand.pos.y,
        width_mm: item.width_mm,
        depth_mm: item.depth_mm,
        height_mm: item.height_mm,
        mount_z_mm: item.mount_z_mm,
        rot_deg: cand.rot_deg,
        mount: item.mount,
        label: item.name,
      })
      if (!chk.ok) continue
      if (chk.doorWarning) continue

      const r1 = applyCmd(curDoc, {
        PlaceFixture: {
          pos: cand.pos,
          width_mm: item.width_mm,
          depth_mm: item.depth_mm,
          rot_deg: cand.rot_deg,
          label: item.name,
          kind: item.fixtureKind,
        },
      })
      if (!r1.ok || !r1.doc) continue
      let nextDoc = r1.doc
      const newFix = nextDoc.fixtures[nextDoc.fixtures.length - 1]
      if (newFix) {
        const r2 = applyCmd(nextDoc, { SetFixtureAsset: { fixture_id: newFix.id, asset_id: item.id } })
        if (r2.ok && r2.doc) nextDoc = r2.doc
      }
      curDoc = nextDoc
      existingAssetIds.add(item.id)
      if (role) existingRoles.add(role)
      if (role === "sofa") sofaAnchor = { pos: cand.pos, rot_deg: cand.rot_deg, depth_mm: item.depth_mm }
      else if (aid === "coffee_table_rug") coffeeAnchor = { pos: cand.pos }
      else if (role === "dining") diningAnchor = { pos: cand.pos }
      else if (role === "bed") bedAnchor = { pos: cand.pos }
      placed.push(item.name)
      placedThis = true
      break
    }

    if (!placedThis) {
      skipped.push(item.name)
    }
  }

  return { doc: curDoc, placed, skipped, roomCategory: kit.category }
}

/** 1-Click Auto-Furnish Whole Active Floor across all valid rooms using the chosen interior theme (#098). */
export function autoFurnishWholeHouse(
  startDoc: PlanDoc,
  rooms: RoomFace[],
  catalog: AssetCatalogItem[],
  applyCmd: (cur: PlanDoc, cmd: any) => { ok: boolean; doc?: PlanDoc },
  style: AutoFurnishStyle = "japandi",
): AutoFurnishHouseResult {
  let curDoc = structuredClone(startDoc)
  let totalPlaced = 0
  let roomsFurnished = 0
  const summary: string[] = []
  for (const rm of rooms) {
    if (rm.is_exterior || rm.floor_sku === "floor_void" || rm.area_mm2 < 2_000_000) continue
    const res = autoFurnishRoom(curDoc, rm, catalog, applyCmd, style)
    if (res.placed.length > 0) {
      curDoc = res.doc
      totalPlaced += res.placed.length
      roomsFurnished += 1
      summary.push(`${rm.name} (+${res.placed.length})`)
    }
  }
  return { doc: curDoc, totalPlaced, roomsFurnished, summary }
}
