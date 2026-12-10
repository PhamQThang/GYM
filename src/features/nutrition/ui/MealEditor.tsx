import { useState, type FormEvent } from 'react';
import type { Meal, MealItem } from '../../tracker/model/types';
import { toLocalDateKey } from '../../tracker/model/analytics';
import {
  amountMacros,
  isGram,
  macroKeys,
  mealGrams,
  mealLogTimestamp,
  type FoodBasis,
  type MealAction,
  type NutritionData,
  type AvailableMacros
} from '../model/meal-planning';
import FoodPicker from './FoodPicker';
import {
  buttonStyle,
  inputStyle,
  muted,
  numberLabel,
  primaryButton
} from './nutrition-ui';

export type EditMeal =
  | { type: 'eat' | 'move' | 'manual'; meal: Meal }
  | { type: 'edit'; meal: Meal; item: MealItem }
  | {
      type: 'replace';
      meal: Meal;
      portionId: string;
      available: number;
      name: string;
    }
  | {
      type: 'assign';
      portionId: string;
      meal: Meal;
      available: number;
      name: string;
    };

type Props = {
  editor: EditMeal;
  data: NutritionData;
  foods: FoodBasis[];
  onApply: (action: MealAction, destinationDate?: string) => void;
  onCancel: () => void;
};
const labels = {
  calories: 'Kcal',
  protein: 'Protein (g)',
  carbs: 'Carb (g)',
  fat: 'Fat (g)'
};
const editorTitle = {
  eat: 'Ghi lượng đã ăn',
  move: 'Dời hoặc chia phần',
  manual: 'Ghi món thực tế',
  edit: 'Sửa món đã ghi',
  assign: 'Xếp phần còn lại',
  replace: 'Đổi món trong bữa'
};
const toNumber = (value: string) => Number(value.replace(',', '.'));
const blank = { calories: '', protein: '', carbs: '', fat: '' };

