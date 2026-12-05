import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { db, storage } from './firebase';
import { createDemoDataset } from './demoData';
import type {
  AppUser,
  Household,
  InventorySession,
  Location,
  LocationIcon,
  Observation,
  PhotoRecord,
} from '../types/inventory';

export interface InventorySnapshot {
  locations: Location[];
  sessions: InventorySession[];
  photos: PhotoRecord[];
  observations: Observation[];
}

export interface InventoryRepository {
  ensureHousehold(user: AppUser): Promise<Household>;
  updateHouseholdMembers(householdId: string, memberEmails: string[]): Promise<void>;
  updateHouseholdName(householdId: string, name: string): Promise<void>;
  subscribeAll(
    householdId: string,
    onChange: (partial: Partial<InventorySnapshot>) => void,
    onError: (err: Error) => void
  ): Unsubscribe;

  createLocation(
    householdId: string,
    input: { name: string; description: string; icon: LocationIcon }
  ): Promise<Location>;
  deleteLocation(householdId: string, locationId: string): Promise<void>;

  createSession(
    householdId: string,
    input: { locationId: string; locationName: string; title: string; note: string }
  ): Promise<InventorySession>;

  uploadPhotoRecord(
    householdId: string,
    input: {
      photoId: string;
      sessionId: string;
      locationId: string;
      locationName: string;
      zoneNote: string;
      fullBlob: Blob;
      thumbBlob: Blob;
      fullDataUrl: string;
      thumbDataUrl: string;
      width: number;
      height: number;
      capturedAt: number;
    }
  ): Promise<PhotoRecord>;

  updatePhotoRecord(
    householdId: string,
    photoId: string,
    patch: Partial<PhotoRecord>
  ): Promise<void>;

  deletePhotoAndObservations(
    householdId: string,
    photo: PhotoRecord
  ): Promise<void>;

  replacePhotoObservations(
    householdId: string,
    photoId: string,
    observations: Omit<Observation, 'id'>[]
  ): Promise<Observation[]>;

  addObservation(
    householdId: string,
    observation: Omit<Observation, 'id'>
  ): Promise<Observation>;

  updateObservation(
    householdId: string,
    observationId: string,
    patch: Partial<Observation>
  ): Promise<void>;

  deleteObservation(householdId: string, observationId: string): Promise<void>;

  resetDemoData?(): Promise<void>;
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/* ==========================================================================
   1. FIREBASE REPOSITORY (Firestore + Firebase Storage)
   ========================================================================== */

export class FirebaseRepository implements InventoryRepository {
  private requireDb() {
    if (!db) throw new Error('Firestore är inte konfigurerat.');
    return db;
  }

  private requireStorage() {
    if (!storage) throw new Error('Firebase Storage är inte konfigurerat.');
    return storage;
  }

  async ensureHousehold(user: AppUser): Promise<Household> {
    const firestore = this.requireDb();
    const email = normalizeEmail(user.email);

    const householdsCol = collection(firestore, 'households');
    const q = query(householdsCol, where('memberEmails', 'array-contains', email));
    const snap = await getDocs(q);

    if (!snap.empty) {
      const first = snap.docs[0];
      return { id: first.id, ...(first.data() as Omit<Household, 'id'>) };
    }

    const householdId = `hh_${user.uid.slice(0, 12)}`;
    const newHousehold: Omit<Household, 'id'> = {
      name: `${user.displayName ? `${user.displayName.split(' ')[0]}s` : 'Mitt'} hushåll`,
      ownerUid: user.uid,
      ownerEmail: email,
      memberEmails: [email],
      createdAt: Date.now(),
    };

    await setDoc(doc(firestore, 'households', householdId), newHousehold);

    // Seed three helpful default locations so the user can start snapping immediately
    const defaults: Array<{ name: string; description: string; icon: LocationIcon }> = [
      { name: 'Garaget', description: 'Bil, cyklar, verktyg och maskiner', icon: 'garage' },
      { name: 'Förrådet', description: 'Hyllor, arbetsbord och säsongsprylar', icon: 'storage' },
      { name: 'Uthuset', description: 'Trädgårdsredskap och utrustning', icon: 'shed' },
    ];
    const batch = writeBatch(firestore);
    for (const loc of defaults) {
      const locRef = doc(collection(firestore, 'households', householdId, 'locations'));
      batch.set(locRef, { ...loc, createdAt: Date.now() });
    }
    await batch.commit();

    return { id: householdId, ...newHousehold };
  }

