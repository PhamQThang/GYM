import { useEffect, useId, useRef, useState } from 'react';
import {
  matchesPreference,
  swapPreferences,
  type SwapPreference,
  type SwapRequest,
  type SwapResult
} from '../../../../supabase/functions/_shared/workout-swap';
import type { Exercise } from '../../tracker/model/types';
import { suggestSwap } from '../api/suggest-swap';
import { makeSwapRequest, previewSwap } from '../model/starter-swap';
import type { StarterPlan } from '../model/starter-plan';

const secondary =
  'min-h-11 rounded-xl border border-border px-3 py-2 font-semibold hover:bg-card-hover';
const primary =
  'min-h-11 rounded-xl bg-primary px-3 py-2 font-bold text-on-primary disabled:opacity-60';
const unavailable =
  'Chưa thể gợi ý lúc này. Hãy thử lại hoặc đổi bài thủ công.';

type View =
  | { state: 'ready' }
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | {
      state: 'preview';
      request: SwapRequest;
      response: SwapResult;
      name: string;
    };

export default function StarterSwapPanel({
  plan,
  catalog,
  day,
  slot,
  onClose,
  onApply
}: {
  plan: StarterPlan;
  catalog: Exercise[];
  day: number;
  slot: number;
  onClose: () => void;
  onApply: (next: StarterPlan) => void;
}) {
  const id = useId();
  const [preference, setPreference] = useState<SwapPreference>('simple');
  const [view, setView] = useState<View>({ state: 'ready' });
  const active = useRef<AbortController | null>(null);
  const current = plan.days[day]!.exercises[slot]!;
  const original = catalog.find((item) => item.id === current.exercise_id)!;
  const busy = view.state === 'loading';
  const choices =
    makeSwapRequest(plan, catalog, day, slot, 'simple')?.alternatives ?? [];
  const preferences = (Object.keys(swapPreferences) as SwapPreference[]).filter(
    (key) =>
      choices.some((candidate) =>
        matchesPreference(current.exercise_id, candidate, key)
      )
  );

  useEffect(
    () => () => {
      active.current?.abort();
    },
    []
  );

  async function send() {
    if (active.current) return;
    const request = makeSwapRequest(plan, catalog, day, slot, preference);
    if (!request) {
      setView({ state: 'error', message: unavailable });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setView({ state: 'loading' });
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      active.current = null;
      setView({
        state: 'error',
        message: 'Đã quá thời gian chờ. Bạn có thể thử lại hoặc tự đổi bài.'
      });
    }, 12000);
    try {
      const answer = await suggestSwap(request, controller.signal);
      if (controller.signal.aborted) return;
      if (answer.error) {
        setView({ state: 'error', message: answer.error });
        return;
      }
      const response = answer.result;
      const next = previewSwap(plan, catalog, request, response);
      const selected = catalog.find(
        (e) => e.id === next?.days[day]?.exercises[slot]?.exercise_id
      );
      if (!selected) throw Error('Invalid swap');
      setView({ state: 'preview', request, response, name: selected.name });
    } catch {
      if (!controller.signal.aborted)
        setView({ state: 'error', message: unavailable });
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) active.current = null;
    }
  }

  function apply() {
    if (view.state !== 'preview') return;
    const next = previewSwap(plan, catalog, view.request, view.response);
    if (next) onApply(next);
    else setView({ state: 'error', message: unavailable });
  }
  return (
    <section
      aria-label="Gợi ý đổi bài bằng AI"
      className="grid min-w-0 gap-3 rounded-xl border border-border bg-panel-bg p-3 text-sm"
    >
      {view.state === 'preview' ? (
        <>
          <div role="status" className="grid min-w-0 gap-2 break-words">
            <div>
              <p className="text-xs text-text-muted">Hiện tại</p>
              <p>{original.name}</p>
            </div>
            <div>
              <p className="text-xs text-text-muted">Đề xuất</p>
              <p className="font-bold">{view.name}</p>
            </div>
            <p className="text-xs text-text-muted">
              Giữ {current.planned_sets} hiệp × {current.rep_range_min}–
              {current.rep_range_max} lần. Chỉ thay đổi bản nháp.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={secondary} onClick={onClose}>
              Giữ nguyên
            </button>
            <button type="button" className={primary} onClick={apply}>
              Áp dụng
            </button>
          </div>
        </>
      ) : (
        <>
          <fieldset disabled={busy} className="grid min-w-0 gap-1">
            <legend className="mb-2 font-semibold">
              Bạn muốn ưu tiên điều gì?
            </legend>
            {preferences.map((key) => (
              <label
                key={key}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-2 has-checked:border-primary"
              >
                <input
                  type="radio"
                  name={id}
                  value={key}
                  checked={preference === key}
                  onChange={() => {
                    setPreference(key);
                    setView({ state: 'ready' });
                  }}
                />
                {swapPreferences[key]}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-text-muted">
            Chỉ gửi mã bài và ưu tiên đã chọn tới OpenAI. Tối đa 5 lượt/ngày
            (UTC). Yêu cầu đã gửi có thể tính lượt kể cả khi hủy, gặp lỗi hoặc
            không tìm được bài.
          </p>
          {view.state === 'error' && <p role="alert">{view.message}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={send}
            className={primary}
          >
            {busy ? 'Đang tìm bài…' : 'Gửi yêu cầu'}
          </button>
          <button type="button" className={secondary} onClick={onClose}>
            {busy ? 'Hủy yêu cầu' : 'Đóng gợi ý'}
          </button>
        </>
      )}
    </section>
  );
}
