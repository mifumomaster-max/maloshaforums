import { jsPDF } from 'jspdf';
import {
  renderCartoonBackground,
  renderVectorStroke,
} from '../cartoonStrokeEngine';
import {
  CartoonBubble,
  renderPanelLayoutOverlay,
  renderSpeedLinesAura,
  renderSpeechBubble,
} from './cartoonOverlays';
import { anatomyRigToSvgFragment, renderAnatomyRig } from '../cartoonAnatomyEngine';
import { renderHousePlan2D } from '../housePlanEngine';
import { encodeCanvasesToAnimatedGif, exportCanvasesToVideoBlob } from '../cartoonExportEncoders';
import { renderVectorObject, vectorObjectToSvg } from './vectorEngine';
import { renderStudioTextObject, textObjectToSvg } from './typographyEngine';
import { renderDiagramConnector, renderDiagramNode, renderExtendedGuides } from './diagramEngine';
import { applyPixelAdjustmentsToCanvas, buildCssFilterFromAdjustments } from './pixelTools';
import type {
  ActiveSelectionState,
  ExtendedAnimationFrame,
  StudioImageObject,
  StudioSceneSnapshot,
} from './studioTypes';

export interface RenderRuntimeCaches {
  rasterCanvases: Record<string, HTMLCanvasElement>;
  maskCanvases: Record<string, HTMLCanvasElement>;
  loadedImages: Record<string, HTMLImageElement>;
}

