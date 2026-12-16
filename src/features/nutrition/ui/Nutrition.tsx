import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, Droplets } from 'lucide-react';
import { formatVietnamShortDate } from '../../tracker/model/analytics';
import {
  compareScheduledMeals,
  freePortionUnits,
  macroKeys,
  summarizeNutritionDay,
  targetsFromUser,
  type FoodBasis,
  type MealAction,
  type MealPrep,
  type NutritionData
} from '../model/meal-planning';
import { createPersonalMealPrep } from '../model/meal-prep';
import type { Meal, MealItem, User } from '../../tracker/model/types';
import MealCard from './MealCard';
import MealEditor, { type EditMeal } from './MealEditor';
import MealTemplateEditor from './MealTemplateEditor';
import {
  buttonStyle,
  inputStyle,
  mealCardId,
  muted,
  numberLabel,
  primaryButton
} from './nutrition-ui';

type Props = {
  today: string;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  setDraftDate: (date: string | null) => void;
  user: User;
  data: NutritionData;
  catalog: FoodBasis[];
  catalogError: boolean;
  retryCatalog: () => void;
  water: number;
  addWater: (ml: number) => void;
  apply: (action: MealAction, destinationDate?: string) => void;
  saveSetup: (setup: MealPrep, date?: string) => void;
  createDay: () => void;
  addLogSlots: () => void;
  confirmMeal: (id: string) => void;
};
const macroNames = {
  calories: 'Kcal',
  protein: 'Protein',
  carbs: 'Carb',
  fat: 'Fat'
};
const macroUnits = { calories: 'kcal', protein: 'g', carbs: 'g', fat: 'g' };

