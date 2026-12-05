export type BoundingBox2D = [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0-1000

export type ItemCategory =
  | 'Handverktyg'
  | 'Elverktyg'
  | 'Skruv & fästelement'
  | 'Trädgård & utomhus'
  | 'Färg & kemi'
  | 'El & belysning'
  | 'Bil & cykel'
  | 'Sport & fritid'
  | 'Förvaring & lådor'
  | 'Övrigt';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Handverktyg',
  'Elverktyg',
  'Skruv & fästelement',
  'Trädgård & utomhus',
  'Färg & kemi',
  'El & belysning',
  'Bil & cykel',
  'Sport & fritid',
  'Förvaring & lådor',
  'Övrigt',
];

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type PhotoStatus = 'uploading' | 'analyzing' | 'done' | 'error';

export type LocationIcon =
  | 'garage'
  | 'shed'
  | 'storage'
  | 'attic'
  | 'basement'
  | 'workshop'
  | 'outdoor'
  | 'box';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export interface Household {
  id: string;
  name: string;
  ownerUid: string;
  ownerEmail: string;
  memberEmails: string[];
  createdAt: number;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  icon: LocationIcon;
  createdAt: number;
}

export interface InventorySession {
  id: string;
  locationId: string;
  locationName: string;
  title: string;
  note: string;
  createdAt: number;
  photoCount: number;
}

export interface PhotoRecord {
  id: string;
  sessionId: string;
  locationId: string;
  locationName: string;
  zoneNote: string;
  storagePath: string;
  imageUrl: string;
  thumbnailUrl: string;
  sceneSummary: string;
  status: PhotoStatus;
  errorMessage?: string;
  width: number;
  height: number;
  capturedAt: number;
  analyzedAt?: number;
}

export interface Observation {
  id: string;
  photoId: string;
  sessionId: string;
  locationId: string;
  locationName: string;
  name: string;
  aliases: string[];
  category: ItemCategory;
  description: string;
  placement: string;
  box2d?: BoundingBox2D;
  confidence: ConfidenceLevel;
  observedAt: number;
  manuallyEdited?: boolean;
}

export interface AIAnalyzedItem {
  name: string;
  aliases: string[];
  category: ItemCategory;
  description: string;
  placement: string;
  box2d?: BoundingBox2D;
  confidence: ConfidenceLevel;
}

export interface PhotoAnalysisResult {
  sceneSummary: string;
  items: AIAnalyzedItem[];
}

export interface ConversationTurn {
  role: 'user' | 'assistant';
  text: string;
  observationIds?: string[];
}

export interface SearchAnswer {
  query: string;
  answer: string;
  primaryObservationIds: string[];
  historicalObservationIds: string[];
  relatedSuggestions: string[];
  shouldEndConversation?: boolean;
  usedAI: boolean;
  timestamp: number;
}

export interface UploadQueueItem {
  localId: string;
  fileName: string;
  previewUrl: string;
  zoneNote?: string;
  status: 'queued' | 'compressing' | 'uploading' | 'analyzing' | 'done' | 'error';
  foundCount?: number;
  errorMessage?: string;
  photoId?: string;
}

export type AppMode = 'firebase' | 'local';

export type NavTab = 'search' | 'capture' | 'locations' | 'catalog' | 'settings';
