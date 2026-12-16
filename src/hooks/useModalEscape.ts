import { useEffect, useRef } from 'react';
import { globalModalStack } from '../utils/modalStack';

/**
 * Coordinates Escape-key dismissal across stacked modals so only the topmost
 * open modal responds to Escape without colliding with parent modals or stage shortcuts.
 */
export function useModalEscape(
  isOpen: boolean,
  onClose: () => void,
  disabled: boolean = false
): void {
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(disabled);

  onCloseRef.current = onClose;
  disabledRef.current = disabled;

  useEffect(() => {
    if (!isOpen) return;

    const modalId = Symbol('modal');
    globalModalStack.push({
      id: modalId,
      canClose: () => !disabledRef.current,
      onClose: () => onCloseRef.current(),
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (!globalModalStack.isTop(modalId)) return;

      e.preventDefault();
      e.stopPropagation();

      if (!disabledRef.current) {
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      globalModalStack.remove(modalId);
    };
  }, [isOpen]);
}
