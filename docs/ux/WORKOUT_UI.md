# Workout UI

How a workout (blocks, lines, weights) is shown to athletes (`PlanView`) and coaches (the week view in the calendar). Both use the same block head from `src/components/plan/block-stats.jsx`, so a change there changes both.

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

- **Reps** on the left: big, heavy, in the block color (`sets×reps` when there are sets).
- **Movement** in the middle: the name in strong ink, then the detail and notes in small muted text.
- **Load** on the right: the athlete sees a weight button; the coach sees the prescription (`70 % de 1RM`). Coach rows that differ only by load merge into one row (`50 / 60 / 70 %`).

Units stay lowercase (`lb`, `% de 1RM`).

## Actions

- Tap targets are at least 56px tall.
- The primary action (Timer) is filled in the block color; the secondary action (Registrar / Anotar …) is a soft surface button beside it in the same row.
- Tapping a weight opens the bar sheet (`bar-sheet.jsx`), which reuses the Execute calculator (`WeightCard` + `LoadPanel`): one side of the bar, add plates by chip, remove by tapping a plate, editable lb, RM tabs and ±%. "Usar X lb hoy" logs that weight on the line, and the line then shows "Ajustado por ti · coach X lb".

## Coach week view

Day strip on top (each day previews its first movements), the selected day below with blocks in one column and a left border in the block color. On the phone the strip compacts to day + dot.
