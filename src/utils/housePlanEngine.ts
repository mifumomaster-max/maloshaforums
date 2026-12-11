export type HouseBuildStage =
  | 'foundation'
  | 'walls'
  | 'openings'
  | 'interior'
  | 'finished_roof';

export type RoofStyleKind = 'gable' | 'hip' | 'modern_flat';

export type OpeningKind = 'main_door' | 'inner_door' | 'window';

export type FurnitureKind =
  | 'sofa'
  | 'bed'
  | 'dining_table'
  | 'kitchen_counter'
  | 'toilet_bath'
  | 'tv_unit'
  | 'wardrobe';

export interface HouseWall {
  id: string;
  x1M: number;
  z1M: number;
  x2M: number;
  z2M: number;
  thicknessM: number;
  heightM: number;
  isExterior?: boolean;
}

export interface HouseOpening {
  id: string;
  kind: OpeningKind;
  xM: number;
  zM: number;
  angleDeg: number;
  widthM: number;
}

export interface HouseRoomLabel {
  id: string;
  name: string;
  xM: number;
  zM: number;
}

export interface HouseFurnitureItem {
  id: string;
  kind: FurnitureKind;
  xM: number;
  zM: number;
  rotYDeg: number;
}

export interface HousePlanState {
  plotWidthM: number;
  plotDepthM: number;
  plotSetbackM?: number;
  showPlotBoundary?: boolean;
  showDimensions?: boolean;
  stage: HouseBuildStage;
  roofStyle: RoofStyleKind;
  roofColor: string;
  wallColor: string;
  floorColor: string;
  foundationColor: string;
  showRoofIn3D: boolean;
  cutawayRoof3D: boolean;
  walls: HouseWall[];
  openings: HouseOpening[];
  rooms: HouseRoomLabel[];
  furniture: HouseFurnitureItem[];
}

export type HouseTemplatePresetId =
  | 'blank_foundation'
  | 'one_bed_modern'
  | 'two_bed_bungalow'
  | 'three_bed_family'
  | 'four_bed_villa'
  | 'five_bed_executive'
  | 'six_bed_mansion'
  | 'seven_bed_estate'
  | 'eight_bed_palace'
  | 'nine_bed_compound'
  | 'ten_bed_grand';

export interface HouseTemplatePresetMeta {
  id: HouseTemplatePresetId;
  bedrooms: number;
  labelSw: string;
  labelEn: string;
  summarySw: string;
  plotW: number;
  plotD: number;
}

export const HOUSE_TEMPLATE_PRESETS: HouseTemplatePresetMeta[] = [
  { id: 'blank_foundation', bedrooms: 0, labelSw: 'Msingi Mtupu (Chora Mwenyewe)', labelEn: 'Blank Plot (Draw Free)', summarySw: 'Frem ya Kiwanja + Msingi wazi', plotW: 16, plotD: 14 },
  { id: 'one_bed_modern', bedrooms: 1, labelSw: 'Chumba 1 (Kisasa)', labelEn: '1-Bedroom Modern', summarySw: 'Sebule, Jiko, Dining, Choo/Bafu, Dressing', plotW: 12, plotD: 11 },
  { id: 'two_bed_bungalow', bedrooms: 2, labelSw: 'Vyumba 2 (Bungalow)', labelEn: '2-Bedroom Modern', summarySw: 'Sebule, Jiko, Dining, Vyumba 2, Choo/Bafu, Dressing', plotW: 15, plotD: 12 },
  { id: 'three_bed_family', bedrooms: 3, labelSw: 'Vyumba 3 (Familia)', labelEn: '3-Bedroom Family', summarySw: 'Sebule, Dining, Jiko, Master + Dressing, Choo/Bafu', plotW: 17, plotD: 13 },
  { id: 'four_bed_villa', bedrooms: 4, labelSw: 'Vyumba 4 (Villa)', labelEn: '4-Bedroom Villa', summarySw: 'Sebule Kubwa, Dining, Jiko, Vyumba 4, Dressing, Vyoo/Bafu 2', plotW: 19, plotD: 15 },
  { id: 'five_bed_executive', bedrooms: 5, labelSw: 'Vyumba 5 (Executive)', labelEn: '5-Bedroom Executive', summarySw: 'Sebule, Dining, Jiko, Vyumba 5, Dressing Room, Vyoo/Bafu', plotW: 22, plotD: 16 },
  { id: 'six_bed_mansion', bedrooms: 6, labelSw: 'Vyumba 6 (Mansion)', labelEn: '6-Bedroom Mansion', summarySw: 'Sebule, Dining, Jiko, Vyumba 6, Master Dressing, Vyoo/Bafu', plotW: 24, plotD: 17 },
  { id: 'seven_bed_estate', bedrooms: 7, labelSw: 'Vyumba 7 (Estate)', labelEn: '7-Bedroom Estate', summarySw: 'Sebule Kubwa, Dining, Jiko, Vyumba 7, Dressing, Vyoo/Bafu', plotW: 26, plotD: 18 },
  { id: 'eight_bed_palace', bedrooms: 8, labelSw: 'Vyumba 8 (Palace)', labelEn: '8-Bedroom Palace', summarySw: 'Sebule, Dining, Jiko, Vyumba 8, Dressing Room, Vyoo/Bafu', plotW: 28, plotD: 20 },
  { id: 'nine_bed_compound', bedrooms: 9, labelSw: 'Vyumba 9 (Compound)', labelEn: '9-Bedroom Compound', summarySw: 'Sebule, Dining, Jiko, Vyumba 9, Dressing Room, Vyoo/Bafu', plotW: 30, plotD: 21 },
  { id: 'ten_bed_grand', bedrooms: 10, labelSw: 'Vyumba 10 (Grand)', labelEn: '10-Bedroom Grand', summarySw: 'Sebule, Dining, Jiko, Vyumba 10, Dressing Room, Vyoo/Bafu', plotW: 34, plotD: 22 },
];

