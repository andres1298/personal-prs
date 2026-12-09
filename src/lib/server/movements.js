import 'server-only';
import { randomUUID } from 'node:crypto';
import { getPrisma } from './prisma.js';
import { activeCoachIds } from './coaching.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_CUSTOM_MOVEMENTS = 30;
export const MOVEMENT_NAME_MAX = 40;
export const GROUP_NAME_MAX = 24;
const CUSTOM_GROUP = 'Custom';
const CATEGORY_TYPES = { LIFT: 'WEIGHT', CARDIO: 'TIME', BENCHMARK: 'TIME', GYMNASTICS: 'REPS', WOD: 'NONE' };
// The API speaks lowercase equipment keys ('dumbbell') and target units ('cal'); the database its enums.
const EQUIPMENT = ['none', 'barbell', 'dumbbell', 'kettlebell', 'vest', 'row', 'ski', 'bike', 'airbike'];
const COUNTED = ['dumbbell', 'kettlebell'];
const MACHINES = ['row', 'ski', 'bike', 'airbike'];
// A lift's record is a weight, so it is always loaded and never a machine.
const LIFT_EQUIPMENT = ['barbell', 'dumbbell', 'kettlebell', 'vest'];
const TARGET_UNITS = { cal: 'CALORIES', m: 'METERS', time: 'TIME' };
const TARGET_KEYS = Object.fromEntries(Object.entries(TARGET_UNITS).map(([key, unit]) => [unit, key]));

export class MovementInputError extends Error {}
export class MovementNotFoundError extends Error {}
export class MovementForbiddenError extends Error {}
export class MovementConflictError extends Error {}
export class MovementConfirmationError extends Error {
  constructor(recordCount) {
    super('Deleting this movement also deletes its records.');
    this.recordCount = recordCount;
  }
}

function requireProfileId(profileId) {
  if (typeof profileId !== 'string' || !uuidPattern.test(profileId)) {
    throw new Error('A verified Auth user ID is required.');
  }
  return profileId.toLowerCase();
}

// A lift is always loaded: one stored without equipment (created before it existed, or by an older
// deployment while the column took its default) is on a barbell.
const equipmentKey = (movement) => (movement.category === 'LIFT' && (!movement.equipment || movement.equipment === 'NONE') ? 'barbell'
  : movement.equipment ? movement.equipment.toLowerCase() : 'none');

function movementDto(movement, profileId) {
  return {
    id: movement.id,
    name: movement.name,
    category: movement.category,
    groupName: movement.groupName,
    measurementType: movement.measurementType,
    equipment: equipmentKey(movement),
    defaultCount: movement.defaultCount ?? null,
    defaultTarget: TARGET_KEYS[movement.defaultTarget] ?? null,
    custom: movement.ownerId === profileId,
    // Created by the member's coach: usable like a shared movement, but not theirs to delete or turn off.
    fromCoach: movement.ownerId !== null && movement.ownerId !== profileId,
    hidden: (movement.hiddenBy?.length ?? 0) > 0,
  };
}

function validatedName(value, max = MOVEMENT_NAME_MAX) {
  if (typeof value !== 'string') throw new MovementInputError('Name must be text.');
  const name = value.replace(/\s+/g, ' ').trim();
  // eslint-disable-next-line no-control-regex
  if (!name || name.length > max || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new MovementInputError(`Name must have 1 to ${max} printable characters.`);
  }
  return name;
}

// The category decides the measurement type. Older clients send only the measurement type,
// which keeps its previous category: weight is a lift and time a benchmark.
function validatedKind(input) {
  const { category, measurementType } = input;
  if (category === undefined) {
    if (measurementType !== 'WEIGHT' && measurementType !== 'TIME') {
      throw new MovementInputError('Measurement type must be WEIGHT or TIME.');
    }
    return { category: measurementType === 'WEIGHT' ? 'LIFT' : 'BENCHMARK', measurementType };
  }
  if (!Object.hasOwn(CATEGORY_TYPES, category)) throw new MovementInputError('Category must be LIFT, CARDIO, BENCHMARK, GYMNASTICS or WOD.');
  if (measurementType !== undefined && measurementType !== CATEGORY_TYPES[category]) {
    throw new MovementInputError('The measurement type does not match the category.');
  }
  return { category, measurementType: CATEGORY_TYPES[category] };
}

