import { useId, useState } from 'react';
import type { FoodBasis } from '../model/meal-planning';
import { inputStyle, muted } from './nutrition-ui';

function normalizeSearch(text: string) {
  return text
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd')
    .trim();
}

export default function FoodPicker({
  foods,
  id,
  onChange,
  searchable = true
}: {
  foods: FoodBasis[];
  id: string;
  onChange: (food: FoodBasis | undefined) => void;
  searchable?: boolean;
}) {
  const inputId = useId();
  const [search, setSearch] = useState('');
  const query = normalizeSearch(search);
  const matches = foods.filter(
    (food) => food.id === id || normalizeSearch(food.name).includes(query)
  );
  return (
    <div className="grid min-w-0 gap-2">
      {searchable && (
        <input
          className={inputStyle}
          type="search"
          aria-label="Tìm thực phẩm"
          placeholder="Tìm thực phẩm"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <label className="grid gap-1 text-sm" htmlFor={inputId}>
        Thực phẩm
        <select
          id={inputId}
          className={inputStyle}
          value={id}
          onChange={(event) =>
            onChange(foods.find((food) => food.id === event.target.value))
          }
        >
          <option value="">Chọn thực phẩm</option>
          {matches.map((food) => (
            <option key={food.id} value={food.id}>
              {food.name}
            </option>
          ))}
        </select>
      </label>
      {search &&
        !matches.some((food) => normalizeSearch(food.name).includes(query)) && (
          <p className={`text-sm ${muted}`}>Không tìm thấy món phù hợp.</p>
        )}
    </div>
  );
}
