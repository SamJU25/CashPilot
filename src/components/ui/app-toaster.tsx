'use client';

import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';

export function AppToaster() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <Toaster
      position={isMobile ? 'top-center' : 'bottom-left'}
      mobileOffset={{ top: 'max(12px, env(safe-area-inset-top))' }}
      toastOptions={{
        className: 'bg-ink text-canvas border border-line text-xs rounded-xl',
      }}
    />
  );
}