// What the movement is done with. Without one, a lift is on a barbell and anything else has none;
// a lift is always loaded (barbell, dumbbells, kettlebells or a vest).
// Dumbbells and kettlebells start with one or two units (one by default) and machines with a target
// unit (calories by default); other equipment keeps neither.
function validatedEquipment(input, category) {
  const equipment = input.equipment ?? (category === 'LIFT' ? 'barbell' : 'none');
  if (!EQUIPMENT.includes(equipment)) throw new MovementInputError('Unknown equipment.');
  if (category === 'LIFT' && !LIFT_EQUIPMENT.includes(equipment)) throw new MovementInputError('A lift is done with a barbell, dumbbells, kettlebells or a vest.');
  const count = input.defaultCount ?? null;
  const target = input.defaultTarget ?? null;
  if (count !== null && (!COUNTED.includes(equipment) || (count !== 1 && count !== 2))) {
    throw new MovementInputError('Only dumbbells and kettlebells start with one or two units.');
  }
  if (target !== null && (!MACHINES.includes(equipment) || !Object.hasOwn(TARGET_UNITS, target))) {
    throw new MovementInputError('Only machines start with a target unit: cal, m or time.');
  }
  return {
    equipment: equipment.toUpperCase(),
    defaultCount: COUNTED.includes(equipment) ? count ?? 1 : null,
    defaultTarget: MACHINES.includes(equipment) ? TARGET_UNITS[target ?? 'cal'] : null,
  };
}

/**
 * What each named movement is done with, among the ones a coach programs from (shared ones and the
 * coach's own): a function from a name (any case) to its equipment key, undefined for a name it does
 * not find. It feeds checkLineEquipment and checkLoggedWeights.
 */
export async function equipmentLookup(coachId, names, db = getPrisma()) {
  const unique = [...new Set(names.filter((name) => typeof name === 'string' && name))];
  if (!unique.length) return () => undefined;
  const movements = await db.movement.findMany({
    where: { name: { in: unique, mode: 'insensitive' }, OR: [{ ownerId: null }, { ownerId: coachId }] },
    select: { name: true, ownerId: true, category: true, equipment: true },
  });
  // The coach's own movement wins over a shared one of the same name.
  const sorted = [...movements].sort((a, b) => Number(a.ownerId !== null) - Number(b.ownerId !== null));
  const byName = new Map(sorted.map((movement) => [movement.name.toLowerCase(), equipmentKey(movement)]));
  return (name) => byName.get(String(name).toLowerCase());
}

// Shared movements, the member's own and the ones their coach created, each flagged with the
// member's hidden state. A name the member already uses wins over the coach's movement of the same name.
export async function listMovements(authUserId) {
  const profileId = requireProfileId(authUserId);
  const prisma = getPrisma();
  const coachIds = await activeCoachIds(profileId, prisma);
  const movements = await prisma.movement.findMany({
    where: { OR: [{ ownerId: null }, { ownerId: { in: [profileId, ...coachIds] } }] },
    include: { hiddenBy: { where: { profileId }, select: { profileId: true } } },
    orderBy: [{ category: 'asc' }, { groupName: 'asc' }, { name: 'asc' }],
  });
  const taken = new Set(movements.filter((movement) => movement.ownerId === null || movement.ownerId === profileId).map((movement) => movement.name.toLowerCase()));
  return movements
    .filter((movement) => movement.ownerId === null || movement.ownerId === profileId || !taken.has(movement.name.toLowerCase()))
    .map((movement) => movementDto(movement, profileId));
}

