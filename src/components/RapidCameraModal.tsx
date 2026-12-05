import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Loader2,
  MapPin,
  X,
} from 'lucide-react';
import type { PreparedImage } from '../lib/imageUtils';
import { ZoneNoteInput } from './ZoneNoteInput';
import type { Location, UploadQueueItem } from '../types/inventory';

interface RapidCameraModalProps {
  location: Location;
  zoneNote: string;
  onChangeZoneNote: (note: string) => void;
  onCapturePhoto: (prepared: PreparedImage, fileName: string, currentZoneNote: string) => void;
  onClose: () => void;
  onFallbackSystemCamera: () => void;
  sessionQueueItems: UploadQueueItem[];
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Kunde inte spara bildruta.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Kunde inte läsa bilddata.'));
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader-fel'));
    reader.readAsDataURL(blob);
  });
}

function drawResized(
  video: HTMLVideoElement,
  maxDim: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  let width = video.videoWidth || 1280;
  let height = video.videoHeight || 720;

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Saknar 2D-canvas');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, 0, 0, width, height);
  return { canvas, width, height };
}

export function RapidCameraModal({
  location,
  zoneNote,
  onChangeZoneNote,
  onCapturePhoto,
  onClose,
  onFallbackSystemCamera,
  sessionQueueItems,
}: RapidCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const zoneNoteRef = useRef(zoneNote);
  zoneNoteRef.current = zoneNote;

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [flashVisible, setFlashVisible] = useState(false);
  const [shotCount, setShotCount] = useState(0);
  const [lastThumbUrl, setLastThumbUrl] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      trackRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Din webbläsare saknar stöd för inbyggd kamera.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0] || null;
        trackRef.current = videoTrack;

        // Check flashlight / torch capability (super helpful in dark garages/sheds)
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          if (caps.torch) {
            setTorchSupported(true);
          }
        }

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play();
          setCameraReady(true);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Kamerabehörighet nekades. Tillåt kameran i webbläsaren eller använd systemkameran.'
          );
        } else {
          setCameraError('Kunde inte starta bakre kameran. Testa systemkameran nedan.');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [stopCamera]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || !cameraReady || capturing || video.videoWidth === 0) return;

    setCapturing(true);
    setFlashVisible(true);
    window.setTimeout(() => setFlashVisible(false), 140);

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore
      }
    }

    try {
      const full = drawResized(video, 1600);
      const thumb = drawResized(video, 480);

      const [fullBlob, thumbBlob] = await Promise.all([
        canvasToBlob(full.canvas, 0.84),
        canvasToBlob(thumb.canvas, 0.72),
      ]);

      const [fullDataUrl, thumbDataUrl] = await Promise.all([
        blobToDataUrl(fullBlob),
        blobToDataUrl(thumbBlob),
      ]);

      const prepared: PreparedImage = {
        fullBlob,
        thumbBlob,
        fullDataUrl,
        thumbDataUrl,
        base64: fullDataUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        width: full.width,
        height: full.height,
      };

      const nextCount = shotCount + 1;
      setShotCount(nextCount);
      setLastThumbUrl(thumbDataUrl);

      const fileName = `${location.name.toLowerCase().replace(/\s+/g, '-')}-${nextCount}.jpg`;
      onCapturePhoto(prepared, fileName, zoneNoteRef.current);
    } finally {
      setCapturing(false);
    }
  };

  const handleDone = () => {
    stopCamera();
    onClose();
  };

  const doneCount = sessionQueueItems.filter((q) => q.status === 'done').length;
  const inFlightCount = sessionQueueItems.filter(
    (q) =>
      q.status === 'queued' ||
      q.status === 'compressing' ||
      q.status === 'uploading' ||
      q.status === 'analyzing'
  ).length;
  const totalFound = sessionQueueItems.reduce((sum, q) => sum + (q.foundCount || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Live Video Preview */}
      <div className="relative flex-1 overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted
          className="h-full w-full object-cover"
        />

        {/* Shutter Flash Overlay */}
        <div
          className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${
            flashVisible ? 'opacity-70' : 'opacity-0'
          }`}
        />

        {/* Top HUD Bar */}
        <div className="absolute top-0 right-0 left-0 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 backdrop-blur-md">
              <MapPin className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="truncate text-sm font-bold">{location.name}</span>
            </div>

            <div className="flex items-center gap-2">
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition ${
                    torchOn
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-black/55 text-white hover:bg-black/75'
                  }`}
                  title={torchOn ? 'Stäng av ficklampa' : 'Tänd ficklampa'}
                >
                  {torchOn ? (
                    <Flashlight className="h-4 w-4" />
                  ) : (
                    <FlashlightOff className="h-4 w-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleDone}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
                aria-label="Stäng kamera"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Quick inline zone note input (with voice) while walking between shelves */}
          <div className="mt-2.5 flex items-center gap-2">
            <ZoneNoteInput
              value={zoneNote}
              onChange={onChangeZoneNote}
              variant="camera"
              placeholder='Delplats (skriv eller tryck mick, t.ex. "Hylla 2")...'
            />
          </div>

          {zoneNote.trim() && (
            <div className="mt-1.5 text-[11px] text-amber-200/95">
              Gäller alla nya kort tills du ändrar: <strong>{zoneNote.trim()}</strong>
            </div>
          )}

          {/* Live background processing status pill */}
          {sessionQueueItems.length > 0 && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
              {inFlightCount > 0 ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  <span className="text-amber-200">
                    Bakgrundsanalys: {doneCount}/{sessionQueueItems.length} klara
                    {totalFound > 0 ? ` (${totalFound} prylar)` : ''}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-200">
                    Alla {doneCount} analyserade · {totalFound} prylar hittade
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Loading or Error overlay */}
        {!cameraReady && !cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90">
            <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
            <p className="text-sm text-slate-300">Startar kameran...</p>
          </div>
        )}

        {cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
            <AlertCircle className="h-10 w-10 text-amber-400" />
            <p className="mt-3 max-w-sm text-sm text-slate-200">{cameraError}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                  onFallbackSystemCamera();
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Camera className="h-4 w-4" />
                Använd systemkamera
              </button>
              <button
                type="button"
                onClick={handleDone}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200"
              >
                Stäng
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Shutter & Done Bar */}
      <div className="border-t border-white/10 bg-slate-950/95 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md items-center justify-between gap-4">
          {/* Last shot preview + counter */}
          <div className="flex w-24 items-center gap-2">
            {lastThumbUrl ? (
              <div className="relative">
                <img
                  src={lastThumbUrl}
                  alt="Senaste foto"
                  className="h-12 w-12 rounded-xl border-2 border-amber-400 object-cover"
                />
                <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-extrabold text-slate-950">
                  {shotCount}
                </span>
              </div>
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-slate-700 text-[11px] text-slate-500">
                0 st
              </div>
            )}
          </div>

          {/* Giant tactile rapid-fire shutter button */}
          <button
            type="button"
            onClick={handleSnap}
            disabled={!cameraReady || capturing}
            aria-label="Ta foto"
            className="group relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/15 p-1.5 transition active:scale-90 disabled:opacity-40"
          >
            <span className="block h-full w-full rounded-full bg-white transition group-active:bg-amber-400" />
          </button>

          {/* Prominent Done button */}
          <div className="flex w-24 justify-end">
            <button
              type="button"
              onClick={handleDone}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                shotCount > 0
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              Klart
            </button>
          </div>
        </div>

        <p className="mt-2.5 text-center text-[11px] text-slate-400">
          Knäpp hur många kort du vill — uppladdning &amp; AI körs automatiskt i bakgrunden.
        </p>
      </div>
    </div>
  );
}
