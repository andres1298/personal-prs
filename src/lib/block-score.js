// What the athlete types as a block's result, before it is saved: one draft of text fields per kind
// of result, read into the score the plan saves ({ value } or, for rounds, { value, reps }).

/** How each kind of result is asked for: the card's label and the noun of its "Agregar …" button. */
export const SCORE_KINDS = {
  time: { label: 'Tu tiempo', noun: 'tiempo' },
  rounds: { label: 'Tus rondas', noun: 'rondas' },
  reps: { label: 'Tus reps', noun: 'reps', unit: 'reps', inputMode: 'numeric' },
  calories: { label: 'Tus calorías', noun: 'calorías', unit: 'cal', inputMode: 'numeric' },
  distance: { label: 'Tus metros', noun: 'metros', unit: 'm', inputMode: 'numeric' },
  weight: { label: 'Tu peso', noun: 'peso', unit: 'lb', inputMode: 'decimal' },
};

const SCORE_ERRORS = {
  time: 'Escribe minutos y segundos; los segundos van de 0 a 59.',
  rounds: 'Escribe las rondas completas y las reps extra, en números enteros.',
  reps: 'Escribe las reps como un número entero mayor que 0.',
  calories: 'Escribe las calorías como un número entero mayor que 0.',
  distance: 'Escribe los metros como un número entero mayor que 0.',
  weight: 'Escribe el peso en lb, por ejemplo 95 o 92,5.',
};

// The same bounds the server checks a result against.
const MAX_VALUE = 360000;
const MAX_ROUNDS = 999;
const MAX_EXTRA_REPS = 9999;

/** The text fields that edit `score` (or start empty): { min, sec }, { rounds, reps } or { value }. */
export function scoreDraft(type, score) {
  if (type === 'time') {
    if (score?.value == null) return { min: '', sec: '' };
    const total = Math.round(score.value);
    return { min: String(Math.floor(total / 60)), sec: String(total % 60).padStart(2, '0') };
  }
  if (type === 'rounds') return { rounds: score ? String(score.value) : '', reps: score?.reps ? String(score.reps) : '' };
  return { value: score?.value == null ? '' : String(score.value) };
}

/** Whether nothing has been typed yet. */
export const isEmptyDraft = (draft) => Object.values(draft).every((text) => !String(text).trim());

const whole = (text, max) => (/^\d{1,6}$/.test(text) && Number(text) <= max ? Number(text) : NaN);

function readValue(type, text) {
  if (type === 'weight') {
    if (!/^\d{1,6}([.,]\d{1,3})?$/.test(text)) return NaN;
    const value = Number(text.replace(',', '.'));
    return value >= 0.5 && value <= MAX_VALUE ? value : NaN;
  }
  const value = whole(text, type === 'reps' ? MAX_EXTRA_REPS : MAX_VALUE);
  return value > 0 ? value : NaN;
}

/**
 * The score a draft describes: { score } when it can be saved (a time in seconds), { score: null }
 * when nothing was typed, or { error } with what to fix.
 */
export function readScoreDraft(type, draft) {
  if (isEmptyDraft(draft)) return { score: null };
  const invalid = { error: SCORE_ERRORS[type] };
  if (type === 'time') {
    const min = draft.min.trim();
    const sec = draft.sec.trim();
    if (!/^\d{0,3}$/.test(min) || !/^\d{0,2}$/.test(sec) || Number(sec || 0) > 59) return invalid;
    const total = Number(min || 0) * 60 + Number(sec || 0);
    return total > 0 ? { score: { value: total } } : invalid;
  }
  if (type === 'rounds') {
    // Either may be empty (zero), but not both zero: zero full rounds is valid while there are extra reps.
    const rounds = draft.rounds.trim() ? whole(draft.rounds.trim(), MAX_ROUNDS) : 0;
    const reps = draft.reps.trim() ? whole(draft.reps.trim(), MAX_EXTRA_REPS) : 0;
    if (Number.isNaN(rounds) || Number.isNaN(reps) || !(rounds || reps)) return invalid;
    return { score: { value: rounds, reps } };
  }
  const value = readValue(type, draft.value.trim());
  return Number.isNaN(value) ? invalid : { score: { value } };
}

/** Whether two scores are the same result, so saving one over the other changes nothing. */
export const sameScore = (a, b) => (a?.value ?? null) === (b?.value ?? null) && (a?.reps ?? 0) === (b?.reps ?? 0);