/** Composite any frame from StudioSceneSnapshot onto target 2D canvas */
export function renderStudioSnapshotToCanvas(
  ctx: CanvasRenderingContext2D,
  snapshot: StudioSceneSnapshot,
  caches: RenderRuntimeCaches,
  options: {
    forExport: boolean;
    transparentExport?: boolean;
    frameIndex?: number;
    selectedVectorId?: string | null;
    selectedImageId?: string | null;
    selectedTextId?: string | null;
    selectedDiagramId?: string | null;
    selectedStrokeId?: string | null;
    selectedBubbleId?: string | null;
    activeSelection?: ActiveSelectionState | null;
    nodeEditMode?: boolean;
    onionSkin?: boolean;
    refPhotoImg?: HTMLImageElement | null;
    refPhotoOpacity?: number;
    showRefPhoto?: boolean;
    symmetry?: string;
    activeHouseWallStart?: { xM: number; zM: number } | null;
    liveDraftCanvas?: HTMLCanvasElement | null;
  }
): void {
  const { width: w, height: h } = snapshot.artboard;
  const fIdx = Math.max(0, Math.min(snapshot.frames.length - 1, options.frameIndex ?? snapshot.activeFrameIndex));
  const frame: ExtendedAnimationFrame | undefined = snapshot.frames[fIdx];
  const strokes = frame?.strokes || [];
  const bubbles: CartoonBubble[] = frame?.bubbles || [];
  const rig = frame?.rig || null;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // 1. Background
  const isTransparent = options.transparentExport || snapshot.artboard.transparentBg;
  if (!isTransparent) {
    renderCartoonBackground(ctx, w, h, snapshot.artboard.background, options.forExport);
  } else if (!options.forExport) {
    // Draw subtle transparency checkerboard behind canvas in Editor view
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E2E8F0';
    const sq = 16;
    for (let y = 0; y < h; y += sq) {
      for (let x = ((y / sq) % 2) * sq; x < w; x += sq * 2) {
        ctx.fillRect(x, y, sq, sq);
      }
    }
  }

  // Reference tracing image (editor only - automatically hidden on Export & 2D->3D!)
  const traceCfg = snapshot.referenceTrace;
  const traceImg = options.refPhotoImg || (traceCfg?.src ? caches.loadedImages[traceCfg.src] : undefined);
  const showTrace = !options.forExport && Boolean(options.showRefPhoto || (traceCfg?.visible && traceCfg.src));
  if (showTrace && traceImg && traceImg.complete) {
    ctx.save();
    const alpha = (options.refPhotoOpacity ?? traceCfg?.opacity ?? 38) / 100;
    ctx.globalAlpha = Math.max(0.05, Math.min(0.95, alpha));
    if (traceCfg?.edgeBoost) {
      ctx.filter = 'grayscale(100%) contrast(195%) brightness(108%)';
    }
    const baseScale = Math.min(w / Math.max(1, traceImg.width), h / Math.max(1, traceImg.height));
    const userScale = traceCfg?.scale ?? 1;
    const dw = traceImg.width * baseScale * userScale;
    const dh = traceImg.height * baseScale * userScale;
    const dx = (w - dw) * 0.5 + (traceCfg?.offsetX ?? 0);
    const dy = (h - dh) * 0.5 + (traceCfg?.offsetY ?? 0);
    ctx.drawImage(traceImg, dx, dy, dw, dh);
    ctx.filter = 'none';
    ctx.restore();
  }

  // House Plan 2D Layer
  if (snapshot.studioMode === 'house_plan_2d') {
    renderHousePlan2D(ctx, w, h, snapshot.housePlan, options.forExport);
  }

  // Speed Lines
  if (snapshot.speedLinesAura) {
    renderSpeedLinesAura(ctx, w, h);
  }

  // Onion Skin ghost of previous frame (editor only)
  if (!options.forExport && options.onionSkin && fIdx > 0) {
    const prev = snapshot.frames[fIdx - 1];
    if (prev) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      for (const s of prev.strokes) renderVectorStroke(ctx, s);
      if (prev.rig) renderAnatomyRig(ctx, prev.rig, { forExport: true });
      if (prev.extraRigs?.length) {
        for (const er of prev.extraRigs) renderAnatomyRig(ctx, er, { forExport: true });
      }
      ctx.restore();
    }
  }

  // 2. Render Layer Stack Bottom -> Top
  const layerOffscreen = document.createElement('canvas');
  layerOffscreen.width = w;
  layerOffscreen.height = h;
  const lctx = layerOffscreen.getContext('2d');

  for (const layer of snapshot.layers) {
    if (!layer.visible) continue;
    if (options.forExport && snapshot.hideSketchOnExport && layer.id === 'sketch') continue;
    if (layer.kind === 'group') continue;

    // Non-destructive Adjustment Layer
    if (layer.kind === 'adjustment' && layer.adjustment) {
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode;
      applyPixelAdjustmentsToCanvas(ctx, layer.adjustment);
      ctx.restore();
      continue;
    }

    // Check animation keyframe offset/scale/rotation on this layer
    const kf = frame?.layerKeyframes?.find((k) => k.layerId === layer.id);
    const effOpacity = Math.max(0, Math.min(1, layer.opacity * (kf?.opacity ?? 1)));

    const renderLayerContents = (targetCtx: CanvasRenderingContext2D) => {
      if (kf && (kf.offsetX || kf.offsetY || kf.rotationDeg || (kf.scale && kf.scale !== 1))) {
        targetCtx.save();
        targetCtx.translate(w * 0.5 + (kf.offsetX || 0), h * 0.5 + (kf.offsetY || 0));
        if (kf.rotationDeg) targetCtx.rotate((kf.rotationDeg * Math.PI) / 180);
        if (kf.scale && kf.scale !== 1) targetCtx.scale(kf.scale, kf.scale);
        targetCtx.translate(-w * 0.5, -h * 0.5);
      }

      // Raster canvas backing
      const rasterCvs = caches.rasterCanvases[layer.id];
      if (rasterCvs) {
        targetCtx.drawImage(rasterCvs, 0, 0, w, h);
      }

      // Imported Photo/Image Objects on this layer
      for (const imgObj of snapshot.imageObjects) {
        if (imgObj.layerId !== layer.id) continue;
        renderImageObject(targetCtx, imgObj, caches.loadedImages[imgObj.src], !options.forExport && options.selectedImageId === imgObj.id);
      }

      // Legacy CartoonVectorStrokes mapped to this layer
      for (const stroke of strokes) {
        if (stroke.layerId !== layer.id) continue;
        renderVectorStroke(targetCtx, stroke, !options.forExport && options.selectedStrokeId === stroke.id);
      }

      // Precision Editable Vector Objects
      for (const vobj of snapshot.vectorObjects) {
        if (vobj.layerId !== layer.id) continue;
        renderVectorObject(
          targetCtx,
          vobj,
          !options.forExport && options.selectedVectorId === vobj.id,
          Boolean(options.nodeEditMode)
        );
      }

      // Diagram Nodes & Connectors on this layer
      for (const conn of snapshot.diagramConnectors) {
        if (conn.layerId !== layer.id) continue;
        renderDiagramConnector(targetCtx, conn, snapshot.diagramNodes, snapshot.artboard.dpi, snapshot.artboard.unit);
      }
      for (const dnode of snapshot.diagramNodes) {
        if (dnode.layerId !== layer.id) continue;
        renderDiagramNode(targetCtx, dnode, !options.forExport && options.selectedDiagramId === dnode.id);
      }

      // Smart Anatomy Rigs sit cleanly on 'ink' or top vector layer
      if (layer.id === 'ink') {
        if (rig && rig.visible) {
          renderAnatomyRig(targetCtx, rig, { forExport: options.forExport });
        }
        if (frame?.extraRigs?.length) {
          for (const er of frame.extraRigs) {
            if (er.visible) {
              renderAnatomyRig(targetCtx, er, { forExport: options.forExport });
            }
          }
        }
      }

      // Typography & Speech Bubbles
      for (const txtObj of snapshot.textObjects) {
        if (txtObj.layerId !== layer.id) continue;
        renderStudioTextObject(targetCtx, txtObj, !options.forExport && options.selectedTextId === txtObj.id);
      }
      if (layer.id === 'layer_text_fx' || (layer.id === 'ink' && !snapshot.layers.some((l) => l.id === 'layer_text_fx' && l.visible))) {
        for (const b of bubbles) {
          renderSpeechBubble(targetCtx, b, w, h, !options.forExport && options.selectedBubbleId === b.id);
        }
      }

      if (kf && (kf.offsetX || kf.offsetY || kf.rotationDeg || (kf.scale && kf.scale !== 1))) {
        targetCtx.restore();
      }
    };

    const maskCvs = layer.hasMask && layer.maskEnabled !== false ? caches.maskCanvases[layer.id] : undefined;
    if ((layer.blendMode !== 'source-over' || effOpacity < 0.99 || maskCvs) && lctx) {
      lctx.clearRect(0, 0, w, h);
      renderLayerContents(lctx);
      if (maskCvs) {
        lctx.save();
        lctx.globalCompositeOperation = 'destination-in';
        lctx.drawImage(maskCvs, 0, 0, w, h);
        lctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = effOpacity;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.drawImage(layerOffscreen, 0, 0);
      ctx.restore();
    } else {
      ctx.save();
      renderLayerContents(ctx);
      ctx.restore();
    }
  }

  // Live Stroke Draft overlay (during pointer move before commit)
  if (!options.forExport && options.liveDraftCanvas) {
    ctx.drawImage(options.liveDraftCanvas, 0, 0, w, h);
  }

  // 3. Comic Panel Layout Frame
  renderPanelLayoutOverlay(ctx, w, h, snapshot.panelLayout);

  // 4. Guides / Isometric / Perspective Grids (editor only)
  if (!options.forExport) {
    renderExtendedGuides(
      ctx,
      w,
      h,
      snapshot.artboard.guideGrid,
      snapshot.artboard.gridSizePx || 24,
      snapshot.artboard.guides,
      options.symmetry || 'none'
    );
  }

  // 5. Marching-Ants Selection Overlay (editor only)
  if (!options.forExport && options.activeSelection) {
    const sel = options.activeSelection;
    ctx.save();
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (sel.kind === 'lasso' && sel.polygon && sel.polygon.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(sel.polygon[0].x, sel.polygon[0].y);
      for (let i = 1; i < sel.polygon.length; i += 1) {
        ctx.lineTo(sel.polygon[i].x, sel.polygon[i].y);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.strokeRect(sel.bounds.x, sel.bounds.y, sel.bounds.w, sel.bounds.h);
    }
    ctx.restore();
  }

  // 6. Optional Corner Badge & Artist Signature
  if (snapshot.showCornerBadge && snapshot.cornerBadgeText.trim()) {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 38, 64, 0.86)';
    ctx.beginPath();
    ctx.roundRect(18, 18, 56, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(snapshot.cornerBadgeText.slice(0, 6), 46, 33);
    ctx.restore();
  }
  if (snapshot.showSignature && snapshot.signatureText.trim()) {
    ctx.save();
    ctx.font = 'italic 700 18px "Caveat", cursive, sans-serif';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.textAlign = 'right';
    ctx.fillText(snapshot.signatureText.slice(0, 32), w - 20, h - 18);
    ctx.restore();
  }

  ctx.restore();
}

function renderImageObject(
  ctx: CanvasRenderingContext2D,
  obj: StudioImageObject,
  loadedImg: HTMLImageElement | undefined,
  selected: boolean
): void {
  if (!loadedImg || !loadedImg.complete) return;
  const cx = obj.x + obj.width * 0.5;
  const cy = obj.y + obj.height * 0.5;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity));
  ctx.translate(cx, cy);
  if (obj.rotationDeg) ctx.rotate((obj.rotationDeg * Math.PI) / 180);
  if (obj.flipX || obj.flipY) ctx.scale(obj.flipX ? -1 : 1, obj.flipY ? -1 : 1);

  const filterStr = buildCssFilterFromAdjustments(obj.adjustments);
  if (filterStr !== 'none') ctx.filter = filterStr;

  const crop = obj.cropRect;
  if (crop) {
    ctx.drawImage(
      loadedImg,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      -obj.width * 0.5,
      -obj.height * 0.5,
      obj.width,
      obj.height
    );
  } else {
    ctx.drawImage(loadedImg, -obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height);
  }
  ctx.filter = 'none';

  if (selected) {
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-obj.width * 0.5, -obj.height * 0.5, obj.width, obj.height);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export async function exportSnapshotToRasterBlob(
  snapshot: StudioSceneSnapshot,
  caches: RenderRuntimeCaches,
  options: {
    format: 'png' | 'png_transparent' | 'jpeg' | 'webp';
    scale?: number;
    quality?: number;
    customWidth?: number;
    customHeight?: number;
  }
): Promise<Blob> {
  const baseW = snapshot.artboard.width;
  const baseH = snapshot.artboard.height;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = baseW;
  srcCanvas.height = baseH;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas 2D unsupported');

  renderStudioSnapshotToCanvas(sctx, snapshot, caches, {
    forExport: true,
    transparentExport: options.format === 'png_transparent',
  });

  const scale = options.scale || 1;
  const outW = options.customWidth || Math.round(baseW * scale);
  const outH = options.customHeight || Math.round(baseH * scale);

  let targetCanvas = srcCanvas;
  if (outW !== baseW || outH !== baseH) {
    targetCanvas = document.createElement('canvas');
    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const octx = targetCanvas.getContext('2d');
    if (octx) {
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(srcCanvas, 0, 0, outW, outH);
    }
  }

  const mime =
    options.format === 'jpeg'
      ? 'image/jpeg'
      : options.format === 'webp'
        ? 'image/webp'
        : 'image/png';
  const quality = Math.max(0.2, Math.min(1, options.quality ?? 0.92));

  return new Promise((resolve, reject) => {
    targetCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode image'));
      },
      mime,
      quality
    );
  });
}

