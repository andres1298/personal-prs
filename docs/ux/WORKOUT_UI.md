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

- **Reps** on the left: big, heavy, in the block color (`sets×reps` when there are sets), in the case the coach wrote them (`1000 m`). Reps longer than 4 characters (`21-15-9`) sit above the movement instead, so the name keeps its width, and they break only between words. A block whose lines have no short reps drops the column; inside a block every reps cell takes the width of the widest one (`useRepsColumn`), so names stay aligned.
- **Movement** in the middle: the name in strong ink, then the detail and notes in small muted text. Names wrap only between words, never at a hyphen (`Step-overs`); a single word longer than the whole line (a pasted link) breaks inside as a last resort, so nothing scrolls sideways (`Words`, `.word`). On a small phone the athlete's name is a little smaller (16–20 px), and when it would be left narrower than 64 px the weight moves under it, to the right. "anotan peso" never breaks inside a word.
- **Load** on the right: the athlete sees a weight button; the coach sees the prescription (`70 % de 1RM`). Consecutive coach rows of the same movement and volume that only change their percentage of the same base merge into one row (`50 / 60 / 70 % de 1RM`); a repeated line, a fixed weight or another base stays its own row, so the coach sees every set.

Units stay lowercase (`lb`, `% de 1RM`).

## Equipment

Each catalog movement carries its equipment (`moveInfo(move).equipment`); a line never picks one. Each variant is its own movement (`DB Box Step-overs`, `KB Swings`, `Lunges con chaleco`, `Row`). Lifts are on a barbell, the other record sections have none, and the programming-only **WOD** section (no records: not in Records, Execute, quick upload or the record form, even when a movement is asked for by name) holds dumbbells, kettlebells, vest and machines. A coach's own movement declares its equipment when it is created: a Lift is loaded (barbell, dumbbells, kettlebells or vest, never a machine), and Cardio starts without equipment (a run is not a machine). Free text and complexes keep the plain weight fields and never carry a count or a target.

