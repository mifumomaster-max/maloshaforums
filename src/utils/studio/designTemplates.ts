import { createDefaultAnatomyRig } from '../cartoonAnatomyEngine';
import { instantiateCartoonProp } from './cartoonPropsLibrary';
import { createBlankSnapshot } from './studioProjectDb';
import type { StudioSceneSnapshot, StudioTextObject, StudioVectorObject } from './studioTypes';

export interface DesignTemplateMeta {
  id: string;
  titleSw: string;
  titleEn: string;
  category: 'cartoon' | 'marketing' | 'print' | 'social' | 'business' | 'diagram';
  badge: string;
}

export const STUDIO_DESIGN_TEMPLATES: DesignTemplateMeta[] = [
  { id: 'satire_editorial', titleSw: 'Katuni ya Uhariri (Editorial Satire)', titleEn: 'Editorial Satire Scene', category: 'cartoon', badge: '4:5' },
  { id: 'comic_strip_3', titleSw: 'Kitabu cha Katuni (Paneli 3)', titleEn: '3-Panel Comic Strip', category: 'cartoon', badge: '4:3' },
  { id: 'breaking_poster', titleSw: 'Tangazo / Breaking News Poster', titleEn: 'Promo News Poster', category: 'marketing', badge: 'Poster' },
  { id: 'product_ad', titleSw: 'Tangazo la Bidhaa (Product Ad)', titleEn: 'Product Ad Banner', category: 'marketing', badge: '1:1' },
  { id: 'yt_thumb', titleSw: 'Kava la YouTube (16:9)', titleEn: 'YouTube Thumbnail', category: 'social', badge: '16:9' },
  { id: 'business_card', titleSw: 'Kadi ya Biashara (Print)', titleEn: 'Modern Business Card', category: 'business', badge: 'Card' },
  { id: 'certificate_gold', titleSw: 'Cheti Rasmi (Certificate)', titleEn: 'Award Certificate', category: 'print', badge: 'A4-L' },
  { id: 'book_cover', titleSw: 'Kava la Kitabu / Jarida', titleEn: 'Book / Magazine Cover', category: 'print', badge: 'A4' },
  { id: 'invitation_card', titleSw: 'Kadi ya Mwaliko (Invitation)', titleEn: 'Event Invitation', category: 'print', badge: '4:5' },
  { id: 'infographic_slide', titleSw: 'Infographic / Slide ya Mwasilisho', titleEn: 'Infographic & Slide', category: 'diagram', badge: '16:9' },
  { id: 'brand_kit', titleSw: 'Brand Identity Kit', titleEn: 'Brand Style Guide', category: 'business', badge: '16:9' },
];

