import { mkdir, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { log } from 'node:console';

const revision = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4';
const source = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${revision}/dist/exercises.json`;
const outputDirectory = new URL(
  '../src/features/workout/data/',
  import.meta.url
);
const categories = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting'
]);

// Equivalent entries already have stable IDs in the tracker.
const existingExercises = new Set([
  'Barbell_Bench_Press_-_Medium_Grip',
  'Smith_Machine_Incline_Bench_Press',
  'Butterfly',
  'Wide-Grip_Lat_Pulldown',
  'Seated_Cable_Rows',
  'Standing_Biceps_Cable_Curl',
  'Barbell_Squat',
  'Leg_Press',
  'Seated_Leg_Curl',
  'Romanian_Deadlift'
]);

const muscles = new Map(
  Object.entries({
    abdominals: 'Bụng',
    abductors: 'Cơ Dạng Hông',
    adductors: 'Cơ Khép Đùi',
    biceps: 'Bắp Tay Trước',
    calves: 'Bắp Chân',
    chest: 'Ngực',
    forearms: 'Cẳng Tay',
    glutes: 'Mông',
    hamstrings: 'Đùi Sau',
    lats: 'Xô',
    'lower back': 'Lưng Dưới',
    'middle back': 'Lưng Giữa',
    neck: 'Cổ',
    quadriceps: 'Đùi Trước',
    shoulders: 'Vai',
    traps: 'Cầu Vai',
    triceps: 'Tay Sau'
  })
);

const equipment = new Map(
  Object.entries({
    'body only': 'Trọng lượng cơ thể',
    machine: 'Máy',
    other: 'Thiết bị khác',
    kettlebells: 'Tạ ấm',
    dumbbell: 'Tạ đơn',
    cable: 'Dây cáp',
    barbell: 'Tạ đòn',
    bands: 'Dây kháng lực',
    'exercise ball': 'Bóng tập',
    'medicine ball': 'Bóng tạ',
    'e-z curl bar': 'Thanh EZ'
  })
);

function translate(labels, value, sourceId) {
  const label = labels.get(value);
  if (!label)
    throw new Error(`Unknown catalog label for ${sourceId}: ${value}`);
  return label;
}

const response = await globalThis.fetch(source, {
  signal: globalThis.AbortSignal.timeout(30_000)
});
if (!response.ok)
  throw new Error(`Could not download the catalog: HTTP ${response.status}`);
const sourceExercises = await response.json();
if (!Array.isArray(sourceExercises))
  throw new Error('Expected an array of exercises');

const ids = new Set();
const names = new Set();
const catalog = [];
for (const exercise of sourceExercises) {
  if (
    !categories.has(exercise.category) ||
    exercise.force === 'static' ||
    existingExercises.has(exercise.id)
  )
    continue;
  const { id, name } = exercise;
  if (
    typeof id !== 'string' ||
    !/^[A-Za-z0-9_-]+$/.test(id) ||
    typeof name !== 'string' ||
    !name.trim()
  ) {
    throw new Error('Exercise is missing a valid ID or name');
  }
  const nameKey = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (ids.has(id) || names.has(nameKey))
    throw new Error(`Duplicate catalog exercise: ${id}`);
  ids.add(id);
  names.add(nameKey);

  const [primary, ...otherPrimary] = exercise.primaryMuscles;
  const primaryMuscle = translate(muscles, primary, id);
  const secondaryMuscles = [
    ...new Set([...otherPrimary, ...exercise.secondaryMuscles])
  ]
    .filter((muscle) => muscle !== primary)
    .map((muscle) => translate(muscles, muscle, id));
  catalog.push({
    id: `ex-freedb-${id}`,
    name,
    primary_muscle: primaryMuscle,
    secondary_muscles: secondaryMuscles,
    ...(exercise.equipment === null
      ? {}
      : { equipment: translate(equipment, exercise.equipment, id) })
  });
}
if (!catalog.length)
  throw new Error('No exercises matched the import criteria');

await mkdir(outputDirectory, { recursive: true });
await writeFile(
  new URL('free-exercise-db.json', outputDirectory),
  '[\n' +
    catalog.map((exercise) => '  ' + JSON.stringify(exercise)).join(',\n') +
    '\n]\n'
);
log(
  `Imported ${catalog.length} of ${sourceExercises.length} exercises from Free Exercise DB (${revision}).`
);
