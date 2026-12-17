import { ChevronRight } from 'lucide-react';
import type { Meal, MealItem } from '../../tracker/model/types';
import {
  amountMacros,
  mealGrams,
  type NutritionData
} from '../model/meal-planning';
import {
  loggedMacros,
  macroKeys,
  type AvailableMacros
} from '../model/macro-values';
import type { EditMeal } from './MealEditor';
import {
  buttonStyle,
  mealCardId,
  muted,
  numberLabel,
  primaryButton
} from './nutrition-ui';

type Props = {
  meal: Meal;
  data: NutritionData;
  isPast: boolean;
  canLog: boolean;
  onEdit: (editor: EditMeal) => void;
  onConfirm: ((meal: Meal) => void) | undefined;
  onClose: (meal: Meal, status: 'SKIPPED' | 'MISSING') => void;
  onRemove: (item: MealItem) => void;
};
function macroLine(values: AvailableMacros) {
  const { calories, protein, carbs, fat } = values;
  const amount = (value: number | null, unit: string) =>
    value === null ? 'chưa rõ' : numberLabel(value) + ' ' + unit;
  return [
    amount(calories, 'kcal'),
    'Protein ' + amount(protein, 'g'),
    'Carb ' + amount(carbs, 'g'),
    'Fat ' + amount(fat, 'g')
  ].join(' · ');
}