/** Compute bounding box of exterior/interior house walls */
export function getHouseFootprintBounds(plan: HousePlanState): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  widthM: number;
  depthM: number;
} {
  if (plan.walls.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const w of plan.walls) {
      minX = Math.min(minX, w.x1M, w.x2M);
      maxX = Math.max(maxX, w.x1M, w.x2M);
      minZ = Math.min(minZ, w.z1M, w.z2M);
      maxZ = Math.max(maxZ, w.z1M, w.z2M);
    }
    if (Number.isFinite(minX) && maxX - minX >= 2 && maxZ - minZ >= 2) {
      return {
        minX,
        maxX,
        minZ,
        maxZ,
        widthM: maxX - minX,
        depthM: maxZ - minZ,
      };
    }
  }
  const margin = Math.max(0.8, Math.min(2.5, plan.plotSetbackM ?? 1.5));
  const hw = Math.max(2, plan.plotWidthM * 0.5 - margin);
  const hd = Math.max(2, plan.plotDepthM * 0.5 - margin);
  return { minX: -hw, maxX: hw, minZ: -hd, maxZ: hd, widthM: hw * 2, depthM: hd * 2 };
}

interface ModernHouseBuildSpec {
  plotW: number;
  plotD: number;
  houseW: number;
  houseD: number;
  bedrooms: number;
  roofStyle: RoofStyleKind;
  roofColor: string;
  wallColor: string;
  floorColor: string;
}

/**
 * Generates an accurate, editable modern architectural floor plan (1 to 10 bedrooms)
 * featuring Sebule (Living), Sehemu ya Kulia (Dining), Jiko (Kitchen), Choo, Bafu,
 * Dressing Room, Corridor, and Bedrooms, inside a clearly framed plot boundary.
 */
