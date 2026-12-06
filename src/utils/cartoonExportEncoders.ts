/**
 * Pure client-side binary encoders for Animated GIF89a & Canvas Video (MP4/WebM)
 * Zero AI, zero external cloud services.
 */

function encodeLzwFramePixels(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  const outBytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const pushBits = (val: number, len: number) => {
    bitBuffer |= val << bitCount;
    bitCount += len;
    while (bitCount >= 8) {
      outBytes.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  let dict = new Map<string, number>();
  const resetDict = () => {
    dict = new Map<string, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  pushBits(clearCode, codeSize);
  resetDict();

  if (indices.length === 0) {
    pushBits(eoiCode, codeSize);
    if (bitCount > 0) outBytes.push(bitBuffer & 0xff);
    return new Uint8Array(outBytes);
  }

  let prefix = String(indices[0]);
  for (let i = 1; i < indices.length; i += 1) {
    const k = indices[i];
    const combined = `${prefix},${k}`;
    if (dict.has(combined)) {
      prefix = combined;
    } else {
      const codeToEmit = prefix.includes(',') ? dict.get(prefix)! : Number(prefix);
      pushBits(codeToEmit, codeSize);

      if (nextCode < 4096) {
        dict.set(combined, nextCode);
        nextCode += 1;
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize += 1;
        }
      } else {
        pushBits(clearCode, codeSize);
        resetDict();
      }
      prefix = String(k);
    }
  }

  const lastCode = prefix.includes(',') ? dict.get(prefix)! : Number(prefix);
  pushBits(lastCode, codeSize);
  pushBits(eoiCode, codeSize);
  if (bitCount > 0) {
    outBytes.push(bitBuffer & 0xff);
  }
  return new Uint8Array(outBytes);
}

/** Build a crisp 216-web-safe + 40 grayscale = 256 color Global Palette for crisp cartoon GIFs */
function buildCartoon256Palette(): { palette: Uint8Array; mapRgba: (r: number, g: number, b: number, a: number) => number } {
  const palette = new Uint8Array(256 * 3);
  let idx = 0;
  const levels = [0, 51, 102, 153, 204, 255];
  for (const r of levels) {
    for (const g of levels) {
      for (const b of levels) {
        palette[idx * 3] = r;
        palette[idx * 3 + 1] = g;
        palette[idx * 3 + 2] = b;
        idx += 1;
      }
    }
  }
  // Fill remaining 40 slots with clean grayscale ramp + transparent slot 255
  for (let i = 0; i < 39; i += 1) {
    const v = Math.round((i / 38) * 255);
    palette[idx * 3] = v;
    palette[idx * 3 + 1] = v;
    palette[idx * 3 + 2] = v;
    idx += 1;
  }
  palette[255 * 3] = 255;
  palette[255 * 3 + 1] = 255;
  palette[255 * 3 + 2] = 255;

  const mapRgba = (r: number, g: number, b: number, a: number): number => {
    if (a < 128) return 255;
    const ri = Math.round((r / 255) * 5);
    const gi = Math.round((g / 255) * 5);
    const bi = Math.round((b / 255) * 5);
    return ri * 36 + gi * 6 + bi;
  };
  return { palette, mapRgba };
}

/** Export array of rendered canvases into a real looping animated GIF89a Blob */
export function encodeCanvasesToAnimatedGif(
  frameCanvases: HTMLCanvasElement[],
  fps = 8
): Blob {
  if (frameCanvases.length === 0) {
    throw new Error('No animation frames to export.');
  }

  // Cap GIF frame pixel dimensions nicely for snappy mobile export (max width 640px)
  const srcW = frameCanvases[0].width;
  const srcH = frameCanvases[0].height;
  const maxW = 640;
  const scale = srcW > maxW ? maxW / srcW : 1;
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const { palette, mapRgba } = buildCartoon256Palette();
  const delayCs = Math.max(2, Math.round(100 / Math.max(1, fps)));
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i += 1) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // GIF89a Header & Logical Screen Descriptor
  pushStr('GIF89a');
  pushU16(w);
  pushU16(h);
  bytes.push(0xf7, 0xff, 0x00); // Global color table 256 entries, bg=255
  for (let i = 0; i < palette.length; i += 1) bytes.push(palette[i]);

  // NETSCAPE 2.0 infinite loop application extension
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) throw new Error('2D context unavailable for GIF export.');

  for (const frameCanvas of frameCanvases) {
    wctx.clearRect(0, 0, w, h);
    wctx.drawImage(frameCanvas, 0, 0, w, h);
    const rgba = wctx.getImageData(0, 0, w, h).data;
    const indices = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p += 1) {
      const pi = p * 4;
      indices[p] = mapRgba(rgba[pi], rgba[pi + 1], rgba[pi + 2], rgba[pi + 3]);
    }

    // Graphics Control Extension (delay + transparency index 255)
    bytes.push(0x21, 0xf9, 0x04, 0x09);
    pushU16(delayCs);
    bytes.push(255, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(w);
    pushU16(h);
    bytes.push(0x00);

    // LZW Image Data
    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const compressed = encodeLzwFramePixels(indices, minCodeSize);
    for (let offset = 0; offset < compressed.length; offset += 255) {
      const chunkLen = Math.min(255, compressed.length - offset);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j += 1) {
        bytes.push(compressed[offset + j]);
      }
    }
    bytes.push(0x00); // Block terminator
  }

  bytes.push(0x3b); // GIF Trailer
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

/** Export animated cartoon frames to a playable Video Blob (WebM or MP4 if supported by browser) */
export async function exportCanvasesToVideoBlob(
  frameCanvases: HTMLCanvasElement[],
  fps = 8,
  loops = 2
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  if (frameCanvases.length === 0) {
    throw new Error('No frames available for video export.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported on this browser.');
  }

  const w = frameCanvases[0].width;
  const h = frameCanvases[0].height;
  const stage = document.createElement('canvas');
  stage.width = w;
  stage.height = h;
  const sctx = stage.getContext('2d');
  if (!sctx) throw new Error('Canvas unavailable.');

  const candidates = [
    { mime: 'video/mp4;codecs=h264', ext: 'mp4' as const },
    { mime: 'video/mp4', ext: 'mp4' as const },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' as const },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' as const },
    { mime: 'video/webm', ext: 'webm' as const },
  ];
  const chosen =
    candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || {
      mime: 'video/webm',
      ext: 'webm' as const,
    };

  const stream = stage.captureStream(Math.max(2, fps));
  const recorder = new MediaRecorder(stream, { mimeType: chosen.mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const totalSteps = frameCanvases.length * Math.max(1, loops);
  const frameIntervalMs = Math.max(42, Math.round(1000 / Math.max(1, fps)));

  return new Promise<{ blob: Blob; ext: 'mp4' | 'webm' }>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Failed to record cartoon video.'));
    recorder.onstop = () => {
      resolve({
        blob: new Blob(chunks, { type: chosen.mime }),
        ext: chosen.ext,
      });
    };

    recorder.start();
    let step = 0;
    const drawNext = () => {
      const f = frameCanvases[step % frameCanvases.length];
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, w, h);
      sctx.drawImage(f, 0, 0, w, h);
      step += 1;
      if (step < totalSteps) {
        window.setTimeout(drawNext, frameIntervalMs);
      } else {
        window.setTimeout(() => recorder.stop(), frameIntervalMs);
      }
    };
    drawNext();
  });
}
