export interface ModalStackEntry {
  id: symbol;
  canClose: () => boolean;
  onClose: () => void;
}

export function createModalStack() {
  const stack: ModalStackEntry[] = [];

  const push = (entry: ModalStackEntry) => {
    const existingIdx = stack.findIndex((item) => item.id === entry.id);
    if (existingIdx !== -1) {
      stack.splice(existingIdx, 1);
    }
    stack.push(entry);
  };

  const remove = (id: symbol) => {
    const idx = stack.findIndex((item) => item.id === id);
    if (idx !== -1) {
      stack.splice(idx, 1);
    }
  };

  const isTop = (id: symbol): boolean => {
    return stack.length > 0 && stack[stack.length - 1].id === id;
  };

  const handleEscape = (): boolean => {
    if (stack.length === 0) return false;
    const top = stack[stack.length - 1];
    if (!top.canClose()) return false;
    top.onClose();
    return true;
  };

  const canCloseTop = (): boolean => {
    if (stack.length === 0) return false;
    return stack[stack.length - 1].canClose();
  };

  const size = (): number => stack.length;

  return { push, remove, isTop, handleEscape, canCloseTop, size };
}

export const globalModalStack = createModalStack();
