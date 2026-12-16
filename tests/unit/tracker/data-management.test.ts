import { beforeEach, describe, expect, it } from 'vitest';
import {
  assignTrackerOwner,
  compactBackupPayload,
  createBackupPayload,
  readLegacyTrackerBackup,
  validateImportPayload
} from '@/src/features/tracker/model/data-management';
import { useTrackerStore } from '@/src/features/tracker/model/tracker-store';
import {
  SEED_FOODS,
  SEED_PROGRAM,
  SEED_WORKOUT_DAYS,
  SEED_WORKOUT_EXERCISES
} from '@/src/features/tracker/model/seed';
import {
  createEmptyPersonalTracker,
  readPersonalTrackerBackup
} from '@/src/features/tracker/api/personal-tracker';

function fixture() {
  return JSON.parse(
    JSON.stringify(createBackupPayload(useTrackerStore.getState()))
  ) as {
    app: string;
    schema_version: number;
    exported_at: string;
    data: Record<string, unknown>;
  };
}
function parse(payload: unknown) {
  return validateImportPayload(JSON.stringify(payload));
}
function first(
  data: Record<string, unknown>,
  key: string
): Record<string, unknown> {
  return (data[key] as Record<string, unknown>[])[0]!;
}
function workoutFixture() {
  const payload = fixture();
  const session = {
    id: 'session-backup',
    user_id: useTrackerStore.getState().user.id,
    workout_day_id: 'day-push',
    start_time: '2026-11-20T10:00:00.000Z',
    end_time: '2026-11-20T11:00:00.000Z',
    status: 'COMPLETED',
    total_volume: 400,
    loaded_planned_exercises: ['we-push-1']
  };
  const set = {
    id: 'set-backup',
    session_id: session.id,
    workout_exercise_id: 'we-push-1',
    set_number: 1,
    weight: 40,
    reps: 10,
    status: 'COMPLETED'
  };
  payload.data.workoutHistory = [session];
  payload.data.setHistory = [set];
  return payload;
}

