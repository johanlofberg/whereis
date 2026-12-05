import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Images,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canUseAI } from '../lib/ai';
import type { PreparedImage } from '../lib/imageUtils';
import { RapidCameraModal } from '../components/RapidCameraModal';
import { ZoneNoteInput } from '../components/ZoneNoteInput';
import { LOCATION_ICON_OPTIONS, LocationIconGlyph } from '../components/LocationBadge';
import type { LocationIcon, PhotoRecord } from '../types/inventory';

interface CapturePageProps {
  onOpenPhoto: (photo: PhotoRecord) => void;
  onGoSettings: () => void;
}

export function CapturePage({ onOpenPhoto, onGoSettings }: CapturePageProps) {
  const {
    mode,
    locations,
    photos,
    uploadQueue,
    createLocation,
    uploadAndAnalyzeBatch,
    enqueueCapturedPhoto,
    clearCompletedQueue,
  } = useApp();

  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [zoneNote, setZoneNote] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const [rapidCameraOpen, setRapidCameraOpen] = useState(false);
  const [burstLocalIds, setBurstLocalIds] = useState<string[]>([]);

  // Quick create location
  const [creatingLoc, setCreatingLoc] = useState(false);
  const [newLocName, setNewLocName] = useState('');
  const [newLocDesc, setNewLocDesc] = useState('');
  const [newLocIcon, setNewLocIcon] = useState<LocationIcon>('storage');

  const systemCameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedLocationId && locations.length > 0) {
      setSelectedLocationId(locations[0].id);
    }
  }, [locations, selectedLocationId]);

  // Reset active session and zone note when switching room
  useEffect(() => {
    setActiveSessionId(undefined);
    setZoneNote('');
  }, [selectedLocationId]);

  const selectedLocation = locations.find((l) => l.id === selectedLocationId) || null;
  const aiReady = canUseAI(mode);

  const burstQueueItems = useMemo(() => {
    if (burstLocalIds.length === 0) return [];
    const set = new Set(burstLocalIds);
    return uploadQueue.filter((item) => set.has(item.localId));
  }, [uploadQueue, burstLocalIds]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !selectedLocation) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const session = await uploadAndAnalyzeBatch({
      files,
      location: selectedLocation,
      zoneNote,
      existingSessionId: activeSessionId,
    });
    setActiveSessionId(session.id);

    if (systemCameraInputRef.current) systemCameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleRapidCapture = (
    prepared: PreparedImage,
    fileName: string,
    currentZoneNote: string
  ) => {
    if (!selectedLocation) return;
    void enqueueCapturedPhoto({
      prepared,
      fileName,
      location: selectedLocation,
      zoneNote: currentZoneNote,
      sessionId: activeSessionId,
    }).then(({ localId, sessionId }) => {
      setActiveSessionId(sessionId);
      setBurstLocalIds((prev) => [localId, ...prev]);
    });
  };

  const handleOpenRapidCamera = () => {
    setBurstLocalIds([]);
    setRapidCameraOpen(true);
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim()) return;
    const created = await createLocation({
      name: newLocName,
      description: newLocDesc,
      icon: newLocIcon,
    });
    setSelectedLocationId(created.id);
    setNewLocName('');
    setNewLocDesc('');
    setCreatingLoc(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Inventera med kameran</h1>
        <p className="mt-1 text-sm text-slate-400">
          Välj utrymme och knäpp en hel serie foton i ett svep — allt laddas upp och analyseras av
          Gemini i bakgrunden.
        </p>
      </div>

      {!aiReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Ingen AI-nyckel är aktiv i lokalt läge ännu. Lägg in en Gemini API-nyckel under Konto
              eller logga in med Google/Firebase för automatisk bildanalys.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoSettings}
            className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
          >
            Öppna inställningar
          </button>
        </div>
      )}

      {/* Step 1: Pick Location */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            1. Var fotar du just nu?
          </span>
          <button
            type="button"
            onClick={() => setCreatingLoc((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Ny plats
          </button>
        </div>

        {creatingLoc && (
          <form
            onSubmit={handleCreateLocation}
            className="mb-4 space-y-3 rounded-2xl border border-amber-500/30 bg-slate-950/70 p-4"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={newLocName}
                onChange={(e) => setNewLocName(e.target.value)}
                placeholder="Platsens namn (t.ex. Vedboden, Vinden)"
                required
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <select
                value={newLocIcon}
                onChange={(e) => setNewLocIcon(e.target.value as LocationIcon)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {LOCATION_ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newLocDesc}
              onChange={(e) => setNewLocDesc(e.target.value)}
              placeholder="Valfri beskrivning..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingLoc(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Avbryt
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Skapa plats
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {locations.map((loc) => {
            const active = loc.id === selectedLocationId;
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => setSelectedLocationId(loc.id)}
                className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-white shadow-md shadow-amber-500/10'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <LocationIconGlyph icon={loc.icon} className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{loc.name}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Optional zone note (with voice input) */}
        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-medium text-slate-400">
            Valfri delplats / anteckning (skriv eller läs in med röst — går även inne i kameran!)
          </label>
          <ZoneNoteInput
            value={zoneNote}
            onChange={setZoneNote}
            variant="page"
            placeholder='T.ex. "Arbetsbänken", "Högra väggen hylla 2", "Blå plastbacken"'
          />
        </div>
      </section>

      {/* Step 2: Rapid-Fire Camera or Batch Gallery */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
          2. Fota i snabb följd eller välj från bildbiblioteket
        </div>

        <input
          ref={systemCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!selectedLocation}
            onClick={handleOpenRapidCamera}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 py-7 text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-50"
          >
            <div className="flex items-center gap-1.5">
              <Camera className="h-8 w-8 stroke-[2.25]" />
              <Zap className="h-5 w-5 fill-slate-950" />
            </div>
            <span className="text-base font-bold">Starta snabbfotografering</span>
            <span className="text-xs font-medium text-slate-900/80">
              Knäpp flera foton i rad i {selectedLocation?.name || 'rummet'} tills du trycker Klart
            </span>
          </button>

          <button
            type="button"
            disabled={!selectedLocation}
            onClick={() => galleryInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-6 py-7 text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-900 active:scale-[0.99] disabled:opacity-50"
          >
            <Images className="h-8 w-8 text-amber-400" />
            <span className="text-base font-bold">Välj flera foton</span>
            <span className="text-xs text-slate-400">
              Markera 1–30 foton från kamerarullen/datorn samtidigt
            </span>
          </button>
        </div>

        <div className="mt-3 text-center">
          <button
            type="button"
            disabled={!selectedLocation}
            onClick={() => systemCameraInputRef.current?.click()}
            className="text-xs text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline disabled:opacity-50"
          >
            Eller ta ett enstaka foto med telefonens vanliga kamera-app
          </button>
        </div>
      </section>

      {/* Step 3: Live AI Analysis Queue */}
      {uploadQueue.length > 0 && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-white">
                Bakgrundskö ({uploadQueue.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={clearCompletedQueue}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Rensa klara
            </button>
          </div>

          <div className="space-y-2.5">
            {uploadQueue.map((item) => {
              const photoRecord = item.photoId
                ? photos.find((p) => p.id === item.photoId)
                : undefined;

              return (
                <div
                  key={item.localId}
                  onClick={() => photoRecord && onOpenPhoto(photoRecord)}
                  className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                    photoRecord ? 'cursor-pointer hover:border-amber-400/50' : ''
                  } ${
                    item.status === 'error'
                      ? 'border-rose-500/40 bg-rose-500/10'
                      : item.status === 'done'
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-slate-800 bg-slate-950/70'
                  }`}
                >
                  <img
                    src={item.previewUrl}
                    alt={item.fileName}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-white">
                        {item.fileName}
                      </span>
                      {item.zoneNote && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          {item.zoneNote}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs">
                      {item.status === 'queued' && (
                        <span className="text-slate-400">Väntar i kö...</span>
                      )}
                      {item.status === 'compressing' && (
                        <span className="text-sky-300">Optimerar bild...</span>
                      )}
                      {item.status === 'uploading' && (
                        <span className="text-sky-300">Laddar upp...</span>
                      )}
                      {item.status === 'analyzing' && (
                        <span className="text-amber-300">
                          Gemini identifierar prylar &amp; placering...
                        </span>
                      )}
                      {item.status === 'done' && (
                        <span className="text-emerald-300">
                          Klar! Hittade {item.foundCount ?? 0} prylar — tryck för att se rutorna
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="text-rose-300">{item.errorMessage || 'Analysfel'}</span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {item.status === 'done' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : item.status === 'error' ? (
                      <AlertCircle className="h-5 w-5 text-rose-400" />
                    ) : (
                      <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full-screen Rapid-Fire Camera Modal */}
      {rapidCameraOpen && selectedLocation && (
        <RapidCameraModal
          location={selectedLocation}
          zoneNote={zoneNote}
          onChangeZoneNote={setZoneNote}
          onCapturePhoto={handleRapidCapture}
          onClose={() => setRapidCameraOpen(false)}
          onFallbackSystemCamera={() => systemCameraInputRef.current?.click()}
          sessionQueueItems={burstQueueItems}
        />
      )}
    </div>
  );
}