function buildModernModularHousePlan(spec: ModernHouseBuildSpec): HousePlanState {
  const { plotW, plotD, houseW, houseD, bedrooms, roofStyle, roofColor, wallColor, floorColor } = spec;
  const xL = -houseW / 2;
  const xR = houseW / 2;
  const zT = -houseD / 2;
  const zB = houseD / 2;

  const walls: HouseWall[] = [];
  const openings: HouseOpening[] = [];
  const rooms: HouseRoomLabel[] = [];
  const furniture: HouseFurnitureItem[] = [];

  let wid = 1;
  let oid = 1;
  let rid = 1;
  let fid = 1;

  const addWall = (x1: number, z1: number, x2: number, z2: number, ext = false) => {
    const r = (v: number) => Math.round(v * 4) / 4;
    walls.push({
      id: `w_${wid++}`,
      x1M: r(x1),
      z1M: r(z1),
      x2M: r(x2),
      z2M: r(z2),
      thicknessM: ext ? 0.24 : 0.16,
      heightM: 3.1,
      isExterior: ext,
    });
  };

  const addOpen = (kind: OpeningKind, x: number, z: number, angleDeg = 0, widthM?: number) => {
    openings.push({
      id: `o_${oid++}`,
      kind,
      xM: Math.round(x * 4) / 4,
      zM: Math.round(z * 4) / 4,
      angleDeg,
      widthM: widthM ?? (kind === 'main_door' ? 1.3 : kind === 'inner_door' ? 0.9 : 1.5),
    });
  };

  const addRoom = (name: string, x: number, z: number) => {
    rooms.push({ id: `r_${rid++}`, name, xM: Number(x.toFixed(2)), zM: Number(z.toFixed(2)) });
  };

  const addFurn = (kind: FurnitureKind, x: number, z: number, rotYDeg = 0) => {
    furniture.push({
      id: `f_${fid++}`,
      kind,
      xM: Number(x.toFixed(2)),
      zM: Number(z.toFixed(2)),
      rotYDeg,
    });
  };

  // Exterior perimeter walls
  addWall(xL, zT, xR, zT, true);
  addWall(xR, zT, xR, zB, true);
  addWall(xR, zB, xL, zB, true);
  addWall(xL, zB, xL, zT, true);

  if (bedrooms === 1) {
    // 1-Bedroom Modern Compact Villa: Left = Sebule + Sehemu ya Kulia + Jiko | Right = Chumba 1, Dressing Room, Choo & Bafu
    const splitX = 0;
    const zLivingKitchen = -0.5;
    const zBedBottom = 0.5;
    const zBathDressingX = 2.25;

    addWall(splitX, zT, splitX, zB);
    addWall(xL, zLivingKitchen, splitX, zLivingKitchen);
    addWall(splitX, zBedBottom, xR, zBedBottom);
    addWall(zBathDressingX, zBedBottom, zBathDressingX, zB);

    addOpen('main_door', xL + (splitX - xL) * 0.5, zB, 0);
    addOpen('inner_door', splitX, zB - 1.6, 90);
    addOpen('inner_door', splitX, zLivingKitchen - 1.6, 90);
    addOpen('inner_door', xL + (splitX - xL) * 0.5, zLivingKitchen, 0);
    addOpen('inner_door', splitX + 1.1, zBedBottom, 0);
    addOpen('inner_door', zBathDressingX, zBedBottom + 1.4, 90);
    addOpen('window', xL, 1.5, 90);
    addOpen('window', xR, -1.5, 90);
    addOpen('window', splitX + 2.2, zT, 0);
    addOpen('window', xL + 2.0, zT, 0);

    addRoom('Sebule', (xL + splitX) / 2, (zLivingKitchen + zB) / 2);
    addRoom('Jiko & Sehemu ya Kulia', (xL + splitX) / 2, (zT + zLivingKitchen) / 2);
    addRoom('Chumba 1 (Master)', (splitX + xR) / 2, (zT + zBedBottom) / 2);
    addRoom('Dressing Room', (splitX + zBathDressingX) / 2, (zBedBottom + zB) / 2);
    addRoom('Choo & Bafu', (zBathDressingX + xR) / 2, (zBedBottom + zB) / 2);

    addFurn('sofa', xL + 1.4, 1.8, 90);
    addFurn('tv_unit', splitX - 0.7, 1.8, -90);
    addFurn('kitchen_counter', xL + 1.5, zT + 0.9, 0);
    addFurn('dining_table', splitX - 1.4, zT + 2.0, 0);
    addFurn('bed', splitX + 2.4, zT + 1.7, 0);
    addFurn('wardrobe', splitX + 1.1, zB - 0.7, 0);
    addFurn('toilet_bath', xR - 1.0, zB - 0.9, 0);

    return {
      plotWidthM: plotW,
      plotDepthM: plotD,
      plotSetbackM: 1.5,
      showPlotBoundary: true,
      showDimensions: true,
      stage: 'finished_roof',
      roofStyle,
      roofColor,
      wallColor,
      floorColor,
      foundationColor: '#64748B',
      showRoofIn3D: true,
      cutawayRoof3D: false,
      walls,
      openings,
      rooms,
      furniture,
    };
  }

  // Modular 2..10 bedroom modern architectural layout:
  // Top Social Spine OR Left Social Wing + Central Corridor + Right/Top/Bottom Bedrooms + Dressing Room + Choo & Bafu
  // Let's divide nicely:
  // - West Wing (Left ~38% of houseW): Front = Sebule, Middle = Sehemu ya Kulia (Dining), Back = Jiko + Store/Choo cha Wageni
  // - East / Central Wing (Remaining width): Central horizontal corridor splitting Top Row of rooms and Bottom Row of rooms!
  //   Inside East Wing: we always reserve 2 dedicated modern utility bays for Dressing Room + Choo & Bafu (or split bath/toilet),
  //   plus exact slots for `bedrooms` bedrooms!

  const socialW = Math.max(4.5, Math.min(7.5, Math.round(houseW * 0.34 * 2) / 2));
  const spineX = xL + socialW;
  const wingW = xR - spineX;

  // Divide West Wing (Social Zone: Back = Jiko, Middle = Sehemu ya Kulia, Front = Sebule)
  const zJiko = zT + houseD * 0.32;
  const zDining = zT + houseD * 0.60;
  addWall(spineX, zT, spineX, zB);
  addWall(xL, zJiko, spineX, zJiko);
  addWall(xL, zDining, spineX, zDining);

  // Main Entrance on Front (zB) into Sebule
  addOpen('main_door', (xL + spineX) * 0.5, zB, 0, 1.35);
  addOpen('inner_door', (xL + spineX) * 0.5, zDining, 0, 1.1);
  addOpen('inner_door', (xL + spineX) * 0.5, zJiko, 0, 0.95);
  addOpen('window', xL, (zDining + zB) * 0.5, 90, 1.8);
  addOpen('window', xL, (zJiko + zDining) * 0.5, 90, 1.5);
  addOpen('window', xL, (zT + zJiko) * 0.5, 90, 1.4);
  addOpen('window', (xL + spineX) * 0.5, zT, 0, 1.5);

  addRoom('Sebule', (xL + spineX) * 0.5, (zDining + zB) * 0.5);
  addRoom('Sehemu ya Kulia', (xL + spineX) * 0.5, (zJiko + zDining) * 0.5);
  addRoom('Jiko', (xL + spineX) * 0.5, (zT + zJiko) * 0.5);

  addFurn('sofa', xL + 1.3, (zDining + zB) * 0.5, 90);
  addFurn('tv_unit', spineX - 0.7, (zDining + zB) * 0.5, -90);
  addFurn('dining_table', (xL + spineX) * 0.5, (zJiko + zDining) * 0.5, 0);
  addFurn('kitchen_counter', xL + 1.5, zT + 0.8, 0);

  // Corridor across East Wing
  const corrHalf = 0.75;
  const zCorrT = -corrHalf;
  const zCorrB = corrHalf;

  // East Wing partitions: corridor connects through spineX around y=0
  addOpen('inner_door', spineX, 0, 90, 1.15);

  // Total bays needed in East Wing: `bedrooms` bedrooms + 2 service bays (Dressing Room + Choo & Bafu)
  // For >= 6 bedrooms, add a 2nd Choo & Bafu bay so plans look balanced and realistic!
  const extraBathBays = bedrooms >= 6 ? 1 : 0;
  const totalSlots = bedrooms + 2 + extraBathBays;
  const topSlots = Math.ceil(totalSlots / 2);
  const botSlots = Math.floor(totalSlots / 2);

  // Draw corridor top & bottom walls across wing (with end cap or rooms touching xR)
  addWall(spineX, zCorrT, xR, zCorrT);
  addWall(spineX, zCorrB, xR, zCorrB);

  const buildRow = (count: number, zEdge: number, zHall: number, isTop: boolean) => {
    const slotW = wingW / Math.max(1, count);
    const items: { cx: number; cz: number; w: number; xStart: number; xEnd: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      const sx = spineX + i * slotW;
      const ex = spineX + (i + 1) * slotW;
      if (i > 0) {
        addWall(sx, isTop ? zEdge : zHall, sx, isTop ? zHall : zEdge);
      }
      addOpen('inner_door', (sx + ex) * 0.5, zHall, 0, 0.9);
      addOpen('window', (sx + ex) * 0.5, zEdge, 0, Math.min(1.5, slotW * 0.45));
      items.push({ cx: (sx + ex) * 0.5, cz: (zEdge + zHall) * 0.5, w: slotW, xStart: sx, xEnd: ex });
    }
    return items;
  };

  const topBays = buildRow(topSlots, zT, zCorrT, true);
  const botBays = buildRow(botSlots, zB, zCorrB, false);

  // Assign labels & furniture cleanly:
  // First top bay = Master Bedroom, second top bay = Dressing Room, last top bay = Choo & Bafu
  // Remaining bays = Chumba 2 .. Chumba N (and if extraBathBays, assign last bottom bay as Choo & Bafu 2)
  const orderedBays = [...topBays, ...botBays];
  let roomCursor = 0;

  // Bay 0: Master Bedroom (Chumba 1)
  if (orderedBays[roomCursor]) {
    const b = orderedBays[roomCursor++];
    addRoom(bedrooms >= 3 ? 'Chumba 1 (Master)' : 'Chumba 1', b.cx, b.cz);
    addFurn('bed', b.cx, b.cz, 0);
  }
  // Bay 1: Dressing Room adjacent to Master!
  if (orderedBays[roomCursor]) {
    const b = orderedBays[roomCursor++];
    addRoom('Dressing Room', b.cx, b.cz);
    addFurn('wardrobe', b.cx, b.cz - 0.8, 0);
  }
  // Bay 2: Choo & Bafu
  if (orderedBays[roomCursor]) {
    const b = orderedBays[roomCursor++];
    addRoom('Choo & Bafu', b.cx, b.cz);
    addFurn('toilet_bath', b.cx, b.cz, 0);
  }
  // If extraBathBays, allocate one more Choo & Bafu near the end
  let assignedBath2 = false;
  let bedroomNum = 2;
  while (roomCursor < orderedBays.length) {
    const b = orderedBays[roomCursor++];
    if (extraBathBays > 0 && !assignedBath2 && roomCursor === orderedBays.length) {
      assignedBath2 = true;
      addRoom('Choo & Bafu 2', b.cx, b.cz);
      addFurn('toilet_bath', b.cx, b.cz, 180);
    } else {
      addRoom(`Chumba ${bedroomNum++}`, b.cx, b.cz);
      addFurn('bed', b.cx, b.cz, bedroomNum % 2 === 0 ? 180 : 0);
    }
  }

  // Extra side window on right facade
  addOpen('window', xR, 0, 90, 1.2);
  addRoom('Korido', spineX + wingW * 0.5, 0);

  return {
    plotWidthM: plotW,
    plotDepthM: plotD,
    plotSetbackM: 1.5,
    showPlotBoundary: true,
    showDimensions: true,
    stage: 'finished_roof',
    roofStyle,
    roofColor,
    wallColor,
    floorColor,
    foundationColor: '#64748B',
    showRoofIn3D: true,
    cutawayRoof3D: false,
    walls,
    openings,
    rooms,
    furniture,
  };
}

