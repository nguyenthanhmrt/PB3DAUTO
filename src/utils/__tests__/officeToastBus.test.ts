import { describe, expect, it, vi } from 'vitest';
import { emitOfficeToast, subscribeOfficeToasts } from '../officeToastBus';

describe('officeToastBus', () => {
  it('delivers emitted toast events with incrementing ids and supports unsubscribe', () => {
    const received: number[] = [];
    const listener = vi.fn((ev) => {
      received.push(ev.id);
    });

    const unsubscribe = subscribeOfficeToasts(listener);
    const e1 = emitOfficeToast({
      kind: 'ok',
      title: 'Tác vụ hoàn thành',
      subtitle: 'QA 96/100',
    });
    const e2 = emitOfficeToast({
      kind: 'info',
      title: 'Cập nhật theme',
    });

    expect(listener).toHaveBeenCalledTimes(2);
    expect(e2.id).toBeGreaterThan(e1.id);
    expect(received).toEqual([e1.id, e2.id]);

    unsubscribe();
    emitOfficeToast({ kind: 'err', title: 'Sau khi hủy đăng ký' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
