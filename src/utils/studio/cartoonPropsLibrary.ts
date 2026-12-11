import type { StudioTextObject, StudioVectorObject } from './studioTypes';

export interface CartoonPropSpec {
  id: string;
  labelSw: string;
  labelEn: string;
  category: 'satire' | 'accessories' | 'scene' | 'comic';
}

export const CARTOON_PROPS_CATALOG: CartoonPropSpec[] = [
  { id: 'satire_banner_label', labelSw: 'Kibao Chekundu + Mshale', labelEn: 'Red Satire Banner + Arrow', category: 'satire' },
  { id: 'handcuffs', labelSw: 'Pingu (Handcuffs)', labelEn: 'Handcuffs', category: 'satire' },
  { id: 'flying_money', labelSw: 'Pesa Zinazoruka', labelEn: 'Flying Banknotes', category: 'satire' },
  { id: 'red_tie', labelSw: 'Tai ya Mamlaka', labelEn: 'Power Tie', category: 'accessories' },
  { id: 'wooden_chair', labelSw: 'Kiti cha Mamlaka', labelEn: 'Wooden Chair', category: 'scene' },
  { id: 'briefcase', labelSw: 'Sanduku la Fedha', labelEn: 'Cash Briefcase', category: 'satire' },
  { id: 'megaphone', labelSw: 'Kipaza Sauti', labelEn: 'Megaphone', category: 'satire' },
  { id: 'crown', labelSw: 'Taji / Crown', labelEn: 'Gold Crown', category: 'accessories' },
  { id: 'sunglasses', labelSw: 'Miwani Nyeusi', labelEn: 'Dark Sunglasses', category: 'accessories' },
  { id: 'sword', labelSw: 'Upanga (Fantasy)', labelEn: 'Fantasy Sword', category: 'comic' },
  { id: 'dust_cloud', labelSw: 'Wingu la Vumbi', labelEn: 'Comic Dust Cloud', category: 'comic' },
  { id: 'starburst_sfx', labelSw: 'Mlipuko wa Mchoro', labelEn: 'Action Starburst', category: 'comic' },
];

