import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Columns2,
  Cpu,
  Edit3,
  Eye,
  FileCode,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Song } from '../../types';
import { authFetch } from '../../utils/authFetch';
import { cleanImportedChordPro, parseChordPro } from '../../utils/chordUtils';
import { PRESET_LANGUAGES } from '../../utils/languageUtils';
import {
  computeChordProStats,
  convertPdfLocally,
  MAX_GEMINI_PDF_BYTES,
  PdfConversionMethod,
  PdfConversionMode,
  PdfSongResult,
  readFileAsBase64,
} from '../../utils/pdfToSongUtils';
import { AppSelect } from '../AppSelect';
import { ChordProFormattedPreview } from '../ChordProFormattedPreview';

const KEY_OPTIONS = [
  'C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B',
  'Am', 'A#m', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m',
].map((k) => ({ value: k, label: k }));

const TIME_SIG_OPTIONS = ['4/4', '3/4', '6/8', '2/4', '12/8', '5/4', '7/8'].map((t) => ({
  value: t,
  label: t,
}));

const LANG_OPTIONS = PRESET_LANGUAGES.map((l) => ({ value: l.code, label: `${l.name} (${l.code})` }));

type Stage = 'upload' | 'compare' | 'edit';

interface MethodState {
  status: 'idle' | 'loading' | 'success' | 'error';
  result: PdfSongResult | null;
  error: string | null;
}

const INITIAL_METHOD_STATE: MethodState = { status: 'idle', result: null, error: null };

interface PdfSongImportPanelProps {
  pendingFile?: File | null;
  onConsumePendingFile?: () => void;
  onImportSong: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onImportAndEdit?: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onClose: () => void;
  onBusyChange?: (busy: boolean) => void;
  showNotification: (msg: string, type?: 'info' | 'success' | 'warning' | 'error', duration?: number) => void;
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
};

const formatDuration = (ms: number): string =>
  ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;