export function buildDesignTemplateSnapshot(
  templateId: string,
  signatureText = 'Malosha Studio'
): StudioSceneSnapshot {
  const mkVec = (partial: Partial<StudioVectorObject> & { nodes: StudioVectorObject['nodes'] }): StudioVectorObject => ({
    id: `tpl_v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    layerId: 'ink',
    name: 'Template Shape',
    closed: true,
    strokeColor: '#0F172A',
    strokeWidth: 0,
    strokeOpacity: 0,
    fillType: 'solid',
    fillColor: '#0E2640',
    opacity: 1,
    rotationDeg: 0,
    ...partial,
  });

  const mkTxt = (partial: Partial<StudioTextObject> & { text: string; x: number; y: number }): StudioTextObject => ({
    id: `tpl_t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    layerId: 'layer_text_fx',
    width: 600,
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 40,
    fontWeight: 800,
    italic: false,
    letterSpacing: 0,
    lineHeight: 1.15,
    align: 'center',
    color: '#0F172A',
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    shadowColor: 'rgba(0,0,0,0.2)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    rotationDeg: 0,
    opacity: 1,
    pathMode: 'straight',
    curveStrength: 0,
    extrudeDepth: 0,
    extrudeColor: '#0F172A',
    ...partial,
  });

  if (templateId === 'satire_editorial') {
    const snap = createBlankSnapshot({ width: 960, height: 1200, aspect: '4:5', signatureText });
    snap.workspacePreset = 'cartoon_comic';
    snap.artboard.background = {
      mode: 'gradient',
      color: '#CBD5E1',
      gradientTo: '#FEF3C7',
      gradientAngle: 180,
      scenicId: 'sky_clouds',
    };
    const rig = createDefaultAnatomyRig(960, 1200, 'male');
    rig.shirtColor = '#64748B';
    rig.pantsColor = '#475569';
    rig.mouthExpr = 'open_talk';
    rig.headCx -= 80;
    rig.neck.x -= 80;
    rig.pelvis.x -= 80;
    const chair = instantiateCartoonProp('wooden_chair', 'color', 'layer_text_fx', 410, 560);
    const cuffs = instantiateCartoonProp('handcuffs', 'ink', 'layer_text_fx', 490, 290);
    const money = instantiateCartoonProp('flying_money', 'ink', 'layer_text_fx', 620, 480);
    const label1 = instantiateCartoonProp('satire_banner_label', 'ink', 'layer_text_fx', 200, 1080, 'MKOSOAJI');
    const label2 = instantiateCartoonProp('satire_banner_label', 'ink', 'layer_text_fx', 760, 1080, 'CHAWA');
    snap.vectorObjects = [...chair.vectors, ...cuffs.vectors, ...money.vectors, ...label1.vectors, ...label2.vectors];
    snap.textObjects = [...label1.texts, ...label2.texts];
    snap.frames[0].rig = rig;
    snap.frames[0].bubbles = [
      {
        id: `bbl_tpl_${Date.now()}`,
        kind: 'thought',
        xPct: 76,
        yPct: 19,
        widthPct: 36,
        text: 'HAPA SITHUBUTU KUSEMA KITU!',
        fontSize: 28,
        bgColor: '#FFFFFF',
        textColor: '#0F172A',
        tailSide: 'left',
      },
    ];
    return snap;
  }

  if (templateId === 'comic_strip_3') {
    const snap = createBlankSnapshot({ width: 1200, height: 900, aspect: '4:3', signatureText });
    snap.workspacePreset = 'cartoon_comic';
    snap.panelLayout = 'three_strip';
    snap.artboard.background = {
      mode: 'solid',
      color: '#FFFFFF',
    };
    snap.textObjects = [
      mkTxt({ text: 'HADITHI YA KATUNI — SEHEMU YA 1', x: 600, y: 74, fontFamily: 'Anton', fontSize: 42, color: '#0E2640' }),
    ];
    return snap;
  }

  if (templateId === 'yt_thumb') {
    const snap = createBlankSnapshot({ width: 1280, height: 720, aspect: 'YouTube', signatureText });
    snap.workspacePreset = 'graphic_design';
    snap.artboard.background = {
      mode: 'gradient',
      color: '#0F172A',
      gradientTo: '#1E3A8A',
      gradientAngle: 135,
    };
    snap.vectorObjects = [
      mkVec({
        fillType: 'solid',
        fillColor: '#DC2626',
        nodes: [{ x: 60, y: 70 }, { x: 430, y: 70 }, { x: 410, y: 145 }, { x: 60, y: 145 }],
      }),
      mkVec({
        fillType: 'linear',
        fillGradient: { from: '#F59E0B', to: '#D97706', angleDeg: 45 },
        nodes: [{ x: 700, y: 60 }, { x: 1220, y: 60 }, { x: 1220, y: 660 }, { x: 650, y: 660 }],
      }),
    ];
    snap.textObjects = [
      mkTxt({ text: 'LIVE LEO!', x: 240, y: 123, fontFamily: 'Bebas Neue', fontSize: 52, color: '#FFFFFF' }),
      mkTxt({ text: 'SIRI KUBWA\nYAFICHUKA!', x: 90, y: 310, align: 'left', fontFamily: 'Anton', fontSize: 96, color: '#FACC15', strokeColor: '#000000', strokeWidth: 4, extrudeDepth: 8, extrudeColor: '#7F1D1D' }),
      mkTxt({ text: 'TAZAMA SASA →', x: 90, y: 600, align: 'left', fontFamily: 'Plus Jakarta Sans', fontSize: 36, color: '#FFFFFF', backgroundBoxColor: '#0284C7' }),
    ];
    return snap;
  }

  if (templateId === 'business_card') {
    const snap = createBlankSnapshot({ width: 1050, height: 600, aspect: 'Card', signatureText });
    snap.workspacePreset = 'graphic_design';
    snap.artboard.background = {
      mode: 'solid',
      color: '#0E2640',
    };
    snap.vectorObjects = [
      mkVec({
        fillType: 'solid',
        fillColor: '#F59E0B',
        nodes: [{ x: 0, y: 0 }, { x: 340, y: 0 }, { x: 240, y: 600 }, { x: 0, y: 600 }],
      }),
      mkVec({
        fillType: 'solid',
        fillColor: '#FFFFFF',
        nodes: [{ x: 420, y: 180 }, { x: 960, y: 180 }, { x: 960, y: 185 }, { x: 420, y: 185 }],
      }),
    ];
    snap.textObjects = [
      mkTxt({ text: 'MF', x: 150, y: 295, fontFamily: 'Cinzel', fontSize: 82, color: '#0E2640' }),
      mkTxt({ text: 'JINA KAMILI', x: 420, y: 150, align: 'left', fontFamily: 'Montserrat', fontSize: 48, color: '#FFFFFF' }),
      mkTxt({ text: 'Mkurugenzi & Mbunifu wa Picha', x: 420, y: 235, align: 'left', fontFamily: 'Plus Jakarta Sans', fontSize: 26, color: '#FBBF24' }),
      mkTxt({ text: '+255 700 000 000\nhello@biashara.co.tz\nDar es Salaam, Tanzania', x: 420, y: 360, align: 'left', fontFamily: 'Plus Jakarta Sans', fontSize: 24, color: '#E2E8F0', lineHeight: 1.5 }),
    ];
    return snap;
  }

  if (templateId === 'certificate_gold') {
    const snap = createBlankSnapshot({ width: 1400, height: 990, aspect: 'Certificate', signatureText });
    snap.workspacePreset = 'graphic_design';
    snap.artboard.background = {
      mode: 'solid',
      color: '#FFFDF7',
    };
    snap.vectorObjects = [
      mkVec({
        fillType: 'none',
        fillColor: 'transparent',
        strokeColor: '#B45309',
        strokeWidth: 14,
        strokeOpacity: 1,
        nodes: [{ x: 48, y: 48 }, { x: 1352, y: 48 }, { x: 1352, y: 942 }, { x: 48, y: 942 }],
      }),
      mkVec({
        fillType: 'none',
        fillColor: 'transparent',
        strokeColor: '#0E2640',
        strokeWidth: 4,
        strokeOpacity: 1,
        nodes: [{ x: 74, y: 74 }, { x: 1326, y: 74 }, { x: 1326, y: 916 }, { x: 74, y: 916 }],
      }),
    ];
    snap.textObjects = [
      mkTxt({ text: 'CHETI CHA HESHIMA', x: 700, y: 210, fontFamily: 'Cinzel', fontSize: 64, color: '#0E2640', letterSpacing: 4 }),
      mkTxt({ text: 'Kinatolewa Kwa Heshima Kwa:', x: 700, y: 310, fontFamily: 'Cormorant Garamond', fontSize: 34, italic: true, color: '#475569' }),
      mkTxt({ text: 'Jina la Mpokeaji Hapa', x: 700, y: 440, fontFamily: 'Great Vibes', fontSize: 88, color: '#B45309' }),
      mkTxt({ text: 'Kwa mchango wake wa kipekee katika ubunifu, uongozi na maendeleo ya jamii.', x: 700, y: 560, fontFamily: 'Plus Jakarta Sans', fontSize: 26, color: '#334155' }),
      mkTxt({ text: '_________________________\nMkurugenzi Mkuu', x: 420, y: 790, fontFamily: 'Plus Jakarta Sans', fontSize: 22, color: '#0F172A' }),
      mkTxt({ text: '_________________________\nTarehe & Muhuri', x: 980, y: 790, fontFamily: 'Plus Jakarta Sans', fontSize: 22, color: '#0F172A' }),
    ];
    return snap;
  }

  if (templateId === 'product_ad') {
    const snap = createBlankSnapshot({ width: 1080, height: 1080, aspect: '1:1', signatureText });
    snap.workspacePreset = 'graphic_design';
    snap.artboard.background = {
      mode: 'gradient',
      color: '#FFF7ED',
      gradientTo: '#FED7AA',
      gradientAngle: 135,
    };
    snap.vectorObjects = [
      mkVec({
        fillType: 'linear',
        fillGradient: { from: '#EA580C', to: '#B91C1C', angleDeg: 135 },
        nodes: [
          { x: 540, y: 260, inX: 390, inY: 260, outX: 690, outY: 260, smooth: true },
          { x: 810, y: 530, inX: 810, inY: 380, outX: 810, outY: 680, smooth: true },
          { x: 540, y: 800, inX: 690, inY: 800, outX: 390, outY: 800, smooth: true },
          { x: 270, y: 530, inX: 270, inY: 680, outX: 270, outY: 380, smooth: true },
        ],
      }),
    ];
    snap.textObjects = [
      mkTxt({ text: 'OFA MAALUMU WIKI HII', x: 540, y: 120, fontFamily: 'Montserrat', fontSize: 38, color: '#9A3412' }),
      mkTxt({ text: 'PUNGUZO\n40% OFF', x: 540, y: 495, fontFamily: 'Anton', fontSize: 88, color: '#FFFFFF', lineHeight: 1.05 }),
      mkTxt({ text: 'AGIZA SASA · +255 7XX XXX XXX', x: 540, y: 940, fontFamily: 'Plus Jakarta Sans', fontSize: 32, color: '#FFFFFF', backgroundBoxColor: '#0E2640' }),
    ];
    return snap;
  }

  // Fallback general design templates (breaking_poster / book_cover / invitation_card / infographic_slide / brand_kit)
  const isWide = templateId === 'infographic_slide' || templateId === 'brand_kit';
  const w = isWide ? 1280 : 1080;
  const h = isWide ? 720 : 1400;
  const snap = createBlankSnapshot({ width: w, height: h, aspect: isWide ? 'YouTube' : 'Poster', signatureText });
  snap.workspacePreset = templateId === 'infographic_slide' ? 'diagram_tech' : 'graphic_design';
  snap.artboard.background = {
    mode: 'solid',
    color: '#F8FAFC',
  };
  snap.vectorObjects = [
    mkVec({
      fillType: 'solid',
      fillColor: '#B80000',
      nodes: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: 160 }, { x: 0, y: 160 }],
    }),
    mkVec({
      fillType: 'solid',
      fillColor: '#0E2640',
      nodes: [{ x: 0, y: h - 110 }, { x: w, y: h - 110 }, { x: w, y: h }, { x: 0, y: h }],
    }),
  ];
  snap.textObjects = [
    mkTxt({
      text:
        templateId === 'book_cover'
          ? 'JARIDA / KITABU'
          : templateId === 'invitation_card'
            ? 'MWALIKO RASMI'
            : templateId === 'infographic_slide'
              ? 'TAKWIMU & MPANGO WA KAZI'
              : templateId === 'brand_kit'
                ? 'BRAND IDENTITY KIT'
                : 'HABARI MPYA / TANGAZO',
      x: w * 0.5,
      y: 100,
      fontFamily: 'Bebas Neue',
      fontSize: 64,
      color: '#FFFFFF',
    }),
    mkTxt({
      text: 'Gusa hapa kubadilisha kichwa kikuu na maelezo yako...',
      x: w * 0.5,
      y: h * 0.48,
      fontFamily: 'Fraunces',
      fontSize: 42,
      color: '#0F172A',
    }),
  ];
  return snap;
}
