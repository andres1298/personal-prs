# Workout UI

How a workout (blocks, lines, weights) is shown to athletes (`PlanView`) and coaches (the week view in the calendar). Both use the same block head and reps from `src/components/plan/block-stats.jsx`, and the same rules from `src/lib/workout-view.js` (tested in `scripts/test-workout-view.mjs`), so a change there changes both.

Two leading rules decide every choice:

- **WOD first**: the movements, reps and loads are the loudest thing on the screen. Labels, metadata and chrome stay quiet.
- **Readable when exhausted**: the athlete is dizzy, sweaty and has chalk on their fingers. Big numbers, big targets, one glance.

Design phone first, then check desktop.

## Block head

At most 2 rows:

1. **Kind**: small uppercase label in the block color (`--b`), e.g. `TABATA` or `BLOQUE A · EMOM`.
2. **Pills**: one row of tinted rectangular pills, in this order: rounds (`repeat`), time (`timer`), work (`bolt`, "on"), rest (`coffee`, "off" / "desc."). The coach view adds what athletes log (`pencil`, "anotan").

Pill style: 7px radius, background `color-mix(in srgb, var(--b) 16%, transparent)`, icon in the block color, value in bold, label small and muted. Pills and boxes are tinted surfaces (`--surface2` or a block-color mix); solid black or white boxes compete with the WOD.

Icons come from the app `Icon` component (Lucide-compatible line glyphs). When a new glyph is needed, copy the Lucide path (ISC license) into `src/components/ui/icon.jsx`.

## Lines

Each line is a row with three columns:

- **Reps** on the left: big, heavy, in the block color (`sets×reps` when there are sets), in the case the coach wrote them (`1000 m`). Reps longer than 4 characters (`21-15-9`) sit above the movement instead, so the name keeps its width, and they break only between words. A block whose lines have no short reps drops the column; inside a block, names stay aligned.
- **Movement** in the middle: the name in strong ink, then the detail and notes in small muted text.
- **Load** on the right: the athlete sees a weight button; the coach sees the prescription (`70 % de 1RM`). Consecutive coach rows of the same movement and volume that only change their percentage of the same base merge into one row (`50 / 60 / 70 % de 1RM`); a repeated line, a fixed weight or another base stays its own row, so the coach sees every set.

Units stay lowercase (`lb`, `% de 1RM`).

## Actions

- Action buttons are at least 56px tall; text links at least 44px.
- The primary action (Timer) is filled in the block color; the secondary action (Registrar, which unfolds the lines' weight and reps fields) is a soft surface button beside it in the same row.
- The block's result (`block-score.jsx`, rules in `src/lib/block-score.js`, tested in `scripts/test-block-score.mjs`) has its own full-width row under the buttons, in three steps, so the athlete always knows what to do and that it was saved:
  1. **Agregar**: a button named after the kind of result (`Agregar metros`, `Agregar tiempo`, `Agregar rondas`, `Agregar reps`, `Agregar calorías`, `Agregar peso`), tinted in the block color with a block-color outline.
  2. **Field**: tapping it opens the field for that kind (minutes : seconds for a time, Rondas + Reps for rounds, one number with its unit otherwise), focused, with Cancelar and Guardar (filled in the block color). Nothing is saved until Guardar; an invalid value shows what to fix and is not saved; a time over a For Time cap asks first. A failed save shows an alert and keeps the field open with what was typed.
  3. **Card**: the saved value, big, with a check in the block color and "Guardado" for a moment after saving, then "Editar". Tapping it opens the field again, which also offers "Quitar" (asks first).
- Tapping a weight opens `bar-sheet.jsx`. A barbell line (a weightlifting movement of the catalog, or a complex that starts with one) gets the Execute calculator (`WeightCard` + `LoadPanel`): one side of the bar, add plates by chip, remove by tapping a plate, editable lb, RM tabs and ±%. Any other line (dumbbells, kettlebells, weighted bodyweight) gets a plain weight: typed lb and ±2.5/5 steps, never rounded to plates.
- "Usar X lb hoy" is filled in the block color and stays at the bottom of the sheet. It logs that weight on the line, which then shows "Ajustado por ti · coach X lb". A failed save shows an alert and puts the last saved values back: what is on screen is what is saved.

## Coach week view

Day strip on top (each day previews the first movement of up to 4 blocks, then "+N más"; a block without lines shows its kind), the selected day below with blocks in one column and a left border in the block color. On the phone the strip compacts to day + dot.
