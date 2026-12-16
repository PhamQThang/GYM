import { expect, it } from 'vitest';
import { dismissToast, showToast, useToastStore } from '@/src/shared/lib/toast';

it('keeps a newer notification when an older one expires', () => {
  showToast('Đã lưu thay đổi.');
  const first = useToastStore.getState()!;
  showToast('Không thể đọc tệp sao lưu.', 'error');
  const current = useToastStore.getState()!;

  dismissToast(first);
  expect(useToastStore.getState()).toEqual({
    message: 'Không thể đọc tệp sao lưu.',
    type: 'error'
  });
  dismissToast(current);
  expect(useToastStore.getState()).toBeNull();
});