export default function MealEditor({
  editor,
  data,
  foods,
  onApply,
  onCancel
}: Props) {
  const { meal } = editor;
  const lines = mealGrams(data, meal.id);
  const item = editor.type === 'edit' ? editor.item : undefined;
  const [amounts, setAmounts] = useState(() =>
    Object.fromEntries(lines.map((line) => [line.id, String(line.units / 10)]))
  );
  const [date, setDate] = useState(() =>
    item?.logged_at ? toLocalDateKey(item.logged_at) : meal.date
  );
  const [target, setTarget] = useState(() =>
    editor.type === 'edit' ? meal.id : ''
  );
  const [replace, setReplace] = useState(false);
  const [food, setFood] = useState<FoodBasis>();
  const [quick, setQuick] = useState(false);
  const [name, setName] = useState('');
  const [grams, setGrams] = useState(
    String(
      item?.grams ??
        (editor.type === 'assign' || editor.type === 'replace'
          ? editor.available / 10
          : 100)
    )
  );
  const [macros, setMacros] = useState(() =>
    item
      ? {
          calories: item.unknown_macros?.includes('calories')
            ? ''
            : String(item.calories),
          protein: item.unknown_macros?.includes('protein')
            ? ''
            : String(item.protein),
          carbs: item.unknown_macros?.includes('carbs')
            ? ''
            : String(item.carbs),
          fat: item.unknown_macros?.includes('fat') ? '' : String(item.fat)
        }
      : blank
  );
  const [key] = useState(() => 'nutrition-' + crypto.randomUUID());
  const [error, setError] = useState('');

  const present = data.meals.filter(
    (row) => row.date === date && (editor.type !== 'move' || row.id !== meal.id)
  );
  const future =
    date >= toLocalDateKey(new Date()) &&
    !Object.hasOwn(data.nutritionPlan.days, date)
      ? (data.nutritionPlan.setup?.meals ?? []).map((pattern, i) => ({
          id: 'prep-template-' + i + '-' + date,
          name: pattern.name
        }))
      : [];
  const destinations = [
    ...present,
    ...future.filter((row) => !present.some((r) => r.id === row.id))
  ];
  const destination = destinations.find((row) => row.id === target);
  const chosen = lines.map((row) => ({
    ...row,
    amount: toNumber(amounts[row.id] || '0')
  }));
  const preview = chosen.reduce(
    (sum, line) =>
      sum +
      (amountMacros(line.food, Number.isFinite(line.amount) ? line.amount : 0)
        .calories ?? 0),
    0
  );
  const usesFood =
    editor.type === 'replace' || (editor.type === 'manual' && !quick);
  const needsGrams = usesFood || !!item?.basis || editor.type === 'assign';

  function save(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      if (editor.type === 'move' || editor.type === 'eat') {
        if (
          chosen.some(
            (line) =>
              line.amount !== 0 &&
              (!isGram(line.amount) || line.amount > line.units / 10)
          )
        ) {
          throw new Error('Chọn số gam trong phạm vi còn lại của từng món.');
        }
        const portions = chosen
          .filter((line) => line.amount > 0)
          .map((line) => ({
            id: line.id,
            units: Math.round(line.amount * 10)
          }));
        if (!portions.length)
          throw new Error('Chọn ít nhất một món và số gam.');
        if (editor.type === 'move') {
          if (!destination) throw new Error('Chọn bữa sẽ nhận phần ăn.');
          onApply(
            {
              type: 'move',
              from: meal.id,
              to: destination.id,
              portions,
              replace
            },
            date
          );
        } else
          onApply({
            type: 'eat',
            mealId: meal.id,
            key,
            portions,
            timestamp: mealLogTimestamp(meal.date),
            discardRemainder: replace
          });
        return;
      }
      const weight = toNumber(grams);
      if (needsGrams && !isGram(weight))
        throw new Error(
          'Nhập lượng gam lớn hơn 0, tối đa một chữ số thập phân.'
        );
      if (editor.type === 'assign') {
        onApply({
          type: 'assign',
          portionId: editor.portionId,
          to: meal.id,
          units: Math.round(weight * 10)
        });
        return;
      }
      if (editor.type === 'replace') {
        if (!food) throw new Error('Chọn thực phẩm thay thế.');
        onApply({
          type: 'replace-line',
          mealId: meal.id,
          portionId: editor.portionId,
          key,
          food,
          units: Math.round(weight * 10)
        });
        return;
      }
      const entered = Object.fromEntries(
        macroKeys.map((k) => [k, macros[k].trim() ? toNumber(macros[k]) : null])
      ) as AvailableMacros;
      const values = usesFood && food ? amountMacros(food, weight) : entered;
      if (!item?.basis && macroKeys.every((k) => values[k] === null))
        throw new Error(
          'Nhập ít nhất một chỉ số dinh dưỡng hoặc chọn thực phẩm.'
        );
      if (editor.type === 'edit') {
        if (!destination || date > toLocalDateKey(new Date()))
          throw new Error('Chọn bữa và ngày thực ăn.');
        const timestamp =
          item?.logged_at && toLocalDateKey(item.logged_at) === date
            ? item.logged_at
            : mealLogTimestamp(date);
        onApply(
          {
            type: 'edit',
            itemId: editor.item.id,
            mealId: destination.id,
            timestamp,
            grams: item?.basis ? weight : undefined,
            macros: values
          },
          date
        );
      } else {
        if (usesFood && !food) throw new Error('Chọn thực phẩm để ghi.');
        onApply({
          type: 'manual',
          mealId: meal.id,
          key,
          timestamp: mealLogTimestamp(meal.date),
          name: food?.name && usesFood ? food.name : name,
          macros: values,
          grams: usesFood ? weight : undefined,
          food: usesFood ? food : undefined,
          replace
        });
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Chưa lưu được bữa ăn.'
      );
    }
  }

  return (
    <form
      onSubmit={save}
      className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-3 sm:p-4"
    >
      <h3 className="font-semibold">{editorTitle[editor.type]}</h3>
      {(editor.type === 'eat' || editor.type === 'move') && (
        <>
          {chosen.map((line) => (
            <label
              key={line.id}
              className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2 text-sm"
            >
              <span>
                {line.food.name}
                <span className={`block ${muted}`}>
                  Còn {numberLabel(line.units / 10)} g
                </span>
              </span>
              <input
                className={inputStyle}
                aria-label={`Số gam ${line.food.name}`}
                inputMode="decimal"
                value={amounts[line.id] ?? ''}
                onChange={(e) =>
                  setAmounts({ ...amounts, [line.id]: e.target.value })
                }
              />
            </label>
          ))}
          <p className={`text-sm ${muted}`}>
            {editor.type === 'move' ? 'Phần sẽ chuyển' : 'Lượng sẽ ghi'} ·{' '}
            {numberLabel(preview)} kcal
          </p>
        </>
      )}
      {(editor.type === 'move' || editor.type === 'edit') && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Ngày
            <input
              className={inputStyle}
              type="date"
              value={date}
              required
              max={
                editor.type === 'edit' ? toLocalDateKey(new Date()) : undefined
              }
              onChange={(event) => {
                setDate(event.target.value);
                setTarget('');
              }}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Bữa đích
            <select
              aria-label="Bữa đích"
              className={inputStyle}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Chọn bữa</option>
              {destinations.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
          {!destinations.length && (
            <p className={`text-sm sm:col-span-2 ${muted}`}>
              Ngày này chưa có bữa để chọn. Bạn có thể tạo bữa trong màn hình
              của ngày đó.
            </p>
          )}
        </div>
      )}
      {(editor.type === 'manual' ||
        editor.type === 'move' ||
        editor.type === 'eat') && (
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={replace}
            onChange={(e) => setReplace(e.target.checked)}
          />
          {editor.type === 'move'
            ? 'Thay phần đang dự kiến ở bữa đích'
            : editor.type === 'eat'
              ? 'Bỏ lượng còn lại sau khi ghi'
              : 'Ăn thay phần đang dự kiến'}
        </label>
      )}
      {editor.type === 'manual' && (
        <>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={quick}
              onChange={(e) => setQuick(e.target.checked)}
            />
            Nhập nhanh theo số liệu biết được
          </label>
          {usesFood ? (
            <FoodPicker foods={foods} id={food?.id ?? ''} onChange={setFood} />
          ) : (
            <label className="grid gap-1 text-sm">
              Tên món
              <input
                className={inputStyle}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}
        </>
      )}
      {editor.type === 'replace' && (
        <>
          <p className="text-sm">
            Đổi {editor.name} · {numberLabel(editor.available / 10)} g
          </p>
          <FoodPicker foods={foods} id={food?.id ?? ''} onChange={setFood} />
        </>
      )}
      {editor.type === 'assign' && (
        <p className="text-sm">
          {editor.name} · Còn {numberLabel(editor.available / 10)} g
        </p>
      )}
      {needsGrams && (
        <label className="grid gap-1 text-sm sm:max-w-48">
          Số gam
          <input
            className={inputStyle}
            inputMode="decimal"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
        </label>
      )}
      {((editor.type === 'manual' && quick) ||
        (editor.type === 'edit' && !item?.basis)) && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {macroKeys.map((k) => (
            <label key={k} className="grid gap-1 text-sm">
              {labels[k]}
              <input
                className={inputStyle}
                inputMode="decimal"
                placeholder="Chưa rõ"
                value={macros[k]}
                onChange={(e) => setMacros({ ...macros, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={primaryButton}>
          {editor.type === 'move' ? 'Chuyển phần đã chọn' : 'Lưu'}
        </button>
        <button type="button" className={buttonStyle} onClick={onCancel}>
          Huỷ
        </button>
      </div>
    </form>
  );
}
