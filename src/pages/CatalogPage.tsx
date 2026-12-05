import { useMemo, useRef, useState } from 'react';
import { Clock, MapPin, Package, RotateCcw, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SwipeToDelete } from '../components/SwipeToDelete';
import { formatRelativeDateSv } from '../components/LocationBadge';
import { ITEM_CATEGORIES, type Observation, type PhotoRecord } from '../types/inventory';

interface CatalogPageProps {
  onOpenPhoto: (photo: PhotoRecord, observationId: string) => void;
}

export function CatalogPage({ onOpenPhoto }: CatalogPageProps) {
  const { locations, photos, observations, deleteObservation, addManualObservation } = useApp();
  const [filterText, setFilterText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [undoItem, setUndoItem] = useState<Observation | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const photoMap = useMemo(() => {
    const map = new Map<string, PhotoRecord>();
    photos.forEach((p) => map.set(p.id, p));
    return map;
  }, [photos]);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return observations.filter((obs) => {
      if (selectedCategory !== 'all' && obs.category !== selectedCategory) return false;
      if (selectedLocationId !== 'all' && obs.locationId !== selectedLocationId) return false;
      if (!q) return true;
      const haystack = `${obs.name} ${obs.aliases.join(' ')} ${obs.description} ${obs.placement} ${obs.locationName} ${obs.category}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [observations, filterText, selectedCategory, selectedLocationId]);

  const handleSwipeDelete = async (obs: Observation) => {
    await deleteObservation(obs.id);
    setUndoItem(obs);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoItem(null), 5000);
  };

  const handleUndo = async () => {
    if (!undoItem) return;
    const { id: _oldId, ...rest } = undoItem;
    void _oldId;
    setUndoItem(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    await addManualObservation(rest);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Prylkatalog</h1>
          <p className="mt-1 text-sm text-slate-400">
            Alla {observations.length} registrerade fynd. Swipa en pryl åt vänster för att ta bort
            den.
          </p>
        </div>

        {undoItem && (
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ångra &ldquo;{undoItem.name}&rdquo;
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrera på namn, synonym, färg, märke..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pr-3 pl-10 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <select
          value={selectedLocationId}
          onChange={(e) => setSelectedLocationId(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none sm:col-span-3"
        >
          <option value="all">Alla platser</option>
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none sm:col-span-3"
        >
          <option value="all">Alla kategorier</option>
          {ITEM_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <Package className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2 text-sm text-slate-400">Inga prylar matchar filtret.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((obs) => {
            const photo = photoMap.get(obs.photoId);
            return (
              <SwipeToDelete
                key={obs.id}
                onDelete={() => handleSwipeDelete(obs)}
                deleteLabel="Ta bort"
              >
                <button
                  type="button"
                  onClick={() => photo && onOpenPhoto(photo, obs.id)}
                  className="group flex w-full items-start gap-3.5 rounded-2xl border border-slate-800 bg-slate-900 p-3.5 text-left transition hover:border-amber-400/50"
                >
                  {photo ? (
                    <img
                      src={photo.thumbnailUrl || photo.imageUrl}
                      alt={obs.name}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-slate-800"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-500">
                      <Package className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-bold text-white group-hover:text-amber-300">
                        {obs.name}
                      </h3>
                      <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                        {obs.category}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <MapPin className="h-3 w-3" />
                        {obs.locationName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatRelativeDateSv(obs.observedAt)}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-1 text-xs text-slate-300">{obs.placement}</p>
                  </div>
                </button>
              </SwipeToDelete>
            );
          })}
        </div>
      )}
    </div>
  );
}
