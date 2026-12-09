// The shared movement catalog. Keep it in step with BASE_CATALOG in src/lib/catalog.js.
// Lifts are loaded on a barbell; the other record sections carry no equipment. The WOD section is
// programming only (no records): each movement brings its equipment, the dumbbells or kettlebells
// a line starts with, or the unit a machine's target starts in.
const groups = [
  ['LIFT', 'Squats', 'WEIGHT', ['Back Squat', 'Front Squat', 'Overhead Squat']],
  ['LIFT', 'Cleans', 'WEIGHT', ['Clean', 'Hang Power Clean', 'Hang Squat Clean', 'Muscle Clean', 'Power Clean', 'Squat Clean']],
  ['LIFT', 'Presses', 'WEIGHT', ['Strict Press', 'Push Press', 'Bench Press']],
  ['LIFT', 'Jerks', 'WEIGHT', ['Push Jerk', 'Split Jerk', 'Clean & Jerk']],
  ['LIFT', 'Snatches', 'WEIGHT', ['Snatch', 'Power Snatch', 'Hang Power Snatch', 'Squat Snatch']],
  ['LIFT', 'Deadlifts', 'WEIGHT', ['Deadlift', 'Sumo Deadlift']],
  ['CARDIO', 'Run', 'TIME', ['400 m', '1 mile', '5 km']],
  ['CARDIO', 'Row', 'TIME', ['500 m Row', '2 km Row']],
  ['CARDIO', 'Bike', 'TIME', ['50 cal Bike']],
  ['BENCHMARK', 'Girls', 'TIME', ['Fran', 'Grace', 'Isabel', 'Helen', 'Diane']],
  ['BENCHMARK', 'Heroes', 'TIME', ['Murph', 'DT']],
  ['GYMNASTICS', 'Gymnastics', 'REPS', [
    'Pull-ups', 'Strict Pull-ups', 'Chest-to-Bar', 'Bar Muscle-Ups', 'Toes-to-Bar', 'Ring Muscle-Ups', 'Ring Dips',
    'Strict HSPU', 'Kipping HSPU', 'Double-Unders', 'Pistols',
  ]],
];

// [name, equipment, defaultCount | defaultTarget]
const wodGroups = [
  ['Mancuernas', [
    ['DB Snatch', 'DUMBBELL', 1], ['DB Clean & Jerk', 'DUMBBELL', 1], ['DB Thrusters', 'DUMBBELL', 2],
    ['DB Front Squats', 'DUMBBELL', 2], ['DB Push Press', 'DUMBBELL', 2], ['DB Box Step-overs', 'DUMBBELL', 2],
    ['DB Walking Lunges', 'DUMBBELL', 2], ['Devil Press', 'DUMBBELL', 2],
  ]],
  ['Kettlebells', [
    ['KB Swings', 'KETTLEBELL', 1], ['American KB Swings', 'KETTLEBELL', 1], ['Goblet Squats', 'KETTLEBELL', 1],
    ['KB Snatch', 'KETTLEBELL', 1], ['KB Deadlift', 'KETTLEBELL', 1], ['Turkish Get-up', 'KETTLEBELL', 1],
  ]],
  ['Chaleco', [
    ['Lunges con chaleco', 'VEST'], ['Pull-ups con chaleco', 'VEST'], ['Push-ups con chaleco', 'VEST'], ['Air Squats con chaleco', 'VEST'],
  ]],
  ['Máquinas', [
    ['Row', 'ROW', 'METERS'], ['Ski', 'SKI', 'CALORIES'], ['Bike', 'BIKE', 'CALORIES'], ['Air bike', 'AIRBIKE', 'CALORIES'],
  ]],
];

const slug = (name) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-');

const counted = new Set(['DUMBBELL', 'KETTLEBELL']);

export const movementCatalog = [
  ...groups.flatMap(([category, groupName, measurementType, names]) =>
    names.map((name) => ({
      id: slug(name), name, category, groupName, measurementType,
      equipment: category === 'LIFT' ? 'BARBELL' : 'NONE', defaultCount: null, defaultTarget: null,
    }))),
  ...wodGroups.flatMap(([groupName, moves]) =>
    moves.map(([name, equipment, preset]) => ({
      id: slug(name), name, category: 'WOD', groupName, measurementType: 'NONE', equipment,
      defaultCount: counted.has(equipment) ? preset : null,
      defaultTarget: counted.has(equipment) ? null : preset ?? null,
    }))),
];

// Interactive transaction: the default 5 s limit is too short for the full catalog over a remote DB.
export const seedTransactionOptions = { maxWait: 10_000, timeout: 120_000 };

export async function seedMovements(prisma) {
  await prisma.$transaction(async (tx) => {
    for (const movement of movementCatalog) {
      await tx.movement.upsert({ where: { id: movement.id }, create: movement, update: movement });
    }
  }, seedTransactionOptions);
}
