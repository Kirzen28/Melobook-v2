import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, QrCode, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useModalEscape } from '../../hooks/useModalEscape';

export interface PresentationPairingModalProps {
  isOpen: boolean;
  onClose: () => void;
  pairingUrl: string;
  onRotateKey: () => void;
  onOpenWindow: () => void;
}

export const PresentationPairingModal: React.FC<PresentationPairingModalProps> = ({
  isOpen,
  onClose,
  pairingUrl,
  onRotateKey,
  onOpenWindow,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [rotated, setRotated] = useState(false);

  useEffect(() => {
    if (!isOpen || !pairingUrl) return;
    let cancelled = false;
    QRCode.toDataURL(pairingUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, pairingUrl]);

  useModalEscape(isOpen, onClose);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (!pairingUrl) return;
    navigator.clipboard.writeText(pairingUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleRotate = () => {
    onRotateKey();
    setRotated(true);
    window.setTimeout(() => setRotated(false), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="presentation-pairing-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#121215] border border-slate-300 dark:border-[#282832] rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#22222A] flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#16161B]">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <div className="min-w-0">
              <h3 id="presentation-pairing-modal-title" className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Associer un écran externe
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                Scannez ou ouvrez le lien sur le projecteur
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#22222A] transition-colors cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center space-y-4">
          <div className="p-3 rounded-2xl bg-white shadow-lg border border-slate-200">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code de connexion à la projection"
                className="w-52 h-52 rounded-lg"
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-500">
                Génération du QR...
              </div>
            )}
          </div>

          <div className="w-full flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-3 py-2 text-left text-[11px] text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              La clé reste dans le fragment d’URL et protège votre session contre les accès externes.
            </span>
          </div>

          <div className="w-full grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-[#2E2E3A] bg-slate-50 dark:bg-[#191921] hover:bg-slate-100 dark:hover:bg-[#22222D] text-slate-800 dark:text-gray-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copié' : 'Copier le lien'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenWindow}
              className="h-10 px-3 rounded-xl border border-blue-500 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir ici</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotate}
            className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-[#2E2E3A] bg-slate-50 dark:bg-[#191921] hover:bg-slate-100 dark:hover:bg-[#22222D] text-slate-700 dark:text-gray-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rotated ? 'text-emerald-500' : ''}`} />
            <span>{rotated ? 'Clé régénérée' : 'Régénérer la clé (révoquer anciens écrans)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
