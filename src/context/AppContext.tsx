import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured, signInWithGoogle, signOutGoogle } from '../lib/firebase';
import {
  FirebaseRepository,
  LocalRepository,
  type InventoryRepository,
} from '../lib/repository';
import { imageUrlToBase64, preparePhotoForUpload, type PreparedImage } from '../lib/imageUtils';
import { analyzeInventoryPhoto, askWhereIs } from '../lib/ai';
import type {
  AppMode,
  AppUser,
  ConversationTurn,
  Household,
  InventorySession,
  Location,
  LocationIcon,
  Observation,
  PhotoRecord,
  SearchAnswer,
  UploadQueueItem,
} from '../types/inventory';

interface AppContextValue {
  mode: AppMode;
  authReady: boolean;
  user: AppUser | null;
  household: Household | null;
  locations: Location[];
  sessions: InventorySession[];
  photos: PhotoRecord[];
  observations: Observation[];
  uploadQueue: UploadQueueItem[];
  errorBanner: string | null;
  clearError: () => void;

  loginWithGoogle: () => Promise<void>;
  enterLocalDemoMode: () => Promise<void>;
  logout: () => Promise<void>;

  createLocation: (input: {
    name: string;
    description: string;
    icon: LocationIcon;
  }) => Promise<Location>;
  deleteLocation: (locationId: string) => Promise<void>;

  uploadAndAnalyzeBatch: (input: {
    files: File[];
    location: Location;
    sessionTitle?: string;
    zoneNote?: string;
    existingSessionId?: string;
  }) => Promise<InventorySession>;

  enqueueCapturedPhoto: (input: {
    prepared: PreparedImage;
    fileName: string;
    location: Location;
    zoneNote?: string;
    sessionId?: string;
  }) => Promise<{ localId: string; sessionId: string }>;

  reanalyzePhoto: (photo: PhotoRecord) => Promise<void>;
  deletePhoto: (photo: PhotoRecord) => Promise<void>;

  addManualObservation: (obs: Omit<Observation, 'id'>) => Promise<Observation>;
  updateObservation: (id: string, patch: Partial<Observation>) => Promise<void>;
  deleteObservation: (id: string) => Promise<void>;

  runSearch: (
    query: string,
    options?: { fromVoice?: boolean; history?: ConversationTurn[] }
  ) => Promise<SearchAnswer>;