export function exportSnapshotToFullSvg(snapshot: StudioSceneSnapshot): string {
  const { width: w, height: h, background, transparentBg } = snapshot.artboard;
  const frame = snapshot.frames[snapshot.activeFrameIndex] || snapshot.frames[0];
  const defs: string[] = [];
  const body: string[] = [];

  if (!transparentBg && background.mode !== 'transparent') {
    if (background.mode === 'gradient') {
      defs.push(
        `<linearGradient id="bgGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${background.color}"/><stop offset="100%" stop-color="${background.gradientTo || '#DBEAFE'}"/></linearGradient>`
      );
      body.push(`<rect width="${w}" height="${h}" fill="url(#bgGrad)"/>`);
    } else {
      body.push(`<rect width="${w}" height="${h}" fill="${background.color || '#FFFFFF'}"/>`);
    }
  }

  snapshot.vectorObjects.forEach((v, i) => {
    const res = vectorObjectToSvg(v, i);
    if (res.defs) defs.push(res.defs);
    body.push(res.element);
  });

  if (frame?.strokes) {
    frame.strokes.forEach((s) => {
      if (s.points.length < 2) return;
      const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + (s.closed ? ' Z' : '');
      const fill = s.closed && s.fillColor && s.fillColor !== 'transparent' ? s.fillColor : 'none';
      body.push(`<path d="${d}" fill="${fill}" stroke="${s.color}" stroke-width="${s.size}" stroke-linecap="round" stroke-linejoin="round" opacity="${s.opacity}"/>`);
    });
  }

  if (frame?.rig?.visible) {
    body.push(anatomyRigToSvgFragment(frame.rig));
  }
  if (frame?.extraRigs?.length) {
    frame.extraRigs.forEach((er) => {
      if (er.visible) body.push(anatomyRigToSvgFragment(er));
    });
  }

  snapshot.textObjects.forEach((t) => {
    body.push(textObjectToSvg(t));
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n<defs>\n${defs.join('\n')}\n</defs>\n${body.join('\n')}\n</svg>`;
}

export async function exportSnapshotToPdfBlob(
  snapshot: StudioSceneSnapshot,
  caches: RenderRuntimeCaches
): Promise<Blob> {
  const { width: w, height: h } = snapshot.artboard;
  const orientation = w > h ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'px', format: [w, h], compress: true });

  const totalFrames = Math.max(1, snapshot.frames.length);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  for (let i = 0; i < totalFrames; i += 1) {
    if (i > 0) pdf.addPage([w, h], orientation);
    renderStudioSnapshotToCanvas(ctx, snapshot, caches, { forExport: true, frameIndex: i });
    const dataUrl = c.toDataURL('image/jpeg', 0.92);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, w, h, undefined, 'FAST');
  }

  return pdf.output('blob');
}

export async function exportSnapshotAnimation(
  snapshot: StudioSceneSnapshot,
  caches: RenderRuntimeCaches,
  kind: 'gif' | 'video'
): Promise<{ blob: Blob; ext: string }> {
  const w = snapshot.artboard.width;
  const h = snapshot.artboard.height;
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 0; i < snapshot.frames.length; i += 1) {
    const fc = document.createElement('canvas');
    fc.width = w;
    fc.height = h;
    const fctx = fc.getContext('2d');
    if (fctx) {
      renderStudioSnapshotToCanvas(fctx, snapshot, caches, { forExport: true, frameIndex: i });
    }
    canvases.push(fc);
  }
  if (kind === 'gif') {
    const blob = encodeCanvasesToAnimatedGif(canvases, snapshot.fps || 8);
    return { blob, ext: 'gif' };
  }
  const vidRes = await exportCanvasesToVideoBlob(canvases, snapshot.fps || 8);
  return { blob: vidRes.blob, ext: vidRes.ext };
}

/** Import first page of a PDF file into a crisp PNG Data URL using pdfjs-dist */
export async function importPdfFirstPageAsDataUrl(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const pdfjs = await import('pdfjs-dist');
  if (pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  }
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 2.0 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}
