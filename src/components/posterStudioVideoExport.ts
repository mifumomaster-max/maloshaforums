export interface ExportPosterVideoOptions {
  videoUrl: string;
  width: number;
  height: number;
  startSec?: number;
  maxDurationSec?: number;
  renderFrame: (
    exportCanvas: HTMLCanvasElement,
    videoEl: HTMLVideoElement
  ) => void;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface ExportPosterVideoResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationSec: number;
}

function pickSupportedVideoMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Kivinjari hiki hakiruhusu kurekodi video (MediaRecorder haipo).');
  }
  const candidates: { mime: string; ext: 'mp4' | 'webm' }[] = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const item of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(item.mime)) {
      return { mimeType: item.mime, extension: item.ext };
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export async function exportPosterVideoWithAudio(
  opts: ExportPosterVideoOptions
): Promise<ExportPosterVideoResult> {
  const {
    videoUrl,
    width,
    height,
    startSec = 0,
    maxDurationSec = 60,
    renderFrame,
    onProgress,
    signal,
  } = opts;

  if (!videoUrl) {
    throw new Error('Hakuna video iliyopakiwa kwenye studio.');
  }

  const { mimeType, extension } = pickSupportedVideoMimeType();

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;

  const exportVideo = document.createElement('video');
  exportVideo.src = videoUrl;
  exportVideo.playsInline = true;
  exportVideo.preload = 'auto';
  exportVideo.muted = false;
  exportVideo.loop = false;
  exportVideo.style.position = 'fixed';
  exportVideo.style.left = '-9999px';
  exportVideo.style.width = '1px';
  exportVideo.style.height = '1px';
  exportVideo.style.opacity = '0';
  document.body.appendChild(exportVideo);

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let videoAudioStream: MediaStream | null = null;
  let rafId = 0;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error('Imeshindwa kufungua video kwa ajili ya kurekodi.'));
      };
      const cleanup = () => {
        exportVideo.removeEventListener('loadedmetadata', onLoaded);
        exportVideo.removeEventListener('error', onErr);
      };
      if (exportVideo.readyState >= 1) {
        resolve();
      } else {
        exportVideo.addEventListener('loadedmetadata', onLoaded);
        exportVideo.addEventListener('error', onErr);
      }
    });

    const totalDur = Number.isFinite(exportVideo.duration) && exportVideo.duration > 0 ? exportVideo.duration : 10;
    const clampedStart = Math.max(0, Math.min(Math.max(0, totalDur - 0.5), startSec));
    const endTime = Math.min(totalDur, clampedStart + Math.max(1, maxDurationSec));
    const clipDuration = Math.max(0.5, endTime - clampedStart);

    if (clampedStart > 0.05) {
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          exportVideo.removeEventListener('seeked', onSeeked);
          resolve();
        };
        exportVideo.addEventListener('seeked', onSeeked);
        exportVideo.currentTime = clampedStart;
      });
    }

    // Draw initial frame before starting MediaRecorder
    renderFrame(exportCanvas, exportVideo);

    const captureFn = (
      exportCanvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }
    ).captureStream;
    if (typeof captureFn !== 'function') {
      throw new Error('Kivinjari hiki hakiruhusu kurekodi canvas (captureStream).');
    }

    canvasStream = captureFn.call(exportCanvas, 30);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Attach original video audio cleanly without playing loudly through speakers
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        audioCtx = new AudioContextCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaElementSource(exportVideo);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
      } else {
        const vCap = (
          exportVideo as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          }
        );
        const captured = vCap.captureStream?.() || vCap.mozCaptureStream?.() || null;
        if (captured) {
          videoAudioStream = captured;
          captured.getAudioTracks().forEach((t) => combinedTracks.push(t));
        }
      }
    } catch {
      // Fallback: silent video track if browser blocks audio routing
    }

    const composedStream = new MediaStream(combinedTracks);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(composedStream, {
      mimeType,
      videoBitsPerSecond: 3_600_000,
    });

    const recordedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => {
        reject(new Error('Hitilafu imetokea wakati wa kurekodi poster video.'));
      };
      recorder.onstop = () => {
        const out = new Blob(chunks, { type: mimeType });
        if (out.size <= 0) {
          reject(new Error('Video iliyorekodiwa haina maudhui.'));
        } else {
          resolve(out);
        }
      };
    });

    let stopped = false;
    const stopRecording = () => {
      if (stopped) return;
      stopped = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      try {
        exportVideo.pause();
      } catch {
        // Ignore
      }
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
    };

    const onAbort = () => {
      stopRecording();
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.start(250);
    onProgress?.(2);

    try {
      await exportVideo.play();
    } catch {
      exportVideo.muted = true;
      await exportVideo.play();
    }

    const pumpFrame = () => {
      if (stopped) return;
      if (signal?.aborted) {
        stopRecording();
        return;
      }
      renderFrame(exportCanvas, exportVideo);
      const elapsed = Math.max(0, exportVideo.currentTime - clampedStart);
      const pct = Math.min(99, Math.max(2, Math.round((elapsed / clipDuration) * 100)));
      onProgress?.(pct);

      if (exportVideo.ended || exportVideo.currentTime >= endTime - 0.04) {
        onProgress?.(100);
        stopRecording();
        return;
      }
      rafId = requestAnimationFrame(pumpFrame);
    };

    exportVideo.addEventListener('ended', stopRecording, { once: true });
    rafId = requestAnimationFrame(pumpFrame);

    const blob = await recordedPromise;
    signal?.removeEventListener('abort', onAbort);

    if (signal?.aborted) {
      throw new DOMException('Recording cancelled', 'AbortError');
    }

    return {
      blob,
      mimeType,
      extension,
      durationSec: Math.round(clipDuration),
    };
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
    try {
      exportVideo.pause();
    } catch {
      // Ignore
    }
    canvasStream?.getTracks().forEach((t) => t.stop());
    videoAudioStream?.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
    exportVideo.remove();
  }
}

export function formatVideoClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
