import { useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Flame,
  Dumbbell,
  Activity,
  CheckCircle2,
  History,
  Trophy
} from 'lucide-react';
import { Card, CardHeader } from '../../../shared/ui/Card';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine
} from 'recharts';
import {
  calculateWeeklyMuscleSets,
  calculateWeeklyVolume,
  calculatePersonalRecords,
  formatVietnamShortDate,
  calculateNutritionHistory,
  calculateWeightMovingAverage,
  filterWeightChart,
  getWeightDateRange,
  toLocalDateKey
} from '../../tracker/model/analytics';
import { WeightModal } from './WeightModal';

import type {
  MealItem,
  WeightLog,
  WorkoutSession,
  WorkoutSet,
  WorkoutHistoryData
} from '../../tracker/model/types';

const weightPeriods = [
  [7, '7 ngày'],
  [15, '15 ngày'],
  ['month', '1 tháng'],
  ['custom', 'Tùy chọn']
] as const;

type ProgressProps = Omit<WorkoutHistoryData, 'workoutDays'> & {
  activeSession: WorkoutSession | null;
  activeSets: WorkoutSet[];
  user: {
    current_weight: number | null;
    target_weight: number | null;
    target_protein: number | null;
    target_carbs: number | null;
    target_fat: number | null;
  };
  weightLogs: WeightLog[];
  startWeight?: number | null;
  mealItems: MealItem[];
  onLogWeight?: (weight: number, dateKey: string) => void | Promise<void>;
  cloudWeightRange?: boolean;
  onExport?: () => void;
};

