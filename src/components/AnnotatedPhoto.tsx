import type { Observation } from '../types/inventory';

interface AnnotatedPhotoProps {
  imageUrl: string;
  alt: string;
  observations: Observation[];
  highlightedIds?: string[];
  selectedId?: string | null;
  onSelectObservation?: (obs: Observation) => void;
  showAllBoxes?: boolean;
  className?: string;
}

export function AnnotatedPhoto({
  imageUrl,
  alt,
  observations,
  highlightedIds = [],
  selectedId = null,
  onSelectObservation,
  showAllBoxes = true,
  className = '',
}: AnnotatedPhotoProps) {
  const highlightSet = new Set(highlightedIds);
  const hasFocus = Boolean(selectedId) || highlightSet.size > 0;

  const visibleObs = observations.filter((obs) => {
    if (!obs.box2d) return false;
    if (showAllBoxes) return true;
    return obs.id === selectedId || highlightSet.has(obs.id);
  });

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-slate-900 select-none ${className}`}
    >
      <img
        src={imageUrl}
        alt={alt}
        className="block h-auto w-full object-contain"
        loading="lazy"
      />

      <div className="pointer-events-none absolute inset-0">
        {visibleObs.map((obs) => {
          if (!obs.box2d) return null;
          const [ymin, xmin, ymax, xmax] = obs.box2d;
          const top = `${ymin / 10}%`;
          const left = `${xmin / 10}%`;
          const height = `${Math.max(2, (ymax - ymin) / 10)}%`;
          const width = `${Math.max(2, (xmax - xmin) / 10)}%`;

          const isPrimary = obs.id === selectedId || highlightSet.has(obs.id);
          const placeLabelBelow = ymin < 120;

          return (
            <button
              key={obs.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectObservation?.(obs);
              }}
              style={{ top, left, width, height }}
              className={`pointer-events-auto absolute rounded-md border-2 transition-all duration-200 ${
                isPrimary
                  ? 'bbox-highlight z-20 border-amber-400 bg-amber-400/15'
                  : hasFocus
                    ? 'z-10 border-sky-400/45 bg-sky-400/5 hover:border-sky-300 hover:bg-sky-400/15'
                    : 'z-10 border-emerald-400/75 bg-emerald-400/10 hover:border-amber-300 hover:bg-amber-400/15'
              }`}
              title={`${obs.name} — ${obs.placement}`}
            >
              <span
                className={`absolute left-0 max-w-[200px] truncate rounded px-1.5 py-0.5 text-[11px] font-semibold shadow-md ${
                  placeLabelBelow ? 'top-full mt-1' : 'bottom-full mb-1'
                } ${
                  isPrimary
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-950/85 text-slate-100 ring-1 ring-white/15'
                }`}
              >
                {obs.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