The server enforces the equipment of every movement it knows (shared ones and the coach's own): only dumbbells and kettlebells carry a count, only machines a target, and a machine line logs no weight. Lines of a movement it no longer knows save as they were.

| Equipment | Coach line | Coach week | Athlete plan |
| --- | --- | --- | --- |
| Barbell | lb or % de 1RM | `70 % de 1RM` | weight button, plate calculator |
| Dumbbells / kettlebells | `1×` / `2×` (default from the movement) and lb per unit for men / women; no % | glyph over `2 × 50 / 35 lb` (`1 ×` always shown) | tile: glyph over `2×50 lb`; a button only when the line is logged |
| Vest | lb for men / women | glyph over `20 / 14 lb` | display-only tile |
| Machine (row, ski, bike, air bike) | target for men / women in cal, m or time (m:ss); no reps, no load | the target in the reps column | the target in the reps column, glyph beside the name |

- **A machine's target is reps**: it goes in the reps column like `10` or `15`, with its unit small under the number (`20` over `cal`; a time reads `2:00` with no unit). With sets they are said once, with the men's value: `3×2:00` over `/ 1:45`.
- **Writing a target**: calories and meters are whole numbers (`20.5` is refused, never read as `205`). A time is m:ss (`1:5` reads back as `1:05`) or a bare number of minutes, and the field says how it read it while typing (`= 45:00 (minutos)`). A value out of range stays in the field, outlined in red with the range under it (`Entre 1 y 999 cal`), and the session does not save until it is fixed. Reps typed before picking a machine become its target, even when they do not fit it. Reps that are not one number (`21-15-9`) are not guessed into a target: the empty target says "Una máquina usa una meta: escribe cal, m o tiempo (las reps eran «21-15-9»)", takes the keyboard when the machine was chosen from the suggestions, and the session does not save until a target is written or the movement changes.
- **Writing a weight or a percentage**: the field keeps what is typed (`22.` on the way to `22.5`, a comma for a point). A weight goes from 1 to 2000 lb and a percentage from 1 to 200 %; anything else (`0`, `99999`, `abc`) is outlined in red with the range under the fields, and saving names the line ("El peso de «DB Thrusters» debe ser un número entre 1 y 2000 lb"). An empty field is no load.
- **Changing the movement** keeps a fixed weight only within the same equipment: a barbell's `135` never becomes `2 × 135 lb`, and dumbbells' `50 / 35` never land on a barbell. Free text in between (a name being retyped) changes nothing, so fixing a typo keeps the count and the weight.
- **Coach editor controls**: `1×` / `2×` and the target's unit button are at least 44 px. On a phone, `1×` / `2×` take their own line above the two weights, and the target drops its "Meta" tag, so `22.5` and `1000` show whole. A machine line has no "Anota peso y reps" switch.
- **Divisions**: the coach week always shows both, the women's value second, smaller and muted: `20` over `/ 15 cal`, `50 / 35 lb`. The athlete sees only their division; without one, both.
- **Logging dumbbells and kettlebells**: only when the coach turned on "Anota peso y reps". The tile opens a sheet with one drawing per unit and a grid of fixed standard weights (dumbbells 5–100 lb by 5; kettlebells 18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106 lb). The coach's weight is preselected and marked "coach", and added to the grid when it is not standard. No typing, no ±2.5. "Usar 2×50 lb hoy" logs the weight per unit, and the line shows "Ajustado por ti · coach 50 lb". The server accepts only the line's own list (dumbbells for a dumbbell line, kettlebells for a kettlebell line), the coach's, or one already saved. The log row then asks only for reps. A line whose movement the athlete's catalog no longer has still reads as dumbbells or kettlebells from its count and offers both lists, which the server then accepts. Results show the count: `2 × 45 lb × 10 reps`. A dumbbell, kettlebell or vest weight is never offered as a lift's record, even on a Lift movement.
- A vest is never tapped; neither is a dumbbell or kettlebell line the athlete does not log.
- Glyphs (`src/components/ui/icon.jsx`): `dumbbell`, `dumbbellPair`, `kettlebell`, `kettlebellPair`, `vest`, `rower`, `skiErg`, `bike`, `airBike`. Two units use the pair glyph. They take the block color (`--glyph`); in the light theme it is darkened (`--glyph-mix: 66%`) so every block color keeps at least 3:1 against its tile.

## Actions

- Action buttons are at least 56px tall; text links at least 44px.
- The primary action (Timer) is filled in the block color; the secondary action (Registrar, which unfolds the lines' weight and reps fields) is a soft surface button beside it in the same row. A logged dumbbell or kettlebell line has no weight field there: its weight is picked from the tile (see Equipment).
- The block's result (`block-score.jsx`, rules in `src/lib/block-score.js`, tested in `scripts/test-block-score.mjs`) has its own full-width row under the buttons, in three steps, so the athlete always knows what to do and that it was saved:
  1. **Agregar**: a button named after the kind of result (`Agregar metros`, `Agregar tiempo`, `Agregar rondas`, `Agregar reps`, `Agregar calorías`, `Agregar peso`), tinted in the block color with a block-color outline.
  2. **Field**: tapping it opens the field for that kind (minutes : seconds for a time, Rondas + Reps for rounds, one number with its unit otherwise), focused, with Cancelar and Guardar (filled in the block color). Nothing is saved until Guardar; an invalid value shows what to fix and is not saved; a time over a For Time cap asks first. A failed save shows an alert and keeps the field open with what was typed.
  3. **Card**: the saved value, big, with a check in the block color and "Guardado" for a moment after saving, then "Editar". Tapping it opens the field again, which also offers "Quitar" (asks first).
- Tapping a weight opens `bar-sheet.jsx`. A barbell line (a movement done with a barbell, or a complex that starts with one) gets the Execute calculator (`WeightCard` + `LoadPanel`): one side of the bar, add plates by chip, remove by tapping a plate, editable lb, RM tabs and ±%. A logged dumbbell or kettlebell line gets the standard weights (see Equipment). A free-text line gets a plain weight: typed lb and ±2.5/5 steps, never rounded to plates.
- "Usar X lb hoy" is filled in the block color and stays at the bottom of the sheet. It logs that weight on the line, which then shows "Ajustado por ti · coach X lb". A failed save shows an alert and puts the last saved values back: what is on screen is what is saved.

## Coach week view

Day strip on top (each day previews the first movement of up to 4 blocks, then "+N más"; a block without lines shows its kind), the selected day below with blocks in one column and a left border in the block color. On the phone the strip compacts to day + dot. A logged line says "anotan peso" under its name, at every width.
