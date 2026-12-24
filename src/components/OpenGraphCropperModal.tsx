import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { OpenGraphAspectRatio } from '../types';
import {
  OPEN_GRAPH_ASPECT_PRESETS,
  drawOpenGraphCropCanvas,
  exportCroppedOpenGraphDataUrl,
  readImageFileAsElement
} from '../utils/openGraphUtils';
import { normalizeHexColor } from '../utils/brandingUtils';
import { useEscapeKey } from '../utils/useEscapeKey';

interface OpenGraphCropperModalProps {
  isOpen: boolean;
  initialImageSrc: string | null;
  initialAspectRatio: OpenGraphAspectRatio;
  defaultBgColor?: string;
  onClose: () => void;
  onApply: (result: { dataUrl: string; aspectRatio: OpenGraphAspectRatio }) => void;
}

const BG_SWATCHES = ['#0A0A0B', '#0F172A', '#1E293B', '#FFFFFF', '#F4F6F9', '#2563EB'];

export const OpenGraphCropperModal: React.FC<OpenGraphCropperModalProps> = ({
  isOpen,
  initialImageSrc,
  initialAspectRatio,
  defaultBgColor = '#0A0A0B',
  onClose,
  onApply
}) => {
  useEscapeKey(isOpen, onClose);
  const [aspectRatio, setAspectRatio] = useState<OpenGraphAspectRatio>(initialAspectRatio);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [bgColor, setBgColor] = useState(() => normalizeHexColor(defaultBgColor, '#0A0A0B'));
  const [bgHexInput, setBgHexInput] = useState(() => normalizeHexColor(defaultBgColor, '#0A0A0B'));
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    originOffsetX: number;
    originOffsetY: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    originOffsetX: 0,
    originOffsetY: 0
  });

  const preset = OPEN_GRAPH_ASPECT_PRESETS[aspectRatio];

  useEffect(() => {
    if (!isOpen) return;
    setAspectRatio(initialAspectRatio);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    const cleanBg = normalizeHexColor(defaultBgColor, '#0A0A0B');
    setBgColor(cleanBg);
    setBgHexInput(cleanBg);
    setErrorMsg(null);

    if (!initialImageSrc) {
      setLoadedImg(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        setLoadedImg(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedImg(null);
        setErrorMsg("Impossible de charger l'image pour le recadrage.");
      }
    };
    img.src = initialImageSrc;

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialImageSrc, initialAspectRatio, defaultBgColor]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewW = aspectRatio === '1.91:1' ? 720 : 520;
    const previewH = Math.round((previewW * preset.height) / preset.width);
    if (canvas.width !== previewW || canvas.height !== previewH) {
      canvas.width = previewW;
      canvas.height = previewH;
    }

    if (!loadedImg) {
      ctx.fillStyle = normalizeHexColor(bgColor, '#0A0A0B');
      ctx.fillRect(0, 0, previewW, previewH);
      return;
    }

    const scaleRatio = previewW / preset.width;
    drawOpenGraphCropCanvas(ctx, loadedImg, previewW, previewH, {
      zoom,
      offsetX: offsetX * scaleRatio,
      offsetY: offsetY * scaleRatio,
      bgColor
    });
  }, [aspectRatio, preset.width, preset.height, loadedImg, zoom, offsetX, offsetY, bgColor]);

  useEffect(() => {
    if (!isOpen) return;
    redrawCanvas();
  }, [isOpen, redrawCanvas]);

  if (!isOpen) return null;

  const handleSelectFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const { img } = await readImageFileAsElement(file);
      setLoadedImg(img);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Fichier image invalide.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originOffsetX: offsetX,
      originOffsetY: offsetY
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const outputPerCssPx = preset.width / rect.width;
    const dx = (e.clientX - dragStateRef.current.startClientX) * outputPerCssPx;
    const dy = (e.clientY - dragStateRef.current.startClientY) * outputPerCssPx;
    setOffsetX(Math.round(dragStateRef.current.originOffsetX + dx));
    setOffsetY(Math.round(dragStateRef.current.originOffsetY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!loadedImg) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom(prev => Number(Math.max(0.25, Math.min(3.5, prev + delta)).toFixed(2)));
  };

  const handleFitContain = () => {
    if (!loadedImg) return;
    const imgW = Math.max(1, loadedImg.naturalWidth || loadedImg.width);
    const imgH = Math.max(1, loadedImg.naturalHeight || loadedImg.height);
    const coverScale = Math.max(preset.width / imgW, preset.height / imgH);
    const containScale = Math.min(preset.width / imgW, preset.height / imgH);
    const fitZoom = Math.max(0.25, Math.min(3.5, containScale / coverScale));
    setZoom(Number(fitZoom.toFixed(2)));
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleFillCover = () => {
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleBgColorInput = (raw: string) => {
    setBgHexInput(raw);
    const clean = raw.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      setBgColor(clean.toUpperCase());
    }
  };

  const handleConfirmCrop = () => {
    if (!loadedImg) {
      setErrorMsg('Importez une image avant de valider le cadrage.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = exportCroppedOpenGraphDataUrl(loadedImg, {
        aspectRatio,
        zoom,
        offsetX,
        offsetY,
        bgColor
      });
      onApply({ dataUrl, aspectRatio });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la génération de la vignette.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Éditeur de cadrage Open Graph"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#24242A] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#222226] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Crop className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Éditeur de cadrage Open Graph</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 tabular-nums">
              Sortie : {preset.width}×{preset.height} px · Glissez l’image et ajustez le zoom
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-slate-50 dark:bg-[#18181D] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            aria-label="Fermer l’éditeur de cadrage"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Format Switcher + Quick Image Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#18181D] border border-slate-200 dark:border-[#282830]">
              {(['1.91:1', '1:1'] as const).map(ratioKey => {
                const info = OPEN_GRAPH_ASPECT_PRESETS[ratioKey];
                const active = aspectRatio === ratioKey;
                return (
                  <button
                    key={ratioKey}
                    type="button"
                    onClick={() => {
                      setAspectRatio(ratioKey);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-white dark:bg-[#22222A] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#32323C]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {info.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                onChange={(e) => handleSelectFile(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-slate-50 dark:bg-[#18181D] hover:border-blue-500/50 text-xs font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Changer d’image</span>
              </button>
            </div>
          </div>

          {/* Interactive Canvas Stage */}
          <div className="flex justify-center bg-[#EDF1F5] dark:bg-[#09090B] border border-slate-200 dark:border-[#24242A] rounded-xl p-3 sm:p-4">
            <div
              className="relative w-full overflow-hidden rounded-lg border border-slate-300 dark:border-[#32323C] shadow-md select-none"
              style={{
                maxWidth: aspectRatio === '1.91:1' ? '640px' : '380px',
                aspectRatio: `${preset.width} / ${preset.height}`
              }}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                className={`w-full h-full block touch-none ${
                  loadedImg ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
                }`}
              />

              {/* Rule of thirds guide overlay */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="border border-white/20"
                  />
                ))}
              </div>

              {loadedImg && (
                <div className="pointer-events-none absolute bottom-2 left-2 px-2 py-1 rounded-md bg-black/65 text-white text-[10px] font-medium inline-flex items-center gap-1.5 tabular-nums">
                  <Move className="w-3 h-3 opacity-80" />
                  <span>Glisser pour recadrer · {zoom.toFixed(2)}×</span>
                </div>
              )}
            </div>
          </div>

          {/* Zoom + Framing + Background Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Zoom & Framing */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#242428] bg-slate-50/70 dark:bg-[#151519] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                  Zoom &amp; cadrage
                </span>
                <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom(z => Number(Math.max(0.25, z - 0.1).toFixed(2)))}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#111112] text-slate-700 dark:text-gray-200 hover:border-blue-500/50 cursor-pointer"
                  aria-label="Dézoomer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={0.25}
                  max={3.5}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  aria-label="Niveau de zoom"
                  className="flex-1 accent-blue-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom(z => Number(Math.min(3.5, z + 0.1).toFixed(2)))}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#111112] text-slate-700 dark:text-gray-200 hover:border-blue-500/50 cursor-pointer"
                  aria-label="Zoomer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFitContain}
                  disabled={!loadedImg}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#111112] hover:border-blue-500/50 text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>Tout afficher</span>
                </button>
                <button
                  type="button"
                  onClick={handleFillCover}
                  disabled={!loadedImg}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#111112] hover:border-blue-500/50 text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Remplir le cadre</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  disabled={!loadedImg}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#111112] hover:border-blue-500/50 text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Centrer</span>
                </button>
              </div>
            </div>

            {/* Background Fill Color */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#242428] bg-slate-50/70 dark:bg-[#151519] space-y-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                  Fond de remplissage
                </div>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Visible autour de l’image si vous dézoomez ou utilisez « Tout afficher ».
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {BG_SWATCHES.map(hex => {
                  const selected = bgColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        setBgColor(hex);
                        setBgHexInput(hex);
                      }}
                      className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                        selected
                          ? 'ring-2 ring-blue-500 border-white dark:border-[#111112] scale-105'
                          : 'border-slate-300 dark:border-[#34343E]'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Couleur de fond ${hex}`}
                      title={hex}
                    />
                  );
                })}

                <div className="flex items-center gap-1.5 ml-auto">
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => handleBgColorInput(e.target.value)}
                    className="w-7 h-7 rounded-lg cursor-pointer border border-slate-300 dark:border-[#333] bg-transparent p-0"
                    aria-label="Couleur personnalisée"
                  />
                  <input
                    type="text"
                    value={bgHexInput}
                    onChange={(e) => handleBgColorInput(e.target.value)}
                    maxLength={7}
                    spellCheck={false}
                    className="w-20 font-mono text-[11px] bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-2 py-1 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#222226] bg-slate-50/70 dark:bg-[#141418] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#1A1A20] text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!loadedImg}
            onClick={handleConfirmCrop}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Appliquer le cadrage</span>
          </button>
        </div>
      </div>
    </div>
  );
};
