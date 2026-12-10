export type GoalType = 'Lean Bulk' | 'Cut' | 'Maintenance';
export type WorkoutStatus = 'IN_PROGRESS' | 'REVIEWING' | 'COMPLETED';
export type SetStatus = 'PLANNED' | 'COMPLETED' | 'SKIPPED';
import type { FoodBasis, MacroKey } from '../../nutrition/model/meal-planning';

export type MealStatus = 'PLANNED' | 'CONSUMED' | 'MISSED' | 'SKIPPED' | 'MISSING';

export type TabId =
  | 'overview'
  | 'workout'
  | 'nutrition'
  | 'progress'
  | 'history'
  | 'settings';

export type WorkoutTabId = 'active' | 'program' | 'library';
export type WorkoutScheduleMode = 'weekly' | 'rotation';

export interface User {
  id: string;
  name: string;
  height?: number; // In cm
  current_weight: number;
  target_weight: number;
  goal_type?: GoalType;
  target_calories: number;
  target_protein: number;
  target_carbs: number;
  target_fat: number;
  weight_unit?: 'kg' | 'lbs';
  energy_unit?: 'kcal' | 'kJ';
  soundEnabled?: boolean;
}

export interface Goal {
  id: string;
  user_id: string;
  type: GoalType;
  start_date: string;
  target_date?: string;
}

export interface WorkoutProgram {
  id: string;
  name: string;
  phase: string;
  description: string;
  is_archived?: boolean;
  schedule_mode?: WorkoutScheduleMode;
  is_system: boolean;
  is_modified: boolean;
}

export interface WorkoutDay {
  id: string;
  program_id: string;
  name: string;
  day_of_week: number;
  schedule_from_date?: string;
  order_index?: number;
  is_active: boolean;
  focus: string;
  notes: string;
  is_system: boolean;
  is_modified: boolean;
}

export type WorkoutDayFields = Pick<WorkoutDay, 'name' | 'day_of_week' | 'focus' | 'notes'>;

export interface WorkoutScheduleOverride {
  workout_day_id: string;
  from_date: string;
  to_date: string;
}

export interface Exercise {
  id: string;
  name: string;
  primary_muscle: string;
  secondary_muscles: string[];
  type: string;
  equipment?: string;
  instructions?: string;
  is_custom?: boolean;
  is_active?: boolean;
  is_system: boolean;
  is_modified: boolean;
}

export interface WorkoutExercise {
  id: string;
  workout_day_id: string;
  exercise_id: string;
  fallback_exercise_id?: string;
  order_index: number;
  planned_sets: number;
  rep_range_min: number;
  rep_range_max: number;
  rest_seconds: number;
  progression_increment_kg?: number;
  notes: string;
  is_active?: boolean;
  is_system: boolean;
  is_modified: boolean;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  workout_day_id: string;
  workout_day_name?: string;
  start_time: string;
  end_time?: string;
  status: WorkoutStatus;
  total_volume: number;
  loaded_planned_exercises?: string[];
  planned_set_counts?: Record<string, number>;
  exercise_substitutions?: Record<string, string>;
  note?: string;
}

export interface WorkoutSet {
  id: string;
  session_id: string;
  workout_exercise_id: string;
  exercise_id?: string;
  set_number: number;
  weight: number;
  reps: number;
  is_extra?: boolean;
  /** @deprecated PR is derived from raw sets and must not be persisted. */
  is_pr?: boolean;
  status: SetStatus;
}

export interface WorkoutHistoryData {
  workoutHistory: WorkoutSession[];
  setHistory: WorkoutSet[];
  workoutDays: Pick<WorkoutDay, 'id' | 'name'>[];
  workoutExercises: Pick<WorkoutExercise, 'id' | 'exercise_id'>[];
  exercises: Pick<Exercise, 'id' | 'name' | 'primary_muscle'>[];
}

export interface Food {
  id: string;
  name: string;
  serving_size: string;
  calories_per_serving: number;
  protein_per_serving: number;
  carbs_per_serving: number;
  fat_per_serving: number;
  is_quick_add: boolean;
  is_system: boolean;
  is_modified: boolean;
}

export interface MealTemplate {
  id: string;
  user_id: string;
  name: string;
  scheduled_time: string;
  description: string;
  is_system: boolean;
  is_modified: boolean;
}

export interface Meal {
  id: string;
  user_id: string;
  date: string; // YYYY-MM-DD
  template_id: string;
  name: string;
  scheduled_time: string;
  description: string;
  status: MealStatus;
}

export interface MealItem {
  id: string;
  meal_id: string;
  food_id?: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  logged_at?: string;
  grams?: number;
  basis?: FoodBasis;
  unknown_macros?: MacroKey[];
  estimated?: boolean;
  portion_id?: string;
  allocation_meal_id?: string;
  confirmation_id?: string;
}

export interface WeightLog {
  id: string;
  user_id: string;
  /** ISO local date, format YYYY-MM-DD. */
  date: string;
  weight: number;
}
