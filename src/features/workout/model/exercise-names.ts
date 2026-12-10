export const SEED_EXERCISE_NAMES = {
  'ex-bench': {
    seedNumber: 1,
    english: 'Barbell Bench Press',
    previous: 'Đẩy Ngực Ngang Tạ Đòn'
  },
  'ex-incline-smith': {
    seedNumber: 2,
    english: 'Smith Machine Incline Bench Press',
    previous: 'Đẩy Ngực Dốc Lên (Máy Smith)'
  },
  'ex-pec-deck': {
    seedNumber: 3,
    english: 'Pec Deck Fly',
    previous: 'Ép Ngực Máy'
  },
  'ex-lat-pulldown': {
    seedNumber: 4,
    english: 'Wide-Grip Lat Pulldown',
    previous: 'Kéo Xô Rộng Tay'
  },
  'ex-cable-row': {
    seedNumber: 5,
    english: 'Seated Cable Row',
    previous: 'Ngồi Kéo Cáp Tập Lưng'
  },
  'ex-cable-curl': {
    seedNumber: 6,
    english: 'Supinated Cable Curl',
    previous: 'Cuốn Cáp Cầm Ngửa'
  },
  'ex-tri-ext': {
    seedNumber: 7,
    english: 'Overhead Cable Triceps Extension',
    previous: 'Kéo Cáp Qua Đầu'
  },
  'ex-squat': {
    seedNumber: 8,
    english: 'Barbell Squat',
    previous: 'Gánh Tạ (Squat)'
  },
  'ex-leg-press': {
    seedNumber: 9,
    english: 'Leg Press',
    previous: 'Máy Đạp Đùi (Leg Press)'
  },
  'ex-leg-curl': {
    seedNumber: 10,
    english: 'Seated Leg Curl',
    previous: 'Ngồi Cuốn Đùi Sau'
  },
  'ex-rdl': {
    seedNumber: 11,
    english: 'Romanian Deadlift',
    previous: 'Romanian Deadlift (RDL)'
  },
  'ex-ohp': {
    seedNumber: 12,
    english: 'Dumbbell Overhead Press',
    previous: 'Đẩy Tạ Đơn Qua Đầu'
  },
  'ex-lat-raise': {
    seedNumber: 13,
    english: 'Cable Lateral Raise',
    previous: 'Kéo Cáp Dang Vai'
  },
  'ex-calf-raise': {
    seedNumber: 14,
    english: 'Machine Calf Raise',
    previous: 'Nhón Gót (Calf Raise)'
  }
} as const;

// The Supabase seed in 002_migration.sql assigns the same exercises stable UUIDs.
const namesById = new Map(
  Object.entries(SEED_EXERCISE_NAMES).flatMap(([localId, names]) => {
    const cloudId =
      '00000000-0000-4000-8000-' + String(names.seedNumber).padStart(12, '0');
    return [
      [localId, names],
      [cloudId, names]
    ] as const;
  })
);

export function getEnglishExerciseName(id: string, name: string) {
  const seed = namesById.get(id);
  return seed && name === seed.previous ? seed.english : name;
}

export function getExerciseSearchAlias(id: string, name: string) {
  const seed = namesById.get(id);
  return seed && name === seed.english ? seed.previous : '';
}
