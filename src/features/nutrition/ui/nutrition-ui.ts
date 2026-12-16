export const inputStyle =
  'min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] px-3 py-2 text-sm text-[var(--color-text-main)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]';
export const buttonStyle =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]';
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-bold text-on-primary hover:bg-[var(--color-primary-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:opacity-50';
export const muted = 'text-[var(--color-text-muted)]';
export const numberLabel = (value: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
export const mealCardId = (mealId: string) => 'meal-' + mealId;
