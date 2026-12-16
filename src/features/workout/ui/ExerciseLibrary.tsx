import { useMemo, useState } from 'react';
import { Search, Plus, Dumbbell, Trash2 } from 'lucide-react';
import { Card } from '../../../shared/ui/Card';
import { Exercise } from '../../tracker/model/types';
import {
  groupExercisesByMuscle,
  searchExercises,
  type MuscleGroupId
} from '../model/exercise-groups';

const PAGE_SIZE = 24;

export default function ExerciseLibrary({
  exercises,
  onAdd,
  onHide
}: {
  exercises: Pick<
    Exercise,
    'id' | 'name' | 'primary_muscle' | 'equipment' | 'is_active' | 'is_custom'
  >[];
  onAdd?: (exercise: Omit<Exercise, 'id'>) => void;
  onHide?: (id: string) => void;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<MuscleGroupId | ''>('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAddModal, setShowAddModal] = useState(false);
  const activeExercises = useMemo(
    () => exercises.filter((exercise) => exercise.is_active !== false),
    [exercises]
  );
  const groups = useMemo(
    () => groupExercisesByMuscle(activeExercises),
    [activeExercises]
  );
  const group = groups.find((entry) => entry.id === selectedGroup);
  const filtered = searchExercises(
    group?.exercises ?? activeExercises,
    searchTerm,
    group?.label
  );
  const visibleExercises = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full flex-1 sm:min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <input
            type="text"
            aria-label="Tìm kiếm bài tập"
            placeholder="Tìm bài tập, nhóm cơ hoặc thiết bị..."
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] transition-colors"
          />
        </div>
        <select
          aria-label="Nhóm cơ"
          value={selectedGroup}
          onChange={(event) => {
            setSelectedGroup(event.target.value as MuscleGroupId | '');
            setVisibleCount(PAGE_SIZE);
          }}
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] px-3 py-2.5 text-sm"
        >
          <option value="">Tất cả nhóm cơ</option>
          {groups.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
        {onAdd && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 bg-[var(--color-primary)] text-on-primary font-semibold px-4 py-2.5 rounded-xl hover:bg-[var(--color-primary-dark)] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tạo Bài Tập Mới
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleExercises.map((ex) => (
          <Card key={ex.id} className="flex flex-col">
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-[var(--color-app-bg)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                <Dumbbell className="w-5 h-5 text-[var(--color-primary)]" />
              </div>
              {ex.is_custom && (
                <span className="text-[9px] font-bold bg-[var(--color-primary)]/10 text-[var(--color-primary)] px-2 py-0.5 rounded uppercase tracking-wider">
                  TÙY CHỈNH
                </span>
              )}
            </div>
            <h4 className="mb-1 break-words text-lg font-bold">{ex.name}</h4>
            <p className="text-xs text-[var(--color-text-muted)] mb-4">
              {ex.primary_muscle} {ex.equipment ? `• ${ex.equipment}` : ''}
            </p>

            {ex.is_custom && onHide && (
              <div className="mt-auto pt-4 border-t border-[var(--color-border)] flex gap-2 justify-end">
                <button
                  aria-label={`Xóa ${ex.name} khỏi thư viện`}
                  onClick={() => {
                    if (
                      confirm(
                        'Bạn có chắc muốn xóa bài tập này? Lịch sử tập sẽ không bị mất.'
                      )
                    ) {
                      onHide(ex.id);
                    }
                  }}
                  className="w-8 h-8 rounded-lg bg-[var(--color-app-bg)] hover:bg-red-500/20 text-[var(--color-text-muted)] hover:text-red-400 flex items-center justify-center transition-colors"
                >
                  <Trash2 aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {filtered.length > visibleExercises.length && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <p className="text-sm text-[var(--color-text-muted)]">
            {visibleExercises.length} / {filtered.length} bài tập
          </p>
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)]"
          >
            Xem thêm
          </button>
        </div>
      )}

      {filtered.length === 0 && (
        <div className="text-center py-20 text-[var(--color-text-muted)]">
          <p>Không tìm thấy bài tập phù hợp.</p>
        </div>
      )}

      {showAddModal && onAdd && (
        <AddExerciseModal
          onClose={() => setShowAddModal(false)}
          onAdd={(ex) => {
            onAdd(ex);
            setShowAddModal(false);
          }}
        />
      )}
    </div>
  );
}

function AddExerciseModal({
  onClose,
  onAdd
}: {
  onClose: () => void;
  onAdd: (ex: Omit<Exercise, 'id'>) => void;
}) {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('');

  return (
    <div
      role="dialog"
      aria-labelledby="custom-exercise-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-2xl w-full max-w-md p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="custom-exercise-title" className="text-xl font-bold mb-6">
          Tạo Bài Tập Tùy Chỉnh
        </h3>
        <div className="space-y-4">
          <div>
            <label
              htmlFor="custom-exercise-name"
              className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1"
            >
              TÊN BÀI TẬP (TIẾNG ANH)
            </label>
            <input
              id="custom-exercise-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[var(--color-app-bg)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
              NHÓM CƠ CHÍNH
            </label>
            <input
              value={muscle}
              onChange={(e) => setMuscle(e.target.value)}
              className="w-full bg-[var(--color-app-bg)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm focus:border-[var(--color-primary)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              placeholder="VD: Ngực, Lưng, Đùi"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-8">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg font-semibold text-[var(--color-text-muted)] hover:text-text-main transition-colors"
          >
            Hủy
          </button>
          <button
            onClick={() => {
              if (!name || !muscle) return;
              onAdd({
                name,
                primary_muscle: muscle,
                secondary_muscles: [],
                type: 'strength',
                is_custom: true,
                is_active: true,
                is_system: false,
                is_modified: true
              });
            }}
            className="bg-[var(--color-primary)] text-on-primary font-semibold px-6 py-2 rounded-lg hover:bg-[var(--color-primary-dark)] transition-colors"
          >
            Lưu Bài Tập
          </button>
        </div>
      </div>
    </div>
  );
}
