import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthScreen } from './components/AuthScreen';
import { Layout } from './components/Layout';
import { PhotoDetailModal } from './components/PhotoDetailModal';
import { SearchPage } from './pages/SearchPage';
import { CapturePage } from './pages/CapturePage';
import { LocationsPage } from './pages/LocationsPage';
import { CatalogPage } from './pages/CatalogPage';
import { SettingsPage } from './pages/SettingsPage';
import type { NavTab, PhotoRecord } from './types/inventory';

function WhereIsAppInner() {
  const { authReady, user, photos } = useApp();
  const [activeTab, setActiveTab] = useState<NavTab>('search');
  const [modalPhotoId, setModalPhotoId] = useState<string | null>(null);
  const [modalObsId, setModalObsId] = useState<string | null>(null);

  const openPhoto = (photo: PhotoRecord, observationId?: string) => {
    setModalPhotoId(photo.id);
    setModalObsId(observationId || null);
  };

  const activePhoto = modalPhotoId ? photos.find((p) => p.id === modalPhotoId) || null : null;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          <span>Startar Where Is...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'search' && (
        <SearchPage
          onOpenPhoto={openPhoto}
          onGoCapture={() => setActiveTab('capture')}
        />
      )}
      {activeTab === 'capture' && (
        <CapturePage
          onOpenPhoto={(photo) => openPhoto(photo)}
          onGoSettings={() => setActiveTab('settings')}
        />
      )}
      {activeTab === 'locations' && (
        <LocationsPage
          onOpenPhoto={(photo) => openPhoto(photo)}
          onGoCapture={() => setActiveTab('capture')}
        />
      )}
      {activeTab === 'catalog' && <CatalogPage onOpenPhoto={openPhoto} />}
      {activeTab === 'settings' && <SettingsPage />}

      {activePhoto && (
        <PhotoDetailModal
          photo={activePhoto}
          initialObservationId={modalObsId}
          onClose={() => {
            setModalPhotoId(null);
            setModalObsId(null);
          }}
        />
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <WhereIsAppInner />
    </AppProvider>
  );
}
