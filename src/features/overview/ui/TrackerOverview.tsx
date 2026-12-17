import { useNavigate } from 'react-router-dom';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import {
  calculatePersonalRecords,
  getTrackerDisplayUser,
  toLocalDateKey
} from '../../tracker/model/analytics';
import type { WorkoutScheduleOverride } from '../../tracker/model/types';
import {
  summarizeNutritionDay,
  targetsFromUser
} from '../../nutrition/model/meal-planning';
import { initGlobalAudio } from '../../workout/model/notifications';
import { getActiveWorkoutProgram } from '../../workout/model/workout-plans';
import {
  getWorkoutScheduleOverview,
  previewWorkoutMove
} from '../../workout/model/workout-schedule';
import { ROUTES } from '../../../shared/routing/navigation';
import { WaterLog } from '../../nutrition/ui/WaterLog';
import Overview from './Overview';
import WorkoutScheduleCard from './WorkoutScheduleCard';
import WeeklySummaryCard from './WeeklySummaryCard';
import { getWeeklySummary } from '../model/weekly-summary';

export default function TrackerOverview({ today }: { today: string }) {
  const navigate = useNavigate();
  const user = useTrackerStore((s) => s.user);
  const mealItems = useTrackerStore((s) => s.mealItems);
  const meals = useTrackerStore((s) => s.meals);
  const water = useTrackerStore((s) => s.waterLogs[today] ?? 0);
  const addWater = useTrackerStore((s) => s.addWater);
  const mealTemplates = useTrackerStore((s) => s.mealTemplates);
  const nutritionPlan = useTrackerStore((s) => s.nutritionPlan);
  const weightLogs = useTrackerStore((s) => s.weightLogs);
  const workoutDays = useTrackerStore((s) => s.workoutDays);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const workoutScheduleOverrides = useTrackerStore(
    (s) => s.workoutScheduleOverrides
  );
  const exercises = useTrackerStore((s) => s.exercises);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const programs = useTrackerStore((s) => s.programs);
  const activeProgramId = useTrackerStore((s) => s.activeProgramId);
  const activeSession = useTrackerStore((s) => s.activeSession);
  const startWorkout = useTrackerStore((s) => s.startWorkout);
  const cancelWorkoutReschedule = useTrackerStore(
    (s) => s.cancelWorkoutReschedule
  );
  const logWeight = useTrackerStore((s) => s.logWeight);

  const now = new Date();
  const weekly = getWeeklySummary(
    {
      user,
      workoutHistory,
      setHistory,
      workoutExercises,
      meals,
      mealItems,
      nutritionPlan,
      weightLogs
    },
    now
  );
  const nutrition = summarizeNutritionDay(
    { mealTemplates, meals, mealItems, nutritionPlan },
    today,
    targetsFromUser(user)
  );
  const todayMacros = {
    pro: nutrition.unknown.has('protein')
      ? null
      : Math.round(nutrition.actual.protein),
    carb: nutrition.unknown.has('carbs')
      ? null
      : Math.round(nutrition.actual.carbs),
    fat: nutrition.unknown.has('fat') ? null : Math.round(nutrition.actual.fat)
  };
  const actual = nutrition.unknown.has('calories')
    ? null
    : Math.round(nutrition.actual.calories);
  const adherence = {
    actual,
    percentage:
      actual !== null && nutrition.target.calories
        ? Math.min(100, Math.round((actual / nutrition.target.calories) * 100))
        : null,
    remaining:
      nutrition.remaining.calories === null
        ? null
        : Math.round(nutrition.remaining.calories)
  };

  // ── Today's Workout ──────────────────────────────
  const program = getActiveWorkoutProgram(programs, activeProgramId);
  const scheduleData = {
    user,
    workoutDays,
    workoutExercises,
    workoutScheduleOverrides,
    workoutHistory,
    setHistory,
    activeSession
  };
  const schedule = getWorkoutScheduleOverview(program, scheduleData, now);
  const activeDay =
    activeSession &&
    workoutDays.find((day) => day.id === activeSession.workout_day_id);
  const todayDay =
    activeDay ??
    schedule?.rotationDays[0] ??
    schedule?.upcoming.find((entry) => entry.date === today)?.day ??
    null;
  const workoutCompletedToday =
    schedule?.mode === 'weekly' &&
    !activeSession &&
    !todayDay &&
    schedule.latest !== undefined &&
    toLocalDateKey(schedule.latest.start_time) === today;
  const todayExercises = todayDay
    ? workoutExercises
        .filter(
          (we) => we.workout_day_id === todayDay.id && we.is_active !== false
        )
        .sort((a, b) => a.order_index - b.order_index)
    : [];
  const todayExerciseDefs = todayExercises
    .map((we) => ({
      we,
      exercise: exercises.find((e) => e.id === we.exercise_id)
    }))
    .filter((x) => x.exercise !== undefined);

  const hasExercisesToday = todayExerciseDefs.length > 0;

  // ── PRs ──────────────────────────────────────────
  const prs = calculatePersonalRecords(
    setHistory,
    workoutHistory,
    workoutExercises,
    exercises
  );
  const prMap = new Map(prs.map((pr) => [pr.exerciseId, pr]));

  // ── Meal distribution (consumed only) ────────────
  const todaysMeals = meals.filter((meal) => meal.date === today);
  const mealCalories = todaysMeals.map((meal) => {
    const loggedCals = mealItems
      .filter(
        (mi) =>
          mi.meal_id === meal.id &&
          mi.logged_at &&
          toLocalDateKey(mi.logged_at) === today
      )
      .reduce((a, i) => a + i.calories, 0);
    return { meal, loggedCals };
  });
  const consumedMealCount = todaysMeals.filter((m) =>
    mealItems.some(
      (mi) =>
        mi.meal_id === m.id &&
        mi.logged_at &&
        toLocalDateKey(mi.logged_at) === today
    )
  ).length;

  // ── Hero: Start Workout ──────────────────────────
  const openWorkout = (dayId: string) => {
    if (toLocalDateKey(new Date()) !== today) return;
    initGlobalAudio();
    startWorkout(dayId);
    navigate(ROUTES.workout);
  };
  const handleStartWorkout = () => {
    if (activeSession) {
      navigate('/workout');
      return;
    }
    if (!program) {
      navigate(ROUTES.workoutProgram);
      return;
    }
    if (!todayDay || !hasExercisesToday) return;
    openWorkout(todayDay.id);
  };
  const confirmMove = (move: WorkoutScheduleOverride) => {
    const state = useTrackerStore.getState();
    const currentProgram = getActiveWorkoutProgram(
      state.programs,
      state.activeProgramId
    );
    return (
      !!previewWorkoutMove(currentProgram, state, move) &&
      state.rescheduleWorkoutDay(move)
    );
  };

  return (
    <Overview
      user={{
        ...getTrackerDisplayUser(user),
        target_calories: nutrition.target.calories,
        target_protein: nutrition.target.protein,
        target_carbs: nutrition.target.carbs,
        target_fat: nutrition.target.fat
      }}
      programPhase={program?.phase ?? null}
      weightLogs={weightLogs}
      startWeight={weightLogs[0]?.weight ?? null}
      weekWeightDelta={weekly.weightDelta}
      todayDay={todayDay}
      workoutHeading={
        program?.schedule_mode === 'rotation' ? 'Buổi tập kế tiếp' : undefined
      }
      todayExerciseDefs={todayExerciseDefs}
      prMap={prMap}
      todayMacros={todayMacros}
      adherence={adherence}
      mealCalories={mealCalories}
      consumedMealCount={consumedMealCount}
      waterLog={
        <WaterLog
          water={water}
          addWater={(ml) => addWater(ml, toLocalDateKey(new Date()))}
        />
      }
      onLogWeight={logWeight}
      onOpenNutrition={() => navigate(ROUTES.nutrition)}
      nutritionActionLabel={
        nutrition.pendingMeals.length ? 'Xem phần ăn còn lại' : undefined
      }
      onOpenWorkout={handleStartWorkout}
      workoutActionLabel={
        activeSession
          ? activeSession.status === 'REVIEWING'
            ? 'Xem lại buổi tập'
            : 'Tiếp tục buổi tập'
          : !program
            ? 'Gợi ý giáo án'
            : undefined
      }
      workoutEmptyTitle={program ? undefined : 'Chưa có giáo án'}
      workoutCompletedToday={workoutCompletedToday}
      trackerSummary={
        <div
          className={
            schedule ? 'grid items-start gap-4 lg:grid-cols-2' : undefined
          }
        >
          {schedule && (
            <WorkoutScheduleCard
              key={program?.id}
              schedule={schedule}
              latestName={
                schedule.latest?.workout_day_name ??
                workoutDays.find(
                  (day) => day.id === schedule.latest?.workout_day_id
                )?.name ??
                'Buổi tập'
              }
              previewMove={(move) =>
                previewWorkoutMove(program, scheduleData, move, now)
              }
              onMove={confirmMove}
              onCancelMove={cancelWorkoutReschedule}
              onStart={activeSession ? undefined : openWorkout}
            />
          )}
          <WeeklySummaryCard summary={weekly} exercises={exercises} />
        </div>
      }
    />
  );
}