export default function MealCard({
  meal,
  data,
  isPast,
  canLog,
  onEdit,
  onConfirm,
  onClose,
  onRemove
}: Props) {
  const planned = mealGrams(data, meal.id);
  const logged = data.mealItems.filter(
    (item) => item.meal_id === meal.id && item.logged_at
  );
  const plannedAmounts = planned.map((line) =>
    amountMacros(line.food, line.units / 10)
  );
  const plannedTotals = Object.fromEntries(
    macroKeys.map((key) => [
      key,
      plannedAmounts.some((amount) => amount[key] === null)
        ? null
        : plannedAmounts.reduce((sum, amount) => sum + (amount[key] ?? 0), 0)
    ])
  ) as AvailableMacros;
  const actual = loggedMacros(logged);
  const actualTotals = Object.fromEntries(
    macroKeys.map((key) => [
      key,
      actual.unknown.has(key) ? null : actual.totals[key]
    ])
  ) as AvailableMacros;
  const wasMoved = data.nutritionPlan.portions.some(
    (portion) =>
      portion.originMealId === meal.id &&
      (portion.allocations.some((row) => row.mealId !== meal.id) ||
        data.mealItems.some(
          (item) => item.portion_id === portion.id && item.meal_id !== meal.id
        ))
  );
  const label =
    meal.status === 'SKIPPED'
      ? 'Đã bỏ phần còn lại'
      : meal.status === 'MISSING'
        ? 'Thiếu phần chuẩn bị'
        : logged.length
          ? planned.length
            ? 'Đã ăn một phần'
            : 'Đã ghi'
          : wasMoved && !planned.length
            ? 'Đã dời'
            : isPast
              ? 'Chưa ghi'
              : 'Dự kiến';
  return (
    <article
      id={mealCardId(meal.id)}
      tabIndex={-1}
      className="scroll-mt-4 rounded-xl border border-[var(--color-border)] panel-surface p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] sm:p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-lg font-semibold">{meal.name}</h2>
          <p className={`text-sm ${muted}`}>
            {meal.scheduled_time.split(' • ')[0]}
          </p>
        </div>
        <p className={`text-sm ${muted}`}>{label}</p>
      </header>
      {!!planned.length && (
        <ul className="mt-3 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
          {planned.map((line) => (
            <li
              key={line.id}
              className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {line.food.name}
                {line.food.estimated && (
                  <span className={`ml-2 text-xs ${muted}`}>Ước tính</span>
                )}
                <button
                  type="button"
                  className="block min-h-9 text-xs font-semibold text-[var(--color-primary)] underline-offset-4 hover:underline"
                  aria-label={`Đổi món ${line.food.name}`}
                  onClick={() =>
                    onEdit({
                      type: 'replace',
                      meal,
                      name: line.food.name,
                      portionId: line.id,
                      available: line.units
                    })
                  }
                >
                  Đổi món
                </button>
              </span>
              <span className="shrink-0 text-right font-semibold tabular-nums">
                {numberLabel(line.units / 10)} g
                {line.countLabel &&
                  data.nutritionPlan.portions.find((p) => p.id === line.id)
                    ?.units === line.units && (
                    <span className={`block text-xs font-normal ${muted}`}>
                      {line.countLabel}
                    </span>
                  )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!!logged.length && (
        <ul className="mt-3 grid gap-2" aria-label="Món đã ghi">
          {logged.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                {item.name}
                <span className={`block text-xs ${muted}`}>
                  {item.grams === undefined
                    ? 'Chưa có số gam'
                    : `${numberLabel(item.grams)} g`}{' '}
                  ·{' '}
                  {item.unknown_macros?.includes('calories')
                    ? 'Chưa rõ kcal'
                    : `${numberLabel(item.calories)} kcal`}
                  {item.estimated ? ' · Ước tính' : ''}
                </span>
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  className={buttonStyle}
                  onClick={() => onEdit({ type: 'edit', meal, item })}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className={buttonStyle}
                  aria-label={`Xoá ${item.name}`}
                  onClick={() => onRemove(item)}
                >
                  Xoá
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!!planned.length && (
        <p className={`mt-2 text-sm ${muted}`}>
          Còn dự kiến · {macroLine(plannedTotals)}
        </p>
      )}
      {!!logged.length && (
        <p className={`mt-2 text-sm ${muted}`}>
          Đã ăn · {macroLine(actualTotals)}
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-start">
        {!!planned.length && canLog && (
          <>
            <ConfirmMealButton
              meal={meal}
              isPast={isPast}
              onConfirm={onConfirm}
            />
            <button
              type="button"
              className={buttonStyle}
              onClick={() => onEdit({ type: 'eat', meal })}
            >
              Sửa lượng ăn
            </button>
          </>
        )}
        {!!planned.length && (
          <>
            <button
              type="button"
              className={canLog ? buttonStyle : buttonStyle + ' col-span-2'}
              onClick={() => onEdit({ type: 'move', meal })}
            >
              Dời hoặc chia
            </button>
            <details className="col-span-2 min-w-0 sm:w-auto">
              <summary
                className={`${buttonStyle} w-full cursor-pointer sm:w-auto`}
              >
                Tuỳ chọn phần
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonStyle}
                  onClick={() => onClose(meal, 'MISSING')}
                >
                  Thiếu phần
                </button>
                <button
                  type="button"
                  className={buttonStyle}
                  onClick={() => onClose(meal, 'SKIPPED')}
                >
                  Bỏ phần còn lại
                </button>
              </div>
            </details>
          </>
        )}
        {canLog && (
          <button
            type="button"
            className={buttonStyle + ' col-span-2'}
            onClick={() => onEdit({ type: 'manual', meal })}
          >
            {planned.length ? 'Ăn thêm hoặc ăn thay' : 'Ghi món đã ăn'}
          </button>
        )}
      </div>
    </article>
  );
}

type PlannedMealProps = Pick<Props, 'meal' | 'isPast' | 'canLog' | 'onConfirm'>;

function ConfirmMealButton({
  meal,
  isPast,
  onConfirm
}: Omit<PlannedMealProps, 'canLog'>) {
  return (
    <button
      type="button"
      className={primaryButton + ' col-span-2 w-full text-center sm:w-auto'}
      disabled={!onConfirm}
      title={
        onConfirm ? undefined : 'Lưu hoặc huỷ chỉnh sửa trước khi ghi bữa này.'
      }
      onClick={() => onConfirm?.(meal)}
    >
      {isPast ? 'Ghi bù theo kế hoạch' : 'Ăn đúng kế hoạch'}
    </button>
  );
}

export function PendingMealCard({
  meal,
  lines,
  isPast,
  canLog,
  onConfirm
}: PlannedMealProps & { lines: ReturnType<typeof mealGrams> }) {
  const totals = new Map<string, { name: string; units: number }>();
  for (const { food, units } of lines) {
    const existing = totals.get(food.id);
    if (existing) existing.units += units;
    else totals.set(food.id, { name: food.name, units });
  }

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-xl border border-border panel-surface p-3 sm:p-4">
      <a
        href={'#' + encodeURIComponent(mealCardId(meal.id))}
        className="flex min-h-11 items-center gap-2 rounded-lg text-base font-semibold text-primary hover:underline"
      >
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {meal.name}
        </span>
        <span className="rounded-md bg-card-bg px-2 py-1 text-xs font-medium tabular-nums text-text-main">
          {meal.scheduled_time.split(' • ')[0]}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </a>
      <ul className="flex-1 space-y-2 border-t border-border pt-3 text-sm">
        {[...totals].map(([id, { name, units }]) => (
          <li key={id} className="flex justify-between gap-2">
            <span className="min-w-0 text-text-muted [overflow-wrap:anywhere]">
              {name}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {numberLabel(units / 10)} g
            </span>
          </li>
        ))}
      </ul>
      {canLog && (
        <ConfirmMealButton meal={meal} isPast={isPast} onConfirm={onConfirm} />
      )}
    </li>
  );
}
