export type OfficeToastKind = 'ok' | 'err' | 'info' | 'wait';

export interface OfficeToastPayload {
  kind: OfficeToastKind;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export interface OfficeToastEvent extends OfficeToastPayload {
  id: number;
  createdAt: number;
}

type ToastListener = (event: OfficeToastEvent) => void;

const listeners = new Set<ToastListener>();
let toastSeq = 0;

/**
 * Phát sự kiện thông báo tới thành phần Lucian #070 Stacking Toasts.
 */
export function emitOfficeToast(payload: OfficeToastPayload): OfficeToastEvent {
  toastSeq += 1;
  const event: OfficeToastEvent = {
    ...payload,
    id: toastSeq,
    createdAt: Date.now(),
  };
  for (const listener of listeners) {
    listener(event);
  }
  return event;
}

export function subscribeOfficeToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