export function createHousePlanPreset(preset: HouseTemplatePresetId): HousePlanState {
  switch (preset) {
    case 'blank_foundation':
      return {
        plotWidthM: 16,
        plotDepthM: 14,
        plotSetbackM: 1.5,
        showPlotBoundary: true,
        showDimensions: true,
        stage: 'foundation',
        roofStyle: 'hip',
        roofColor: '#B91C1C',
        wallColor: '#F8FAFC',
        floorColor: '#E2E8F0',
        foundationColor: '#64748B',
        showRoofIn3D: true,
        cutawayRoof3D: false,
        walls: [
          { id: 'w_ext_t', x1M: -6, z1M: -5, x2M: 6, z2M: -5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
          { id: 'w_ext_r', x1M: 6, z1M: -5, x2M: 6, z2M: 5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
          { id: 'w_ext_b', x1M: 6, z1M: 5, x2M: -6, z2M: 5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
          { id: 'w_ext_l', x1M: -6, z1M: 5, x2M: -6, z2M: -5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
        ],
        openings: [{ id: 'op_main', kind: 'main_door', xM: 0, zM: 5, angleDeg: 0, widthM: 1.3 }],
        rooms: [{ id: 'rm_1', name: 'Msingi Wazi (Chora Kuta Ndani)', xM: 0, zM: 0 }],
        furniture: [],
      };
    case 'one_bed_modern':
      return buildModernModularHousePlan({ plotW: 12, plotD: 11, houseW: 9, houseD: 8, bedrooms: 1, roofStyle: 'hip', roofColor: '#0F766E', wallColor: '#F8FAFC', floorColor: '#EADBC8' });
    case 'two_bed_bungalow':
      return buildModernModularHousePlan({ plotW: 15, plotD: 12, houseW: 12, houseD: 9, bedrooms: 2, roofStyle: 'gable', roofColor: '#1D4ED8', wallColor: '#FFFBEB', floorColor: '#E7D8C5' });
    case 'three_bed_family':
      return buildModernModularHousePlan({ plotW: 17, plotD: 13, houseW: 14, houseD: 10, bedrooms: 3, roofStyle: 'hip', roofColor: '#B91C1C', wallColor: '#F8FAFC', floorColor: '#EADBC8' });
    case 'four_bed_villa':
      return buildModernModularHousePlan({ plotW: 19, plotD: 15, houseW: 16, houseD: 11.5, bedrooms: 4, roofStyle: 'hip', roofColor: '#7C2D12', wallColor: '#FFFBEB', floorColor: '#E8DAC6' });
    case 'five_bed_executive':
      return buildModernModularHousePlan({ plotW: 22, plotD: 16, houseW: 18.5, houseD: 12.5, bedrooms: 5, roofStyle: 'hip', roofColor: '#1E3A8A', wallColor: '#F8FAFC', floorColor: '#E5D5C3' });
    case 'six_bed_mansion':
      return buildModernModularHousePlan({ plotW: 24, plotD: 17, houseW: 20.5, houseD: 13.5, bedrooms: 6, roofStyle: 'gable', roofColor: '#991B1B', wallColor: '#FFFBEB', floorColor: '#EADBC8' });
    case 'seven_bed_estate':
      return buildModernModularHousePlan({ plotW: 26, plotD: 18, houseW: 22.5, houseD: 14.5, bedrooms: 7, roofStyle: 'hip', roofColor: '#155E75', wallColor: '#F8FAFC', floorColor: '#E7D8C5' });
    case 'eight_bed_palace':
      return buildModernModularHousePlan({ plotW: 28, plotD: 20, houseW: 24.5, houseD: 16, bedrooms: 8, roofStyle: 'hip', roofColor: '#7E22CE', wallColor: '#FFFBEB', floorColor: '#EADBC8' });
    case 'nine_bed_compound':
      return buildModernModularHousePlan({ plotW: 30, plotD: 21, houseW: 26.5, houseD: 17, bedrooms: 9, roofStyle: 'modern_flat', roofColor: '#334155', wallColor: '#F8FAFC', floorColor: '#E2E8F0' });
    case 'ten_bed_grand':
      return buildModernModularHousePlan({ plotW: 34, plotD: 22, houseW: 30, houseD: 18, bedrooms: 10, roofStyle: 'hip', roofColor: '#991B1B', wallColor: '#FFFBEB', floorColor: '#EADBC8' });
  }
}

/** Snap pointer coordinates to nearest existing wall corner/endpoint first, else 0.25m architectural grid */
export function snapHouseMetersToEndpoints(
  rawXM: number,
  rawZM: number,
  walls: HouseWall[],
  snapRadiusM = 0.55
): { xM: number; zM: number; snappedToNode: boolean } {
  let bestDist = snapRadiusM;
  let bestX = Math.round(rawXM * 4) / 4;
  let bestZ = Math.round(rawZM * 4) / 4;
  let snapped = false;

  for (const w of walls) {
    const d1 = Math.hypot(rawXM - w.x1M, rawZM - w.z1M);
    if (d1 < bestDist) {
      bestDist = d1;
      bestX = w.x1M;
      bestZ = w.z1M;
      snapped = true;
    }
    const d2 = Math.hypot(rawXM - w.x2M, rawZM - w.z2M);
    if (d2 < bestDist) {
      bestDist = d2;
      bestX = w.x2M;
      bestZ = w.z2M;
      snapped = true;
    }
  }
  return { xM: bestX, zM: bestZ, snappedToNode: snapped };
}

/** Convert Canvas pixel coordinates <-> House Plan meters centered at plot origin */
export function canvasPtToHouseMeters(
  px: number,
  py: number,
  canvasW: number,
  canvasH: number,
  plan: HousePlanState
): { xM: number; zM: number; rawXM: number; rawZM: number } {
  const margin = Math.min(canvasW, canvasH) * 0.1;
  const usableW = canvasW - margin * 2;
  const usableH = canvasH - margin * 2;
  const scale = Math.min(usableW / Math.max(4, plan.plotWidthM), usableH / Math.max(4, plan.plotDepthM));
  const snap = 0.25;
  const rawX = (px - canvasW * 0.5) / scale;
  const rawZ = (py - canvasH * 0.5) / scale;
  return {
    xM: Math.round(rawX / snap) * snap,
    zM: Math.round(rawZ / snap) * snap,
    rawXM: rawX,
    rawZM: rawZ,
  };
}

export function houseMetersToCanvasPt(
  xM: number,
  zM: number,
  canvasW: number,
  canvasH: number,
  plan: HousePlanState
): { x: number; y: number; pxPerMeter: number } {
  const margin = Math.min(canvasW, canvasH) * 0.1;
  const usableW = canvasW - margin * 2;
  const usableH = canvasH - margin * 2;
  const scale = Math.min(usableW / Math.max(4, plan.plotWidthM), usableH / Math.max(4, plan.plotDepthM));
  return {
    x: canvasW * 0.5 + xM * scale,
    y: canvasH * 0.5 + zM * scale,
    pxPerMeter: scale,
  };
}

/** Hit test distance from point (px, py) to segment (ax, ay)-(bx, by) in meters */
export function distPointToSegmentM(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Draw clean 2D Architectural Blueprint (Plot Boundary -> Foundation -> Walls -> Openings -> Furniture -> Labels) */
export function renderHousePlan2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: HousePlanState,
  forExport: boolean
) {
  ctx.save();
  const origin = houseMetersToCanvasPt(0, 0, w, h, plan);
  const pxM = origin.pxPerMeter;
  const showDims = plan.showDimensions !== false;
  const showPlot = plan.showPlotBoundary !== false;

  const plotPxW = plan.plotWidthM * pxM;
  const plotPxD = plan.plotDepthM * pxM;
  const plotLeft = origin.x - plotPxW / 2;
  const plotTop = origin.y - plotPxD / 2;

  // 1. Blueprint Plot Grid
  if (!forExport) {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.14)';
    ctx.lineWidth = 1;
    const halfM = Math.ceil(plan.plotWidthM / 2) + 2;
    const halfD = Math.ceil(plan.plotDepthM / 2) + 2;
    for (let mx = -halfM; mx <= halfM; mx += 1) {
      const gx = origin.x + mx * pxM;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let mz = -halfD; mz <= halfD; mz += 1) {
      const gy = origin.y + mz * pxM;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
  }

  // 1b. Plot Boundary Frame ("Frem ya Kiwanja") showing exactly where the plot ends
  if (showPlot) {
    ctx.save();
    ctx.fillStyle = 'rgba(220, 252, 231, 0.36)';
    ctx.fillRect(plotLeft, plotTop, plotPxW, plotPxD);

    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 5, 3, 5]);
    ctx.strokeRect(plotLeft, plotTop, plotPxW, plotPxD);
    ctx.setLineDash([]);

    // Corner surveyor pegs (Beacons)
    const corners: [number, number][] = [
      [plotLeft, plotTop],
      [plotLeft + plotPxW, plotTop],
      [plotLeft + plotPxW, plotTop + plotPxD],
      [plotLeft, plotTop + plotPxD],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#14532D';
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MPAKA WA KIWANJA', plotLeft + 10, plotTop + 16);
    ctx.restore();
  }

  // House Concrete Foundation / Slab Footprint inside Plot Boundary
  const bounds = getHouseFootprintBounds(plan);
  const apronM = 0.45;
  const fLeft = origin.x + (bounds.minX - apronM) * pxM;
  const fTop = origin.y + (bounds.minZ - apronM) * pxM;
  const fW = (bounds.widthM + apronM * 2) * pxM;
  const fD = (bounds.depthM + apronM * 2) * pxM;

  ctx.fillStyle = plan.stage === 'foundation' ? '#CBD5E1' : plan.floorColor;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.2;
  ctx.setLineDash(plan.stage === 'foundation' ? [10, 6] : []);
  ctx.fillRect(fLeft, fTop, fW, fD);
  ctx.strokeRect(fLeft, fTop, fW, fD);
  ctx.setLineDash([]);

  // Dimensions Annotation (Plot + Building Size, toggleable across all stages including Foundation!)
  if (showDims) {
    ctx.save();
    ctx.fillStyle = '#0E2640';
    ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `Kiwanja: ${plan.plotWidthM}m × ${plan.plotDepthM}m  |  Jengo: ${bounds.widthM.toFixed(1)}m × ${bounds.depthM.toFixed(1)}m`,
      origin.x,
      Math.max(18, plotTop - 12)
    );
    ctx.restore();
  }

  // 2. Foundation Footings (Stage 1: Msingi) OR Full Walls (Stage >= walls)
  for (const wall of plan.walls) {
    const a = houseMetersToCanvasPt(wall.x1M, wall.z1M, w, h, plan);
    const b = houseMetersToCanvasPt(wall.x2M, wall.z2M, w, h, plan);
    ctx.save();

    if (plan.stage === 'foundation') {
      // Draw footing trench lines & foundation corners clearly so Msingi stage is editable + measurable
      ctx.strokeStyle = '#334155';
      ctx.lineCap = 'square';
      ctx.lineWidth = Math.max(7, (wall.thicknessM + 0.14) * pxM);
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = '#0F172A';
      ctx.lineCap = 'square';
      ctx.lineWidth = Math.max(7, wall.thicknessM * pxM);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = wall.isExterior ? '#334155' : '#64748B';
      ctx.lineWidth = Math.max(3.5, wall.thicknessM * pxM * 0.52);
      ctx.stroke();
    }

    // Wall length label (toggled via showDims across ALL stages including Msingi!)
    if (showDims) {
      const lenM = Math.hypot(wall.x2M - wall.x1M, wall.z2M - wall.z1M);
      if (lenM >= 1.0) {
        ctx.fillStyle = '#0369A1';
        ctx.font = '800 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${lenM.toFixed(1)}m`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 7);
      }
    }

    // Snap corner nodes (Editor only) so users can join walls accurately
    if (!forExport) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.6;
      for (const pt of [a, b]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Doors & Windows (if stage >= openings)
  if (
    plan.stage === 'openings' ||
    plan.stage === 'interior' ||
    plan.stage === 'finished_roof'
  ) {
    for (const op of plan.openings) {
      const p = houseMetersToCanvasPt(op.xM, op.zM, w, h, plan);
      const pw = op.widthM * pxM;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((op.angleDeg * Math.PI) / 180);
      if (op.kind === 'window') {
        ctx.fillStyle = '#BAE6FD';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-pw / 2, -5, pw, 10);
        ctx.strokeRect(-pw / 2, -5, pw, 10);
      } else {
        ctx.fillStyle = op.kind === 'main_door' ? '#F59E0B' : '#D97706';
        ctx.fillRect(-pw / 2, -4.5, pw, 9);
        ctx.strokeStyle = '#9A3412';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-pw / 2, 0, pw, 0, Math.PI * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Interior Furniture & Rooms (if stage >= interior)
  if (plan.stage === 'interior' || plan.stage === 'finished_roof') {
    for (const item of plan.furniture) {
      const p = houseMetersToCanvasPt(item.xM, item.zM, w, h, plan);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((item.rotYDeg * Math.PI) / 180);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1.6;
      if (item.kind === 'bed') {
        ctx.fillStyle = '#DBEAFE';
        ctx.fillRect(-0.75 * pxM, -0.9 * pxM, 1.5 * pxM, 1.8 * pxM);
        ctx.strokeRect(-0.75 * pxM, -0.9 * pxM, 1.5 * pxM, 1.8 * pxM);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-0.6 * pxM, -0.8 * pxM, 0.52 * pxM, 0.34 * pxM);
        ctx.fillRect(0.08 * pxM, -0.8 * pxM, 0.52 * pxM, 0.34 * pxM);
      } else if (item.kind === 'sofa') {
        ctx.fillStyle = '#FDE68A';
        ctx.fillRect(-0.95 * pxM, -0.4 * pxM, 1.9 * pxM, 0.8 * pxM);
        ctx.strokeRect(-0.95 * pxM, -0.4 * pxM, 1.9 * pxM, 0.8 * pxM);
      } else if (item.kind === 'dining_table') {
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(0, 0, 0.58 * pxM, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (item.kind === 'kitchen_counter') {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(-1.05 * pxM, -0.32 * pxM, 2.1 * pxM, 0.64 * pxM);
        ctx.strokeRect(-1.05 * pxM, -0.32 * pxM, 2.1 * pxM, 0.64 * pxM);
      } else if (item.kind === 'toilet_bath') {
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(-0.65 * pxM, -0.35 * pxM, 1.3 * pxM, 0.7 * pxM);
        ctx.strokeRect(-0.65 * pxM, -0.35 * pxM, 1.3 * pxM, 0.7 * pxM);
      } else if (item.kind === 'wardrobe') {
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-0.85 * pxM, -0.28 * pxM, 1.7 * pxM, 0.56 * pxM);
        ctx.strokeRect(-0.85 * pxM, -0.28 * pxM, 1.7 * pxM, 0.56 * pxM);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(-0.7 * pxM, -0.22 * pxM, 1.4 * pxM, 0.44 * pxM);
        ctx.strokeRect(-0.7 * pxM, -0.22 * pxM, 1.4 * pxM, 0.44 * pxM);
      }
      ctx.restore();
    }
  }

  // Room Labels (auto-scaled so 8–10 bedroom plans stay crisp and legible)
  const labelFontPx = plan.rooms.length > 9 ? 11 : plan.rooms.length > 6 ? 12 : 13;
  for (const rm of plan.rooms) {
    const p = houseMetersToCanvasPt(rm.xM, rm.zM, w, h, plan);
    ctx.save();
    ctx.font = `800 ${labelFontPx}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    const tw = ctx.measureText(rm.name).width + 10;
    ctx.fillRect(p.x - tw / 2, p.y - 10, tw, 20);
    ctx.fillStyle = '#0E2640';
    ctx.fillText(rm.name, p.x, p.y);
    ctx.restore();
  }

  ctx.restore();
}
