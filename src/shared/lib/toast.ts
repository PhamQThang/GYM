import { create } from 'zustand';

type ToastType = 'success' | 'error' | 'info';
export type Toast = { message: string; type: ToastType };

export const useToastStore = create<Toast | null>()(() => null);

export function showToast(message: string, type: ToastType = 'success') {
  useToastStore.setState({ message, type }, true);
}

export function dismissToast(toast: Toast) {
  useToastStore.setState(
    (current) => (current === toast ? null : current),
    true
  );
}
