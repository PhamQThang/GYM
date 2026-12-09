import { useNavigate } from 'react-router-dom';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { calculateCalorieAdherence, calculateNutritionHistory, calculatePersonalRecords, getTrackerDisplayUser } from '../../tracker/model/analytics';
import { initGlobalAudio } from '../../workout/model/notifications';
import { getActiveWorkoutProgram, getSuggestedWorkoutDays } from '../../workout/model/workout-plans';
import { ROUTES } from '../../../shared/routing/navigation';
import Overview from './Overview';

export default function TrackerOverview() {
  const navigate = useNavigate();
  const user = useTrackerStore((s) => s.user);
  const mealItems = useTrackerStore((s) => s.mealItems);
  const meals = useTrackerStore((s) => s.meals);
  const weightLogs = useTrackerStore((s) => s.weightLogs);
  const workoutDays = useTrackerStore((s) => s.workoutDays);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const workoutScheduleOverrides = useTrackerStore((s) => s.workoutScheduleOverrides);
  const exercises = useTrackerStore((s) => s.exercises);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const programs = useTrackerStore((s) => s.programs);
  const activeProgramId = useTrackerStore((s) => s.activeProgramId);
  const activeSession = useTrackerStore((s) => s.activeSession);
  const startWorkout = useTrackerStore((s) => s.startWorkout);
  const logWeight = useTrackerStore((s) => s.logWeight);

  const nutritionHistory = calculateNutritionHistory(mealItems);
  const todayMacros = nutritionHistory[nutritionHistory.length - 1] ?? { pro: 0, carb: 0, fat: 0, calories: 0, day: '', dateKey: '', active: false };
  const adherence = calculateCalorieAdherence(mealItems, user);

  // ── Today's Workout ──────────────────────────────
  const program = getActiveWorkoutProgram(programs, activeProgramId);
  const todayDay = getSuggestedWorkoutDays(program, {
    user, workoutDays, workoutExercises, workoutScheduleOverrides, workoutHistory, setHistory,
  })[0] ?? null;
  const todayExercises = todayDay
    ? workoutExercises
        .filter(we => we.workout_day_id === todayDay.id && we.is_active !== false)
        .sort((a, b) => a.order_index - b.order_index)
    : [];
  const todayExerciseDefs = todayExercises.map(we => ({
    we,
    exercise: exercises.find(e => e.id === we.exercise_id),
  })).filter(x => x.exercise !== undefined);

  const hasExercisesToday = todayExerciseDefs.length > 0;

  // ── PRs ──────────────────────────────────────────
  const prs = calculatePersonalRecords(setHistory, workoutHistory, workoutExercises, exercises);
  const prMap = new Map(prs.map(pr => [pr.exerciseId, pr]));

  // ── Meal distribution (consumed only) ────────────
  const mealCalories = meals.map(meal => {
    const loggedCals = mealItems
      .filter(mi => mi.meal_id === meal.id && Boolean(mi.logged_at))
      .reduce((a, i) => a + i.calories, 0);
    return { meal, loggedCals };
  });
  const consumedMealCount = meals.filter(
    m => mealItems.some(mi => mi.meal_id === m.id && Boolean(mi.logged_at))
  ).length;

  // ── Hero: Start Workout ──────────────────────────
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
    initGlobalAudio();
    startWorkout(todayDay.id);
    navigate('/workout');
  };

  return <Overview
    user={getTrackerDisplayUser(user)}
    programPhase={program?.phase ?? null}
    weightLogs={weightLogs}
    startWeight={weightLogs[0]?.weight ?? null}
    todayDay={todayDay}
    workoutHeading={program?.schedule_mode === 'rotation' ? 'Buổi tập kế tiếp' : undefined}
    todayExerciseDefs={todayExerciseDefs}
    prMap={prMap}
    todayMacros={todayMacros}
    adherence={adherence.target > 0 ? adherence : { actual: adherence.actual, percentage: null, remaining: null }}
    mealCalories={mealCalories}
    consumedMealCount={consumedMealCount}
    onLogWeight={logWeight}
    onOpenNutrition={() => navigate('/nutrition')}
    onOpenWorkout={handleStartWorkout}
    workoutActionLabel={activeSession ? 'Tiếp tục buổi tập' : !program ? 'Gợi ý giáo án' : undefined}
    workoutEmptyTitle={program ? undefined : 'Chưa có giáo án'}
  />;
}
