import { useEffect } from 'react';

export function useEscapeClose(onClose, active = true) {
  useEffect(() => {
    if (!active || !onClose) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, active]);
}
