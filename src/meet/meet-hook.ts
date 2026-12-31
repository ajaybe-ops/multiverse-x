/* MAIN-world hook for meet.google.com (injected at document_start).
 *
 * Patches navigator.mediaDevices.getUserMedia so every camera stream Meet receives is
 * backed by a canvas. Raw camera frames are transferred as ImageBitmaps to the hidden
 * MULTIVERSE X camera iframe (which runs the full WebGL engine) and the processed
 * ImageBitmaps are drawn onto the canvas that feeds canvas.captureStream(). Audio
 * tracks from the original stream are passed through untouched.
 *
 * When processing is disabled or not ready yet, raw frames are drawn straight to the
 * canvas, so toggling between original and transformed video is instant and safe.
 */
export {};

interface HookConfig {
  enabled: boolean;
  stamp?: number;
  [k: string]: unknown;
}

interface PendingResult {
  epoch: number;
  sentAt: number;
}

interface HookWindow extends Window {
  __mvxHooked?: boolean;
}

(() => {
  const w = window as HookWindow;
  if (w.__mvxHooked) return;
  w.__mvxHooked = true;

  const MAX_IN_FLIGHT = 2;
  const IFRAME_ID = 'mvx-meet-camera-frame';
  let config: HookConfig = { enabled: false };
  let iframeWin: Window | null = null;
  let iframeReady = false;
  let epoch = 0;
  let nextId = 1;
  let lastDrawnId = 0;
  const inFlight = new Map<number, PendingResult>();

  function findIframeWindow(): Window | null {
    const el = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
    return el?.contentWindow ?? null;
  }

  function onMessage(ev: MessageEvent): void {
    const data = ev.data as
      | { source?: string; type?: string; config?: HookConfig; id?: number; epoch?: number; bitmap?: ImageBitmap }
      | null;
    if (!data || typeof data !== 'object') return;

    if (data.source === 'mvx-bridge' && data.type === 'config' && data.config) {
      const wasEnabled = config.enabled;
      config = { ...data.config };
      if (wasEnabled !== config.enabled) {
        epoch++;
        inFlight.clear();
      }
      return;
    }

    if (data.source !== 'mvx-camera') return;
    if (data.type === 'ready') {
      iframeWin = (ev.source as Window | null) ?? findIframeWindow();
      iframeReady = true;
      epoch++;
      inFlight.clear();
      lastDrawnId = 0;
      // Let the iframe know the current config immediately (it also reads storage itself).
      try {
        iframeWin?.postMessage({ source: 'mvx-hook', type: 'config', config }, '*');
      } catch {
        iframeWin = null;
        iframeReady = false;
      }
      return;
    }

    if (data.type === 'bye') {
      iframeReady = false;
      iframeWin = null;
      return;
    }

    if (data.type === 'processed-error') {
      const id = Number(data.id ?? 0);
      inFlight.delete(id);
      return;
    }

    if (data.type === 'processed') {
      const id = Number(data.id ?? 0);
      const req = inFlight.get(id);
      if (req) inFlight.delete(id);
      const bmp = data.bitmap;
      if (!bmp) return;
      if (!config.enabled || (req && req.epoch !== epoch)) {
        bmp.close?.();
        return;
      }
      // Apply only newer frames so out-of-order responses never rewind the video.
      if (id <= lastDrawnId) {
        bmp.close?.();
        return;
      }
      lastDrawnId = id;
      const sink = sinks.get(sinkKeyFromSource(ev.source as Window | null)) ?? primarySink;
      if (sink) sink.applyProcessed(bmp);
      else bmp.close?.();
    }
  }

  window.addEventListener('message', onMessage);

  /* ───────────────────── Canvas sinks (one per wrapped camera call) ───────────────────── */

  interface Sink {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    applyProcessed: (bmp: ImageBitmap) => void;
    drawRaw: (source: CanvasImageSource, w: number, h: number) => void;
  }

  // Typically Meet requests one camera stream. We keep a primary sink and a queue for
  // the common case where getUserMedia is invoked again (device switch / reconnect).
  let primarySink: Sink | null = null;
  const sinks = new Map<Window | null, Sink>();
  let lastSink: Sink | null = null;

  function sinkKeyFromSource(source: Window | null): Window | null {
    // Responses come from the iframe window; the active sink is always `primarySink`
    // (the most recent wrapped stream). Keeping this helper makes multi-stream routing
    // possible without changing the message protocol.
    void source;
    return null;
  }

  function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, cw: number, ch: number): void {
    if (sw <= 0 || sh <= 0) return;
    const scale = Math.max(cw / sw, ch / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(src, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  function makeSink(): Sink {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })!;
    const sink: Sink = {
      canvas,
      ctx,
      applyProcessed(bmp: ImageBitmap) {
        if (canvas.width && canvas.height) {
          drawCover(ctx, bmp, bmp.width, bmp.height, canvas.width, canvas.height);
        }
        bmp.close?.();
      },
      drawRaw(source: CanvasImageSource, sw: number, sh: number) {
        if (canvas.width && canvas.height) drawCover(ctx, source, sw, sh, canvas.width, canvas.height);
      },
    };
    return sink;
  }

  function sendFrame(bmp: ImageBitmap, width: number, height: number): boolean {
    const target = iframeWin ?? findIframeWindow();
    if (!target) return false;
    if (target !== iframeWin) iframeWin = target;
    const id = nextId++;
    inFlight.set(id, { epoch, sentAt: performance.now() });
    try {
      target.postMessage({ source: 'mvx-hook', type: 'frame', id, epoch, width, height, bitmap: bmp }, '*', [bmp]);
      return true;
    } catch {
      inFlight.delete(id);
      return false;
    }
  }

  async function pumpTrack(track: MediaStreamTrack, sink: Sink): Promise<void> {
    const settings = track.getSettings?.() ?? {};
    const cw = Number(settings.width) || 1280;
    const ch = Number(settings.height) || 720;
    sink.canvas.width = cw;
    sink.canvas.height = ch;
    primarySink = sink;
    lastSink = sink;

    const AnyWindow = window as unknown as {
      MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack; maxBufferSize?: number }) => { readable: ReadableStream<VideoFrame> };
    };
    let reader: ReadableStreamDefaultReader<VideoFrame> | null = null;
    if (AnyWindow.MediaStreamTrackProcessor) {
      try {
        const processor = new AnyWindow.MediaStreamTrackProcessor({ track, maxBufferSize: 3 });
        reader = processor.readable.getReader();
      } catch {
        reader = null;
      }
    }

    if (reader) {
      try {
        for (;;) {
          const { value: frame, done } = await reader.read();
          if (done) break;
          if (!frame) continue;
          let bmp: ImageBitmap | null = null;
          try {
            bmp = await createImageBitmap(frame);
          } catch {
            bmp = null;
          }
          frame.close();
          if (!bmp) continue;
          // Keep the canvas sized to the actual incoming frames (handles camera switches).
          if (bmp.width > 0 && bmp.height > 0 && (sink.canvas.width !== bmp.width || sink.canvas.height !== bmp.height)) {
            // Preserve the initial aspect/output size to avoid surprising Meet; only resize if not yet set.
            if (!sink.canvas.width || !sink.canvas.height) {
              sink.canvas.width = bmp.width;
              sink.canvas.height = bmp.height;
            }
          }
          if (!config.enabled || !iframeReady || !iframeWin) {
            sink.drawRaw(bmp, bmp.width, bmp.height);
            bmp.close();
            continue;
          }
          // Drop frames while the pipeline is saturated instead of flickering back to raw.
          if (inFlight.size >= MAX_IN_FLIGHT) {
            bmp.close();
            continue;
          }
          // Reap stuck requests (iframe crashed / navigated) so the camera never freezes.
          const now = performance.now();
          for (const [id, req] of [...inFlight.entries()]) {
            if (now - req.sentAt > 2500) {
              inFlight.delete(id);
              if (req.epoch !== epoch) continue;
            }
          }
          if (!sendFrame(bmp, bmp.width, bmp.height)) {
            sink.drawRaw(bmp, bmp.width, bmp.height);
            bmp.close();
          }
        }
      } catch {
        // Stream ended or processor failed; fall through to the <video> pump.
      }
      if (track.readyState === 'ended') return;
    }

    // Fallback for browsers/environments without MediaStreamTrackProcessor:
    // play the track in a detached <video> and sample it.
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([track]);
    try {
      await video.play();
    } catch {
      return;
    }
    const grab = async (): Promise<void> => {
      if (track.readyState === 'ended') return;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        if (config.enabled && iframeReady && iframeWin && inFlight.size < MAX_IN_FLIGHT) {
          try {
            const bmp = await createImageBitmap(video);
            if (!sendFrame(bmp, bmp.width, bmp.height)) {
              sink.drawRaw(video, video.videoWidth, video.videoHeight);
              bmp.close();
            }
          } catch {
            sink.drawRaw(video, video.videoWidth, video.videoHeight);
          }
        } else if (!config.enabled || !iframeReady) {
          sink.drawRaw(video, video.videoWidth, video.videoHeight);
        }
      }
      window.setTimeout(() => void grab(), 1000 / 30);
    };
    void grab();
  }

  function wrapCameraStream(stream: MediaStream): MediaStream {
    const videoTracks = stream.getVideoTracks();
    const audioTracks = stream.getAudioTracks();
    if (!videoTracks.length) return stream;

    const sourceTrack = videoTracks[0];
    const sink = makeSink();
    const captured = sink.canvas.captureStream(30);
    const outTrack = captured.getVideoTracks()[0];
    if (outTrack) {
      try {
        outTrack.contentHint = 'motion';
      } catch {
        // ignore
      }
    }
    // Stop old wrapped streams' source tracks when Meet re-requests the camera.
    if (previousSource && previousSource !== sourceTrack && previousSource.readyState === 'live') {
      try {
        previousSource.stop();
      } catch {
        // ignore
      }
    }
    previousSource = sourceTrack;
    void pumpTrack(sourceTrack, sink);

    const out = new MediaStream();
    if (outTrack) out.addTrack(outTrack);
    for (const a of audioTracks) out.addTrack(a);
    // Expose a stable id/label make it easy for diagnostics to identify the transformed camera.
    return out;
  }

  let previousSource: MediaStreamTrack | null = null;

  const md = navigator.mediaDevices;
  if (md && typeof md.getUserMedia === 'function') {
    const original = md.getUserMedia.bind(md);
    md.getUserMedia = async function patchedGetUserMedia(constraints?: MediaStreamConstraints): Promise<MediaStream> {
      const stream = await original(constraints);
      try {
        if (stream.getVideoTracks().length > 0) return wrapCameraStream(stream);
      } catch {
        return stream;
      }
      return stream;
    };
  }

  // Touch `lastSink` so linters/minifiers do not drop it; it is the sink for the latest stream.
  void lastSink;
})();
