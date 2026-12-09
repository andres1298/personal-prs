# Coaching

A coach programs training for their athletes, one to one or by group. Athletes follow it on their phone in the **Plan** tab; the coach works in `/coach`, laid out for a desktop browser and usable on a phone. Payments are out of scope.

## Roles and access

Each role opens on its own home. A coach who opens the app lands in `/coach`; **Mi entrenamiento** there opens their personal app (`/app?personal=1`), and **Ajustes → Modo coach** leads back. An athlete who follows a coach opens on the **Plan** tab, and going back returns to it. Everyone else opens on Execute as before.

- **Coach** is a role an administrator grants per member in **Ajustes → Administración → Usuarios** (`Profile.coachSince`). A coach is still a regular member with their own PRs. Removing the role keeps their athletes, groups and sessions, and their codes stop working until it is granted again.
- **Athlete** is any member linked to a coach (`CoachAthlete` with `endedAt` null). In this version an athlete follows one coach at a time; the model allows several, and only `acceptJoin` enforces the limit.
- Every coach route goes through `route({ coach: true })` in `src/lib/server/api.js`, and every read of an athlete's data through `assertCoachOf`. The acting user always comes from the verified session.

What a coach can read while the link is active: the athlete's PRs (read-only) and what the athlete logged or commented on the coach's sessions. When the link ends, by the athlete leaving or the coach removing them, the coach loses that access and keeps only a history row (name and dates). The athlete keeps their records and every session they logged.

Athletes in the same group never see each other's results or comments.

## Joining

- **Group code**: each group has a reusable 8-character code and a link (`/join/<code>`). The coach can replace it; the old one stops working.
- **Personal link**: single use, expires after 7 days, optionally adds the person to a group. Only the SHA-256 hash of its token is stored, so the link is shown once.

Both work for people with or without an account: a signed-out visitor is asked to sign in or register, and the invitation resumes afterwards on the same device. Athletes can also type a code in **Ajustes → Coach**, and leave the plan from there.

## Sessions

One session per day and target (a group or one athlete), on any date, past ones included. A session is a draft until published; athletes see every published day, future ones too.

`TrainingSession.content` is JSON validated by `normalizeContent` in `src/lib/training.js`:

- **Blocks** have a title, notes (for example "RPE 8") and an optional score the athlete records: time, rounds + reps, repetitions, calories, meters or weight. The lowest time wins; every other score is higher is better.
- A block can carry a **timer** (AMRAP, EMOM, For Time or Tabata with its times and rounds, a timer-engine config). The coach adds a WOD by its kind, so the clock comes configured, and any block can have one. The athlete starts exactly that configuration on the app's timer from the block's header. A block has one color: its timer's when it has one, otherwise its first movement's family, and neutral for text.
- **Lines** have a movement from the catalog or free text, sets, reps, a load and whether the athlete logs weight and reps. The coach decides per line; lines that are not logged are informative. The movement's equipment decides the fields: dumbbell and kettlebell lines carry `count` (1 or 2) and a weight per unit, machine lines a `target` ({ unit: cal, m or time, value, women? }) instead of reps and load, and they log no weight. The server checks both against the movement's equipment whenever it knows the movement. See [WORKOUT_UI.md](ux/WORKOUT_UI.md).
- A **complex** is a line whose `parts` list its movements in order with their reps ("1 Clean + 2 Split Jerk"). It has no record of its own, so its percentage is of one of its movements' records, or the coach creates it as a movement so athletes keep its record.
- A fixed weight can be one for everyone or one for men and one for women (`load.value` and `load.women`). Each member picks **Chicos** or **Chicas** when signing up (`Profile.division`, editable in Ajustes) and sees only their weight; until they pick, they see both and a reminder.
- **Loads**: none, a weight in lb, a percentage, or a maximum of the day. A percentage is of the athlete's 1RM, 3RM or 5RM of the line's movement or of another movement (a pull at 110 % of the clean), or of the weight logged earlier that day on another line (back-off sets after a heavy single). Loads resolve on the athlete's device from their own records and round to 5 lb.

Movements the coach creates are shared with their athletes, who can keep records on them; this is how a complex gets its own 1RM.

Results live in `SessionLog.results`, also JSON. They are keyed by line and block id and are never rewritten when the coach edits the session: the coach is warned and the athlete's log stays as written. A session with results cannot be deleted. When a logged weight beats the athlete's record for 1, 3 or 5 reps, the app offers to save it as a new PR; it is never saved silently.

Each session has a private comment thread per athlete. New coach comments and an unfinished session for today mark the Plan tab; the coach's Actividad lists completions and athlete comments of the last 14 days.

## Calendar

The coach's calendar shows one target at a time, by **Semana** (the default) or **Mes**; the chosen view is remembered on the device. The week view shows the seven days (on wide screens with a preview of each block, on phones with a mark on programmed days) and under them the selected day, block by block: format, movements, reps, loads and notes. **Editar día** or **Programar día** opens the editor. Copying and pasting belongs to the month view. Opening a day edits it on a full page with a second view for results. **Previsualizar** shows the day as the athlete's phone would, with the loads of the chosen athlete and including changes not saved yet; it sits beside the form on a wide screen and replaces it on a narrow one. The day reads as a list of line summaries and one line is edited at a time: the movement is picked in two steps, a category first (each lift family, a complex, cardio, benchmarks, gymnastics or free text) and then one of its movements, or searched by name across the catalog. The rest of the form appears once the line has a movement. The load, its base and the block's score are chosen with buttons; a new line starts as a percentage and "Sin carga" is the last option. Movements that are not lifted carry no load. Days and whole weeks can be copied and pasted; a pasted copy keeps the source's draft or published state and gets fresh ids.

## Progress

**Progreso** is the coach's analysis page, apart from the calendar. It reads `/api/coach/stats` (current athletes, published sessions and their logs for a period; no records) and derives everything with the pure functions of `src/lib/coach-stats.js`:

- Compliance: overall, per week and per athlete, with each athlete's current streak. A session counts for an athlete when it targets them or one of their current groups, from the day they joined; group membership history is not kept.
- Who completed each of the last 21 days.
- Statistics per session: how many finished it and, for each line or score athletes logged, the best, the average and every athlete's value (the best time is the lowest), plus what each person wrote down.
- The heaviest load each athlete logged per movement, or one athlete's logged weights over time.
- Athletes who need attention: two or more due sessions in a row not done, or under half completed.

Chips narrow every panel to a group or one athlete. Cards in a row share its height and charts fill what is left. Charts use Chart.js with the app's tokens and animate in unless the device asks for reduced motion.

## Not in this version

Reusable templates and programs, training cycles and a long-range view, changing a group session for one athlete, a coach-set training max, kilograms, several sessions per day, peer leaderboards, video, push or email notifications, QR codes and payments.

## Verification

`scripts/test-training.mjs` covers the session format, load resolution, record candidates and dates; `scripts/test-coaching-routes.mjs` the route wrapper; `scripts/test-coach-stats.mjs` the progress calculations; `scripts/test-coaching-db.mjs` the whole flow against a disposable database (see [PRISMA.md](PRISMA.md)).