describe('compact tracker backups', () => {
  const owner = '70000000-0000-4000-8000-000000000001';
  const blankTracker = () => createEmptyPersonalTracker(owner, 'Người thử');

  it('round-trips a blank tracker without adding a workout plan', () => {
    const data = blankTracker();
    const backup = createBackupPayload(data);
    const compact = compactBackupPayload(backup);

    expect(compact).toMatchObject({
      schema_version: 3,
      catalog: 'compact',
      catalogOrder: { programs: [], workoutDays: [], workoutExercises: [] },
      data: { exercises: [], foods: [], mealTemplates: [] }
    });
    expect(readPersonalTrackerBackup(compact, owner)).toEqual(data);
    expect(backup.schema_version).toBe(1);
    expect(backup.data.exercises).toEqual(data.exercises);
    expect(backup).not.toHaveProperty('catalog');
  });

  it('keeps edited rows, custom rows, and unmarked differences from the seed', () => {
    const data = blankTracker();
    const edited = { ...data.exercises[5]!, is_modified: true };
    const unmarked = { ...data.exercises[6]!, secondary_muscles: ['Vai'] };
    const unknownSeed = { ...data.exercises[8]!, id: 'older-catalog-entry' };
    const custom = {
      ...data.exercises[7]!,
      id: 'custom-exercise',
      is_system: false,
      is_modified: true
    };
    data.exercises = data.exercises.map((exercise) => {
      if (exercise.id === edited.id) return edited;
      if (exercise.id === unmarked.id) return unmarked;
      return exercise;
    });
    data.exercises.push(custom, unknownSeed);

    const compact = compactBackupPayload(createBackupPayload(data));
    expect(compact.data.exercises).toEqual([
      edited,
      unmarked,
      custom,
      unknownSeed
    ]);
    expect(readPersonalTrackerBackup(compact, owner)).toEqual(data);
  });

  it('round-trips an exercise hidden through the store', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    useTrackerStore.getState().importState(blankTracker());
    useTrackerStore.getState().hideExercise('ex-bench');
    const backup = createBackupPayload(useTrackerStore.getState());
    const compact = compactBackupPayload(backup);

    expect(compact.data.exercises).toMatchObject([
      { id: 'ex-bench', is_active: false, is_modified: true }
    ]);
    expect(readPersonalTrackerBackup(compact, owner)).toEqual(backup.data);
  });

  it('round-trips seed workout plans and keeps absent seed days absent', () => {
    const data = {
      ...blankTracker(),
      activeProgramId: SEED_PROGRAM.id,
      programs: [SEED_PROGRAM],
      workoutDays: SEED_WORKOUT_DAYS,
      workoutExercises: SEED_WORKOUT_EXERCISES
    };

    const compact = compactBackupPayload(createBackupPayload(data));
    expect(compact.data).toMatchObject({
      programs: [],
      workoutDays: [],
      workoutExercises: []
    });
    expect(compact).not.toHaveProperty('catalogOrder');
    expect(readPersonalTrackerBackup(compact, owner)).toEqual(data);

    const dayId = data.workoutDays[0]!.id;
    const partial = {
      ...data,
      workoutDays: data.workoutDays.filter((day) => day.id !== dayId),
      workoutExercises: data.workoutExercises.filter(
        (exercise) => exercise.workout_day_id !== dayId
      )
    };
    expect(
      readPersonalTrackerBackup(
        compactBackupPayload(createBackupPayload(partial)),
        owner
      )
    ).toEqual(partial);
  });

  it('restores new seed exercises only for days present in the saved plan', () => {
    const firstDay = SEED_WORKOUT_DAYS[0]!;
    const data = {
      ...blankTracker(),
      programs: [SEED_PROGRAM],
      workoutDays: [...SEED_WORKOUT_DAYS.slice(1), firstDay],
      workoutExercises: [...SEED_WORKOUT_EXERCISES]
    };
    const compact = compactBackupPayload(createBackupPayload(data));
    const newDay = { ...firstDay, id: 'new-seed-day' };
    const newSlot = { ...SEED_WORKOUT_EXERCISES[0]!, id: 'new-seed-slot' };
    const slotForMissingDay = {
      ...newSlot,
      id: 'slot-for-new-day',
      workout_day_id: newDay.id
    };
    SEED_WORKOUT_DAYS.push(newDay);
    SEED_WORKOUT_EXERCISES.push(newSlot, slotForMissingDay);
    try {
      expect(readPersonalTrackerBackup(compact, owner)).toEqual({
        ...data,
        workoutExercises: [...data.workoutExercises, newSlot]
      });
      const invalid = {
        ...compact,
        data: { ...compact.data, workoutExercises: [slotForMissingDay] }
      };
      expect(parse(invalid).success).toBe(false);
    } finally {
      SEED_WORKOUT_EXERCISES.splice(-2);
      SEED_WORKOUT_DAYS.pop();
    }
  });

  it('still reads full v1 and v2 backups', () => {
    const data = blankTracker();
    const backup = createBackupPayload(data);
    expect(readPersonalTrackerBackup(backup, owner)).toEqual(data);
    expect(
      readPersonalTrackerBackup({ ...backup, schema_version: 2 }, owner)
    ).toEqual(data);
  });

  it('preserves the order of seed and custom rows in a legacy backup', () => {
    const data = blankTracker();
    const [first, second, ...rest] = data.foods;
    const custom = { ...first!, id: 'my-food', is_system: false };
    data.foods = [second!, custom, first!, ...rest];
    const imported = readPersonalTrackerBackup(
      createBackupPayload(data),
      owner
    );

    const compact = compactBackupPayload(createBackupPayload(imported));

    expect(compact.data.foods).toEqual([custom]);
    expect(readPersonalTrackerBackup(compact, owner).foods).toEqual(data.foods);
  });

  it('requires a compact marker and nutrition plan and rejects invalid references and duplicate IDs', () => {
    const compact = compactBackupPayload(createBackupPayload(blankTracker()));
    expect(parse({ ...compact, catalog: undefined }).success).toBe(false);
    expect(
      parse({ ...compact, catalogOrder: { foods: ['missing-food'] } }).success
    ).toBe(false);
    expect(
      parse({
        ...compact,
        data: { ...compact.data, nutritionPlan: undefined }
      }).success
    ).toBe(false);
    expect(
      parse({
        ...compact,
        data: { ...compact.data, activeProgramId: 'missing-program' }
      }).success
    ).toBe(false);
    const firstSeed = blankTracker().exercises[0]!;
    expect(
      parse({
        ...compact,
        data: { ...compact.data, exercises: [firstSeed, firstSeed] }
      }).success
    ).toBe(false);
  });
});

