import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cpu,
  Edit3,
  Eye,
  FileCode,
  FileText,
  FileUp,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { Song } from '../../types';
import { cleanImportedChordPro, parseChordPro } from '../../utils/chordUtils';
import { PRESET_LANGUAGES } from '../../utils/languageUtils';
import {
  computeChordProStats,
  convertPdfLocally,
  PdfSongResult,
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

type Stage = 'upload' | 'edit';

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

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<Stage>('upload');
  const [fileError, setFileError] = useState<string | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  // Editable draft state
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

  const isBusy = isConverting || isSaving;

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  const draftStats = useMemo(() => computeChordProStats(draftChordPro), [draftChordPro]);

  const applyResultToDraft = useCallback((result: PdfSongResult) => {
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
    setConvertError(null);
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
  }, []);

  useEffect(() => {
    if (pendingFile) {
      validateAndSelectFile(pendingFile);
      onConsumePendingFile?.();
    }
  }, [pendingFile, onConsumePendingFile, validateAndSelectFile]);

  const handleStartConversion = async () => {
    if (!file) return;
    setFileError(null);
    setConvertError(null);
    setIsConverting(true);
    try {
      const result = await convertPdfLocally(file);
      applyResultToDraft(result);
    } catch (err: any) {
      setConvertError(err?.message || 'Échec de la lecture locale du PDF.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleResetToUpload = () => {
    setFile(null);
    setFileError(null);
    setConvertError(null);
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

  // STAGE 1: Upload PDF (local parser only)
  if (stage === 'upload') {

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
                Import local rapide depuis un PDF texte : convertissez-le en ChordPro Melobook et vérifiez le résultat avant ajout.
              </p>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold">
                <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Sélectionner un fichier PDF</span>
              </span>
            </>
          )}
        </div>

        {(fileError || convertError) && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fileError || convertError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setFileError(null);
                setConvertError(null);
              }}
              aria-label="Fermer l'alerte"
              className="p-1 rounded hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Footer action */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-[#222224]">
          <span className="text-[11px] text-slate-500 dark:text-gray-400">
            Conversion locale dans le navigateur · PDF texte uniquement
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
                  <Cpu className="w-4 h-4" />
                  <span>Convertir le PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STAGE 2: Preview & manual correction before saving
  return (
    <div className="space-y-3.5">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#222224]">
        <button
          type="button"
          onClick={handleResetToUpload}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Changer de PDF</span>
        </button>

        <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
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