  async updateHouseholdMembers(householdId: string, memberEmails: string[]): Promise<void> {
    const firestore = this.requireDb();
    const cleaned = Array.from(new Set(memberEmails.map(normalizeEmail).filter(Boolean)));
    await updateDoc(doc(firestore, 'households', householdId), {
      memberEmails: cleaned,
    });
  }

  async updateHouseholdName(householdId: string, name: string): Promise<void> {
    const firestore = this.requireDb();
    await updateDoc(doc(firestore, 'households', householdId), {
      name: name.trim(),
    });
  }

  subscribeAll(
    householdId: string,
    onChange: (partial: Partial<InventorySnapshot>) => void,
    onError: (err: Error) => void
  ): Unsubscribe {
    const firestore = this.requireDb();
    const unsubs: Unsubscribe[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'households', householdId, 'locations'), orderBy('createdAt', 'asc')),
        (snap) => {
          onChange({
            locations: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Location, 'id'>) })),
          });
        },
        onError
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'households', householdId, 'sessions'), orderBy('createdAt', 'desc')),
        (snap) => {
          onChange({
            sessions: snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<InventorySession, 'id'>),
            })),
          });
        },
        onError
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'households', householdId, 'photos'), orderBy('capturedAt', 'desc')),
        (snap) => {
          onChange({
            photos: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoRecord, 'id'>) })),
          });
        },
        onError
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(firestore, 'households', householdId, 'observations'),
          orderBy('observedAt', 'desc')
        ),
        (snap) => {
          onChange({
            observations: snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Observation, 'id'>),
            })),
          });
        },
        onError
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }

  async createLocation(
    householdId: string,
    input: { name: string; description: string; icon: LocationIcon }
  ): Promise<Location> {
    const firestore = this.requireDb();
    const payload: Omit<Location, 'id'> = {
      name: input.name.trim(),
      description: input.description.trim(),
      icon: input.icon,
      createdAt: Date.now(),
    };
    const docRef = await addDoc(
      collection(firestore, 'households', householdId, 'locations'),
      payload
    );
    return { id: docRef.id, ...payload };
  }

  async deleteLocation(householdId: string, locationId: string): Promise<void> {
    const firestore = this.requireDb();
    await deleteDoc(doc(firestore, 'households', householdId, 'locations', locationId));
  }

  async createSession(
    householdId: string,
    input: { locationId: string; locationName: string; title: string; note: string }
  ): Promise<InventorySession> {
    const firestore = this.requireDb();
    const payload: Omit<InventorySession, 'id'> = {
      locationId: input.locationId,
      locationName: input.locationName,
      title: input.title.trim(),
      note: input.note.trim(),
      createdAt: Date.now(),
      photoCount: 0,
    };
    const docRef = await addDoc(
      collection(firestore, 'households', householdId, 'sessions'),
      payload
    );
    return { id: docRef.id, ...payload };
  }

  async uploadPhotoRecord(
    householdId: string,
    input: {
      photoId: string;
      sessionId: string;
      locationId: string;
      locationName: string;
      zoneNote: string;
      fullBlob: Blob;
      thumbBlob: Blob;
      fullDataUrl: string;
      thumbDataUrl: string;
      width: number;
      height: number;
      capturedAt: number;
    }
  ): Promise<PhotoRecord> {
    const firestore = this.requireDb();
    const fbStorage = this.requireStorage();

    const fullPath = `households/${householdId}/photos/${input.photoId}.jpg`;
    const thumbPath = `households/${householdId}/photos/${input.photoId}_thumb.jpg`;

    const fullRef = ref(fbStorage, fullPath);
    const thumbRef = ref(fbStorage, thumbPath);

    await Promise.all([
      uploadBytes(fullRef, input.fullBlob, { contentType: 'image/jpeg' }),
      uploadBytes(thumbRef, input.thumbBlob, { contentType: 'image/jpeg' }),
    ]);

    const [imageUrl, thumbnailUrl] = await Promise.all([
      getDownloadURL(fullRef),
      getDownloadURL(thumbRef),
    ]);

    const payload: Omit<PhotoRecord, 'id'> = {
      sessionId: input.sessionId,
      locationId: input.locationId,
      locationName: input.locationName,
      zoneNote: input.zoneNote.trim(),
      storagePath: fullPath,
      imageUrl,
      thumbnailUrl,
      sceneSummary: '',
      status: 'analyzing',
      width: input.width,
      height: input.height,
      capturedAt: input.capturedAt,
    };

    await setDoc(doc(firestore, 'households', householdId, 'photos', input.photoId), payload);
    await updateDoc(doc(firestore, 'households', householdId, 'sessions', input.sessionId), {
      photoCount: increment(1),
    });

    return { id: input.photoId, ...payload };
  }

  async updatePhotoRecord(
    householdId: string,
    photoId: string,
    patch: Partial<PhotoRecord>
  ): Promise<void> {
    const firestore = this.requireDb();
    const { id: _ignored, ...cleanPatch } = patch;
    void _ignored;
    await updateDoc(doc(firestore, 'households', householdId, 'photos', photoId), cleanPatch);
  }

  async deletePhotoAndObservations(householdId: string, photo: PhotoRecord): Promise<void> {
    const firestore = this.requireDb();
    const fbStorage = this.requireStorage();

    const obsSnap = await getDocs(
      query(
        collection(firestore, 'households', householdId, 'observations'),
        where('photoId', '==', photo.id)
      )
    );

    const batch = writeBatch(firestore);
    obsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(firestore, 'households', householdId, 'photos', photo.id));
    await batch.commit();

    if (photo.storagePath) {
      const thumbPath = photo.storagePath.replace(/\.jpg$/, '_thumb.jpg');
      await Promise.allSettled([
        deleteObject(ref(fbStorage, photo.storagePath)),
        deleteObject(ref(fbStorage, thumbPath)),
      ]);
    }
  }

  async replacePhotoObservations(
    householdId: string,
    photoId: string,
    observations: Omit<Observation, 'id'>[]
  ): Promise<Observation[]> {
    const firestore = this.requireDb();
    const obsCol = collection(firestore, 'households', householdId, 'observations');
    const existing = await getDocs(query(obsCol, where('photoId', '==', photoId)));

    const batch = writeBatch(firestore);
    existing.docs.forEach((d) => batch.delete(d.ref));

    const created: Observation[] = [];
    for (const item of observations) {
      const newRef = doc(obsCol);
      batch.set(newRef, item);
      created.push({ id: newRef.id, ...item });
    }

    await batch.commit();
    return created;
  }

  async addObservation(
    householdId: string,
    observation: Omit<Observation, 'id'>
  ): Promise<Observation> {
    const firestore = this.requireDb();
    const docRef = await addDoc(
      collection(firestore, 'households', householdId, 'observations'),
      observation
    );
    return { id: docRef.id, ...observation };
  }

  async updateObservation(
    householdId: string,
    observationId: string,
    patch: Partial<Observation>
  ): Promise<void> {
    const firestore = this.requireDb();
    const { id: _ignored, ...cleanPatch } = patch;
    void _ignored;
    await updateDoc(
      doc(firestore, 'households', householdId, 'observations', observationId),
      cleanPatch
    );
  }

  async deleteObservation(householdId: string, observationId: string): Promise<void> {
    const firestore = this.requireDb();
    await deleteDoc(doc(firestore, 'households', householdId, 'observations', observationId));
  }
}

