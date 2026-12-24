import React from 'react';
import { DashboardBlockConfig, DashboardBlockId, reorderDashboardBlocks } from '../../utils/dashboardUtils';
import { ActiveResizeState, BLOCK_LABELS, ResizeCorner, WIDTH_CLASS_MAP } from './dashboardShared';

export interface DashboardCustomizableGridProps {
  activeResize: ActiveResizeState | null;
  blockLayout: DashboardBlockConfig[];
  blockRefs: React.RefObject<Record<DashboardBlockId, HTMLDivElement | null>>;
  dragOverBlockId: DashboardBlockId | null;
  draggedBlockId: DashboardBlockId | null;
  gridRef: React.RefObject<HTMLDivElement | null>;
  isCustomizing: boolean;
  renderBlockContent: (cfg: DashboardBlockConfig, index: number) => React.ReactNode;
  setDragOverBlockId: React.Dispatch<React.SetStateAction<DashboardBlockId | null>>;
  setDraggedBlockId: React.Dispatch<React.SetStateAction<DashboardBlockId | null>>;
  startCornerResize: (e: React.PointerEvent, cfg: DashboardBlockConfig, corner: ResizeCorner) => void;
  updateLayout: (updater: (prev: DashboardBlockConfig[]) => DashboardBlockConfig[]) => void;
}

export const DashboardCustomizableGrid: React.FC<DashboardCustomizableGridProps> = ({
  activeResize,
  blockLayout,
  blockRefs,
  dragOverBlockId,
  draggedBlockId,
  gridRef,
  isCustomizing,
  renderBlockContent,
  setDragOverBlockId,
  setDraggedBlockId,
  startCornerResize,
  updateLayout,
}) => {
  return (
    <>
      {/* Grille personnalisable (drag & drop et étirement des coins en mode Organiser) */}
      <div
        ref={gridRef}
        className={`grid grid-cols-1 lg:grid-cols-12 grid-flow-row-dense gap-4 sm:gap-5 items-start ${
          activeResize ? 'select-none' : ''
        }`}
      >
        {blockLayout.map((cfg, index) => {
          const isResizingThis = activeResize?.blockId === cfg.id;
          const effectiveWidth = isResizingThis ? activeResize.previewWidth : cfg.width;
          const isDragging = draggedBlockId === cfg.id;
          const isDragOver = dragOverBlockId === cfg.id && draggedBlockId !== cfg.id;

          return (
            <div
              key={cfg.id}
              ref={(el) => {
                blockRefs.current[cfg.id] = el;
              }}
              draggable={isCustomizing && !activeResize}
              onDragStart={(e) => {
                if (!isCustomizing || activeResize) {
                  e.preventDefault();
                  return;
                }
                setDraggedBlockId(cfg.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', cfg.id);
              }}
              onDragOver={(e) => {
                if (!isCustomizing || !draggedBlockId || draggedBlockId === cfg.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverBlockId !== cfg.id) {
                  setDragOverBlockId(cfg.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverBlockId === cfg.id) {
                  setDragOverBlockId(null);
                }
              }}
              onDrop={(e) => {
                if (!isCustomizing) return;
                e.preventDefault();
                const sourceId =
                  (e.dataTransfer.getData('text/plain') as DashboardBlockId) || draggedBlockId;
                if (sourceId && sourceId !== cfg.id) {
                  updateLayout((prev) => reorderDashboardBlocks(prev, sourceId, cfg.id));
                }
                setDraggedBlockId(null);
                setDragOverBlockId(null);
              }}
              onDragEnd={() => {
                setDraggedBlockId(null);
                setDragOverBlockId(null);
              }}
              className={`relative ${WIDTH_CLASS_MAP[effectiveWidth]} min-w-0 group/card rounded-xl transition-all ${
                isDragging ? 'opacity-50 scale-[0.99]' : ''
              } ${
                isResizingThis
                  ? 'ring-2 ring-blue-500 shadow-lg z-20'
                  : isDragOver
                    ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-transparent'
                    : isCustomizing
                      ? 'ring-1 ring-blue-500/35'
                      : ''
              }`}
            >
              {renderBlockContent(cfg, index)}

              {isCustomizing && (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'nw')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin haut-gauche`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-start justify-start p-1.5 absolute top-0 left-0 w-6 h-6 cursor-nwse-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-t-2 border-l-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-tl-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'ne')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin haut-droite`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-start justify-end p-1.5 absolute top-0 right-0 w-6 h-6 cursor-nesw-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-t-2 border-r-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-tr-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'sw')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin bas-gauche`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-end justify-start p-1.5 absolute bottom-0 left-0 w-6 h-6 cursor-nesw-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-b-2 border-l-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-bl-sm transition-colors" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => startCornerResize(e, cfg, 'se')}
                    aria-label={`Redimensionner ${BLOCK_LABELS[cfg.id]} depuis le coin bas-droite`}
                    title="Étirer pour redimensionner"
                    className="hidden lg:flex items-end justify-end p-1.5 absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize touch-none z-10 group/corner focus-visible:outline-none"
                  >
                    <span className="w-2.5 h-2.5 border-b-2 border-r-2 border-blue-500/70 group-hover/corner:border-blue-500 rounded-br-sm transition-colors" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};
