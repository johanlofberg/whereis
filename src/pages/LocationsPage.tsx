import { useMemo, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SwipeToDelete } from '../components/SwipeToDelete';
import {
  formatRelativeDateSv,
  LOCATION_ICON_OPTIONS,
  LocationIconGlyph,
} from '../components/LocationBadge';
import type { LocationIcon, PhotoRecord } from '../types/inventory';

interface LocationsPageProps {
  onOpenPhoto: (photo: PhotoRecord) => void;
  onGoCapture: () => void;
}

export function LocationsPage({ onOpenPhoto, onGoCapture }: LocationsPageProps) {
  const { locations, photos, observations, createLocation, deleteLocation, deletePhoto } = useApp();
  const [selectedLocId, setSelectedLocId] = useState<string>('all');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [icon, setIcon] = useState<LocationIcon>('garage');

  const obsCountByPhoto = useMemo(() => {
    const map = new Map<string, number>();
    observations.forEach((o) => map.set(o.photoId, (map.get(o.photoId) || 0) + 1));
    return map;
  }, [observations]);

  const statsByLocation = useMemo(() => {
    const map = new Map<string, { photos: number; items: number }>();
    locations.forEach((l) => map.set(l.id, { photos: 0, items: 0 }));
    photos.forEach((p) => {
      const cur = map.get(p.locationId);
      if (cur) cur.photos += 1;
    });
    observations.forEach((o) => {
      const cur = map.get(o.locationId);
      if (cur) cur.items += 1;
    });
    return map;
  }, [locations, photos, observations]);

  const visiblePhotos = useMemo(() => {
    if (selectedLocId === 'all') return photos;
    return photos.filter((p) => p.locationId === selectedLocId);
  }, [photos, selectedLocId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = await createLocation({ name, description: desc, icon });
    setSelectedLocId(created.id);
    setName('');
    setDesc('');
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Platser & Foton</h1>
          <p className="mt-1 text-sm text-slate-400">
            Bläddra per rum, klicka på ett foto för att redigera eller swipa ett kort åt vänster
            för att radera fotot och alla dess prylar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          Lägg till plats
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-amber-500/30 bg-slate-900 p-4"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Namn, t.ex. Garaget, Vinden, Snickarboa"
              required
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <select
              value={icon}
              onChange={(e) => setIcon(e.target.value as LocationIcon)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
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
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Kort beskrivning (valfritt)"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
            >
              Avbryt
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              Spara plats
            </button>
          </div>
        </form>
      )}

      {/* Location selector cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setSelectedLocId('all')}
          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
            selectedLocId === 'all'
              ? 'border-amber-400 bg-amber-500/15'
              : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Alla platser</span>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </div>
          <div className="mt-3 text-xs text-slate-400">
            {photos.length} foton · {observations.length} prylar
          </div>
        </button>

        {locations.map((loc) => {
          const stat = statsByLocation.get(loc.id) || { photos: 0, items: 0 };
          const active = selectedLocId === loc.id;
          return (
            <div
              key={loc.id}
              onClick={() => setSelectedLocId(loc.id)}
              className={`group relative cursor-pointer rounded-2xl border p-4 transition ${
                active
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      active ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-400'
                    }`}
                  >
                    <LocationIconGlyph icon={loc.icon} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{loc.name}</div>
                  </div>
                </div>
                {stat.photos === 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Ta bort den tomma platsen "${loc.name}"?`)) {
                        deleteLocation(loc.id);
                        if (selectedLocId === loc.id) setSelectedLocId('all');
                      }
                    }}
                    className="rounded p-1 text-slate-500 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-300"
                    title="Ta bort tom plats"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {loc.description && (
                <p className="mt-1.5 line-clamp-1 text-[11px] text-slate-400">{loc.description}</p>
              )}
              <div className="mt-2.5 text-xs text-slate-400">
                {stat.photos} foton · {stat.items} prylar
              </div>
            </div>
          );
        })}
      </div>

      {/* Photo Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2 text-sm text-slate-400">Inga foton på den här platsen ännu.</p>
          <button
            type="button"
            onClick={onGoCapture}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Camera className="h-4 w-4" />
            Fota nu
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo) => {
            const count = obsCountByPhoto.get(photo.id) || 0;
            return (
              <SwipeToDelete
                key={photo.id}
                onDelete={() => deletePhoto(photo)}
                deleteLabel="Ta bort kort"
                deleteSubLabel={count > 0 ? `+ ${count} pryl${count === 1 ? '' : 'ar'}` : undefined}
              >
                <div
                  onClick={() => onOpenPhoto(photo)}
                  className="group cursor-pointer overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 transition hover:border-amber-400/50"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-slate-950">
                    <img
                      src={photo.thumbnailUrl || photo.imageUrl}
                      alt={photo.sceneSummary || photo.locationName}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 ring-1 ring-white/10">
                      {photo.locationName}
                    </span>
                    <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/10">
                      <Sparkles className="h-3 w-3 text-amber-400" />
                      {count} prylar
                    </span>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-200">
                        {photo.zoneNote || 'Inventeringsfoto'}
                      </span>
                      <span className="shrink-0 text-slate-500">
                        {formatRelativeDateSv(photo.capturedAt)}
                      </span>
                    </div>
                    {photo.sceneSummary && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">
                        {photo.sceneSummary}
                      </p>
                    )}
                  </div>
                </div>
              </SwipeToDelete>
            );
          })}
        </div>
      )}
    </div>
  );
}
