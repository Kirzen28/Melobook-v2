import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  FileDown,
  FileUp,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Share2,
  Square,
  Unlink,
  Users,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLocalSync } from '../context/LocalSyncContext';
import { AppSelect } from './AppSelect';
import { useModalEscape } from '../hooks/useModalEscape';
import { QrFrameCollector, SyncRole } from '../utils/localSyncProtocol';

type SyncTab = 'live' | 'qr' | 'file';
type ScannerPurpose = 'offer' | 'answer' | 'qr_frames' | null;

const ROLE_OPTIONS = [
  { value: 'leader', label: 'Leader (pilote la session)' },
  { value: 'musician', label: 'Musicien (reçoit la scène)' },
  { value: 'regie', label: 'Régie / Projection' }
];

const SCOPE_OPTIONS = [
  { value: 'setlist', label: 'Setlist sélectionnée' },
  { value: 'recent', label: 'Modifications récentes (24 h)' },
  { value: 'all', label: 'Tout le répertoire et setlists' }
];

const SPEED_OPTIONS = [
  { value: '280', label: 'Rapide (3,5 trames/s)' },
  { value: '450', label: 'Équilibrée (2,2 trames/s)' },
  { value: '750', label: 'Lente / écran faible (1,3 trame/s)' }
];

const QrCanvas: React.FC<{ value: string; size?: number; label?: string }> = ({ value, size = 240, label }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      setError('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#0F172A', light: '#FFFFFF' }
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Contenu trop volumineux pour un seul QR.');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div className="w-full max-w-[260px] aspect-square rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col items-center justify-center text-center text-xs text-amber-800 dark:text-amber-200 gap-2">
        <AlertTriangle className="w-6 h-6 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="p-3 rounded-2xl bg-white border border-slate-300 shadow-lg">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={label || 'QR code de synchronisation'}
            style={{ width: size, height: size }}
            className="block rounded-lg"
          />
        ) : (
          <div style={{ width: size, height: size }} className="flex items-center justify-center text-xs text-slate-500">
            Génération...
          </div>
        )}
      </div>
      {label && <p className="text-[11px] font-medium text-slate-600 dark:text-gray-400 text-center">{label}</p>}
    </div>
  );
};

interface InlineQrScannerProps {
  purpose: Exclude<ScannerPurpose, null>;
  onCancel: () => void;
  onDecoded: (raw: string) => void;
  frameProgress?: { received: number; total: number };
  statusHint?: string;
}

