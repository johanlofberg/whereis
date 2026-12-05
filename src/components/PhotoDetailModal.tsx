import { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnnotatedPhoto } from './AnnotatedPhoto';
import { SwipeToDelete } from './SwipeToDelete';
import { formatFullDateSv } from './LocationBadge';
import { useApp } from '../context/AppContext';
import {
  ITEM_CATEGORIES,
  type ItemCategory,
  type Observation,
  type PhotoRecord,
} from '../types/inventory';

interface PhotoDetailModalProps {
  photo: PhotoRecord;
  initialObservationId?: string | null;
  onClose: () => void;
}

export function PhotoDetailModal({
  photo,
  initialObservationId = null,
  onClose,
}: PhotoDetailModalProps) {
  const {
    observations,
    reanalyzePhoto,
    deletePhoto,
    addManualObservation,
    updateObservation,
    deleteObservation,
  } = useApp();

  const photoObservations = useMemo(
    () => observations.filter((o) => o.photoId === photo.id),
    [observations, photo.id]
  );

  const [selectedId, setSelectedId] = useState<string | null>(initialObservationId);
  const [showAllBoxes, setShowAllBoxes] = useState(true);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [reanalyzeError, setReanalyzeError] = useState<string | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ItemCategory>('Övrigt');
  const [editPlacement, setEditPlacement] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAliases, setEditAliases] = useState('');

  // Manual add state
  const [addingManual, setAddingManual] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ItemCategory>('Handverktyg');
  const [newPlacement, setNewPlacement] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const startEditing = (obs: Observation) => {
    setEditingId(obs.id);
    setEditName(obs.name);
    setEditCategory(obs.category);
    setEditPlacement(obs.placement);
    setEditDescription(obs.description);
    setEditAliases(obs.aliases.join(', '));
  };

  const saveEdit = async () => {
    if (!editingId || !editName.trim()) return;
    await updateObservation(editingId, {
      name: editName.trim(),
      category: editCategory,
      placement: editPlacement.trim(),
      description: editDescription.trim(),
      aliases: editAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      manuallyEdited: true,
    });
    setEditingId(null);
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = await addManualObservation({
      photoId: photo.id,
      sessionId: photo.sessionId,
      locationId: photo.locationId,
      locationName: photo.locationName,
      name: newName.trim(),
      aliases: [],
      category: newCategory,
      description: newDescription.trim(),
      placement: newPlacement.trim() || photo.zoneNote || 'I bilden',
      confidence: 'high',
      observedAt: photo.capturedAt,
      manuallyEdited: true,
    });
    setSelectedId(created.id);
    setNewName('');
    setNewPlacement('');
    setNewDescription('');
    setAddingManual(false);
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    setReanalyzeError(null);
    try {
      await reanalyzePhoto(photo);
    } catch (err: unknown) {
      setReanalyzeError(err instanceof Error ? err.message : String(err));
    } finally {
      setReanalyzing(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!window.confirm('Ta bort fotot och alla dess identifierade prylar?')) return;
    setDeletingPhoto(true);
    try {
      await deletePhoto(photo);
      onClose();
    } finally {
      setDeletingPhoto(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
              <MapPin className="h-4 w-4 shrink-0" />
              <span className="truncate">{photo.locationName}</span>
              {photo.zoneNote && (
                <span className="truncate text-slate-400">· {photo.zoneNote}</span>
              )}
            </div>
            <p className="text-xs text-slate-400">{formatFullDateSv(photo.capturedAt)}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllBoxes((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              title="Visa/dölj alla markeringar"
            >
              {showAllBoxes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{showAllBoxes ? 'Alla rutor' : 'Bara vald'}</span>
            </button>

            <button
              type="button"
              onClick={handleReanalyze}
              disabled={reanalyzing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reanalyzing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Analysera om</span>
            </button>

            <button
              type="button"
              onClick={handleDeletePhoto}
              disabled={deletingPhoto}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
              title="Ta bort foto"
            >
              <Trash2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Stäng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Interactive Photo */}
          <div className="border-b border-slate-800 bg-slate-950/60 p-4 lg:col-span-7 lg:border-r lg:border-b-0">
            <AnnotatedPhoto
              imageUrl={photo.imageUrl}
              alt={photo.sceneSummary || photo.locationName}
              observations={photoObservations}
              selectedId={selectedId}
              highlightedIds={selectedId ? [selectedId] : []}
              onSelectObservation={(obs) =>
                setSelectedId((prev) => (prev === obs.id ? null : obs.id))
              }
              showAllBoxes={showAllBoxes}
            />

            {photo.sceneSummary && (
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-xs leading-relaxed text-slate-300">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI-sammanfattning av bilden
                </div>
                {photo.sceneSummary}
              </div>
            )}

            {reanalyzeError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                {reanalyzeError}
              </div>
            )}
          </div>

          {/* Right: Detected Items */}
          <div className="flex flex-col p-4 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Identifierade prylar ({photoObservations.length})
              </h3>
              <button
                type="button"
                onClick={() => setAddingManual((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Lägg till
              </button>
            </div>

            {addingManual && (
              <form
                onSubmit={handleAddManual}
                className="mb-3 space-y-2 rounded-xl border border-amber-500/30 bg-slate-800/70 p-3"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Namn, t.ex. Bultsax eller Spikpistol"
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ItemCategory)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newPlacement}
                    onChange={(e) => setNewPlacement(e.target.value)}
                    placeholder="Placering (t.ex. i lådan)"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Valfri beskrivning (färg, märke...)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingManual(false)}
                    className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                  >
                    Avbryt
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Spara pryl
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 overflow-y-auto pr-1">
              {photoObservations.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                  Inga prylar registrerade på detta foto ännu.
                </p>
              )}

              {photoObservations.map((obs) => {
                const isSelected = obs.id === selectedId;
                const isEditing = obs.id === editingId;

                if (isEditing) {
                  return (
                    <div
                      key={obs.id}
                      className="space-y-2 rounded-xl border border-amber-400/50 bg-slate-800 p-3"
                    >
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm font-medium text-white"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as ItemCategory)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        {ITEM_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editPlacement}
                        onChange={(e) => setEditPlacement(e.target.value)}
                        placeholder="Placering"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Beskrivning"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={editAliases}
                        onChange={(e) => setEditAliases(e.target.value)}
                        placeholder="Synonymer (komma-separerade)"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                        >
                          Avbryt
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Spara
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <SwipeToDelete
                    key={obs.id}
                    onDelete={() => deleteObservation(obs.id)}
                    deleteLabel="Ta bort"
                    className="rounded-xl"
                  >
                    <div
                      onClick={() => setSelectedId((prev) => (prev === obs.id ? null : obs.id))}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-amber-400 bg-amber-950/90'
                          : 'border-slate-800 bg-slate-900 hover:border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-100">{obs.name}</span>
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300 ring-1 ring-slate-700">
                              {obs.category}
                            </span>
                          </div>
                          {obs.placement && (
                            <p className="mt-1 text-xs text-amber-300/90">{obs.placement}</p>
                          )}
                          {obs.description && (
                            <p className="mt-1 text-xs text-slate-400">{obs.description}</p>
                          )}
                          {obs.aliases.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {obs.aliases.slice(0, 5).map((alias) => (
                                <span
                                  key={alias}
                                  className="rounded bg-slate-950/90 px-1.5 py-0.5 text-[10px] text-slate-400"
                                >
                                  {alias}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditing(obs);
                            }}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white"
                            title="Redigera"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteObservation(obs.id);
                            }}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                            title="Ta bort"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </SwipeToDelete>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
