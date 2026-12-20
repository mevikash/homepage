import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { formatDocDateStamp, formatLiveClock } from '../../lib/physicsField.ts';
import { CornerBrackets } from '../public/ArmatrixFrames.tsx';
import { MeVikashLogo } from '../public/PublicLayout.tsx';
import { resolveAssetUrl } from '../public/SectionRenderer.tsx';

export function AdminAuthGate({
  title = 'meVikash Administrative Studio',
  subtitle = 'Authenticate with your authorized Google account or administrator passcode to manage Vikash Meghwal’s research headquarters.',
  children,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const {
    admin,
    loading,
    authStatus,
    backendUnavailable,
    authError,
    signInWithGoogle,
    signInWithPasscode,
    claimFirstRunPasscode,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050608] text-zinc-400">
        <p className="text-xs font-mono uppercase tracking-[0.2em]">
          Verifying administrative session...
        </p>
      </div>
    );
  }

  if (admin) {
    return <>{children}</>;
  }

  const needsBootstrap = Boolean(authStatus?.needsPasscodeBootstrap);

  const handleGoogle = async () => {
    setLocalError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (needsBootstrap) {
      if (passcode.length < 8) {
        setLocalError('Choose an administrator passcode of at least 8 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setLocalError('Passcodes do not match.');
        return;
      }
      setBusy(true);
      try {
        await claimFirstRunPasscode({
          email: email.trim() || undefined,
          displayName: displayName.trim() || undefined,
          passcode,
        });
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Unable to claim admin access.');
      } finally {
        setBusy(false);
      }
    } else {
      if (!passcode.trim()) {
        setLocalError('Enter your administrator passcode.');
        return;
      }
      setBusy(true);
      try {
        await signInWithPasscode(passcode);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Invalid passcode.');
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-canvas)] text-zinc-100">
      {/* Left Architectural Video Stage */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden border-r border-zinc-900 flex-col justify-between p-12">
        <video
          src={resolveAssetUrl('/media/ambient-lattice-beam.mp4')}
          poster={resolveAssetUrl('/src/assets/images/mevikash_cryo_lab_backdrop_1796725959537.jpg')}
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/55 to-[var(--bg-canvas)]/80" />
        <CornerBrackets inset="inset-6" />

        <div className="relative z-10 flex items-center justify-between text-xs font-mono tracking-[0.18em]">
          <MeVikashLogo size="sm" />
          <div className="flex items-center gap-3 tabular-nums">
            <span className="text-zinc-400">{formatDocDateStamp(now)}</span>
            <span className="text-amber-400 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatLiveClock(now)}
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-5 max-w-lg">
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-amber-400">
            VIKASH MEGHWAL · COMMAND CONSOLE
          </p>
          <h2 className="font-display text-4xl xl:text-5xl font-medium tracking-[-0.03em] leading-[1.06] text-white">
            High-Throughput Research CMS &amp; Media Studio.
          </h2>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Manage long-form pages, looping lab videos, 3D scientific specimens, BibTeX publications, contact inbox, and AES-256-GCM encrypted vault records from one unified obsidian workspace.
          </p>
        </div>

        <div className="relative z-10 text-[11px] font-mono tracking-[0.14em] text-zinc-500">
          © {new Date().getFullYear()} VIKASH MEGHWAL (meVikash) — ALL RIGHTS RESERVED
        </div>
      </div>

      {/* Right Server-Verified Authentication Panel */}
      <div className="lg:col-span-6 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md space-y-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-zinc-400 hover:text-amber-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Public Website</span>
          </Link>

          <div className="relative border border-zinc-800 bg-[#090B0F] p-8 space-y-6">
            <CornerBrackets size="xs" inset="inset-2.5" />

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Server-Verified Access</span>
              </div>
              <h1 className="font-display text-2xl font-medium tracking-tight text-white">
                {title}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">{subtitle}</p>
            </div>

            {backendUnavailable && (
              <div
                role="alert"
                className="px-3.5 py-2.5 bg-amber-950/40 border border-amber-700/70 text-xs text-amber-200 leading-relaxed"
              >
                Backend API endpoints (<code className="font-mono">/api/*</code>) are not reachable on this host. Open <code className="font-mono">/admin</code> on your full-stack deployment (AI Studio, Cloud Run, or Docker) to sign in.
              </div>
            )}

            {(localError || authError) && (
              <div
                role="alert"
                className="px-3.5 py-2.5 bg-rose-950/60 border border-rose-800 text-sm text-rose-300"
              >
                {localError || authError}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-xs font-mono font-semibold uppercase tracking-[0.16em] rounded bg-amber-500 text-[var(--accent-fg)] hover:bg-amber-400 disabled:opacity-60 transition-colors"
            >
              <Lock className="w-4 h-4" />
              <span>Continue with Google (Firebase Auth)</span>
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-zinc-800 w-full" />
              <span className="bg-[#090B0F] px-3 text-[10px] font-mono tracking-[0.16em] text-zinc-500 whitespace-nowrap">
                {needsBootstrap ? 'OR CLAIM FIRST-RUN PASSCODE' : 'OR ADMIN PASSCODE'}
              </span>
              <div className="border-t border-zinc-800 w-full" />
            </div>

            <form onSubmit={handlePasscodeSubmit} className="space-y-4">
              {needsBootstrap && (
                <>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    First-run setup: claim your administrator passcode below (hashed on the server with scrypt).
                  </p>
                  <div>
                    <label htmlFor="admin-claim-name" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                      Administrator Name
                    </label>
                    <input
                      id="admin-claim-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Vikash Meghwal"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-800 bg-[#050608] text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-claim-email" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                      Administrator Email (optional)
                    </label>
                    <input
                      id="admin-claim-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mevikash.iitk@gmail.com"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-800 bg-[#050608] text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="admin-passcode" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                  {needsBootstrap ? 'Create Admin Passcode (min 8 chars)' : 'Administrator Passcode'}
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-800 bg-[#050608] text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              {needsBootstrap && (
                <div>
                  <label htmlFor="admin-passcode-confirm" className="block text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                    Confirm Passcode
                  </label>
                  <input
                    id="admin-passcode-confirm"
                    type="password"
                    required
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-800 bg-[#050608] text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-[0.16em] rounded border border-zinc-700 text-zinc-200 hover:border-amber-500 hover:text-amber-400 disabled:opacity-60 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>{needsBootstrap ? 'Claim Admin Passcode & Enter' : 'Sign In with Passcode'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
