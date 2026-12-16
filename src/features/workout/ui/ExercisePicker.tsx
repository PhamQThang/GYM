import { useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import {
  filterExerciseGroups,
  groupExercisesByMuscle,
  type MuscleGroupId
} from '../model/exercise-groups';
import type { Exercise } from '../../tracker/model/types';

const GROUP_PREVIEW_SIZE = 10;
const GROUP_PAGE_SIZE = 30;

export default function ExercisePicker({
  title,
  exercises,
  onSelect,
  onClose
}: {
  title: string;
  exercises: Pick<
    Exercise,
    'id' | 'name' | 'primary_muscle' | 'equipment' | 'is_active' | 'is_custom'
  >[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<MuscleGroupId | null>(
    null
  );
  const [visibleCount, setVisibleCount] = useState(GROUP_PAGE_SIZE);
  const listRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => groupExercisesByMuscle(exercises), [exercises]);
  const results = filterExerciseGroups(groups, search, selectedGroup);
  const filters = [{ id: null, label: 'Tất cả' }, ...groups];
  const pageSize = selectedGroup === null ? GROUP_PREVIEW_SIZE : visibleCount;

  const selectGroup = (id: MuscleGroupId | null) => {
    setSelectedGroup(id);
    setVisibleCount(GROUP_PAGE_SIZE);
    listRef.current?.scrollTo({ top: 0 });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        className="flex h-full max-h-[36rem] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 space-y-3 border-b border-[var(--color-border)] p-5">
          <h3 id={titleId} className="text-xl font-bold">
            {title}
          </h3>
          <input
            autoFocus
            aria-label="Tìm bài tập, nhóm cơ hoặc thiết bị"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(GROUP_PAGE_SIZE);
              listRef.current?.scrollTo({ top: 0 });
            }}
            placeholder="Tìm bài tập, nhóm cơ hoặc thiết bị..."
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3 py-2 text-sm"
          />
          {groups.length > 0 && (
            <div
              role="group"
              aria-label="Lọc theo nhóm cơ"
              className="flex flex-wrap gap-2"
            >
              {filters.map((filter) => (
                <button
                  key={filter.id ?? 'all'}
                  type="button"
                  aria-pressed={filter.id === selectedGroup}
                  onClick={() => selectGroup(filter.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
                    filter.id === selectedGroup
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-on-primary'
                      : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-text-main'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          ref={listRef}
          className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 [scrollbar-gutter:stable]"
        >
          {results.map((group) => (
            <section
              key={group.id}
              className="space-y-2"
              aria-label={group.label}
            >
              {selectedGroup === null && (
                <h4 className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {group.label}
                </h4>
              )}
              {group.exercises.slice(0, pageSize).map((exercise) => (
                <button
                  key={exercise.id}
                  type="button"
                  onClick={() => {
                    onSelect(exercise.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-3 text-left hover:border-[var(--color-primary)]"
                >
                  <span className="min-w-0 break-words">
                    <strong>{exercise.name}</strong>
                    {exercise.is_custom && (
                      <span className="ml-2 text-xs text-[var(--color-primary)]">
                        Tùy chỉnh
                      </span>
                    )}
                    <span className="block text-xs text-[var(--color-text-muted)]">
                      {exercise.primary_muscle}
                      {exercise.equipment && ` · ${exercise.equipment}`}
                    </span>
                  </span>
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ))}
              {group.exercises.length > pageSize && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedGroup === null) selectGroup(group.id);
                    else setVisibleCount((count) => count + GROUP_PAGE_SIZE);
                  }}
                  className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)]"
                >
                  {selectedGroup === null
                    ? `Xem nhóm ${group.label} (${group.exercises.length} bài)`
                    : 'Xem thêm'}
                </button>
              )}
            </section>
          ))}
          {results.length === 0 && (
            <p role="status" className="text-sm text-[var(--color-text-muted)]">
              Không tìm thấy bài tập.
            </p>
          )}
        </div>
        <div className="flex shrink-0 justify-end border-t border-[var(--color-border)] p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