export const PdfSongImportPanel: React.FC<PdfSongImportPanelProps> = ({
  pendingFile,
  onConsumePendingFile,
  onImportSong,
  onImportAndEdit,
  onClose,
  onBusyChange,
  showNotification,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<PdfConversionMode>('compare');
  const [stage, setStage] = useState<Stage>('upload');
  const [fileError, setFileError] = useState<string | null>(null);

  const [localState, setLocalState] = useState<MethodState>(INITIAL_METHOD_STATE);
  const [geminiState, setGeminiState] = useState<MethodState>(INITIAL_METHOD_STATE);

  // Compare view UI state
  const [compareMobileTab, setCompareMobileTab] = useState<PdfConversionMethod>('local');
  const [compareViewMode, setCompareViewMode] = useState<Record<PdfConversionMethod, 'preview' | 'code'>>({
    local: 'preview',
    gemini: 'preview',
  });

  // Editable draft state (populated after choosing a method result)
  const [selectedMethod, setSelectedMethod] = useState<PdfConversionMethod | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftArtist, setDraftArtist] = useState('');
  const [draftKey, setDraftKey] = useState('C');
  const [draftTempo, setDraftTempo] = useState<number | ''>('');
  const [draftTimeSig, setDraftTimeSig] = useState('4/4');
  const [draftLanguage, setDraftLanguage] = useState('FR');
  const [draftCcli, setDraftCcli] = useState('');
  const [draftCopyright, setDraftCopyright] = useState('');
  const [draftChordPro, setDraftChordPro] = useState('');
  const [draftWarnings, setDraftWarnings] = useState<string[]>([]);
  const [editMobileTab, setEditMobileTab] = useState<'edit' | 'preview'>('edit');
  const [isSaving, setIsSaving] = useState(false);

  const isBusy = localState.status === 'loading' || geminiState.status === 'loading' || isSaving;

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const draftStats = useMemo(() => computeChordProStats(draftChordPro), [draftChordPro]);
  const isTooLargeForGemini = Boolean(file && file.size > MAX_GEMINI_PDF_BYTES);

  const applyResultToDraft = useCallback((result: PdfSongResult) => {
    setSelectedMethod(result.method);
    setDraftTitle(result.title);
    setDraftArtist(result.artist);
    setDraftKey(result.key || 'C');
    setDraftTempo(result.tempo ?? '');
    setDraftTimeSig(result.timeSignature || '4/4');
    setDraftLanguage(result.language || 'FR');
    setDraftCcli(result.ccli || '');
    setDraftCopyright(result.copyright || '');
    setDraftChordPro(result.contentChordPro || '');
    setDraftWarnings(result.warnings || []);
    setStage('edit');
  }, []);

  const validateAndSelectFile = useCallback((candidate: File | null) => {
    setFileError(null);
    if (!candidate) return;
    const isPdf = candidate.type === 'application/pdf' || /\.pdf$/i.test(candidate.name);
    if (!isPdf) {
      setFileError('Format non pris en charge. Sélectionnez un fichier .pdf.');
      return;
    }
    if (candidate.size === 0) {
      setFileError('Ce fichier PDF est vide.');
      return;
    }
    setFile(candidate);
    setLocalState(INITIAL_METHOD_STATE);
    setGeminiState(INITIAL_METHOD_STATE);
    setSelectedMethod(null);
    if (candidate.size > MAX_GEMINI_PDF_BYTES) {
      setMode('local');
    }
  }, []);

  useEffect(() => {
    if (pendingFile) {
      validateAndSelectFile(pendingFile);
      onConsumePendingFile?.();
    }
  }, [pendingFile, onConsumePendingFile, validateAndSelectFile]);

  const runLocal = useCallback(async (targetFile: File): Promise<PdfSongResult | null> => {
    setLocalState({ status: 'loading', result: null, error: null });
    try {
      const result = await convertPdfLocally(targetFile);
      setLocalState({ status: 'success', result, error: null });
      return result;
    } catch (err: any) {
      const msg = err?.message || 'Échec de la lecture locale du PDF.';
      setLocalState({ status: 'error', result: null, error: msg });
      return null;
    }
  }, []);

  const runGemini = useCallback(async (targetFile: File): Promise<PdfSongResult | null> => {
    if (targetFile.size > MAX_GEMINI_PDF_BYTES) {
      const msg = 'Fichier > 7 Mo : trop volumineux pour la conversion IA. Essayez le mode Local ou compressez le PDF.';
      setGeminiState({ status: 'error', result: null, error: msg });
      return null;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGeminiState({ status: 'loading', result: null, error: null });
    const startedAt = performance.now();
    try {
      const pdfBase64 = await readFileAsBase64(targetFile);
      const response = await authFetch('/api/convert-pdf-to-song', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: targetFile.name, pdfBase64 }),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.song) {
        throw new Error(payload?.error || 'Échec de la conversion IA Gemini.');
      }

      const rawSong = payload.song;
      const cleaned = cleanImportedChordPro(String(rawSong.contentChordPro || ''));
      const parsed = parseChordPro(cleaned);
      const result: PdfSongResult = {
        method: 'gemini',
        title: String(rawSong.title || parsed.title || targetFile.name.replace(/\.pdf$/i, '')).trim() || 'Nouveau Chant',
        artist: String(rawSong.artist || parsed.artist || '').trim(),
        key: String(rawSong.key || parsed.key || 'C').trim() || 'C',
        tempo: typeof rawSong.tempo === 'number' && rawSong.tempo > 0 ? rawSong.tempo : (parsed.tempo || null),
        timeSignature: String(rawSong.timeSignature || parsed.timeSignature || '4/4').trim() || '4/4',
        language: String(rawSong.language || 'FR').trim().toUpperCase(),
        ccli: String(rawSong.ccli || parsed.ccli || '').trim(),
        copyright: String(rawSong.copyright || parsed.copyright || '').trim(),
        contentChordPro: cleaned,
        warnings: Array.isArray(rawSong.warnings) ? rawSong.warnings : [],
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        stats: computeChordProStats(cleaned),
      };

      setGeminiState({ status: 'success', result, error: null });
      return result;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setGeminiState(INITIAL_METHOD_STATE);
        return null;
      }
      setGeminiState({
        status: 'error',
        result: null,
        error: err?.message || 'Erreur lors de la conversion par IA Gemini.',
      });
      return null;
    }
  }, []);

  const handleStartConversion = async () => {
    if (!file) return;
    setFileError(null);

    if (mode === 'compare') {
      setStage('compare');
      await Promise.allSettled([runLocal(file), runGemini(file)]);
      return;
    }

    if (mode === 'local') {
      const res = await runLocal(file);
      if (res) applyResultToDraft(res);
      return;
    }

    const res = await runGemini(file);
    if (res) applyResultToDraft(res);
  };

  const handleRunOtherAndCompare = async (target: PdfConversionMethod) => {
    if (!file) return;
    setStage('compare');
    setCompareMobileTab(target);
    if (target === 'local') {
      await runLocal(file);
    } else {
      await runGemini(file);
    }
  };

  const handleResetToUpload = () => {
    abortRef.current?.abort();
    setFile(null);
    setFileError(null);
    setLocalState(INITIAL_METHOD_STATE);
    setGeminiState(INITIAL_METHOD_STATE);
    setSelectedMethod(null);
    setStage('upload');
  };

  const buildSongPayload = (): Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'> => {
    const cleaned = cleanImportedChordPro(draftChordPro);
    const parsed = parseChordPro(cleaned);
    return {
      title: draftTitle.trim() || parsed.title || 'Nouveau Chant',
      artist: draftArtist.trim() || parsed.artist || '',
      key: draftKey || parsed.key || 'C',
      tempo: typeof draftTempo === 'number' && draftTempo > 0 ? draftTempo : undefined,
      timeSignature: draftTimeSig || parsed.timeSignature || '4/4',
      language: draftLanguage || 'FR',
      ccli: draftCcli.trim() || parsed.ccli || undefined,
      copyright: draftCopyright.trim() || parsed.copyright || undefined,
      contentChordPro: cleaned,
    };
  };

  const handleSave = async (openEditor: boolean) => {
    if (!draftChordPro.trim()) {
      showNotification('Le contenu ChordPro est vide.', 'warning', 4000);
      return;
    }
    setIsSaving(true);
    try {
      const payload = buildSongPayload();
      if (openEditor && onImportAndEdit) {
        await onImportAndEdit(payload);
        onClose();
      } else {
        const createdId = await onImportSong(payload);
        if (!createdId) {
          showNotification("Le chant n'a pas pu être importé.", 'error', 5000);
          return;
        }
        onClose();
      }
    } catch (err) {
      console.error('Erreur import PDF:', err);
      showNotification("Erreur lors de l'ajout du chant.", 'error', 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const renderCompareCard = (method: PdfConversionMethod, state: MethodState) => {
    const isLocal = method === 'local';
    const label = isLocal ? 'Local (sans IA)' : 'IA Gemini';
    const viewMode = compareViewMode[method];
    const isWinnerSelected = selectedMethod === method;

    return (
      <div
        className={`flex flex-col h-full rounded-xl border bg-white dark:bg-[#141416] overflow-hidden transition-colors ${
          isWinnerSelected
            ? 'border-blue-500/70'
            : 'border-slate-200 dark:border-[#2A2A2D]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#18181A]">
          <div className="flex items-center gap-2 min-w-0">
            {isLocal ? (
              <Cpu className="w-4 h-4 text-slate-600 dark:text-gray-300 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            )}
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {state.status === 'success' && state.result && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                {formatDuration(state.result.durationMs)}
              </span>
            )}
            {state.status === 'success' && (
              <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333]">
                <button
                  type="button"
                  onClick={() => setCompareViewMode((prev) => ({ ...prev, [method]: 'preview' }))}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'preview'
                      ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300/80 dark:border-[#444]'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                  }`}
                >
                  Aperçu
                </button>
                <button
                  type="button"
                  onClick={() => setCompareViewMode((prev) => ({ ...prev, [method]: 'code' }))}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'code'
                      ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300/80 dark:border-[#444]'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                  }`}
                >
                  Code
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-[260px] max-h-[400px] overflow-y-auto p-3.5 bg-[#F4F6F9] dark:bg-[#0A0A0B]">
          {state.status === 'loading' && (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-center py-10">
              <Loader2 className="w-6 h-6 text-blue-600 dark:text-blue-400 animate-spin" />
              <div className="text-xs font-medium text-slate-700 dark:text-gray-200">
                {isLocal ? 'Extraction du texte PDF...' : 'Analyse multimodale Gemini...'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-gray-400 max-w-xs">
                {isLocal
                  ? 'Lecture des coordonnées horizontales et regroupement des accords.'
                  : 'Détection des paroles, accords, tonalité et structure.'}
              </p>
            </div>
          )}

          {state.status === 'error' && (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-8 px-4">
              <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Conversion indisponible
              </div>
              <p className="text-xs text-slate-600 dark:text-gray-400 max-w-xs leading-relaxed">
                {state.error}
              </p>
              {file && !(method === 'gemini' && isTooLargeForGemini) && (
                <button
                  type="button"
                  onClick={() => (isLocal ? runLocal(file) : runGemini(file))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              )}
            </div>
          )}

          {state.status === 'idle' && (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-8">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Cette méthode n&apos;a pas encore été exécutée sur ce PDF.
              </p>
              {file && (
                <button
                  type="button"
                  onClick={() => (isLocal ? runLocal(file) : runGemini(file))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
                >
                  {isLocal ? <Cpu className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Lancer {label}</span>
                </button>
              )}
            </div>
          )}

          {state.status === 'success' && state.result && (
            <div className="space-y-3">
              {/* Unboxed typographic metadata summary */}
              <div className="pb-2.5 border-b border-slate-200 dark:border-[#222224] space-y-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {state.result.title}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                  <span>{state.result.artist || 'Auteur inconnu'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tonalité {state.result.key}</span>
                  {state.result.tempo ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{state.result.tempo} BPM</span>
                    </>
                  ) : null}
                  <span aria-hidden="true">·</span>
                  <span>{state.result.stats.sections} sect.</span>
                  <span aria-hidden="true">·</span>
                  <span>{state.result.stats.chords} accords</span>
                </div>
              </div>

              {state.result.warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                  {state.result.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'preview' ? (
                state.result.contentChordPro ? (
                  <ChordProFormattedPreview chordPro={state.result.contentChordPro} clean />
                ) : (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-gray-400">
                    Aucun texte extrait de ce document.
                  </div>
                )
              ) : (
                <pre className="font-mono text-[11px] leading-relaxed text-slate-800 dark:text-gray-200 whitespace-pre-wrap break-words">
                  {state.result.contentChordPro || '(vide)'}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Footer action */}
        <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-[#222224] bg-slate-50 dark:bg-[#18181A]">
          <button
            type="button"
            disabled={state.status !== 'success' || !state.result}
            onClick={() => state.result && applyResultToDraft(state.result)}
            className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Choisir {label}</span>
          </button>
        </div>
      </div>
    );
  };

  // STAGE 1: Upload PDF + choose conversion method
  if (stage === 'upload') {
    const modeOptions: Array<{ id: PdfConversionMode; label: string; desc: string; icon: React.ReactNode }> = [
      {
        id: 'compare',
        label: 'Comparer les deux',
        desc: 'Exécute Local et Gemini côte à côte',
        icon: <Columns2 className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'local',
        label: 'Local (sans IA)',
        desc: 'Rapide, privé, PDF texte uniquement',
        icon: <Cpu className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'gemini',
        label: 'IA Gemini',
        desc: 'Gère texte, scans et mises en page complexes',
        icon: <Sparkles className="w-4 h-4 shrink-0" />,
      },
    ];

    const isConverting = localState.status === 'loading' || geminiState.status === 'loading';
    const singleError =
      mode === 'local' ? localState.error : mode === 'gemini' ? geminiState.error : null;

    return (
      <div className="space-y-4">
        {/* Drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isConverting) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (isConverting) return;
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) validateAndSelectFile(dropped);
          }}
          onClick={() => {
            if (!isConverting) fileInputRef.current?.click();
          }}
          className={`p-7 sm:p-10 border-2 border-dashed rounded-xl text-center transition-colors ${
            isConverting
              ? 'border-slate-300 dark:border-[#2A2A2E] bg-[#F4F6F9]/50 dark:bg-[#0A0A0B]/50 opacity-70 cursor-not-allowed'
              : isDragging
                ? 'border-blue-500 bg-blue-600/10 cursor-pointer'
                : 'border-slate-300 dark:border-[#333] hover:border-blue-500/60 bg-[#F4F6F9] dark:bg-[#0A0A0B] hover:bg-slate-100 dark:hover:bg-[#101013] cursor-pointer'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            disabled={isConverting}
            onChange={(e) => {
              const selected = e.target.files?.[0] || null;
              e.target.value = '';
              validateAndSelectFile(selected);
            }}
          />

          <div className="w-14 h-14 mx-auto mb-3 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C20] border border-slate-300 dark:border-[#2E2E33] flex items-center justify-center text-blue-600 dark:text-blue-400">
            {file ? <FileText className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
          </div>

          {file ? (
            <>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate max-w-md mx-auto">
                {file.name}
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 mt-1 tabular-nums">
                {formatBytes(file.size)} · Cliquez ou déposez un autre PDF pour remplacer
              </p>
            </>
          ) : (
            <>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                Déposez un chant au format PDF
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 max-w-md mx-auto mb-4 leading-relaxed">
                Partition texte ou scan : convertissez-le en ChordPro Melobook et vérifiez le résultat avant ajout.
              </p>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold">
                <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Sélectionner un fichier PDF</span>
              </span>
            </>
          )}
        </div>

        {(fileError || singleError) && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fileError || singleError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setFileError(null);
                if (mode === 'local') setLocalState(INITIAL_METHOD_STATE);
                if (mode === 'gemini') setGeminiState(INITIAL_METHOD_STATE);
              }}
              aria-label="Fermer l'alerte"
              className="p-1 rounded hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isTooLargeForGemini && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Ce PDF dépasse 7 Mo : la méthode IA Gemini est indisponible pour ce fichier. Le mode Local (sans IA) reste disponible sans limite d&apos;envoi.
            </span>
          </div>
        )}

        {/* Mode selector */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-800 dark:text-gray-200 px-0.5">
            Méthode de conversion
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {modeOptions.map((opt) => {
              const disabled = isConverting || (isTooLargeForGemini && opt.id !== 'local');
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setMode(opt.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-blue-600/10 dark:bg-blue-600/15 border-blue-500 text-slate-900 dark:text-white'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-800 dark:text-gray-200'
                  }`}
                >
                  <div className={`flex items-center gap-2 text-xs font-semibold ${active ? 'text-blue-700 dark:text-blue-300' : ''}`}>
                    {opt.icon}
                    <span className="truncate">{opt.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-1 leading-snug">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer action */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-[#222224]">
          <span className="text-[11px] text-slate-500 dark:text-gray-400">
            Un chant par PDF · Max 7 Mo pour IA Gemini
          </span>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {file && !isConverting && (
              <button
                type="button"
                onClick={handleResetToUpload}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer whitespace-nowrap"
              >
                Retirer
              </button>
            )}
            <button
              type="button"
              disabled={!file || isConverting}
              onClick={handleStartConversion}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {isConverting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Conversion...</span>
                </>
              ) : (
                <>
                  {mode === 'compare' ? <Columns2 className="w-4 h-4" /> : mode === 'local' ? <Cpu className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                  <span>{mode === 'compare' ? 'Comparer les deux' : 'Convertir le PDF'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STAGE 2: Side-by-side comparison (Local vs Gemini)
  if (stage === 'compare') {
    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#222224]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleResetToUpload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Autre PDF</span>
            </button>
            <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
              {file?.name}
            </span>
          </div>

          <span className="text-[11px] text-slate-500 dark:text-gray-400">
            Choisissez la version à ajuster avant ajout
          </span>
        </div>

        {/* Mobile tabs */}
        <div className="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333]">
          <button
            type="button"
            onClick={() => setCompareMobileTab('local')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              compareMobileTab === 'local'
                ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#444]'
                : 'text-slate-600 dark:text-gray-400 border border-transparent'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Local</span>
          </button>
          <button
            type="button"
            onClick={() => setCompareMobileTab('gemini')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              compareMobileTab === 'gemini'
                ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#444]'
                : 'text-slate-600 dark:text-gray-400 border border-transparent'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>IA Gemini</span>
          </button>
        </div>

        {/* Desktop 2-col / Mobile single active tab */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
          <div className={compareMobileTab === 'local' ? 'block' : 'hidden lg:block'}>
            {renderCompareCard('local', localState)}
          </div>
          <div className={compareMobileTab === 'gemini' ? 'block' : 'hidden lg:block'}>
            {renderCompareCard('gemini', geminiState)}
          </div>
        </div>
      </div>
    );
  }

  // STAGE 3: Preview & manual correction before saving
  const otherMethod: PdfConversionMethod = selectedMethod === 'local' ? 'gemini' : 'local';
  const hasBothResults = localState.status === 'success' && geminiState.status === 'success';

  return (
    <div className="space-y-3.5">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#222224]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleResetToUpload}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Changer de PDF</span>
          </button>

          {hasBothResults ? (
            <button
              type="button"
              onClick={() => setStage('compare')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Columns2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Revenir à la comparaison</span>
            </button>
          ) : (
            file && (
              <button
                type="button"
                disabled={isBusy || (otherMethod === 'gemini' && isTooLargeForGemini)}
                onClick={() => handleRunOtherAndCompare(otherMethod)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                {otherMethod === 'gemini' ? (
                  <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Cpu className="w-3.5 h-3.5 text-slate-600 dark:text-gray-300" />
                )}
                <span>Comparer avec {otherMethod === 'gemini' ? 'IA Gemini' : 'Local'}</span>
              </button>
            )
          )}
        </div>

        <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
          Source : <strong className="text-slate-900 dark:text-white">{selectedMethod === 'gemini' ? 'IA Gemini' : 'Local (sans IA)'}</strong>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{draftStats.sections} sect.</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{draftStats.chords} accords</span>
        </div>
      </div>

      {draftWarnings.length > 0 && (
        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
          {draftWarnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Metadata fields */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="col-span-2 sm:col-span-2 lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Titre</label>
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Titre du chant"
            className="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="col-span-2 sm:col-span-1 lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Artiste / Auteur</label>
          <input
            type="text"
            value={draftArtist}
            onChange={(e) => setDraftArtist(e.target.value)}
            placeholder="Auteur ou groupe"
            className="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Tonalité</label>
          <AppSelect
            value={draftKey}
            onChange={setDraftKey}
            ariaLabel="Tonalité"
            menuMinWidth={110}
            options={KEY_OPTIONS}
            triggerClassName="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-blue-600 dark:text-blue-400 font-bold"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Tempo (BPM)</label>
          <input
            type="number"
            min={30}
            max={300}
            value={draftTempo}
            placeholder="—"
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (!raw) return setDraftTempo('');
              const num = parseInt(raw, 10);
              if (!isNaN(num) && num > 0) setDraftTempo(num);
            }}
            className="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Signature</label>
          <AppSelect
            value={draftTimeSig}
            onChange={setDraftTimeSig}
            ariaLabel="Signature rythmique"
            menuMinWidth={100}
            options={TIME_SIG_OPTIONS}
            triggerClassName="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-mono tabular-nums"
          />
        </div>
        <div className="col-span-1 sm:col-span-1 lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Langue</label>
          <AppSelect
            value={draftLanguage}
            onChange={setDraftLanguage}
            ariaLabel="Langue"
            menuMinWidth={160}
            options={LANG_OPTIONS}
            triggerClassName="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">CCLI</label>
          <input
            type="text"
            value={draftCcli}
            onChange={(e) => setDraftCcli(e.target.value)}
            placeholder="Optionnel"
            className="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="col-span-2 sm:col-span-3 lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">Copyright</label>
          <input
            type="text"
            value={draftCopyright}
            onChange={(e) => setDraftCopyright(e.target.value)}
            placeholder="Optionnel"
            className="w-full bg-[#F4F6F9] dark:bg-[#18181A] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Mobile edit/preview switch */}
      <div className="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333]">
        <button
          type="button"
          onClick={() => setEditMobileTab('edit')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
            editMobileTab === 'edit'
              ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#444]'
              : 'text-slate-600 dark:text-gray-400 border border-transparent'
          }`}
        >
          <FileCode className="w-3.5 h-3.5" />
          <span>Éditer ChordPro</span>
        </button>
        <button
          type="button"
          onClick={() => setEditMobileTab('preview')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
            editMobileTab === 'preview'
              ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#444]'
              : 'text-slate-600 dark:text-gray-400 border border-transparent'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Aperçu formaté</span>
        </button>
      </div>

      {/* Split editor + live formatted preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
        <div className={`${editMobileTab === 'edit' ? 'flex' : 'hidden lg:flex'} flex-col min-h-0`}>
          <div className="flex items-center justify-between mb-1 px-0.5">
            <span className="text-xs font-bold text-slate-800 dark:text-gray-200">ChordPro</span>
            <button
              type="button"
              onClick={() => setDraftChordPro((prev) => cleanImportedChordPro(prev))}
              className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer"
            >
              Nettoyer le format
            </button>
          </div>
          <textarea
            rows={13}
            value={draftChordPro}
            onChange={(e) => setDraftChordPro(e.target.value)}
            className="flex-1 w-full min-h-[280px] bg-[#F4F6F9] dark:bg-[#0A0A0B] font-mono text-xs text-slate-900 dark:text-gray-100 border border-slate-300 dark:border-[#333] focus:border-blue-500 rounded-xl p-3 focus:outline-none leading-relaxed resize-none"
          />
        </div>

        <div className={`${editMobileTab === 'preview' ? 'flex' : 'hidden lg:flex'} flex-col min-h-0`}>
          <div className="flex items-center justify-between mb-1 px-0.5">
            <span className="text-xs font-bold text-slate-800 dark:text-gray-200">Aperçu Melobook</span>
          </div>
          <div className="flex-1 min-h-[280px] max-h-[340px] overflow-y-auto bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-300 dark:border-[#333] rounded-xl p-3.5">
            {draftChordPro.trim() ? (
              <ChordProFormattedPreview chordPro={draftChordPro} clean />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-gray-400">
                Aperçu disponible dès que du contenu ChordPro est saisi.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
        {onImportAndEdit && (
          <button
            type="button"
            disabled={isSaving || !draftChordPro.trim()}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Importer et Éditer</span>
          </button>
        )}
        <button
          type="button"
          disabled={isSaving || !draftChordPro.trim()}
          onClick={() => handleSave(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Ajout...</span>
            </>
          ) : (
            <>
              <FileUp className="w-3.5 h-3.5" />
              <span>Ajouter au répertoire</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
