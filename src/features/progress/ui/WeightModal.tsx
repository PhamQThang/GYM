import { useState, type FormEvent } from 'react';
import { toLocalDateKey } from '../../tracker/model/analytics';

export function WeightModal({
  onClose,
  onSave,
  min = 1,
  max
}: {
  onClose: () => void;
  onSave: (weight: number, dateKey: string) => void | Promise<void>;
  min?: number;
  max?: number;
}) {
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = toLocalDateKey(new Date());
  const [dateKey, setDateKey] = useState(today);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(val);
    if (
      busy ||
      !dateKey ||
      dateKey > today ||
      !Number.isFinite(parsed) ||
      parsed < min ||
      (max !== undefined && parsed > max)
    )
      return;
    setBusy(true);
    setFailed(false);
    try {
      await onSave(parsed, dateKey);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={busy ? undefined : onClose}
    >
      <div
        aria-labelledby="weight-modal-title"
        role="dialog"
        className="bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-2xl p-8 w-full max-w-sm shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="weight-modal-title" className="text-lg font-bold mb-1">
          Ghi Nhận Cân Nặng
        </h3>
        <p className="text-xs text-[var(--color-text-muted)] mb-6">
          Nếu ngày này đã có số cân, lần lưu mới sẽ cập nhật số cũ.
        </p>
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-4"
          aria-busy={busy}
        >
          <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
            Ngày cân
            <input
              type="date"
              required
              disabled={busy}
              max={today}
              value={dateKey}
              onChange={(event) => setDateKey(event.target.value)}
              className="min-h-11 w-full min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3"
            />
          </label>
          <input
            type="number"
            step="0.1"
            min={min}
            max={max}
            required
            disabled={busy}
            placeholder="65.0"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            autoFocus
            aria-label="Cân nặng theo kg"
            className="w-full bg-[var(--color-app-bg)] border border-[var(--color-border)] rounded-xl px-4 py-3 text-xl font-bold text-center outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] transition-colors"
          />
          {failed && (
            <p role="alert" className="text-sm text-red-400">
              Chưa lưu được cân nặng. Vui lòng thử lại.
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="flex-1 py-3 rounded-xl bg-[var(--color-card-bg)] border border-[var(--color-border)] font-semibold text-sm hover:bg-[var(--color-card-hover)] transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-3 rounded-xl bg-[var(--color-primary)] text-on-primary font-bold text-sm hover:bg-[var(--color-primary-dark)] transition-colors"
            >
              {busy ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