export function instantiateCartoonProp(
  propId: string,
  layerId: string,
  textLayerId: string,
  cx: number,
  cy: number,
  customLabelText?: string
): { vectors: StudioVectorObject[]; texts: StudioTextObject[] } {
  const uid = () => `prop_${propId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const grp = `grp_${propId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

  if (propId === 'satire_banner_label') {
    const label = (customLabelText || 'MKOSOAJI').trim();
    const boxW = Math.max(150, label.length * 16 + 34);
    const boxH = 44;
    const vectors: StudioVectorObject[] = [
      {
        id: uid(),
        layerId,
        groupId: grp,
        name: 'Satire Label Box',
        closed: true,
        nodes: [
          { x: cx - boxW * 0.5, y: cy - boxH * 0.5 },
          { x: cx + boxW * 0.5, y: cy - boxH * 0.5 },
          { x: cx + boxW * 0.5, y: cy + boxH * 0.5 },
          { x: cx - boxW * 0.5, y: cy + boxH * 0.5 },
        ],
        strokeColor: '#FFFFFF',
        strokeWidth: 3,
        strokeOpacity: 1,
        fillType: 'solid',
        fillColor: '#DC2626',
        opacity: 1,
        rotationDeg: 0,
      },
      {
        id: uid(),
        layerId,
        groupId: grp,
        name: 'Pointer Arrow',
        closed: true,
        nodes: [
          { x: cx - 5, y: cy - boxH * 0.5 - 4 },
          { x: cx + 10, y: cy - boxH * 0.5 - 52 },
          { x: cx + 24, y: cy - boxH * 0.5 - 42 },
          { x: cx + 22, y: cy - boxH * 0.5 - 78 },
          { x: cx - 10, y: cy - boxH * 0.5 - 60 },
          { x: cx + 2, y: cy - boxH * 0.5 - 55 },
          { x: cx - 14, y: cy - boxH * 0.5 - 4 },
        ],
        strokeColor: '#FFFFFF',
        strokeWidth: 2,
        strokeOpacity: 1,
        fillType: 'solid',
        fillColor: '#EF4444',
        opacity: 1,
        rotationDeg: 0,
      },
    ];
    const texts: StudioTextObject[] = [
      {
        id: uid(),
        layerId: textLayerId,
        groupId: grp,
        text: label,
        x: cx,
        y: cy + 8,
        width: boxW,
        fontFamily: 'Anton',
        fontSize: 26,
        fontWeight: 800,
        italic: false,
        letterSpacing: 1.5,
        lineHeight: 1.1,
        align: 'center',
        color: '#FFFFFF',
        strokeColor: '#7F1D1D',
        strokeWidth: 1.5,
        shadowColor: 'rgba(0,0,0,0.4)',
        shadowBlur: 2,
        shadowOffsetX: 1,
        shadowOffsetY: 1,
        rotationDeg: 0,
        opacity: 1,
        pathMode: 'straight',
        curveStrength: 0,
        extrudeDepth: 0,
        extrudeColor: '#000000',
      },
    ];
    return { vectors, texts };
  }

  if (propId === 'handcuffs') {
    const mkCuff = (ox: number, oy: number, r: number): StudioVectorObject => ({
      id: uid(),
      layerId,
      groupId: grp,
      name: 'Cuff Ring',
      closed: true,
      nodes: [
        { x: ox, y: oy - r, inX: ox - r * 0.55, inY: oy - r, outX: ox + r * 0.55, outY: oy - r, smooth: true },
        { x: ox + r, y: oy, inX: ox + r, inY: oy - r * 0.55, outX: ox + r, outY: oy + r * 0.55, smooth: true },
        { x: ox, y: oy + r, inX: ox + r * 0.55, inY: oy + r, outX: ox - r * 0.55, outY: oy + r, smooth: true },
        { x: ox - r, y: oy, inX: ox - r, inY: oy + r * 0.55, outX: ox - r, outY: oy - r * 0.55, smooth: true },
      ],
      strokeColor: '#0F172A',
      strokeWidth: 8,
      strokeOpacity: 1,
      fillType: 'none',
      fillColor: '#CBD5E1',
      opacity: 1,
      rotationDeg: 0,
    });
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Cuff Chain',
          closed: false,
          nodes: [
            { x: cx - 34, y: cy + 20 },
            { x: cx - 10, y: cy + 2 },
            { x: cx + 10, y: cy - 12 },
            { x: cx + 34, y: cy - 28 },
          ],
          strokeColor: '#334155',
          strokeWidth: 6,
          strokeOpacity: 1,
          strokeDash: [8, 6],
          fillType: 'none',
          fillColor: 'transparent',
          opacity: 1,
          rotationDeg: 0,
        },
        mkCuff(cx - 56, cy + 36, 28),
        mkCuff(cx + 56, cy - 44, 28),
      ],
      texts: [],
    };
  }

  if (propId === 'flying_money') {
    const bills: StudioVectorObject[] = [-1, 0, 1].map((idx) => {
      const bx = cx + idx * 54;
      const by = cy + (idx % 2 === 0 ? -18 : 16);
      return {
        id: uid(),
        layerId,
        groupId: grp,
        name: `Banknote #${idx + 2}`,
        closed: true,
        nodes: [
          { x: bx - 32, y: by - 16 },
          { x: bx + 32, y: by - 22, inX: bx, inY: by - 8, outX: bx + 20, outY: by - 20 },
          { x: bx + 34, y: by + 16 },
          { x: bx - 30, y: by + 22, inX: bx, inY: by + 8, outX: bx - 18, outY: by + 20 },
        ],
        strokeColor: '#14532D',
        strokeWidth: 3,
        strokeOpacity: 1,
        fillType: 'solid',
        fillColor: '#86EFAC',
        opacity: 1,
        rotationDeg: idx * 18 - 12,
      };
    });
    return { vectors: bills, texts: [] };
  }

  if (propId === 'red_tie') {
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          name: 'Red Power Tie',
          closed: true,
          nodes: [
            { x: cx - 12, y: cy - 72 },
            { x: cx + 12, y: cy - 72 },
            { x: cx + 8, y: cy - 52 },
            { x: cx + 20, y: cy + 54 },
            { x: cx, y: cy + 82 },
            { x: cx - 20, y: cy + 54 },
            { x: cx - 8, y: cy - 52 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 4,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#DC2626',
          opacity: 1,
          rotationDeg: 0,
        },
      ],
      texts: [],
    };
  }

  if (propId === 'wooden_chair') {
    const col = '#92400E';
    const mkBar = (x1: number, y1: number, x2: number, y2: number): StudioVectorObject => ({
      id: uid(),
      layerId,
      groupId: grp,
      name: 'Chair Frame',
      closed: true,
      nodes: [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: x2, y: y2 },
        { x: x1, y: y2 },
      ],
      strokeColor: '#0F172A',
      strokeWidth: 4,
      strokeOpacity: 1,
      fillType: 'solid',
      fillColor: col,
      opacity: 1,
      rotationDeg: 0,
    });
    return {
      vectors: [
        mkBar(cx - 72, cy - 110, cx - 54, cy + 110),
        mkBar(cx + 54, cy + 20, cx + 72, cy + 110),
        mkBar(cx - 72, cy + 18, cx + 76, cy + 36),
        mkBar(cx - 72, cy - 108, cx - 52, cy - 30),
      ],
      texts: [],
    };
  }

  if (propId === 'briefcase') {
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Briefcase Handle',
          closed: false,
          nodes: [
            { x: cx - 26, y: cy - 38 },
            { x: cx - 26, y: cy - 58 },
            { x: cx + 26, y: cy - 58 },
            { x: cx + 26, y: cy - 38 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 6,
          strokeOpacity: 1,
          fillType: 'none',
          fillColor: 'transparent',
          opacity: 1,
          rotationDeg: 0,
        },
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Briefcase Body',
          closed: true,
          nodes: [
            { x: cx - 64, y: cy - 38 },
            { x: cx + 64, y: cy - 38 },
            { x: cx + 64, y: cy + 44 },
            { x: cx - 64, y: cy + 44 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 5,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#78350F',
          opacity: 1,
          rotationDeg: 0,
        },
      ],
      texts: [],
    };
  }

  if (propId === 'crown') {
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          name: 'Gold Crown',
          closed: true,
          nodes: [
            { x: cx - 56, y: cy + 28 },
            { x: cx - 64, y: cy - 28 },
            { x: cx - 28, y: cy + 2 },
            { x: cx, y: cy - 42 },
            { x: cx + 28, y: cy + 2 },
            { x: cx + 64, y: cy - 28 },
            { x: cx + 56, y: cy + 28 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 4,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#FBBF24',
          opacity: 1,
          rotationDeg: 0,
        },
      ],
      texts: [],
    };
  }

  if (propId === 'megaphone') {
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Megaphone Cone',
          closed: true,
          nodes: [
            { x: cx - 52, y: cy - 16 },
            { x: cx + 48, y: cy - 48 },
            { x: cx + 48, y: cy + 48 },
            { x: cx - 52, y: cy + 16 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 5,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#DC2626',
          opacity: 1,
          rotationDeg: 0,
        },
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Megaphone Handle',
          closed: true,
          nodes: [
            { x: cx - 32, y: cy + 16 },
            { x: cx - 14, y: cy + 16 },
            { x: cx - 22, y: cy + 64 },
            { x: cx - 40, y: cy + 64 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 4,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#1E293B',
          opacity: 1,
          rotationDeg: 0,
        },
      ],
      texts: [],
    };
  }

  if (propId === 'sunglasses') {
    const mkLens = (lx: number): StudioVectorObject => ({
      id: uid(),
      layerId,
      groupId: grp,
      name: 'Sunglass Lens',
      closed: true,
      nodes: [
        { x: lx - 28, y: cy - 14 },
        { x: lx + 28, y: cy - 14 },
        { x: lx + 24, y: cy + 16 },
        { x: lx - 24, y: cy + 16 },
      ],
      strokeColor: '#0F172A',
      strokeWidth: 5,
      strokeOpacity: 1,
      fillType: 'solid',
      fillColor: '#0F172A',
      opacity: 0.92,
      rotationDeg: 0,
    });
    return {
      vectors: [
        mkLens(cx - 34),
        mkLens(cx + 34),
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Sunglass Bridge',
          closed: false,
          nodes: [
            { x: cx - 12, y: cy - 10 },
            { x: cx + 12, y: cy - 10 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 5,
          strokeOpacity: 1,
          fillType: 'none',
          fillColor: 'transparent',
          opacity: 1,
          rotationDeg: 0,
        },
      ],
      texts: [],
    };
  }

  if (propId === 'sword') {
    return {
      vectors: [
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Sword Blade',
          closed: true,
          nodes: [
            { x: cx, y: cy - 104 },
            { x: cx + 14, y: cy - 72 },
            { x: cx + 12, y: cy + 28 },
            { x: cx - 12, y: cy + 28 },
            { x: cx - 14, y: cy - 72 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 4,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#E2E8F0',
          opacity: 1,
          rotationDeg: 25,
        },
        {
          id: uid(),
          layerId,
          groupId: grp,
          name: 'Sword Guard',
          closed: true,
          nodes: [
            { x: cx - 34, y: cy + 24 },
            { x: cx + 34, y: cy + 24 },
            { x: cx + 34, y: cy + 38 },
            { x: cx - 34, y: cy + 38 },
          ],
          strokeColor: '#0F172A',
          strokeWidth: 4,
          strokeOpacity: 1,
          fillType: 'solid',
          fillColor: '#D97706',
          opacity: 1,
          rotationDeg: 25,
        },
      ],
      texts: [],
    };
  }

  // dust_cloud or starburst_sfx
  const isDust = propId === 'dust_cloud';
  const spikes = isDust ? 10 : 12;
  const nodes = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = (Math.PI * i) / spikes;
    const r = i % 2 === 0 ? (isDust ? 62 : 76) : (isDust ? 44 : 38);
    nodes.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * (isDust ? 0.68 : 1) });
  }
  return {
    vectors: [
      {
        id: uid(),
        layerId,
        name: isDust ? 'Dust Cloud' : 'Action Starburst',
        closed: true,
        nodes,
        strokeColor: isDust ? '#78716C' : '#B91C1C',
        strokeWidth: 3.5,
        strokeOpacity: 1,
        fillType: 'solid',
        fillColor: isDust ? '#F5F5F4' : '#FEF08A',
        opacity: isDust ? 0.78 : 1,
        rotationDeg: 0,
      },
    ],
    texts: [],
  };
}