const InlineQrScanner: React.FC<InlineQrScannerProps> = ({
  purpose,
  onCancel,
  onDecoded,
  frameProgress,
  statusHint
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastSeenRef = useRef<string>('');
  const [camError, setCamError] = useState<string>('');

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCamError('Caméra non accessible sur cet appareil.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const tick = () => {
          if (!active) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= 2) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const hit = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
                if (hit?.data && hit.data !== lastSeenRef.current) {
                  if (purpose !== 'qr_frames') {
                    lastSeenRef.current = hit.data;
                  }
                  onDecoded(hit.data);
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        setCamError('Autorisation caméra refusée ou indisponible.');
      }
    };
    start();
    return () => {
      active = false;
      stop();
    };
  }, [onDecoded, purpose, stop]);

  const title = purpose === 'offer'
    ? 'Scanner le QR d’invitation du Leader'
    : purpose === 'answer'
      ? 'Scanner le QR de réponse du Participant'
      : 'Filmer la boucle de QR codes';

  const pct = frameProgress && frameProgress.total > 0
    ? Math.min(100, Math.round((frameProgress.received / frameProgress.total) * 100))
    : 0;

  return (
    <div className="rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
          <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-[#333338] bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#27272C] text-xs font-medium text-slate-700 dark:text-gray-200 transition-colors cursor-pointer"
        >
          Arrêter
        </button>
      </div>

      {camError ? (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-200">
          {camError}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-black aspect-[4/3] max-h-[260px] mx-auto w-full">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-blue-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {purpose === 'qr_frames' && frameProgress && frameProgress.total > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-gray-300 tabular-nums font-mono">
            <span>Trames reçues : {frameProgress.received} / {frameProgress.total}</span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-[#2A2A2E] overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all duration-150" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {statusHint && (
        <p className="text-[11px] text-slate-600 dark:text-gray-400 text-center">{statusHint}</p>
      )}
    </div>
  );
};

export const LocalSyncModal: React.FC = () => {
  const { isOnline, setlists, selectedSetlist, showNotification } = useApp();
  const {
    isPanelOpen,
    setIsPanelOpen,
    initialPanelTab,
    deviceName,
    setDeviceName,
    role,
    setRole,
    followLeader,
    setFollowLeader,
    connectionState,
    statusMessage,
    roomId,
    peers,
    offerQrData,
    answerQrData,
    conflicts,
    pendingQueueCount,
    createRoomOffer,
    acceptRoomOffer,
    finalizeRoomWithAnswer,
    disconnectRoom,
    triggerDigestExchange,
    resolveConflict,
    flushOfflineQueueNow,
    buildBundle,
    generateQrFrames,
    importBundleJson,
    shareOrDownloadBundle
  } = useLocalSync();

  const [tab, setTab] = useState<SyncTab>('live');
  const [scanner, setScanner] = useState<ScannerPurpose>(null);
  const [actionError, setActionError] = useState<string>('');
  const [copiedId, setCopiedId] = useState(false);

  // QR animated state
  const [qrScope, setQrScope] = useState<'setlist' | 'recent' | 'all'>('setlist');
  const [qrSetlistId, setQrSetlistId] = useState<string>('');
  const [qrSpeedMs, setQrSpeedMs] = useState<string>('450');
  const [qrFrames, setQrFrames] = useState<string[]>([]);
  const [qrFrameIndex, setQrFrameIndex] = useState(0);
  const [qrPlaying, setQrPlaying] = useState(false);
  const [qrGenerating, setQrGenerating] = useState(false);
  const [frameProgress, setFrameProgress] = useState<{ received: number; total: number }>({ received: 0, total: 0 });
  const collectorRef = useRef<QrFrameCollector>(new QrFrameCollector());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isPanelOpen) {
      setTab(initialPanelTab);
      setActionError('');
      setQrSetlistId(selectedSetlist?.id || setlists[0]?.id || '');
    } else {
      setScanner(null);
      setQrPlaying(false);
    }
  }, [isPanelOpen, initialPanelTab, selectedSetlist?.id, setlists]);

  useModalEscape(isPanelOpen, () => setIsPanelOpen(false));

  // Animate QR frames loop
  useEffect(() => {
    if (!qrPlaying || qrFrames.length <= 1) return;
    const ms = Math.max(200, Number(qrSpeedMs) || 450);
    const id = window.setInterval(() => {
      setQrFrameIndex((prev) => (prev + 1) % qrFrames.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [qrPlaying, qrFrames.length, qrSpeedMs]);

  const setlistOptions = useMemo(
    () => setlists.map((st) => ({ value: st.id, label: st.name || 'Setlist sans nom' })),
    [setlists]
  );

  const handleScannerDecoded = useCallback(async (raw: string) => {
    setActionError('');
    try {
      if (scanner === 'offer') {
        setScanner(null);
        await acceptRoomOffer(raw);
      } else if (scanner === 'answer') {
        setScanner(null);
        await finalizeRoomWithAnswer(raw);
      } else if (scanner === 'qr_frames') {
        const res = collectorRef.current.addFrame(raw);
        if (!res.accepted) return;
        setFrameProgress({ received: res.received, total: res.total });
        if (res.complete) {
          setScanner(null);
          const assembled = await collectorRef.current.assemble();
          collectorRef.current.reset();
          setFrameProgress({ received: 0, total: 0 });
          await importBundleJson(assembled);
        }
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Erreur de lecture du QR code.');
    }
  }, [acceptRoomOffer, finalizeRoomWithAnswer, importBundleJson, scanner]);

  const handleGenerateQrLoop = async () => {
    setActionError('');
    setQrGenerating(true);
    try {
      const frames = await generateQrFrames(qrScope, qrSetlistId || null);
      setQrFrames(frames);
      setQrFrameIndex(0);
      setQrPlaying(frames.length > 1);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Impossible de préparer les QR codes.');
    } finally {
      setQrGenerating(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionError('');
    try {
      const text = await file.text();
      await importBundleJson(text);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Fichier .melobook invalide.');
    }
  };

  const handleShareBundle = async () => {
    setActionError('');
    try {
      const mode = await shareOrDownloadBundle(qrScope, qrSetlistId || null);
      showNotification({
        title: mode === 'shared' ? 'Paquet prêt à partager' : 'Paquet .melobook téléchargé',
        message: 'Partagez-le par AirDrop, Quick Share ou câble USB.',
        type: 'success'
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Erreur lors de l’export.');
    }
  };

  if (!isPanelOpen) return null;

  const isConnected = peers.length > 0;
  const bundlePreview = buildBundle(qrScope, qrSetlistId || null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-sync-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setIsPanelOpen(false);
      }}
    >
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#121214] border border-slate-300 dark:border-[#2A2A2E] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#222226] bg-slate-50/80 dark:bg-[#161619]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`p-2 rounded-xl border ${isConnected ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/40 text-emerald-600 dark:text-emerald-400' : 'bg-blue-50 dark:bg-blue-950/40 border-blue-500/40 text-blue-600 dark:text-blue-400'}`}>
              <Radio className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="local-sync-title" className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                Synchronisation locale hors-ligne
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1.5 truncate">
                {isOnline ? (
                  <><Wifi className="w-3 h-3 text-emerald-500 shrink-0" /><span>Internet dispo · relais local possible</span></>
                ) : (
                  <><WifiOff className="w-3 h-3 text-amber-500 shrink-0" /><span>Sans internet · mode P2P / QR actif</span></>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsPanelOpen(false)}
            aria-label="Fermer la synchronisation locale"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-[#333338] bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#27272C] text-slate-600 dark:text-gray-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2.5 border-b border-slate-200 dark:border-[#222226] bg-white dark:bg-[#121214]">
          {([
            { id: 'live', label: 'Temps réel', icon: Radio },
            { id: 'qr', label: 'QR animé', icon: QrCode },
            { id: 'file', label: 'Fichier', icon: Share2 }
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScanner(null);
                  setQrPlaying(false);
                  setActionError('');
                  setTab(item.id);
                }}
                className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#2E2E33] text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#222226]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Pending Firestore Queue banner */}
          {pendingQueueCount > 0 && (
            <div className="p-2.5 rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-800 dark:text-amber-200 font-medium tabular-nums">
                {pendingQueueCount} modification(s) en attente du cloud
              </span>
              {isOnline && (
                <button
                  type="button"
                  onClick={() => flushOfflineQueueNow()}
                  className="min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Envoyer</span>
                </button>
              )}
            </div>
          )}

          {actionError && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* TAB 1: LIVE WEBRTC P2P */}
          {tab === 'live' && (
            <div className="space-y-4">
              {/* Identity & Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="local-sync-device-name" className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                    Nom de cet appareil
                  </label>
                  <input
                    id="local-sync-device-name"
                    type="text"
                    value={deviceName}
                    maxLength={24}
                    onChange={(e) => setDeviceName(e.target.value)}
                    placeholder="Ex. iPad Scène"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#333338] bg-slate-50 dark:bg-[#18181B] text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                    Rôle dans la session
                  </span>
                  <AppSelect
                    value={role}
                    onChange={(val) => setRole(val as SyncRole)}
                    options={ROLE_OPTIONS}
                    size="md"
                    disabled={isConnected}
                    ariaLabel="Rôle dans la session locale"
                    triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                  />
                </div>
              </div>

              {/* Connection status banner */}
              <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                connectionState === 'connected'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : connectionState === 'failed_fallback_qr'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500/40 text-amber-800 dark:text-amber-200'
                    : 'bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#2A2A2E] text-slate-700 dark:text-gray-300'
              }`}>
                <Radio className={`w-4 h-4 shrink-0 mt-0.5 ${connectionState === 'connected' ? 'text-emerald-500' : connectionState === 'failed_fallback_qr' ? 'text-amber-500' : 'text-blue-500'}`} />
                <div className="flex-1 space-y-1">
                  <p className="font-semibold">
                    {isConnected
                      ? `Connecté · ${peers.length} appareil(s) en local`
                      : connectionState === 'failed_fallback_qr'
                        ? 'Lien direct local bloqué'
                        : 'Session directe sur hotspot / Wi-Fi sans internet'}
                  </p>
                  <p className="text-[11px] opacity-90 leading-relaxed">{statusMessage}</p>
                  {connectionState === 'failed_fallback_qr' && (
                    <button
                      type="button"
                      onClick={() => setTab('qr')}
                      className="mt-1.5 min-h-[36px] px-3 rounded-lg border border-amber-500/50 bg-white dark:bg-[#1E1E22] text-amber-800 dark:text-amber-200 font-semibold text-[11px] hover:bg-amber-100/70 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
                    >
                      Basculer vers QR animé (zéro Wi-Fi)
                    </button>
                  )}
                </div>
              </div>

              {/* Active Scanner */}
              {scanner && (scanner === 'offer' || scanner === 'answer') && (
                <InlineQrScanner
                  purpose={scanner}
                  onCancel={() => setScanner(null)}
                  onDecoded={handleScannerDecoded}
                />
              )}

              {/* Offer / Answer QR Display */}
              {!scanner && offerQrData && (
                <div className="p-3 rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] flex flex-col items-center gap-3">
                  <QrCanvas
                    value={offerQrData}
                    size={210}
                    label="1. Faites scanner ce QR par le participant"
                  />
                  <button
                    type="button"
                    onClick={() => setScanner('answer')}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>2. Scanner la réponse du participant</span>
                  </button>
                </div>
              )}

              {!scanner && answerQrData && (
                <div className="p-3 rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] flex flex-col items-center gap-2">
                  <QrCanvas
                    value={answerQrData}
                    size={210}
                    label="Présentez ce QR au Leader pour ouvrir le lien"
                  />
                </div>
              )}

              {/* Primary Pairing Actions */}
              {!scanner && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={async () => {
                      setActionError('');
                      try {
                        await createRoomOffer();
                      } catch (err: unknown) {
                        setActionError(err instanceof Error ? err.message : 'Erreur création salon.');
                      }
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{isConnected ? 'Ajouter un appareil' : 'Créer un salon (Leader)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError('');
                      setScanner('offer');
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#333338] bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-[#222226] text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Rejoindre un salon</span>
                  </button>
                </div>
              )}

              {/* Connected Peers & Controls */}
              {isConnected && (
                <div className="rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Users className="w-4 h-4 text-emerald-500" />
                      <span>Appareils connectés ({peers.length})</span>
                    </div>
                    {roomId && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(roomId).catch(() => {});
                          setCopiedId(true);
                          window.setTimeout(() => setCopiedId(false), 1200);
                        }}
                        className="px-2 py-1 rounded-lg border border-slate-300 dark:border-[#333338] bg-white dark:bg-[#1E1E22] text-[10px] font-mono text-slate-600 dark:text-gray-300 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{roomId}</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {peers.map((peer) => (
                      <div
                        key={peer.peerId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#1E1E22] border border-slate-200 dark:border-[#2A2A2E] text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <span className="font-semibold text-slate-900 dark:text-white truncate">{peer.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#2A2A2E] text-slate-600 dark:text-gray-300">
                            {peer.role === 'leader' ? 'Leader' : peer.role === 'regie' ? 'Régie' : 'Musicien'}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                          {typeof peer.latencyMs === 'number' ? `${peer.latencyMs} ms` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {role !== 'leader' && (
                    <button
                      type="button"
                      onClick={() => setFollowLeader(!followLeader)}
                      className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        followLeader
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                          : 'bg-white dark:bg-[#1E1E22] border-slate-300 dark:border-[#333338] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      <span>Suivre automatiquement le Leader sur scène</span>
                      <span className="font-bold">{followLeader ? 'ON' : 'OFF'}</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={triggerDigestExchange}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#333338] bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#27272C] text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Comparer / Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={disconnectRoom}
                      className="min-h-[44px] px-3 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Quitter</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Conflicts Section */}
              {conflicts.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20 p-3 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Conflits détectés ({conflicts.length})</span>
                  </div>
                  {conflicts.map((conflict) => (
                    <div key={conflict.id} className="p-2.5 rounded-lg bg-white dark:bg-[#1A1A1E] border border-amber-500/30 space-y-2 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{conflict.title}</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => resolveConflict(conflict.id, 'keep_local')}
                          className="min-h-[38px] px-2 rounded-lg border border-slate-300 dark:border-[#333338] bg-slate-50 dark:bg-[#222226] text-[11px] font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
                        >
                          Garder local
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveConflict(conflict.id, 'use_remote')}
                          className="min-h-[38px] px-2 rounded-lg border border-blue-500/40 bg-blue-50 dark:bg-blue-950/40 text-[11px] font-semibold text-blue-700 dark:text-blue-300 cursor-pointer"
                        >
                          Prendre reçu
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveConflict(conflict.id, 'duplicate')}
                          className="min-h-[38px] px-2 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          Dupliquer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Compact Honest Note */}
              <p className="text-[11px] text-slate-500 dark:text-gray-400 leading-relaxed">
                Astuce : sur scène sans Wi-Fi, activez le partage de connexion d’un téléphone (même sans internet). Si le hotspot bloque les appareils entre eux, utilisez l’onglet <strong>QR animé</strong> ou <strong>Fichier</strong>.
              </p>
            </div>
          )}

          {/* TAB 2: ANIMATED QR (ZERO WI-FI / ZERO RADIO) */}
          {tab === 'qr' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">Contenu à transmettre</span>
                  <AppSelect
                    value={qrScope}
                    onChange={(val) => {
                      setQrScope(val as 'setlist' | 'recent' | 'all');
                      setQrFrames([]);
                      setQrPlaying(false);
                    }}
                    options={SCOPE_OPTIONS}
                    size="md"
                    ariaLabel="Contenu à transmettre par QR"
                    triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">Cadence d’affichage</span>
                  <AppSelect
                    value={qrSpeedMs}
                    onChange={(val) => setQrSpeedMs(val)}
                    options={SPEED_OPTIONS}
                    size="md"
                    ariaLabel="Cadence de la boucle QR"
                    triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                  />
                </div>
              </div>

              {qrScope === 'setlist' && setlistOptions.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">Setlist cible</span>
                  <AppSelect
                    value={qrSetlistId}
                    onChange={(val) => {
                      setQrSetlistId(val);
                      setQrFrames([]);
                      setQrPlaying(false);
                    }}
                    options={setlistOptions}
                    searchable={setlistOptions.length > 6}
                    size="md"
                    ariaLabel="Setlist à exporter par QR"
                    triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                  />
                </div>
              )}

              {scanner === 'qr_frames' ? (
                <InlineQrScanner
                  purpose="qr_frames"
                  frameProgress={frameProgress}
                  statusHint="Maintenez la caméra face à la boucle QR. Les trames sont assemblées dans n’importe quel ordre."
                  onCancel={() => {
                    setScanner(null);
                    collectorRef.current.reset();
                    setFrameProgress({ received: 0, total: 0 });
                  }}
                  onDecoded={handleScannerDecoded}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={qrGenerating || bundlePreview.ops.length === 0}
                    onClick={handleGenerateQrLoop}
                    className="min-h-[44px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{qrGenerating ? 'Compression...' : `Émettre (${bundlePreview.ops.length} élém.)`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError('');
                      setQrPlaying(false);
                      collectorRef.current.reset();
                      setFrameProgress({ received: 0, total: 0 });
                      setScanner('qr_frames');
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#333338] bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-[#222226] text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Recevoir (Caméra)</span>
                  </button>
                </div>
              )}

              {qrFrames.length > 0 && scanner !== 'qr_frames' && (
                <div className="p-3 rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] flex flex-col items-center gap-3">
                  <QrCanvas
                    value={qrFrames[qrFrameIndex]}
                    size={240}
                    label={`Trame ${qrFrameIndex + 1} / ${qrFrames.length} · Fonctionne sans Wi-Fi ni réseau`}
                  />
                  {qrFrames.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQrPlaying((p) => !p)}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#333338] bg-white dark:bg-[#1E1E22] hover:bg-slate-100 dark:hover:bg-[#27272C] text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 cursor-pointer"
                    >
                      {qrPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{qrPlaying ? 'Mettre en pause' : 'Reprendre la boucle'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: .MELOBOOK FILE (AIRDROP / QUICK SHARE / USB) */}
          {tab === 'file' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl border border-slate-300 dark:border-[#2A2A2E] bg-slate-50 dark:bg-[#161619] text-xs text-slate-700 dark:text-gray-300 leading-relaxed">
                Idéal pour transférer tout un répertoire hors-ligne via <strong>AirDrop</strong> (iPhone/iPad/Mac), <strong>Quick Share</strong> (Android/Windows) ou câble USB, sans internet ni Wi-Fi.
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">Portée du paquet</span>
                <AppSelect
                  value={qrScope}
                  onChange={(val) => setQrScope(val as 'setlist' | 'recent' | 'all')}
                  options={SCOPE_OPTIONS}
                  size="md"
                  ariaLabel="Portée du fichier Melobook"
                  triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                />
              </div>

              {qrScope === 'setlist' && setlistOptions.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">Setlist cible</span>
                  <AppSelect
                    value={qrSetlistId}
                    onChange={(val) => setQrSetlistId(val)}
                    options={setlistOptions}
                    searchable={setlistOptions.length > 6}
                    size="md"
                    ariaLabel="Setlist à exporter en fichier"
                    triggerClassName="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#18181B] border-slate-300 dark:border-[#333338]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={bundlePreview.ops.length === 0}
                  onClick={handleShareBundle}
                  className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Partager / Exporter ({bundlePreview.ops.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#333338] bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-[#222226] text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Importer un .melobook</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".melobook,.json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