/* ==========================================================================
   2. LOCAL INDEXEDDB REPOSITORY (Works out-of-the-box for local testing!)
   ========================================================================== */

const IDB_NAME = 'whereis_local_db';
const IDB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'snapshot_v1';

interface LocalState extends InventorySnapshot {
  household: Household;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        idb.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readLocalState(): Promise<LocalState | null> {
  const idb = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
    req.onsuccess = () => resolve((req.result as LocalState) || null);
    req.onerror = () => reject(req.error);
  });
}

async function writeLocalState(state: LocalState): Promise<void> {
  const idb = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(state, STATE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export class LocalRepository implements InventoryRepository {
  private listeners = new Set<(partial: Partial<InventorySnapshot>) => void>();
  private cache: LocalState | null = null;

  private async loadState(user?: AppUser): Promise<LocalState> {
    if (this.cache) return this.cache;
    const saved = await readLocalState();
    if (saved) {
      this.cache = saved;
      return saved;
    }

    const demo = createDemoDataset();
    const email = normalizeEmail(user?.email || 'demo@lokalt.se');
    const initial: LocalState = {
      household: {
        id: 'local-household',
        name: 'Demohushållet (Lokalt)',
        ownerUid: user?.uid || 'local-user',
        ownerEmail: email,
        memberEmails: [email],
        createdAt: Date.now(),
      },
      ...demo,
    };
    this.cache = initial;
    await writeLocalState(initial);
    return initial;
  }

  private async commit(next: LocalState): Promise<void> {
    this.cache = next;
    await writeLocalState(next);
    const snap: InventorySnapshot = {
      locations: [...next.locations],
      sessions: [...next.sessions].sort((a, b) => b.createdAt - a.createdAt),
      photos: [...next.photos].sort((a, b) => b.capturedAt - a.capturedAt),
      observations: [...next.observations].sort((a, b) => b.observedAt - a.observedAt),
    };
    this.listeners.forEach((cb) => cb(snap));
  }

  async ensureHousehold(user: AppUser): Promise<Household> {
    const state = await this.loadState(user);
    return state.household;
  }

  async updateHouseholdMembers(_householdId: string, memberEmails: string[]): Promise<void> {
    const state = await this.loadState();
    const cleaned = Array.from(new Set(memberEmails.map(normalizeEmail).filter(Boolean)));
    await this.commit({
      ...state,
      household: { ...state.household, memberEmails: cleaned },
    });
  }

  async updateHouseholdName(_householdId: string, name: string): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      household: { ...state.household, name: name.trim() },
    });
  }

  subscribeAll(
    _householdId: string,
    onChange: (partial: Partial<InventorySnapshot>) => void,
    onError: (err: Error) => void
  ): Unsubscribe {
    this.listeners.add(onChange);
    this.loadState()
      .then((state) => {
        onChange({
          locations: [...state.locations],
          sessions: [...state.sessions].sort((a, b) => b.createdAt - a.createdAt),
          photos: [...state.photos].sort((a, b) => b.capturedAt - a.capturedAt),
          observations: [...state.observations].sort((a, b) => b.observedAt - a.observedAt),
        });
      })
      .catch((err) => onError(err instanceof Error ? err : new Error(String(err))));

    return () => {
      this.listeners.delete(onChange);
    };
  }

  async createLocation(
    _householdId: string,
    input: { name: string; description: string; icon: LocationIcon }
  ): Promise<Location> {
    const state = await this.loadState();
    const loc: Location = {
      id: makeId('loc'),
      name: input.name.trim(),
      description: input.description.trim(),
      icon: input.icon,
      createdAt: Date.now(),
    };
    await this.commit({ ...state, locations: [...state.locations, loc] });
    return loc;
  }

  async deleteLocation(_householdId: string, locationId: string): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      locations: state.locations.filter((l) => l.id !== locationId),
    });
  }

  async createSession(
    _householdId: string,
    input: { locationId: string; locationName: string; title: string; note: string }
  ): Promise<InventorySession> {
    const state = await this.loadState();
    const session: InventorySession = {
      id: makeId('sess'),
      locationId: input.locationId,
      locationName: input.locationName,
      title: input.title.trim(),
      note: input.note.trim(),
      createdAt: Date.now(),
      photoCount: 0,
    };
    await this.commit({ ...state, sessions: [session, ...state.sessions] });
    return session;
  }

  async uploadPhotoRecord(
    _householdId: string,
    input: {
      photoId: string;
      sessionId: string;
      locationId: string;
      locationName: string;
      zoneNote: string;
      fullBlob: Blob;
      thumbBlob: Blob;
      fullDataUrl: string;
      thumbDataUrl: string;
      width: number;
      height: number;
      capturedAt: number;
    }
  ): Promise<PhotoRecord> {
    const state = await this.loadState();
    const photo: PhotoRecord = {
      id: input.photoId,
      sessionId: input.sessionId,
      locationId: input.locationId,
      locationName: input.locationName,
      zoneNote: input.zoneNote.trim(),
      storagePath: `local/${input.photoId}.jpg`,
      imageUrl: input.fullDataUrl,
      thumbnailUrl: input.thumbDataUrl,
      sceneSummary: '',
      status: 'analyzing',
      width: input.width,
      height: input.height,
      capturedAt: input.capturedAt,
    };
    const sessions = state.sessions.map((s) =>
      s.id === input.sessionId ? { ...s, photoCount: s.photoCount + 1 } : s
    );
    await this.commit({
      ...state,
      sessions,
      photos: [photo, ...state.photos],
    });
    return photo;
  }

  async updatePhotoRecord(
    _householdId: string,
    photoId: string,
    patch: Partial<PhotoRecord>
  ): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      photos: state.photos.map((p) => (p.id === photoId ? { ...p, ...patch } : p)),
    });
  }

  async deletePhotoAndObservations(_householdId: string, photo: PhotoRecord): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      photos: state.photos.filter((p) => p.id !== photo.id),
      observations: state.observations.filter((o) => o.photoId !== photo.id),
    });
  }

  async replacePhotoObservations(
    _householdId: string,
    photoId: string,
    observations: Omit<Observation, 'id'>[]
  ): Promise<Observation[]> {
    const state = await this.loadState();
    const created: Observation[] = observations.map((item) => ({
      id: makeId('obs'),
      ...item,
    }));
    const remaining = state.observations.filter((o) => o.photoId !== photoId);
    await this.commit({
      ...state,
      observations: [...created, ...remaining],
    });
    return created;
  }

  async addObservation(
    _householdId: string,
    observation: Omit<Observation, 'id'>
  ): Promise<Observation> {
    const state = await this.loadState();
    const created: Observation = { id: makeId('obs'), ...observation };
    await this.commit({
      ...state,
      observations: [created, ...state.observations],
    });
    return created;
  }

  async updateObservation(
    _householdId: string,
    observationId: string,
    patch: Partial<Observation>
  ): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      observations: state.observations.map((o) =>
        o.id === observationId ? { ...o, ...patch } : o
      ),
    });
  }

  async deleteObservation(_householdId: string, observationId: string): Promise<void> {
    const state = await this.loadState();
    await this.commit({
      ...state,
      observations: state.observations.filter((o) => o.id !== observationId),
    });
  }

  async resetDemoData(): Promise<void> {
    const state = await this.loadState();
    const demo = createDemoDataset();
    await this.commit({
      household: state.household,
      ...demo,
    });
  }
}