export default function Progress({
  user,
  weightLogs,
  startWeight = weightLogs[0]?.weight ?? null,
  mealItems,
  activeSession,
  activeSets,
  workoutHistory,
  setHistory,
  workoutExercises,
  exercises,
  onLogWeight,
  onExport,
  cloudWeightRange
}: ProgressProps) {
  const [showWeightModal, setShowWeightModal] = useState(false);

  const [weekOffset, setWeekOffset] = useState(0);
  const weekDate = new Date();
  weekDate.setDate(weekDate.getDate() + weekOffset * 7);
  const muscleSets = calculateWeeklyMuscleSets(
    {
      workoutHistory,
      setHistory,
      activeSession,
      activeSets,
      workoutExercises,
      exercises
    },
    weekDate
  );

  const weightDelta =
    user.target_weight !== null && user.current_weight !== null
      ? user.target_weight - user.current_weight
      : null;
  const startingWeight = startWeight;
  const weightChange =
    startingWeight !== null && user.current_weight !== null
      ? user.current_weight - startingWeight
      : null;
  const weightChangePercent =
    startingWeight && weightChange !== null
      ? (weightChange / startingWeight) * 100
      : 0;

  const today = toLocalDateKey(new Date());
  const [period, setPeriod] = useState<(typeof weightPeriods)[number][0]>(7);
  const [customRange, setCustomRange] = useState(() =>
    getWeightDateRange(7, today)
  );
  const weightHistory = useMemo(
    () => calculateWeightMovingAverage(weightLogs),
    [weightLogs]
  );
  const { points, error } = filterWeightChart(
    weightHistory,
    period === 'custom' ? customRange : getWeightDateRange(period, today)
  );

  // ── Weekly Volume (real data from completed sessions + sets) ──
  const weeklyVolumes = calculateWeeklyVolume(workoutHistory, setHistory);

  // ── Personal Records (real data from setHistory) ──
  const personalRecords = calculatePersonalRecords(
    setHistory,
    workoutHistory,
    workoutExercises,
    exercises
  );

  // ── 7-Day Nutrition History ──
  const nutritionHistory = calculateNutritionHistory(mealItems);
  const nutritionChart = nutritionHistory.map((day) => ({
    ...day,
    pro: day.unknown?.includes('protein') ? null : day.pro,
    carb: day.unknown?.includes('carbs') ? null : day.carb,
    fat: day.unknown?.includes('fat') ? null : day.fat
  }));

  const lastWeeklyVolume =
    weeklyVolumes.length > 0 ? weeklyVolumes[weeklyVolumes.length - 1] : null;

  const handleLogWeight = () => setShowWeightModal(true);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {showWeightModal && onLogWeight && (
        <WeightModal
          onClose={() => setShowWeightModal(false)}
          onSave={onLogWeight}
          min={cloudWeightRange ? 20 : undefined}
          max={cloudWeightRange ? 300 : undefined}
        />
      )}
      <header className="intro-surface flex flex-col justify-between gap-4 rounded-3xl border border-[var(--color-border)] px-5 py-6 sm:px-8 lg:flex-row lg:items-end">
        <div>
          <h1 className="mb-1 text-3xl font-bold tracking-tight">Tiến độ</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {workoutHistory.filter((s) => s.status === 'COMPLETED').length} buổi
            tập hoàn thành
          </p>
        </div>

        <div className="flex gap-2 w-full sm:w-auto">
          {onExport && (
            <button
              onClick={onExport}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[var(--color-app-bg)] text-text-main border border-[var(--color-border)] hover:bg-[var(--color-card-hover)] px-5 py-2.5 rounded-xl text-xs font-bold transition-colors"
            >
              <Download className="w-4 h-4" /> Xuất File CSV
            </button>
          )}
          {onLogWeight && (
            <button
              onClick={handleLogWeight}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[var(--color-primary)] text-on-primary hover:bg-[var(--color-primary-dark)] px-5 py-2.5 rounded-xl text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4" /> Ghi Cân Nặng
            </button>
          )}
        </div>
      </header>

      {/* Weight Chart */}
      <Card className="min-w-0 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--color-primary)]"></span>
              <h3 className="text-xl font-bold">Biểu Đồ Phát Triển Cân Nặng</h3>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Cân nặng từng ngày và trung bình 7 ngày
            </p>
          </div>

          <div className="flex justify-between gap-2 sm:gap-6 lg:gap-12">
            {startingWeight !== null && (
              <div>
                <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mb-1">
                  CÂN BAN ĐẦU
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-text-main">
                    {startingWeight.toFixed(1)}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    kg
                  </span>
                </div>
              </div>
            )}
            <div>
              <div className="text-xs text-[var(--color-primary)] uppercase tracking-widest font-semibold mb-1">
                HIỆN TẠI
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-[var(--color-primary)]">
                  {user.current_weight?.toFixed(1) ?? '—'}
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  kg
                </span>
              </div>
              {weightChange !== null && (
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  {weightChange > 0 ? '+' : ''}
                  {weightChange.toFixed(1)} kg ({weightChange > 0 ? '+' : ''}
                  {weightChangePercent.toFixed(1)}%)
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-blue-400 uppercase tracking-widest font-semibold mb-1">
                MỤC TIÊU
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-blue-400">
                  {user.target_weight?.toFixed(1) ?? '—'}
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  kg
                </span>
              </div>
              {weightDelta !== null && (
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  Còn {Math.abs(weightDelta).toFixed(1)} kg
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Khoảng ngày cân"
            className="grid w-full grid-cols-4 gap-1 rounded-xl bg-[var(--color-app-bg)] p-1 sm:w-auto"
          >
            {weightPeriods.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className="min-h-11 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-card-hover)] aria-pressed:bg-[var(--color-primary)] aria-pressed:text-on-primary sm:px-4 sm:text-sm"
              >
                {label}
              </button>
            ))}
          </div>
          {points.length >= 2 && (
            <span
              role="status"
              className="text-xs font-medium text-[var(--color-text-muted)]"
            >
              {points.length} lần cân
            </span>
          )}
        </div>
        {period === 'custom' && (
          <div className="grid max-w-md gap-3 min-[410px]:grid-cols-2">
            {(['start', 'end'] as const).map((key) => (
              <label
                key={key}
                className="flex min-w-0 flex-col gap-1 text-sm font-semibold"
              >
                {key === 'start' ? 'Từ ngày' : 'Đến ngày'}
                <input
                  type="date"
                  required
                  value={customRange[key]}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'weight-range-error' : undefined}
                  onChange={(event) =>
                    setCustomRange({
                      ...customRange,
                      [key]: event.target.value
                    })
                  }
                  className="min-h-11 w-full min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3"
                />
              </label>
            ))}
          </div>
        )}

        <div className="relative h-56">
          {error ? (
            <p
              id="weight-range-error"
              role="alert"
              className="text-sm font-semibold text-[var(--color-chart-fat)]"
            >
              {error}
            </p>
          ) : points.length < 2 ? (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-sm text-[var(--color-text-muted)]"
            >
              <p className="font-semibold text-text-main">
                {points[0]
                  ? `${formatVietnamShortDate(points[0].date)} · ${points[0].weight.toFixed(1)} kg`
                  : 'Chưa có lần cân nào trong khoảng này.'}
              </p>
              <p>Cần tối thiểu 2 lần cân để hiển thị biểu đồ</p>
              {onLogWeight && (
                <button
                  onClick={handleLogWeight}
                  className="mt-3 text-xs text-[var(--color-primary)] hover:underline"
                >
                  Ghi cân nặng ngay
                </button>
              )}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={points}
                margin={{ top: 20, right: 20, left: 0, bottom: 0 }}
              >
                <XAxis
                  dataKey="date"
                  interval="preserveStartEnd"
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatVietnamShortDate}
                  tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }}
                  dy={10}
                />
                <YAxis
                  domain={[
                    (dataMin: number) =>
                      Math.min(dataMin, user.target_weight ?? dataMin) - 1,
                    (dataMax: number) =>
                      Math.max(dataMax, user.target_weight ?? dataMax) + 1
                  ]}
                  hide={true}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-card-bg)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    fontSize: '12px'
                  }}
                  itemStyle={{ color: 'var(--color-text-main)' }}
                />
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-border)"
                  vertical={false}
                />
                {user.target_weight !== null && (
                  <ReferenceLine
                    y={user.target_weight}
                    stroke="var(--color-chart-carb)"
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                    strokeOpacity={0.8}
                  />
                )}
                <Line
                  name="Cân nặng"
                  type="stepAfter"
                  dataKey="weight"
                  stroke="var(--color-border)"
                  strokeWidth={2}
                  dot={{
                    r: 4,
                    fill: 'var(--color-border)',
                    strokeWidth: 2,
                    stroke: 'var(--color-panel-bg)'
                  }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  name="Trung bình 7 ngày"
                  type="monotone"
                  dataKey="ma7"
                  stroke="var(--color-primary)"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
          {points.length >= 2 && user.target_weight !== null && (
            <div className="absolute top-2 left-4 text-xs text-chart-carb font-bold uppercase tracking-widest">
              GIỚI HẠN MỤC TIÊU: {user.target_weight.toFixed(1)} KG
            </div>
          )}
        </div>
      </Card>

      <Card>
        <section aria-label="Số hiệp theo nhóm cơ">
          <h3 className="text-lg font-bold">Số hiệp theo nhóm cơ</h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            Tính theo cơ chính, gồm cả hiệp đã hoàn thành trong buổi đang tập.
          </p>
          <div className="my-3 flex items-center justify-between gap-2 text-sm font-semibold">
            <button
              type="button"
              aria-label="Tuần trước"
              className="size-11 rounded-xl border border-[var(--color-border)]"
              onClick={() => setWeekOffset((n) => n - 1)}
            >
              ←
            </button>
            <span>{muscleSets.label}</span>
            <button
              type="button"
              aria-label="Tuần sau"
              disabled={weekOffset === 0}
              className="size-11 rounded-xl border border-[var(--color-border)] disabled:opacity-40"
              onClick={() => setWeekOffset((n) => n + 1)}
            >
              →
            </button>
          </div>
          {muscleSets.total === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Tuần này chưa ghi hiệp nào.
            </p>
          ) : (
            <>
              <p className="mb-2 font-semibold">
                Tổng cộng {muscleSets.total} hiệp
              </p>
              <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {muscleSets.groups.map(({ label, count }) => (
                  <div
                    key={label}
                    className="flex justify-between gap-2 rounded-xl bg-[var(--color-app-bg)] px-3 py-2 text-sm"
                  >
                    <dt>{label}</dt>
                    <dd className="font-bold text-[var(--color-primary)]">
                      {count} hiệp
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Tonnage — real data */}
        <Card>
          <CardHeader className="mb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Dumbbell className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-lg font-bold">Khối Lượng Tập Hàng Tuần</h3>
              </div>
              <p className="text-[10px] text-[var(--color-text-muted)]">
                Tổng tải (kg × lần) qua các buổi tập đã hoàn thành
              </p>
            </div>
            {weeklyVolumes.length > 1 && (
              <div className="bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/30 px-3 py-1.5 rounded-lg flex items-center gap-2 text-xs font-bold shrink-0">
                <Activity className="w-3 h-3" />
                {lastWeeklyVolume?.change
                  ? lastWeeklyVolume.change
                  : weeklyVolumes.length <= 1
                    ? 'Tuần Đầu'
                    : '—'}
              </div>
            )}
          </CardHeader>

          {weeklyVolumes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-[var(--color-text-muted)]">
              <Dumbbell className="w-8 h-8 mb-3 opacity-30" />
              <p className="text-sm font-semibold">Chưa Có Dữ Liệu</p>
              <p className="text-xs mt-1">
                Hoàn thành buổi tập đầu tiên để xem khối lượng hàng tuần
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {weeklyVolumes.map((w, i) => (
                <div key={w.weekKey}>
                  <div className="flex justify-between items-center mb-2 text-[10px] font-semibold tracking-wider">
                    <span
                      className={
                        i === weeklyVolumes.length - 1
                          ? 'text-[var(--color-primary)]'
                          : 'text-[var(--color-text-muted)]'
                      }
                    >
                      Tuần {i + 1} ({w.weekLabel})
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-text-main text-xs">
                        {w.volume.toLocaleString()} kg
                      </span>
                      {w.change && (
                        <span className="text-[var(--color-primary)]">
                          ({w.change})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[var(--color-app-bg)] rounded-full overflow-hidden border border-[var(--color-border)]">
                    <div
                      className={`h-full rounded-full transition-all duration-1000 ${i === weeklyVolumes.length - 1 ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-card-bg)]'}`}
                      style={{ width: `${w.pctOfMax}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Calorie Chart — today only, limitation noted */}
        <Card className="flex flex-col">
          <CardHeader className="mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Flame className="w-5 h-5 text-[var(--color-primary)]" />
                <h3 className="text-lg font-bold">Lịch Sử Dinh Dưỡng</h3>
              </div>
              <p className="text-[10px] text-[var(--color-text-muted)]">
                Theo dõi Macro trong 7 ngày qua (Dữ liệu chưa có thời điểm ghi
                nhận sẽ không được tính)
              </p>
            </div>
          </CardHeader>

          <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] font-semibold uppercase tracking-widest mb-4">
            <div className="flex gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[var(--color-primary)] rounded"></span>{' '}
                Đạm{' '}
                {user.target_protein !== null && `(${user.target_protein}g)`}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-chart-carb rounded"></span> Tinh
                Bột {user.target_carbs !== null && `(${user.target_carbs}g)`}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-chart-fat rounded"></span> Béo{' '}
                {user.target_fat !== null && `(${user.target_fat}g)`}
              </span>
            </div>
          </div>

          {nutritionHistory.some((day) => day.unknown?.length) && (
            <p className="mb-2 text-xs text-[var(--color-text-muted)]">
              Một số ngày còn thiếu chỉ số dinh dưỡng.
            </p>
          )}
          <div className="flex-1 min-h-[180px] w-full bg-[var(--color-app-bg)] rounded-xl border border-[var(--color-border)] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={nutritionChart} barSize={40}>
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }}
                  dy={5}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-card-bg)' }}
                  contentStyle={{
                    backgroundColor: 'var(--color-panel-bg)',
                    borderColor: 'var(--color-border)'
                  }}
                />
                <Bar dataKey="pro" stackId="a" fill="var(--color-primary)" />
                <Bar
                  dataKey="carb"
                  stackId="a"
                  fill="var(--color-chart-carb)"
                />
                <Bar
                  dataKey="fat"
                  stackId="a"
                  fill="var(--color-chart-fat)"
                  radius={[4, 4, 0, 0]}
                >
                  {nutritionHistory.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fillOpacity={entry.active ? 1 : 0.4}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Personal Records — real data */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[var(--color-primary)]/20 text-[var(--color-primary)] flex items-center justify-center border border-[var(--color-primary)]/30">
              <Trophy className="w-4 h-4" />
            </div>
            <h3 className="text-xl font-bold">Kỷ Lục Cá Nhân</h3>
          </div>
          <span className="text-xs text-[var(--color-text-muted)]">
            {personalRecords.length} kỷ lục được ghi nhận
          </span>
        </div>

        {personalRecords.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-14 text-center">
            <Trophy className="w-10 h-10 text-[var(--color-text-muted)] mb-4 opacity-30" />
            <h4 className="text-base font-bold mb-2">Chưa Có Kỷ Lục</h4>
            <p className="text-sm text-[var(--color-text-muted)] max-w-xs">
              Hoàn thành buổi tập với các hiệp có tải trọng để bắt đầu ghi nhận
              kỷ lục.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {personalRecords.slice(0, 8).map((pr) => (
              <Card
                key={pr.exerciseId}
                className="flex flex-col h-full hover:border-[var(--color-primary)]/40 transition-colors"
              >
                <div className="flex justify-between items-start mb-4">
                  <span className="text-xs font-semibold text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2 py-0.5 rounded border border-[var(--color-primary)]/20 uppercase tracking-wider">
                    {pr.muscleGroup}
                  </span>
                  <span className="text-[10px] text-[var(--color-text-muted)] flex items-center gap-1">
                    <History className="w-3 h-3" />{' '}
                    {formatVietnamShortDate(pr.achievedAt)}
                  </span>
                </div>
                <h4 className="text-sm font-bold mb-4 leading-snug">
                  {pr.exerciseName}
                </h4>

                <div className="mt-auto">
                  <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3 mb-3">
                    <div>
                      <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wider mb-1">
                        Mức PR Hiện Tại
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold">
                          {pr.bestSet.weight} kg
                        </span>
                        <span className="text-sm text-[var(--color-text-muted)]">
                          × {pr.bestSet.reps}
                        </span>
                      </div>
                    </div>
                    <div className="bg-[var(--color-app-bg)] text-[var(--color-primary)] text-[10px] font-bold px-2 py-1 rounded border border-[var(--color-border)] flex items-center gap-1">
                      <Trophy className="w-3 h-3" /> PR
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider flex items-center justify-between">
                    <span>
                      Khối lượng:{' '}
                      {(pr.bestSet.weight * pr.bestSet.reps).toLocaleString()}{' '}
                      kg
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)]" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
