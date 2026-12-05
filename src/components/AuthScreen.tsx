import { useState } from 'react';
import { Camera, MapPin, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFirebaseConfigured } from '../lib/firebase';

export function AuthScreen() {
  const { loginWithGoogle, enterLocalDemoMode } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Inloggningen misslyckades.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/80 p-7 shadow-2xl backdrop-blur">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/30">
            <MapPin className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Where Is</h1>
            <p className="text-xs text-slate-400">AI-fotoinventering för garage, förråd & uthus</p>
          </div>
        </div>

        <div className="mb-6 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300">
          <div className="flex items-start gap-3">
            <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>Knäpp foton på hyllor, arbetsbänkar och lådor direkt i mobilen.</span>
          </div>
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>Gemini identifierar varje pryl med synonymer, placering och exakt bildruta.</span>
          </div>
          <div className="flex items-start gap-3">
            <Search className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>Fråga &ldquo;Var är min fogsvans?&rdquo; och se var den senast syntes.</span>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {isFirebaseConfigured ? (
          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-lg transition hover:bg-slate-100 disabled:opacity-60"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.39v3.09A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.38 14.34A7.18 7.18 0 0 1 5 12c0-.81.14-1.6.38-2.34V6.57H1.39a12 12 0 0 0 0 10.86l3.99-3.09Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.57l3.99 3.09A7.16 7.16 0 0 1 12 4.75Z"
              />
            </svg>
            {busy ? 'Loggar in...' : 'Logga in med Google'}
          </button>
        ) : (
          <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Firebase är inte inkopplat i <code>.env.local</code> ännu. Du kan testa hela appen i
            lokalt demoläge direkt nedan!
          </div>
        )}

        <button
          type="button"
          onClick={() => enterLocalDemoMode()}
          className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          Testa i lokalt demoläge (utan moln)
        </button>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Endast ditt eget Google-konto och ditt hushåll ser bilderna.</span>
        </div>
      </div>
    </div>
  );
}