describe('backup validation', () => {
  beforeEach(() => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  });

  it('exports an unnamed editor with a valid backup name', () => {
    const state = useTrackerStore.getState();
    const payload = createBackupPayload(state);

    expect(state.user.name).toBe('');
    expect(payload.data.user.name).toBe('Người tập');
    expect(parse(payload)).toMatchObject({
      success: true,
      data: { user: { name: 'Người tập', target_calories: 0 } }
    });
  });

  it('round-trips current persisted data including foods and history without actions', () => {
    const payload = workoutFixture();
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toEqual(payload.data);
    expect(result.warnings).toEqual([]);
    expect(result.data.foods).toEqual(SEED_FOODS);
    expect(result.data).not.toHaveProperty('resetApp');
  });

  it('transfers a browser snapshot to the signed-in owner with its original history and settings', () => {
    const local = workoutFixture().data;
    const result = readLegacyTrackerBackup(
      JSON.stringify({ state: local, version: 4 })
    );
    expect(result.success).toBe(true);
    if (!result.success) return;

    const owner = 'current-cloud-account';
    const restored = assignTrackerOwner(result.data, owner);
    expect(restored.user).toMatchObject({
      id: owner,
      target_calories: result.data.user.target_calories
    });
    const records = [
      ...restored.workoutHistory,
      ...restored.meals,
      ...restored.mealTemplates,
      ...restored.weightLogs
    ];
    expect(records.every((entry) => entry.user_id === owner)).toBe(true);
    expect(restored.setHistory).toEqual(result.data.setHistory);
    expect(restored.workoutDays).toEqual(result.data.workoutDays);
    expect(result.data.user.id).toBe('u-1');
    expect(parse(createBackupPayload(restored)).success).toBe(true);
  });

  it('round-trips workout progression settings and extra set markers (TC8)', () => {
    const payload = workoutFixture();
    const plan = first(payload.data, 'workoutExercises');
    plan.progression_increment_kg = 2.5;
    plan.is_modified = true;
    first(payload.data, 'setHistory').is_extra = true;
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.workoutExercises[0]?.progression_increment_kg).toBe(
        2.5
      );
      expect(result.data.setHistory[0]?.is_extra).toBe(true);
    }
    plan.progression_increment_kg = 0;
    expect(parse(payload).success).toBe(false);
  });

  it('round-trips selected programs, moved dates, archived days, and substituted exercises (KH6)', () => {
    const payload = workoutFixture();
    payload.data.activeProgramId = 'prog-hyp-5x';
    first(payload.data, 'programs').schedule_mode = 'weekly';
    first(payload.data, 'workoutDays').order_index = 0;
    (payload.data.workoutDays as Record<string, unknown>[]).find(
      (day) => day.id === 'day-pull'
    )!.is_active = false;
    payload.data.workoutScheduleOverrides = [
      {
        workout_day_id: 'day-push',
        from_date: '2026-12-07',
        to_date: '2026-12-08'
      }
    ];
    first(payload.data, 'workoutHistory').exercise_substitutions = {
      'we-push-1': 'ex-bench'
    };
    first(payload.data, 'workoutHistory').workout_day_name =
      'Push trước khi đổi tên';
    first(payload.data, 'setHistory').exercise_id = 'ex-bench';

    const result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(payload.data);

    first(payload.data, 'setHistory').exercise_id = 'ex-leg-curl';
    expect(parse(payload).success).toBe(false);
    first(payload.data, 'setHistory').exercise_id = 'ex-bench';
    payload.data.activeProgramId = 'missing-program';
    expect(parse(payload).success).toBe(false);
  });

  it('fills selection and scheduling defaults for backups made before personal plans (KH6)', () => {
    const payload = workoutFixture();
    delete payload.data.activeProgramId;
    delete payload.data.workoutScheduleOverrides;
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.activeProgramId).toBeNull();
    expect(result.data.workoutScheduleOverrides).toEqual([]);
    expect(result.data.programs[0]?.schedule_mode).toBeUndefined();
    expect(result.data.setHistory[0]?.exercise_id).toBeUndefined();
  });

  it('restores a fallback including a hidden exercise and rejects invalid references (KH8)', () => {
    const payload = workoutFixture();
    const plan = first(payload.data, 'workoutExercises');
    plan.fallback_exercise_id = 'ex-bench';
    first(payload.data, 'exercises').is_active = false;
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(payload.data);

    plan.fallback_exercise_id = plan.exercise_id;
    expect(parse(payload).success).toBe(false);
    plan.fallback_exercise_id = 'missing-exercise';
    expect(parse(payload).success).toBe(false);
    delete plan.fallback_exercise_id;
    expect(parse(payload).success).toBe(true);
  });

  it('keeps a valid active workout, sets, and running timer', () => {
    const payload = workoutFixture();
    const session = first(payload.data, 'workoutHistory');
    session.status = 'IN_PROGRESS';
    delete session.end_time;
    payload.data.activeSession = session;
    payload.data.activeSets = payload.data.setHistory;
    payload.data.workoutHistory = [];
    payload.data.setHistory = [];
    payload.data.restTimerActive = true;
    payload.data.restTimerEndsAt = 1795172460000;
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(payload.data);
  });

  it('recovers legacy missing foods, preserves custom meal snapshots without inventing catalog rows', () => {
    const payload = fixture();
    delete payload.data.foods;
    const item = first(payload.data, 'mealItems');
    item.food_id = 'lost-custom-food';
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.warnings.join(' ')).toContain('không thể phục hồi');
    expect(result.data.foods).toEqual(SEED_FOODS);
    expect(result.data.mealItems[0]).toEqual(
      Object.fromEntries(
        Object.entries(item).filter(([key]) => key !== 'food_id')
      )
    );
  });

  it('removes action/prototype/unknown fields at every parsed object boundary', () => {
    const payload = fixture();
    payload.data.resetApp = 'malicious';
    payload.data.saveWorkout = {};
    payload.data.extra = 1;
    Object.defineProperty(payload.data, '__proto__', {
      value: { polluted: true },
      enumerable: true
    });
    first(payload.data, 'exercises').extra = true;
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).not.toHaveProperty('resetApp');
    expect(Object.hasOwn(result.data, '__proto__')).toBe(false);
    expect(result.data.exercises[0]).not.toHaveProperty('extra');
    const originalAction = useTrackerStore.getState().saveWorkout;
    useTrackerStore.getState().importState(result.data);
    expect(useTrackerStore.getState().saveWorkout).toBe(originalAction);
  });

  it('normalizes legacy missing flags conservatively with missing foods and custom IDs', () => {
    const payload = fixture();
    delete payload.data.foods;
    const custom = {
      ...first(payload.data, 'exercises'),
      id: 'custom-old-exercise',
      name: 'My preserved exercise'
    };
    (payload.data.exercises as unknown[]).push(custom);
    for (const key of [
      'exercises',
      'programs',
      'workoutDays',
      'workoutExercises',
      'mealTemplates'
    ]) {
      for (const row of payload.data[key] as Record<string, unknown>[]) {
        delete row.is_system;
        delete row.is_modified;
      }
    }
    const result = parse(payload);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.exercises[0]).toMatchObject({
      is_system: true,
      is_modified: true
    });
    expect(result.data.exercises.at(-1)).toMatchObject({
      id: custom.id,
      name: custom.name,
      is_system: false,
      is_modified: true
    });
    expect(result.data.foods).toEqual(SEED_FOODS);
    expect(
      result.warnings.filter((warning) =>
        warning.includes('thông tin danh mục')
      )
    ).toHaveLength(1);
    expect(result.warnings).toHaveLength(2);
  });

  it('preserves present metadata and rejects invalid flags even when another flag is missing', () => {
    const payload = fixture();
    const row = first(payload.data, 'exercises');
    row.is_system = false;
    delete row.is_modified;
    let result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success)
      expect(result.data.exercises[0]).toMatchObject({
        is_system: false,
        is_modified: true
      });
    row.is_modified = false;
    delete row.is_system;
    result = parse(payload);
    expect(result.success).toBe(true);
    if (result.success)
      expect(result.data.exercises[0]).toMatchObject({
        is_system: true,
        is_modified: false
      });
    row.is_modified = 'false';
    expect(parse(payload).success).toBe(false);
  });

  it.each([
    '00:00',
    '23:59',
    '12:34:56',
    '07:45 Sáng • Đánh thức trao đổi chất',
    '04:15 Chiều'
  ])('accepts scheduled time %s', (time) => {
    const payload = fixture();
    first(payload.data, 'meals').scheduled_time = time;
    first(payload.data, 'mealTemplates').scheduled_time = time;
    expect(parse(payload).success).toBe(true);
  });

  it.each([
    '25:00',
    '12:60',
    '12:34:60',
    'noon',
    '',
    '13:00 Chiều',
    '09:99 Sáng • Invalid'
  ])('rejects invalid scheduled time %s', (time) => {
    const payload = fixture();
    first(payload.data, 'meals').scheduled_time = time;
    expect(parse(payload).success).toBe(false);
    const other = fixture();
    first(other.data, 'mealTemplates').scheduled_time = time;
    expect(parse(other).success).toBe(false);
  });

  const invalidCases: [string, (data: Record<string, unknown>) => void][] = [
    [
      'array instead of user',
      (d) => {
        d.user = [];
      }
    ],
    [
      'missing templates',
      (d) => {
        delete d.mealTemplates;
      }
    ],
    [
      'wrong collection type',
      (d) => {
        d.exercises = {};
      }
    ],
    [
      'null element',
      (d) => {
        (d.exercises as unknown[]).push(null);
      }
    ],
    [
      'duplicate IDs',
      (d) => {
        (d.exercises as unknown[]).push(first(d, 'exercises'));
      }
    ],
    [
      'invalid enum',
      (d) => {
        first(d, 'meals').status = 'EATEN';
      }
    ],
    [
      'invalid nested boolean',
      (d) => {
        first(d, 'exercises').is_system = 'true';
      }
    ],
    [
      'negative macros',
      (d) => {
        first(d, 'mealItems').protein = -1;
      }
    ],
    [
      'null numeric',
      (d) => {
        first(d, 'mealItems').fat = null;
      }
    ],
    [
      'non-finite number',
      (d) => {
        first(d, 'mealItems').carbs = Infinity;
      }
    ],
    [
      'invalid date',
      (d) => {
        first(d, 'meals').date = '2026-02-30';
      }
    ],
    [
      'invalid timestamp',
      (d) => {
        first(d, 'mealItems').logged_at = '2026-02-30T10:00:00Z';
      }
    ],
    [
      'invalid water date',
      (d) => {
        d.waterLogs = { '2026-13-01': 500 };
      }
    ],
    [
      'foreign owner',
      (d) => {
        first(d, 'weightLogs').user_id = 'another-user';
      }
    ],
    [
      'foreign template owner',
      (d) => {
        first(d, 'mealTemplates').user_id = 'another-user';
      }
    ],
    [
      'missing program',
      (d) => {
        first(d, 'workoutDays').program_id = 'missing';
      }
    ],
    [
      'missing exercise',
      (d) => {
        first(d, 'workoutExercises').exercise_id = 'missing';
      }
    ],
    [
      'invalid rep range',
      (d) => {
        first(d, 'workoutExercises').rep_range_min = 999;
      }
    ],
    [
      'missing meal',
      (d) => {
        first(d, 'mealItems').meal_id = 'missing';
      }
    ],
    [
      'missing template',
      (d) => {
        first(d, 'meals').template_id = 'missing';
      }
    ],
    [
      'missing food in complete backup',
      (d) => {
        first(d, 'mealItems').food_id = 'missing';
      }
    ],
    [
      'orphan set',
      (d) => {
        first(d, 'setHistory').session_id = 'missing';
      }
    ],
    [
      'set from another day',
      (d) => {
        first(d, 'setHistory').workout_exercise_id = 'we-pull-1';
      }
    ],
    [
      'foreign session owner',
      (d) => {
        first(d, 'workoutHistory').user_id = 'another-user';
      }
    ],
    [
      'session reversed time',
      (d) => {
        first(d, 'workoutHistory').end_time = '2026-11-19T10:00:00Z';
      }
    ],
    [
      'unfinished history',
      (d) => {
        first(d, 'workoutHistory').status = 'IN_PROGRESS';
      }
    ],
    [
      'orphan active sets',
      (d) => {
        d.activeSets = d.setHistory;
      }
    ],
    [
      'timer without session',
      (d) => {
        d.restTimerActive = true;
        d.restTimerEndsAt = 1795172460000;
      }
    ],
    [
      'inactive timer with deadline',
      (d) => {
        d.restTimerEndsAt = 1795172460000;
      }
    ]
  ];
  it.each(invalidCases)(
    'rejects %s without changing existing data',
    (_name, mutate) => {
      const payload = workoutFixture();
      mutate(payload.data);
      const before = useTrackerStore.getState();
      expect(parse(payload).success).toBe(false);
      expect(useTrackerStore.getState()).toBe(before);
    }
  );

  it.each([
    'null',
    '[]',
    '{',
    '{"app":"OTHER","schema_version":1}',
    '{"app":"PULSE","schema_version":2}'
  ])('rejects malformed envelope %s', (input) => {
    expect(validateImportPayload(input).success).toBe(false);
  });
});
