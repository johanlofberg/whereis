import {
  Archive,
  Box,
  Car,
  Hammer,
  Home,
  Layers,
  Trees,
  Warehouse,
} from 'lucide-react';
import type { LocationIcon } from '../types/inventory';

export const LOCATION_ICON_OPTIONS: Array<{ value: LocationIcon; label: string }> = [
  { value: 'garage', label: 'Garage' },
  { value: 'storage', label: 'Förråd' },
  { value: 'shed', label: 'Uthus' },
  { value: 'workshop', label: 'Verkstad' },
  { value: 'attic', label: 'Vind' },
  { value: 'basement', label: 'Källare' },
  { value: 'outdoor', label: 'Trädgård' },
  { value: 'box', label: 'Låda / Skåp' },
];

export function LocationIconGlyph({
  icon,
  className = 'h-5 w-5',
}: {
  icon: LocationIcon;
  className?: string;
}) {
  switch (icon) {
    case 'garage':
      return <Car className={className} />;
    case 'shed':
      return <Warehouse className={className} />;
    case 'storage':
      return <Archive className={className} />;
    case 'attic':
      return <Home className={className} />;
    case 'basement':
      return <Layers className={className} />;
    case 'workshop':
      return <Hammer className={className} />;
    case 'outdoor':
      return <Trees className={className} />;
    case 'box':
    default:
      return <Box className={className} />;
  }
}

export function formatRelativeDateSv(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'nyss';
  if (diffMin < 60) return `för ${diffMin} min sedan`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `för ${diffHours} tim sedan`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'igår';
  if (diffDays < 7) return `för ${diffDays} dagar sedan`;
  return new Date(timestamp).toLocaleDateString('sv-SE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateSv(timestamp: number): string {
  return new Date(timestamp).toLocaleString('sv-SE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
