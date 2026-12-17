import { Droplets } from 'lucide-react';
import { buttonStyle, muted, numberLabel } from './nutrition-ui';

export function WaterLog({
  water,
  addWater
}: {
  water: number;
  addWater?: (ml: number) => void;
}) {
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-4"
      aria-label="Nhật ký nước"
    >
      <div className="flex items-center gap-2">
        <Droplets size={18} aria-hidden />
        <div>
          <h2 className="font-semibold">Nước đã uống</h2>
          <p aria-live="polite" className={'text-sm ' + muted}>
            {numberLabel(water)} / 4.000 ml
          </p>
          <progress
            aria-label="Tiến độ uống nước"
            max={4000}
            value={Math.min(water, 4000)}
            className="h-2 w-full max-w-48 accent-blue-400"
          />
        </div>
      </div>
      {addWater && (
        <div className="flex gap-2">
          {[250, 500].map((ml) => (
            <button
              key={ml}
              type="button"
              className={buttonStyle}
              onClick={() => addWater(ml)}
            >
              +{ml} ml
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