  updateHouseholdMembers: (emails: string[]) => Promise<void>;
  updateHouseholdName: (name: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
  clearCompletedQueue: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LOCAL_MODE_PREF = 'whereis_force_local_mode';

function makePhotoId(): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `ph_${Date.now().toString(36)}_${rand}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<AppMode>(() => {
    if (!isFirebaseConfigured) return 'local';
    if (typeof window !== 'undefined' && window.localStorage.getItem(LOCAL_MODE_PREF) === 'true') {
      return 'local';
    }
    return 'firebase';
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const firebaseRepoRef = useRef(new FirebaseRepository());
  const localRepoRef = useRef(new LocalRepository());

  // True non-blocking background worker queue (2 parallel jobs max)
  type PendingJob = {
    localId: string;
    householdId: string;
    location: Location;
    sessionId: string;
    zoneNote: string;
    capturedAt: number;
    file?: File;
    prepared?: PreparedImage;
  };
  const pendingJobsRef = useRef<PendingJob[]>([]);
  const activeWorkersRef = useRef(0);
  const activeBurstSessionRef = useRef<{ locationId: string; promise: Promise<InventorySession> } | null>(null);

  const repo: InventoryRepository = useMemo(
    () => (mode === 'firebase' ? firebaseRepoRef.current : localRepoRef.current),
    [mode]
  );

  // Auth listener
  useEffect(() => {
    if (mode === 'local') {
      setUser({
        uid: 'local-user',
        email: 'demo@lokalt.se',
        displayName: 'Lokalt testläge',
      });
      setAuthReady(true);
      return;
    }

    if (!auth) {
      setUser(null);
      setAuthReady(true);
      return;
    }

    setAuthReady(false);
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && fbUser.email) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email.split('@')[0],
          photoURL: fbUser.photoURL || undefined,
        });
      } else {
        setUser(null);
        setHousehold(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [mode]);

  // Household & real-time subscriptions
  useEffect(() => {
    if (!user) {
      setHousehold(null);
      setLocations([]);
      setSessions([]);
      setPhotos([]);
      setObservations([]);
      return;
    }

    let cancelled = false;
    let unsubData: (() => void) | null = null;

    repo
      .ensureHousehold(user)
      .then((hh) => {
        if (cancelled) return;
        setHousehold(hh);
        unsubData = repo.subscribeAll(
          hh.id,
          (partial) => {
            if (partial.locations) setLocations(partial.locations);
            if (partial.sessions) setSessions(partial.sessions);
            if (partial.photos) setPhotos(partial.photos);
            if (partial.observations) setObservations(partial.observations);
          },
          (err) => {
            setErrorBanner(`Kunde inte synka data: ${err.message}`);
          }
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setErrorBanner(`Kunde inte läsa hushåll: ${msg}`);
      });

    return () => {
      cancelled = true;
      if (unsubData) unsubData();
    };
  }, [user, repo]);

  const loginWithGoogle = useCallback(async () => {
    setErrorBanner(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LOCAL_MODE_PREF);
    }
    setMode('firebase');
    await signInWithGoogle();
  }, []);

  const enterLocalDemoMode = useCallback(async () => {
    setErrorBanner(null);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCAL_MODE_PREF, 'true');
    }
    setMode('local');
  }, []);

  const logout = useCallback(async () => {
    setErrorBanner(null);
    if (mode === 'firebase') {
      await signOutGoogle();
    } else if (isFirebaseConfigured) {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(LOCAL_MODE_PREF);
      }
      setMode('firebase');
      setUser(null);
    }
  }, [mode]);

  const createLocation = useCallback(
    async (input: { name: string; description: string; icon: LocationIcon }) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      return repo.createLocation(household.id, input);
    },
    [household, repo]
  );

  const deleteLocation = useCallback(
    async (locationId: string) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.deleteLocation(household.id, locationId);
    },
    [household, repo]
  );

  const updateQueueItem = useCallback((localId: string, patch: Partial<UploadQueueItem>) => {
    setUploadQueue((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  }, []);

  const drainQueueRef = useRef<() => void>(() => undefined);

  const runSingleJob = useCallback(
    async (job: PendingJob) => {
      const photoId = makePhotoId();
      try {
        let prepared = job.prepared;
        if (!prepared) {
          if (!job.file) throw new Error('Saknar bildfil.');
          updateQueueItem(job.localId, { status: 'compressing' });
          prepared = await preparePhotoForUpload(job.file);
        }

        updateQueueItem(job.localId, { status: 'uploading' });
        await repo.uploadPhotoRecord(job.householdId, {
          photoId,
          sessionId: job.sessionId,
          locationId: job.location.id,
          locationName: job.location.name,
          zoneNote: job.zoneNote,
          fullBlob: prepared.fullBlob,
          thumbBlob: prepared.thumbBlob,
          fullDataUrl: prepared.fullDataUrl,
          thumbDataUrl: prepared.thumbDataUrl,
          width: prepared.width,
          height: prepared.height,
          capturedAt: job.capturedAt,
        });

        updateQueueItem(job.localId, { status: 'analyzing', photoId });
        const analysis = await analyzeInventoryPhoto(
          prepared.base64,
          prepared.mimeType,
          {
            locationName: job.location.name,
            zoneNote: job.zoneNote,
          },
          mode
        );

        const obsPayloads: Omit<Observation, 'id'>[] = analysis.items.map((item) => ({
          photoId,
          sessionId: job.sessionId,
          locationId: job.location.id,
          locationName: job.location.name,
          name: item.name,
          aliases: item.aliases,
          category: item.category,
          description: item.description,
          placement: item.placement,
          ...(item.box2d ? { box2d: item.box2d } : {}),
          confidence: item.confidence,
          observedAt: job.capturedAt,
        }));

        await repo.replacePhotoObservations(job.householdId, photoId, obsPayloads);
        await repo.updatePhotoRecord(job.householdId, photoId, {
          status: 'done',
          sceneSummary: analysis.sceneSummary,
          analyzedAt: Date.now(),
        });

        updateQueueItem(job.localId, {
          status: 'done',
          foundCount: obsPayloads.length,
          photoId,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        updateQueueItem(job.localId, {
          status: 'error',
          errorMessage: message,
          photoId,
        });
        await repo
          .updatePhotoRecord(job.householdId, photoId, {
            status: 'error',
            errorMessage: message,
          })
          .catch(() => undefined);
      }
    },
    [repo, mode, updateQueueItem]
  );

  const drainQueue = useCallback(() => {
    const MAX_CONCURRENT = 2;
    while (activeWorkersRef.current < MAX_CONCURRENT && pendingJobsRef.current.length > 0) {
      const nextJob = pendingJobsRef.current.shift();
      if (!nextJob) break;
      activeWorkersRef.current += 1;
      void runSingleJob(nextJob).finally(() => {
        activeWorkersRef.current -= 1;
        drainQueueRef.current();
      });
    }
  }, [runSingleJob]);

  useEffect(() => {
    drainQueueRef.current = drainQueue;
  }, [drainQueue]);

  const getOrCreateSession = useCallback(
    async (
      householdId: string,
      location: Location,
      opts?: { existingSessionId?: string; sessionTitle?: string; zoneNote?: string }
    ): Promise<InventorySession> => {
      if (opts?.existingSessionId) {
        const found = sessions.find((s) => s.id === opts.existingSessionId);
        if (found) return found;
      }
      // Reuse in-flight burst session for the same location so rapid taps don't create duplicate sessions
      if (activeBurstSessionRef.current?.locationId === location.id) {
        return activeBurstSessionRef.current.promise;
      }
      const promise = repo.createSession(householdId, {
        locationId: location.id,
        locationName: location.name,
        title:
          opts?.sessionTitle?.trim() ||
          `Inventering ${location.name} — ${new Date().toLocaleDateString('sv-SE')}`,
        note: opts?.zoneNote || '',
      });
      activeBurstSessionRef.current = { locationId: location.id, promise };
      return promise;
    },
    [sessions, repo]
  );

  const uploadAndAnalyzeBatch = useCallback(
    async (input: {
      files: File[];
      location: Location;
      sessionTitle?: string;
      zoneNote?: string;
      existingSessionId?: string;
    }) => {
      if (!household) throw new Error('Inget aktivt hushåll.');

      const session = await getOrCreateSession(household.id, input.location, {
        existingSessionId: input.existingSessionId,
        sessionTitle: input.sessionTitle,
        zoneNote: input.zoneNote,
      });

      const initialEntries: UploadQueueItem[] = input.files.map((file) => ({
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        fileName: file.name,
        previewUrl: URL.createObjectURL(file),
        zoneNote: input.zoneNote?.trim() || undefined,
        status: 'queued',
      }));

      setUploadQueue((prev) => [...initialEntries, ...prev]);

      input.files.forEach((file, i) => {
        pendingJobsRef.current.push({
          localId: initialEntries[i].localId,
          householdId: household.id,
          location: input.location,
          sessionId: session.id,
          zoneNote: input.zoneNote || '',
          capturedAt: file.lastModified || Date.now(),
          file,
        });
      });

      drainQueue();
      return session;
    },
    [household, getOrCreateSession, drainQueue]
  );

  const enqueueCapturedPhoto = useCallback(
    async (input: {
      prepared: PreparedImage;
      fileName: string;
      location: Location;
      zoneNote?: string;
      sessionId?: string;
    }) => {
      if (!household) throw new Error('Inget aktivt hushåll.');

      const localId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const entry: UploadQueueItem = {
        localId,
        fileName: input.fileName,
        previewUrl: input.prepared.thumbDataUrl,
        zoneNote: input.zoneNote?.trim() || undefined,
        status: 'queued',
      };
      setUploadQueue((prev) => [entry, ...prev]);

      const session = await getOrCreateSession(household.id, input.location, {
        existingSessionId: input.sessionId,
        zoneNote: input.zoneNote,
      });

      pendingJobsRef.current.push({
        localId,
        householdId: household.id,
        location: input.location,
        sessionId: session.id,
        zoneNote: input.zoneNote || '',
        capturedAt: Date.now(),
        prepared: input.prepared,
      });

      drainQueue();
      return { localId, sessionId: session.id };
    },
    [household, getOrCreateSession, drainQueue]
  );

  const reanalyzePhoto = useCallback(
    async (photo: PhotoRecord) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.updatePhotoRecord(household.id, photo.id, {
        status: 'analyzing',
        errorMessage: '',
      });
      try {
        const { base64, mimeType } = await imageUrlToBase64(photo.imageUrl);
        const analysis = await analyzeInventoryPhoto(
          base64,
          mimeType,
          { locationName: photo.locationName, zoneNote: photo.zoneNote },
          mode
        );
        const obsPayloads: Omit<Observation, 'id'>[] = analysis.items.map((item) => ({
          photoId: photo.id,
          sessionId: photo.sessionId,
          locationId: photo.locationId,
          locationName: photo.locationName,
          name: item.name,
          aliases: item.aliases,
          category: item.category,
          description: item.description,
          placement: item.placement,
          ...(item.box2d ? { box2d: item.box2d } : {}),
          confidence: item.confidence,
          observedAt: photo.capturedAt,
        }));
        await repo.replacePhotoObservations(household.id, photo.id, obsPayloads);
        await repo.updatePhotoRecord(household.id, photo.id, {
          status: 'done',
          sceneSummary: analysis.sceneSummary,
          analyzedAt: Date.now(),
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        await repo.updatePhotoRecord(household.id, photo.id, {
          status: 'error',
          errorMessage: message,
        });
        throw err;
      }
    },
    [household, repo, mode]
  );

  const deletePhoto = useCallback(
    async (photo: PhotoRecord) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.deletePhotoAndObservations(household.id, photo);
    },
    [household, repo]
  );

  const addManualObservation = useCallback(
    async (obs: Omit<Observation, 'id'>) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      return repo.addObservation(household.id, obs);
    },
    [household, repo]
  );

  const updateObservation = useCallback(
    async (id: string, patch: Partial<Observation>) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.updateObservation(household.id, id, patch);
    },
    [household, repo]
  );

  const deleteObservation = useCallback(
    async (id: string) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.deleteObservation(household.id, id);
    },
    [household, repo]
  );

  const runSearch = useCallback(
    async (
      queryStr: string,
      options?: { fromVoice?: boolean; history?: ConversationTurn[] }
    ) => askWhereIs(queryStr, observations, mode, options),
    [observations, mode]
  );

  const updateHouseholdMembers = useCallback(
    async (emails: string[]) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.updateHouseholdMembers(household.id, emails);
      setHousehold((prev) => (prev ? { ...prev, memberEmails: emails } : prev));
    },
    [household, repo]
  );

  const updateHouseholdName = useCallback(
    async (name: string) => {
      if (!household) throw new Error('Inget aktivt hushåll.');
      await repo.updateHouseholdName(household.id, name);
      setHousehold((prev) => (prev ? { ...prev, name } : prev));
    },
    [household, repo]
  );

  const resetDemoData = useCallback(async () => {
    if (repo.resetDemoData) {
      await repo.resetDemoData();
    }
  }, [repo]);

  const clearCompletedQueue = useCallback(() => {
    setUploadQueue((prev) =>
      prev.filter((item) => item.status !== 'done' && item.status !== 'error')
    );
  }, []);

  const value: AppContextValue = {
    mode,
    authReady,
    user,
    household,
    locations,
    sessions,
    photos,
    observations,
    uploadQueue,
    errorBanner,
    clearError: () => setErrorBanner(null),
    loginWithGoogle,
    enterLocalDemoMode,
    logout,
    createLocation,
    deleteLocation,
    uploadAndAnalyzeBatch,
    enqueueCapturedPhoto,
    reanalyzePhoto,
    deletePhoto,
    addManualObservation,
    updateObservation,
    deleteObservation,
    runSearch,
    updateHouseholdMembers,
    updateHouseholdName,
    resetDemoData,
    clearCompletedQueue,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp måste användas inuti AppProvider');
  return ctx;
}
