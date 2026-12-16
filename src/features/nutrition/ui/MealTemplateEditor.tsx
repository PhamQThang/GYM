import { useState, type FormEvent } from 'react';
import { createPersonalMealPrep } from '../model/meal-prep';
import { isGram, type FoodBasis, type MealPrep } from '../model/meal-planning';
import FoodPicker from './FoodPicker';
import { buttonStyle, inputStyle, muted, primaryButton } from './nutrition-ui';

type EditablePrep = {
  meals: {
    name: string;
    time: string;
    lines: { food?: FoodBasis; grams: string; countLabel?: string }[];
  }[];
};

export default function MealTemplateEditor({
  setup,
  catalog,
  onSave,
  onCancel
}: {
  setup: MealPrep | null;
  catalog: FoodBasis[];
  onSave: (setup: MealPrep) => void;
  onCancel: () => void;
}) {
  const [initial] = useState(() => setup ?? createPersonalMealPrep(catalog));
  const [form, setForm] = useState<EditablePrep>(() => ({
    meals: initial.meals.map((meal) => ({
      ...meal,
      lines: meal.lines.map((line) => ({
        ...line,
        grams: String(line.units / 10)
      }))
    }))
  }));
  const [error, setError] = useState('');
  const candidates = [
    ...new Map(
      [
        ...initial.meals.flatMap((meal) => meal.lines.map((line) => line.food)),
        ...catalog
      ].map((food) => [food.id, food])
    ).values()
  ];
  function changeMeal(
    index: number,
    apply: (
      meal: EditablePrep['meals'][number]
    ) => EditablePrep['meals'][number]
  ) {
    setForm((previous) => ({
      meals: previous.meals.map((meal, i) => (i === index ? apply(meal) : meal))
    }));
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (
      form.meals.some(
        (meal) =>
          !meal.name.trim() ||
          !meal.time ||
          meal.lines.some(
            (line) =>
              !line.food || !isGram(Number(line.grams.replace(',', '.')))
          )
      )
    ) {
      setError('Điền tên, giờ và số gam hợp lệ cho các món.');
      return;
    }
    const meals = form.meals.map((meal) => ({
      name: meal.name.trim(),
      time: meal.time,
      lines: meal.lines.flatMap((line) =>
        line.food
          ? [
              {
                food: line.food,
                units: Math.round(Number(line.grams.replace(',', '.')) * 10),
                countLabel: line.countLabel
              }
            ]
          : []
      )
    }));
    onSave({ reference: initial.reference, meals });
  }

  return (
    <form
      onSubmit={save}
      className="grid gap-4 rounded-xl border border-[var(--color-border)] p-4"
    >
      <div>
        <h2 className="text-lg font-semibold">Meal plan 3 bữa</h2>
        <p className={`mt-1 text-sm ${muted}`}>
          Trứng quy đổi 50 g mỗi quả đã bỏ vỏ. Rau dùng lượng tham khảo 150 g
          mỗi bữa trưa và tối.
        </p>
      </div>
      {form.meals.map((meal, mealIndex) => (
        <fieldset
          key={mealIndex}
          className="grid gap-3 rounded-lg border border-[var(--color-border)] p-3"
        >
          <legend className="px-1 font-semibold">
            {meal.name || 'Bữa ăn'}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-sm">
              Tên bữa
              <input
                className={inputStyle}
                value={meal.name}
                onChange={(e) =>
                  changeMeal(mealIndex, (m) => ({ ...m, name: e.target.value }))
                }
                required
              />
            </label>
            <label className="grid gap-1 text-sm">
              Giờ ăn
              <input
                className={inputStyle}
                type="time"
                value={meal.time}
                onChange={(e) =>
                  changeMeal(mealIndex, (m) => ({ ...m, time: e.target.value }))
                }
                required
              />
            </label>
          </div>
          {meal.lines.map((line, lineIndex) => (
            <div
              key={lineIndex}
              className="grid grid-cols-[minmax(0,1fr)_5.25rem] items-end gap-2 border-t border-[var(--color-border)] pt-2 sm:grid-cols-[minmax(0,1fr)_6rem_auto]"
            >
              <FoodPicker
                foods={candidates}
                id={line.food?.id ?? ''}
                searchable={!line.food}
                onChange={(food) =>
                  changeMeal(mealIndex, (m) => ({
                    ...m,
                    lines: m.lines.map((r, i) =>
                      i === lineIndex
                        ? { ...r, food, countLabel: undefined }
                        : r
                    )
                  }))
                }
              />
              <label className="grid gap-1 text-sm">
                Gam
                <input
                  className={inputStyle}
                  inputMode="decimal"
                  value={line.grams}
                  onChange={(e) =>
                    changeMeal(mealIndex, (m) => ({
                      ...m,
                      lines: m.lines.map((r, i) =>
                        i === lineIndex
                          ? {
                              ...r,
                              grams: e.target.value,
                              countLabel: undefined
                            }
                          : r
                      )
                    }))
                  }
                />
              </label>
              <button
                type="button"
                className={`${buttonStyle} col-span-2 justify-self-start sm:col-span-1`}
                onClick={() =>
                  changeMeal(mealIndex, (m) => ({
                    ...m,
                    lines: m.lines.filter((_, i) => i !== lineIndex)
                  }))
                }
              >
                Bỏ món
              </button>
            </div>
          ))}
          <button
            type="button"
            className={`${buttonStyle} justify-self-start`}
            onClick={() =>
              changeMeal(mealIndex, (m) => ({
                ...m,
                lines: [...m.lines, { grams: '100' }]
              }))
            }
          >
            Thêm món
          </button>
        </fieldset>
      ))}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={primaryButton}>
          {setup ? 'Lưu cho các ngày sau' : 'Áp dụng meal plan'}
        </button>
        <button type="button" className={buttonStyle} onClick={onCancel}>
          Quay lại
        </button>
      </div>
    </form>
  );
}
