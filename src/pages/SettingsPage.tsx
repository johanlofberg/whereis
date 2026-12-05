import { useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  HardDrive,
  KeyRound,
  LogOut,
  RotateCcw,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_GEMINI_MODEL,
  firebaseProjectId,
  isFirebaseConfigured,
} from '../lib/firebase';
import {
  getLocalGeminiApiKey,
  getSavedGeminiModel,
  setLocalGeminiApiKey,
  setSavedGeminiModel,
} from '../lib/ai';

const SUGGESTED_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Rekommenderad — bäst bildanalys)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultrasnabb & billigast)' },
];

export function SettingsPage() {
  const {
    mode,
    user,
    household,
    locations,
    sessions,
    photos,
    observations,
    loginWithGoogle,
    logout,
    updateHouseholdMembers,
    updateHouseholdName,
    resetDemoData,
  } = useApp();

  const [householdName, setHouseholdName] = useState(household?.name || '');
  const [newEmail, setNewEmail] = useState('');
  const [geminiModel, setGeminiModel] = useState(getSavedGeminiModel());
  const [localApiKey, setLocalApiKey] = useState(getLocalGeminiApiKey());
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleSaveHouseholdName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!householdName.trim()) return;
    await updateHouseholdName(householdName);
    flashNotice('Hushållsnamn sparat!');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !newEmail.trim()) return;
    const normalized = newEmail.trim().toLowerCase();
    if (!normalized.includes('@')) return;
    const updated = Array.from(new Set([...household.memberEmails, normalized]));
    await updateHouseholdMembers(updated);
    setNewEmail('');
    flashNotice(`Lade till ${normalized} i hushållet!`);
  };

  const handleRemoveMember = async (email: string) => {
    if (!household) return;
    if (email === household.ownerEmail) return;
    const updated = household.memberEmails.filter((m) => m !== email);
    await updateHouseholdMembers(updated);
    flashNotice(`Tog bort ${email}.`);
  };

  const handleSaveAI = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedGeminiModel(geminiModel || DEFAULT_GEMINI_MODEL);
    if (mode === 'local') {
      setLocalGeminiApiKey(localApiKey);
    }
    flashNotice('AI-inställningar sparade!');
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      household,
      locations,
      sessions,
      photos,
      observations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `where-is-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Konto & Inställningar</h1>
          <p className="mt-1 text-sm text-slate-400">
            Hantera Google-konto, familjedelning, AI-modell och backup.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            <Check className="h-3.5 w-3.5" />
            {savedNotice}
          </span>
        )}
      </div>

      {/* Account & Mode */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                className="h-12 w-12 rounded-full ring-2 ring-amber-400/40"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                {mode === 'firebase' ? (
                  <Cloud className="h-6 w-6" />
                ) : (
                  <HardDrive className="h-6 w-6" />
                )}
              </div>
            )}
            <div>
              <div className="text-base font-bold text-white">{user?.displayName}</div>
              <div className="text-xs text-slate-400">{user?.email}</div>
              <div className="mt-1 text-[11px] text-amber-300">
                {mode === 'firebase'
                  ? `Ansluten till Firebase-projekt: ${firebaseProjectId}`
                  : 'Lokalt testläge (IndexedDB i denna webbläsare)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'local' && isFirebaseConfigured && (
              <button
                type="button"
                onClick={() => loginWithGoogle()}
                className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                Byt till Google-inloggning
              </button>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logga ut
            </button>
          </div>
        </div>
      </section>

      {/* Household Sharing */}
      {household && (
        <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Hushåll & Familjedelning</h2>
          </div>

          <form onSubmit={handleSaveHouseholdName} className="flex gap-2">
            <input
              type="text"
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="Hushållets namn"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              Spara namn
            </button>
          </form>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-400">
              Google-konton som har åtkomst till era foton och prylar:
            </div>
            <div className="space-y-1.5">
              {household.memberEmails.map((email) => (
                <div
                  key={email}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">
                    {email}{' '}
                    {email === household.ownerEmail && (
                      <span className="ml-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                        Ägare
                      </span>
                    )}
                  </span>
                  {email !== household.ownerEmail && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(email)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="mt-3 flex gap-2">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Lägg till familjemedlems Gmail-adress..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Lägg till
              </button>
            </form>
          </div>
        </section>
      )}

      {/* AI Settings */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">Gemini AI-inställningar</h2>
        </div>

        <form onSubmit={handleSaveAI} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Gemini-modell</label>
            <select
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {SUGGESTED_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {mode === 'local' && (
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-400">
                <KeyRound className="h-3.5 w-3.5" />
                Gemini API-nyckel (endast för lokalt testläge)
              </label>
              <input
                type="password"
                value={localApiKey}
                onChange={(e) => setLocalApiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Spara AI-inställningar
          </button>
        </form>
      </section>

      {/* Backup & Export */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
        <div>
          <h2 className="text-sm font-semibold text-white">Backup & Flytt</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Exportera all metadata (platser, inventeringar, fotolänkar och prylar) som JSON.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Exportera JSON-backup
          </button>

          {mode === 'local' && (
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Återställa lokala demodata (Förrådet & Garaget)?')) {
                  await resetDemoData();
                  flashNotice('Demodata återställda!');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Återställ demo
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