export async function createMovement(authUserId, input) {
  const profileId = requireProfileId(authUserId);
  if (!input || typeof input !== 'object') throw new MovementInputError('Movement input is required.');
  const name = validatedName(input.name);
  const { category, measurementType } = validatedKind(input);
  const gear = validatedEquipment(input, category);
  const requestedGroup = input.groupName === undefined ? null : validatedName(input.groupName, GROUP_NAME_MAX);
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (await tx.movement.count({ where: { ownerId: profileId } }) >= MAX_CUSTOM_MOVEMENTS) {
        throw new MovementInputError(`At most ${MAX_CUSTOM_MOVEMENTS} custom movements are allowed.`);
      }
      const duplicate = await tx.movement.findFirst({
        where: { name: { equals: name, mode: 'insensitive' }, OR: [{ ownerId: null }, { ownerId: profileId }] },
        select: { id: true },
      });
      if (duplicate) throw new MovementConflictError('A movement with this name already exists.');
      // A group that already exists in the category keeps its spelling, so "squats" joins "Squats".
      const existingGroup = requestedGroup && await tx.movement.findFirst({
        where: { category, groupName: { equals: requestedGroup, mode: 'insensitive' }, OR: [{ ownerId: null }, { ownerId: profileId }] },
        select: { groupName: true },
      });
      const movement = await tx.movement.create({
        data: {
          id: randomUUID(), name, ownerId: profileId, measurementType, category, ...gear,
          groupName: existingGroup?.groupName ?? requestedGroup ?? CUSTOM_GROUP,
        },
      });
      return movementDto(movement, profileId);
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    // P2002: unique name; P2034: a concurrent save touched the same rows.
    if (error?.code === 'P2002' || error?.code === 'P2034') throw new MovementConflictError('A movement with this name already exists.');
    throw error;
  }
}

async function findVisibleMovement(db, profileId, movementId) {
  if (typeof movementId !== 'string' || movementId.length > 100) throw new MovementNotFoundError('Unknown movement.');
  const movement = await db.movement.findUnique({ where: { id: movementId }, select: { id: true, ownerId: true } });
  if (!movement || (movement.ownerId !== null && movement.ownerId !== profileId)) throw new MovementNotFoundError('Unknown movement.');
  return movement;
}

// Turning a shared movement off is personal: history stays and other members are unaffected.
export async function setMovementHidden(authUserId, movementId, hidden) {
  const profileId = requireProfileId(authUserId);
  const prisma = getPrisma();
  const movement = await findVisibleMovement(prisma, profileId, movementId);
  if (movement.ownerId !== null) throw new MovementInputError('Own movements are deleted, not hidden.');
  if (hidden) {
    await prisma.hiddenMovement.upsert({
      where: { profileId_movementId: { profileId, movementId } }, create: { profileId, movementId }, update: {},
    });
  } else {
    await prisma.hiddenMovement.deleteMany({ where: { profileId, movementId } });
  }
}

// Only the owner can delete a movement, never a shared one. A movement with records needs
// explicit confirmation, and then the records go with it in the same transaction.
export async function deleteMovement(authUserId, movementId, confirmed = false) {
  const profileId = requireProfileId(authUserId);
  return getPrisma().$transaction(async (tx) => {
    const movement = await findVisibleMovement(tx, profileId, movementId);
    if (movement.ownerId !== profileId) throw new MovementForbiddenError('Shared movements cannot be deleted.');
    const recordCount = await tx.personalRecord.count({ where: { profileId, movementId } });
    if (recordCount > 0 && confirmed !== true) throw new MovementConfirmationError(recordCount);
    await tx.personalRecord.deleteMany({ where: { profileId, movementId } });
    await tx.movement.delete({ where: { id: movementId } });
    return { deletedRecords: recordCount };
  });
}
