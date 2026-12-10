import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { argv } from 'node:process';
import { SEED_EXERCISE_NAMES } from '../src/features/workout/model/exercise-names.ts';

const output = argv[2];
if (!output)
  throw new Error(
    'Usage: node scripts/generate-supabase-exercise-seed.mjs <output.sql>'
  );

const imported = JSON.parse(
  await readFile(
    new URL(
      '../src/features/workout/data/free-exercise-db.json',
      import.meta.url
    ),
    'utf8'
  )
);
const migration = await readFile(
  new URL('../supabase/006_personal_tracker_state.sql', import.meta.url),
  'utf8'
);
const namespace = Buffer.from('a38a60db096643bc9b6025cc6a45cc172', 'hex');

function exerciseUuid(sourceId) {
  const hex = createHash('sha1')
    .update(namespace)
    .update(sourceId, 'utf8')
    .digest();
  hex[6] = (hex[6] & 0x0f) | 0x50;
  hex[8] = (hex[8] & 0x3f) | 0x80;
  const value = hex.subarray(0, 16).toString('hex');
  return [
    value.slice(0, 8),
    value.slice(8, 12),
    value.slice(12, 16),
    value.slice(16, 20),
    value.slice(20)
  ].join('-');
}

const literal = (value) => "'" + value.replaceAll("'", "''") + "'";
const rows = imported.map((exercise) => {
  const muscles = exercise.secondary_muscles.map(literal).join(',');
  const equipment = exercise.equipment ? literal(exercise.equipment) : 'null';
  return `(${literal(exerciseUuid(exercise.id))}, ${literal(exercise.name)}, ${literal(exercise.primary_muscle)}, array[${muscles}]::text[], ${equipment})`;
});
const names = Object.values(SEED_EXERCISE_NAMES).map((entry) => {
  const id =
    '00000000-0000-4000-8000-' + String(entry.seedNumber).padStart(12, '0');
  return `(${literal(id)}::uuid, ${literal(entry.previous)}, ${literal(entry.english)})`;
});

await writeFile(
  output,
  `${migration.trimEnd()}

begin;
insert into public.exercises (id, name, primary_muscle, secondary_muscles, equipment)
values
${rows.join(',\n')}
on conflict (id) do nothing;

update public.exercises e set name = seed.english
from (values
${names.join(',\n')}
) as seed(id, previous, english)
where e.id = seed.id and e.pt_id is null and e.name = seed.previous;
commit;

select count(*) as system_exercises from public.exercises where pt_id is null;
`
);