export default function Nutrition({
  today,
  selectedDate,
  setSelectedDate,
  setDraftDate,
  user,
  data,
  catalog,
  catalogError,
  retryCatalog,
  water,
  addWater,
  apply,
  saveSetup,
  createDay,
  addLogSlots,
  confirmMeal
}: Props) {
  const [editor, setEditor] = useState<EditMeal | null>(null);
  const [editTemplate, setEditTemplate] = useState(false);
  const [error, setError] = useState('');
  const editing = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editor || editTemplate) {
      editing.current?.scrollIntoView({ block: 'start' });
      editing.current?.focus({ preventScroll: true });
    }
  }, [editor, editTemplate]);
  const past = selectedDate < today;
  const canLog = selectedDate <= today;
  const isPrepared = Object.hasOwn(data.nutritionPlan.days, selectedDate);
  const summary = summarizeNutritionDay(
    data,
    selectedDate,
    targetsFromUser(user)
  );
  const meals = data.meals
    .filter(
      (row) =>
        row.date === selectedDate &&
        (!isPrepared ||
          row.id.startsWith('prep-template-') ||
          data.mealItems.some((item) => item.meal_id === row.id) ||
          summary.pendingMeals.some(({ meal }) => meal.id === row.id))
    )
    .sort(compareScheduledMeals);
  const foods = [
    ...new Map(
      [...catalog, ...data.nutritionPlan.portions.map((p) => p.food)].map(
        (food) => [food.id, food]
      )
    ).values()
  ];
  const free = data.nutritionPlan.portions.flatMap((portion) => {
    const units = freePortionUnits(portion, data.mealItems);
    return units > 0 ? [{ portion, units }] : [];
  });

  function run(action: () => void) {
    try {
      setError('');
      action();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Chưa lưu được thay đổi.'
      );
    }
  }
  function changeDate(date: string) {
    if (!date) return;
    setEditor(null);
    setEditTemplate(false);
    setDraftDate(null);
    setError('');
    setSelectedDate(date);
  }
  function changeMealEditor(value: EditMeal | null) {
    setEditor(value);
    setDraftDate(value || editTemplate ? selectedDate : null);
  }
  function changeTemplateEditor(open: boolean) {
    setEditTemplate(open);
    setDraftDate(open || editor ? selectedDate : null);
  }
  function closeMeal(meal: Meal, status: 'SKIPPED' | 'MISSING') {
    run(() => apply({ type: 'close', mealId: meal.id, status }));
  }
  function removeItem(item: MealItem) {
    run(() => apply({ type: 'remove', itemId: item.id }));
  }
  const editProps = editor && {
    editor,
    data,
    foods,
    onCancel: () => changeMealEditor(null),
    onApply: (action: MealAction, date?: string) => {
      apply(action, date);
      changeMealEditor(null);
    }
  };

  return (
    <div className="grid w-full gap-4 pb-6">
      <header className="intro-surface flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-[var(--color-border)] px-5 py-6 sm:px-8">
        <div>
          <h1 className="mb-1 text-3xl font-bold tracking-tight">Dinh dưỡng</h1>
          <p className={muted}>
            {selectedDate === today
              ? 'Hôm nay'
              : formatVietnamShortDate(selectedDate)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2" title="Ngày dinh dưỡng">
            <CalendarDays size={17} aria-hidden />
            <input
              aria-label="Ngày dinh dưỡng"
              type="date"
              value={selectedDate}
              onChange={(e) => changeDate(e.target.value)}
              className={inputStyle}
            />
          </label>
          {selectedDate !== today && (
            <button
              type="button"
              className={buttonStyle}
              onClick={() => changeDate(today)}
            >
              Hôm nay
            </button>
          )}
        </div>
      </header>

      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      {catalogError && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span>Chưa tải được danh mục thực phẩm.</span>
          <button type="button" onClick={retryCatalog} className={buttonStyle}>
            Thử lại
          </button>
        </div>
      )}

      {!data.nutritionPlan.setup && !editTemplate && (
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-4">
          <h2 className="font-semibold">Meal plan 3 bữa</h2>
          <p className={'my-2 text-sm ' + muted}>
            Cơm trắng chín, ức gà sống, trứng, rau và dầu. Khẩu phần lấy từ meal
            plan bạn cung cấp.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              onClick={() =>
                run(() =>
                  saveSetup(
                    createPersonalMealPrep(catalog),
                    past ? undefined : selectedDate
                  )
                )
              }
            >
              Dùng meal plan 3 bữa
            </button>
            <button
              type="button"
              className={buttonStyle}
              onClick={() => changeTemplateEditor(true)}
            >
              Xem và chỉnh khẩu phần
            </button>
          </div>
        </section>
      )}

      {(editTemplate || editProps) && (
        <div ref={editing} tabIndex={-1} className="scroll-mt-4">
          {editTemplate && (
            <MealTemplateEditor
              setup={data.nutritionPlan.setup}
              catalog={catalog}
              onCancel={() => changeTemplateEditor(false)}
              onSave={(setup) =>
                run(() => {
                  saveSetup(
                    setup,
                    data.nutritionPlan.setup || past ? undefined : selectedDate
                  );
                  changeTemplateEditor(false);
                })
              }
            />
          )}

          {editProps && (
            <MealEditor
              key={
                editor?.type +
                '-' +
                editor?.meal.id +
                '-' +
                (editor?.type === 'edit' ? editor.item.id : '')
              }
              {...editProps}
            />
          )}
        </div>
      )}

      {(isPrepared || summary.pendingMeals.length > 0) && (
        <section
          aria-labelledby="pending-meals"
          className="rounded-xl border border-[var(--color-primary)]/35 bg-[var(--color-card-bg)] p-3 sm:p-5"
        >
          <h2 id="pending-meals" className="font-semibold">
            Còn theo kế hoạch
          </h2>
          {summary.pendingMeals.length === 0 ? (
            <p className={`mt-2 text-sm ${muted}`}>
              Đã xử lý hết phần đã xếp bữa
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--color-border)]">
              {summary.pendingMeals.map(({ meal, lines }) => {
                const totals = new Map<
                  string,
                  { name: string; units: number }
                >();
                for (const { food, units } of lines) {
                  const existing = totals.get(food.id);
                  if (existing) existing.units += units;
                  else totals.set(food.id, { name: food.name, units });
                }
                return (
                  <li key={meal.id} className="pb-3 last:pb-0">
                    <a
                      href={'#' + encodeURIComponent(mealCardId(meal.id))}
                      className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-lg py-2 text-sm font-semibold text-[var(--color-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {meal.name}
                      </span>
                      <span
                        className={`text-xs font-normal tabular-nums ${muted}`}
                      >
                        {meal.scheduled_time.split(' • ')[0]}
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="ml-auto size-4 shrink-0"
                      />
                    </a>
                    <ul className="grid gap-x-5 gap-y-1 text-sm sm:grid-cols-2">
                      {[...totals].map(([id, { name, units }]) => (
                        <li key={id} className="flex justify-between gap-2">
                          <span
                            className={`min-w-0 [overflow-wrap:anywhere] ${muted}`}
                          >
                            {name}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {numberLabel(units / 10)} g
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section
        aria-label="Tổng dinh dưỡng ngày"
        className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-3 sm:p-5"
      >
        <h2 className="mb-2 font-semibold">Tổng trong ngày</h2>
        <table className="w-full table-fixed text-left text-xs tabular-nums sm:text-sm">
          <thead className={muted}>
            <tr>
              <th scope="col" className="w-[22%] py-2 pr-1 align-top">
                Chỉ số
              </th>
              <th scope="col" className="w-[23%] py-2 pr-1 align-top">
                Đã ăn
              </th>
              <th scope="col" className="w-[27%] py-2 pr-1 align-top">
                So mục tiêu
              </th>
              <th scope="col" className="py-2 align-top">
                Dự kiến nếu ăn hết
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
            {macroKeys.map((key) => {
              const delta = summary.remaining[key];
              const format = (value: number) =>
                numberLabel(value) + ' ' + macroUnits[key];
              return (
                <tr key={key}>
                  <th scope="row" className="py-2 pr-1 align-top font-medium">
                    {macroNames[key]}
                  </th>
                  <td className="py-2 pr-1 align-top">
                    {summary.unknown.has(key)
                      ? summary.actual[key]
                        ? '≥ ' + format(summary.actual[key])
                        : 'Chưa rõ'
                      : format(summary.actual[key])}
                  </td>
                  <td className="py-2 pr-1 align-top">
                    {delta === null
                      ? '—'
                      : delta < 0
                        ? 'Vượt ' + format(-delta)
                        : 'Còn ' + format(delta)}
                  </td>
                  <td className="py-2 align-top">
                    {summary.projectedUnknown.has(key)
                      ? summary.projected[key]
                        ? '≥ ' + format(summary.projected[key])
                        : 'Chưa rõ'
                      : format(summary.projected[key])}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className={`mt-2 text-sm ${muted}`}>
          Dự kiến gồm lượng đã ghi và phần còn xếp bữa.
        </p>
        {summary.incomplete && (
          <p className={'mt-2 text-sm ' + muted}>
            Nhật ký ngày này chưa đầy đủ. Phần chênh lệch tính theo lượng đã
            ghi.
          </p>
        )}
        {summary.unknown.size > 0 && (
          <p className={'mt-2 text-sm ' + muted}>
            Một số món còn thiếu chỉ số dinh dưỡng.
          </p>
        )}
        {data.nutritionPlan.setup?.reference && (
          <p className={'mt-2 text-sm ' + muted}>
            Mốc từ meal plan gốc · 2.418 kcal · P 183,3 g · C 300,6 g · F 53,7 g
          </p>
        )}
      </section>

      <section className="grid gap-3" aria-label="Các bữa trong ngày">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Các bữa trong ngày</h2>
          {data.nutritionPlan.setup && !editTemplate && (
            <button
              type="button"
              className={buttonStyle}
              onClick={() => changeTemplateEditor(true)}
            >
              Sửa meal mẫu
            </button>
          )}
        </div>
        {!isPrepared && !past && data.nutritionPlan.setup && (
          <button
            type="button"
            className={buttonStyle + ' justify-self-start'}
            onClick={() => run(createDay)}
          >
            Tạo kế hoạch ngày này
          </button>
        )}
        {!meals.length && canLog && (
          <button
            type="button"
            className={buttonStyle + ' justify-self-start'}
            onClick={() => run(addLogSlots)}
          >
            Mở bữa để ghi
          </button>
        )}
        {meals.map((meal) => (
          <MealCard
            key={meal.id}
            meal={meal}
            data={data}
            isPast={past}
            canLog={canLog}
            onEdit={changeMealEditor}
            onConfirm={(row) => run(() => confirmMeal(row.id))}
            onClose={closeMeal}
            onRemove={removeItem}
          />
        ))}
      </section>

      {!!free.length && !!meals.length && (
        <details className="rounded-xl border border-[var(--color-border)] p-4">
          <summary className="cursor-pointer font-semibold">
            Phần còn lại chưa xếp bữa
          </summary>
          <ul className="mt-3 grid gap-2">
            {free.map(({ portion, units }) => (
              <li
                key={portion.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {portion.food.name} · {numberLabel(units / 10)} g
                </span>
                <select
                  className={inputStyle + ' w-auto'}
                  aria-label={'Xếp ' + portion.food.name}
                  value=""
                  onChange={(e) => {
                    const meal = meals.find((row) => row.id === e.target.value);
                    if (meal)
                      changeMealEditor({
                        type: 'assign',
                        meal,
                        available: units,
                        name: portion.food.name,
                        portionId: portion.id
                      });
                  }}
                >
                  <option value="">Chọn bữa</option>
                  {meals.map((meal) => (
                    <option key={meal.id} value={meal.id}>
                      {meal.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] p-4"
        aria-label="Nhật ký nước"
      >
        <div className="flex items-center gap-2">
          <Droplets size={18} aria-hidden />
          <div>
            <h2 className="font-semibold">Nước đã uống</h2>
            <p className={'text-sm ' + muted}>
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
        {canLog && (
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
    </div>
  );
}
