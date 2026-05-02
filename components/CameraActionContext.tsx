import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

type CameraActionContextValue = {
  /** 撮影画面がマウント時に呼び出してshutter関数を登録 */
  registerShutter: (fn: (() => void | Promise<void>) | null) => void;
  /** タブバーから撮影を要求 */
  triggerShutter: () => void;
  /** 撮影中UIヒント用 */
  busy: boolean;
  setBusy: (b: boolean) => void;
};

const CameraActionContext = createContext<CameraActionContextValue | null>(null);

export function CameraActionProvider({ children }: { children: ReactNode }) {
  const shutterRef = useRef<(() => void | Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);

  const registerShutter = useCallback((fn: (() => void | Promise<void>) | null) => {
    shutterRef.current = fn;
  }, []);

  const triggerShutter = useCallback(() => {
    shutterRef.current?.();
  }, []);

  const value = useMemo(
    () => ({ registerShutter, triggerShutter, busy, setBusy }),
    [registerShutter, triggerShutter, busy],
  );

  return <CameraActionContext.Provider value={value}>{children}</CameraActionContext.Provider>;
}

export function useCameraAction(): CameraActionContextValue {
  const ctx = useContext(CameraActionContext);
  if (!ctx) {
    throw new Error('useCameraAction must be used inside CameraActionProvider');
  }
  return ctx;
}
