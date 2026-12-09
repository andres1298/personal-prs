'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { bestRecord, moveInfo, parseValue, today } from '../../lib/catalog';
import { addDays, DIVISIONS, emptyResults, itemName, loadText, recordCandidate, resolveLoad, weekDays, weekStart } from '../../lib/training';
import { useAlert } from '../ui/alert';
import Icon from '../ui/icon';
import Skeleton, { Loading } from '../ui/skeleton';
import { BellButton, NoticeSheet } from '../notifications';
import { useTimer } from '../timer/timer-provider';
import { TEMPLATES } from '../timer/timer-views';
import BarSheet from './bar-sheet';
import BlockScore from './block-score';
import { BlockHead, useRepsColumn, Volume, Words } from './block-stats';
import { canLogLoad, divisionWeight, equipmentIcon, hasRepsColumn, isBarbellLine, lineEquipment, lineVolume } from '../../lib/workout-view';

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
/**
 * One color per block, taken from what it is: its timer's (AMRAP green, EMOM cyan…) when it has
 * one, otherwise its first movement's family (Squats pink, Cleans blue…), and neutral for text.
 */
export function blockColor(block) {
  if (block.timer) return TEMPLATES[block.timer.type].color;
  const first = block.items.find((item) => item.movement || item.parts?.length);
  const move = first?.movement ?? first?.parts?.[0]?.movement;
  return (move && moveInfo(move).group.color) || '--b-gray';
}

const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'short', day: 'numeric', month: 'short' });
const clock = (value) => new Date(value).toLocaleString('es-CR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const fieldText = (value) => (value == null ? '' : String(value));
const NOTICE_LIMIT = 30;

/**
 * The coach's comments across the loaded weeks, newest first, for the bell. The last `unread`
 * comments of each session's thread are the new ones; the athlete's own never count, and the
 * coach's own programming has no thread.
 */
function coachNotices(sessions, userId) {
  const notices = sessions.filter((session) => !session.own).flatMap((session) => {
    const theirs = session.comments.filter((comment) => comment.authorId !== userId);
    return theirs.map((comment, index) => ({ comment, session, unread: index >= theirs.length - session.unread }));
  });
  return notices.sort((a, b) => new Date(b.comment.createdAt) - new Date(a.comment.createdAt)).slice(0, NOTICE_LIMIT);
}

/**
 * The athlete's programming: a week strip and the session of the chosen day. `recordsReady` says the
 * records have arrived (or a copy of them was on the device), so a load missing its PR really is missing.
 */
export default function PlanView({ plan, records, settings, recordsReady = true, userId, active, onAddRecord, onSaveRecord }) {
  const [selected, setSelected] = useState(today());
  const monday = weekStart(selected);
  const byDate = useMemo(() => {
    const map = new Map();
    for (const session of plan.sessions) map.set(session.date, [...(map.get(session.date) ?? []), session]);
    return map;
  }, [plan.sessions]);
  const sessions = byDate.get(selected) ?? [];
  // A day the server has not answered for yet is still loading, not empty.
  const answered = Boolean(plan.covered) && selected >= plan.covered.from && selected <= plan.covered.to;
  const move = (weeks) => setSelected((current) => addDays(current, 7 * weeks));
  const now = today();
  const [noticesOpen, setNoticesOpen] = useState(false);
  // The thread a notice asked for: its day is selected and the thread scrolled into view.
  const [threadFocus, setThreadFocus] = useState(null); // { id, key }
  const notices = useMemo(() => coachNotices(plan.sessions, userId), [plan.sessions, userId]);
  const unread = plan.sessions.reduce((sum, session) => sum + (session.own ? 0 : session.unread), 0);
  const coachName = plan.coach?.name || 'Tu coach';
  function openNotice({ session }) {
    setNoticesOpen(false);
    setSelected(session.date);
    setThreadFocus({ id: session.id, key: Date.now() });
  }

  return <>
    {/* The week is the first thing on screen; the tab bar already says this is the plan. */}
    <h1 className="visually-hidden">Plan</h1>
    {plan.error && <div className="banner warn" role="alert"><span>{plan.error}</span><button type="button" className="pill-btn" onClick={plan.reload}>Reintentar</button></div>}
    <nav className="week-strip top" aria-label="Semana">
      <button type="button" className="week-arrow" aria-label="Semana anterior" disabled={addDays(monday, -1) < plan.range.from} onClick={() => move(-1)}>
        <Icon name="chevronLeft" weight={2.6} />
      </button>
      {weekDays(monday).map((date, index) => {
        const day = byDate.get(date) ?? [];
        const done = day.length > 0 && day.every((session) => session.completedAt);
        return <button type="button" key={date} className="week-day" aria-pressed={date === selected} data-today={date === now}
          aria-label={longDate(date)} onClick={() => setSelected(date)}>
          <small>{DAY_LETTERS[index]}</small>
          <b className="num">{Number(date.slice(8))}</b>
          <i className="week-mark" data-state={done ? 'done' : day.length ? 'planned' : 'empty'}>{done && <Icon name="check" weight={3.4} />}</i>
        </button>;
      })}
      <button type="button" className="week-arrow" aria-label="Semana siguiente" disabled={addDays(monday, 7) > plan.range.to} onClick={() => move(1)}>
        <Icon name="chevronRight" weight={2.6} />
      </button>
    </nav>
    <div className="plan-date-row">
      <p className="plan-date">{longDate(selected)}</p>
      <span className="plan-date-tools">
        {selected !== now && <button type="button" className="plan-today" onClick={() => setSelected(now)}>Hoy</button>}
        {(plan.coach || notices.length > 0) && <BellButton count={unread} onClick={() => setNoticesOpen(true)} />}
      </span>
    </div>
    {!sessions.length && (answered ? <p className="empty">No hay sesión programada para este día.</p> : <SessionSkeleton />)}
    {sessions.map((session) => <SessionCard key={session.id} session={session} plan={plan} records={records} settings={settings} recordsReady={recordsReady} userId={userId} active={active}
      threadFocus={threadFocus?.id === session.id ? threadFocus.key : null} onAddRecord={onAddRecord} onSaveRecord={onSaveRecord} />)}
    <NoticeSheet open={noticesOpen} onClose={() => setNoticesOpen(false)} onOpen={openNotice}
      empty="Aquí verás los comentarios que te deje tu coach en tus sesiones."
      notices={notices.map(({ comment, session, unread: isNew }) => ({
        id: comment.id, session, unread: isNew, heading: coachName, body: comment.body, time: clock(comment.createdAt),
        context: `Sesión del ${shortDate(session.date)}${session.title ? ` · ${session.title}` : ''}`,
      }))} />
  </>;
}

// The lines of each placeholder block: a session usually opens with a strength part and a shorter workout.
const SKELETON_BLOCKS = [3, 2];

/** The shape of a session card while the day's session loads. */
function SessionSkeleton() {
  return <Loading className="plan-skeleton" label="Cargando tu plan">
    <div className="plan-head"><Skeleton width="58%" height={24} /></div>
    {SKELETON_BLOCKS.map((lines, index) => <section key={index} className="plan-block">
      <header className="block-head">
        <Skeleton width="30%" height={13} />
        <span className="block-pills"><Skeleton width={84} height={28} radius={7} /><Skeleton width={84} height={28} radius={7} /></span>
      </header>
      {Array.from({ length: lines }, (_, line) => <div key={line} className="plan-item">
        <div className="plan-item-main">
          <div className="plan-item-text"><Skeleton width={line % 2 ? '44%' : '62%'} height={16} /><Skeleton width="36%" height={14} /></div>
          {index === 0 && <WeightSkeleton />}
        </div>
      </div>)}
      <div className="plan-block-foot"><Skeleton width="100%" height={44} radius={12} /></div>
    </section>)}
  </Loading>;
}

/** A weight still loading, the size of the button that loads it on the bar. */
const WeightSkeleton = () => <Skeleton width={96} height={48} radius={12} />;

function SessionCard({ session, plan, records, settings, recordsReady = true, userId, active, threadFocus = null, preview = false, onAddRecord, onSaveRecord }) {
  const alert = useAlert();
  const [bar, setBar] = useState(null);
  const [results, setResults] = useState(session.results);
  const [saving, setSaving] = useState(false);
  const offered = useRef(new Set());
  const bestOf = (movement, rm) => bestRecord(records, movement, rm)?.value ?? null;
  const done = Boolean(session.completedAt);

  // Resolves true once the server kept `next`.
  async function persist(next, changedItem) {
    const previous = results;
    setResults(next);
    try {
      await plan.saveLog(session.id, { results: next });
    } catch (err) {
      // What is on screen is what is saved: a failed save puts the last saved values back.
      setResults((current) => (current === next ? previous : current));
      await alert({ title: 'No se pudo guardar', message: err.message });
      return false;
    }
    if (changedItem) offerRecord(changedItem, next.items[changedItem.id]);
    return true;
  }

  // A logged weight that beats the athlete's record is offered as a new one; it is never saved silently.
  // Until the records arrive there is nothing to compare it with.
  async function offerRecord(item, result) {
    // Only a barbell's weight is a lift's record: dumbbells and kettlebells are per unit, and a vest is not lifted.
    if (!recordsReady || moveInfo(item.movement).type !== 'weight' || moveInfo(item.movement).tab == null || !isBarbellLine(item)) return;
    const candidate = recordCandidate(item, result, bestOf);
    const key = candidate && `${item.id}:${candidate.rm}:${candidate.value}`;
    if (!candidate || offered.current.has(key)) return;
    offered.current.add(key);
    const save = await alert({
      title: '¡Registraste un nuevo PR!',
      message: `${candidate.movement} · ${candidate.rm}RM de ${candidate.value} lb${candidate.previous ? ` (antes ${candidate.previous} lb)` : ''}. ¿Quieres guardarlo como tu nuevo récord?`,
      actions: [{ label: 'Ahora no', role: 'cancel' }, { label: 'Guardar PR', value: true }],
    });
    if (!save) return;
    try {
      await onSaveRecord({ move: candidate.movement, value: candidate.value, rm: candidate.rm, date: session.date, notes: '' });
    } catch (err) {
      await alert({ title: 'No se pudo guardar el PR', message: err.message });
    }
  }

  const setItem = (item, patch) => {
    const merged = { ...results.items[item.id], ...patch };
    const clean = Object.fromEntries(Object.entries(merged).filter(([, value]) => value != null));
    const items = { ...results.items };
    if (Object.keys(clean).length) items[item.id] = clean; else delete items[item.id];
    persist({ ...results, items }, patch.weight != null || (patch.reps != null && clean.weight != null) ? item : null);
  };
  const setScore = (block, score) => {
    const blocks = { ...results.blocks };
    if (score == null) delete blocks[block.id]; else blocks[block.id] = score;
    return persist({ ...results, blocks });
  };
  async function toggleDone() {
    setSaving(true);
    try { await plan.saveLog(session.id, { completed: !done }); }
    catch (err) { await alert({ title: 'No se pudo guardar', message: err.message }); }
    finally { setSaving(false); }
  }

  // Asks first; only the athlete's own log goes, the thread with the coach stays.
  async function removeLog() {
    const confirmed = await alert({
      title: '¿Borrar tu registro?',
      message: 'Se borran tus resultados y la sesión vuelve a quedar sin completar. Tus comentarios con el coach se conservan.',
      actions: [{ label: 'Cancelar', role: 'cancel' }, { label: 'Borrar registro', role: 'destructive', value: true }],
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      await plan.deleteLog(session.id);
      setResults(emptyResults());
    } catch (err) { await alert({ title: 'No se pudo borrar', message: err.message }); }
    finally { setSaving(false); }
  }
  const hasLog = done || Object.keys(results.items).length > 0 || Object.keys(results.blocks).length > 0;

  return <article className="plan-session" data-done={done}>
    <header className="plan-head">
      <h2 className="display">{session.title || 'Sesión del día'}</h2>
      {session.group && <span className="plan-tag" style={{ '--c': `var(${session.group.color})` }}>{session.group.name}</span>}
    </header>
    {session.notes && <p className="plan-notes">{session.notes}</p>}
    {session.content.blocks.map((block, index) => <PlanBlock key={block.id} block={block} index={index} content={session.content} results={results}
      bestOf={bestOf} recordsReady={recordsReady} division={plan.division} onItemChange={setItem} onScoreChange={setScore} onBar={setBar} onAddRecord={onAddRecord} />)}
    <button type="button" className="filled-button plan-done" data-done={done} disabled={saving} onClick={toggleDone}>
      <Icon name="check" weight={3} />{done ? `Completada · ${clock(session.completedAt)}` : 'Marcar como completada'}
    </button>
    {!preview && hasLog && <button type="button" className="nav-text danger plan-clear" disabled={saving} onClick={removeLog}>Borrar mi registro</button>}
    {!preview && <BarSheet request={bar} settings={settings} records={records} onClose={() => setBar(null)} onUse={(weight) => setItem(bar.item, { weight })} />}
    {!preview && !session.own && <Thread session={session} plan={plan} userId={userId} active={active} focus={threadFocus} />}
  </article>;
}

// One block of the session: its kind and pills, then the lines, then one row of big buttons, then
// the block's result. The lines' log fields stay folded until asked for, or once something is logged.
function PlanBlock({ block, index, content, results, bestOf, recordsReady, division, onItemChange, onScoreChange, onBar, onAddRecord }) {
  const letter = String.fromCharCode(65 + index);
  const loggable = block.items.some((item) => item.log);
  const logged = block.items.some((item) => item.log && results.items[item.id]);
  const [logging, setLogging] = useState(logged);
  const open = loggable && logging;
  const repsColumn = hasRepsColumn(block, division);
  const scope = useRepsColumn([block, division]);
  return <section ref={scope} className="plan-block" style={{ '--b': `var(${blockColor(block)})` }}>
    <BlockHead block={block} letter={letter} />
    {block.notes && <p className="plan-notes">{block.notes}</p>}
    {block.items.map((item) => <PlanItem key={item.id} item={item} content={content} results={results} bestOf={bestOf} recordsReady={recordsReady} division={division} logging={open} repsColumn={repsColumn}
      onChange={(patch) => onItemChange(item, patch)} onBar={(request) => onBar({ ...request, color: blockColor(block) })} onAddRecord={onAddRecord} />)}
    {(block.timer || loggable) && <div className="plan-block-foot">
      {block.timer && <StartTimer config={block.timer} />}
      {loggable && <button type="button" className="plan-action" aria-expanded={open} onClick={() => setLogging(!open)}>
        <Icon name={open ? 'chevronDown' : 'pencil'} weight={2.4} />{open ? 'Ocultar' : 'Registrar'}
      </button>}
    </div>}
    {block.score !== 'none' && <BlockScore type={block.score} score={results.blocks[block.id]}
      cap={block.timer?.type === 'fortime' ? block.timer.cap : null} onSave={(score) => onScoreChange(block, score)} />}
  </section>;
}

// The coach's clock for the block, started on the app's own timer with one tap.
function StartTimer({ config }) {
  const timer = useTimer();
  return <button type="button" className="plan-action go" onClick={() => timer?.begin(config)}><Icon name="play" fill />Timer</button>;
}

// One line: the reps big in the block's color, the movement, and the load. A barbell's weight opens
// the barbell, where the athlete can change it; a logged weight replaces the coach's. Dumbbells,
// kettlebells and a vest show the coach's weight in a tile, which opens the standard weights only
// when the coach asks to log the line. A machine's target is its reps.
function PlanItem({ item, content, results, bestOf, recordsReady, division, logging, repsColumn, onChange, onBar, onAddRecord }) {
  const load = resolveLoad(item, results, bestOf, division);
  // A weight that depends on a PR waits for the records instead of asking for one too early.
  const waiting = load.missing === 'pr' && !recordsReady;
  const equipment = item.parts ? null : lineEquipment(item);
  const kind = equipment?.kind ?? null;
  const tile = kind === 'unit' || kind === 'vest';
  const prescription = tile ? '' : loadText(item, content);
  const result = results.items[item.id] ?? {};
  const { base } = item.load;
  const baseMove = base?.kind === 'pr' ? base.movement || item.movement : null;
  const weight = result.weight ?? load.weight;
  const volume = lineVolume(item, DIVISIONS.includes(division) ? division : null);
  const picksWeight = canLogLoad(item);
  const detail = [item.movement && item.label, prescription && `${prescription}${load.base ? ` (${load.base} lb)` : ''}`].filter(Boolean).join(' · ');
  return <div className="plan-item">
    <div className="plan-item-main">
      {repsColumn && <span className="plan-reps-cell"><Volume volume={volume} className="plan-reps" place="column" /></span>}
      <div className="plan-item-text">
        <Volume volume={volume} className="plan-reps" place="above" />
        <b>{kind === 'machine'
          ? <span className="name-eq"><span><Words text={itemName(item)} /></span><Icon name={equipment.icon} weight={1.9} /></span>
          : <Words text={itemName(item)} />}</b>
        {detail && <span>{detail}</span>}
        {result.weight != null && load.weight != null && result.weight !== load.weight && <span className="plan-own">Ajustado por ti · coach {load.weight} lb</span>}
        {item.notes && <span className="plan-item-note">{item.notes}</span>}
      </div>
      {tile ? <LoadTile item={item} equipment={equipment} weight={weight} division={division} tappable={picksWeight}
        onPick={() => onBar({
          kind: 'unit', title: itemName(item), key: Date.now(), equipment: equipment.key, count: item.count ?? 1, item,
          weight: result.weight ?? load.weight, coach: load.weight != null ? [load.weight] : [item.load.value, item.load.women].filter((value) => value > 0),
        })} />
        : weight != null && <button type="button" className="plan-weight" aria-label={`${weight} lb: ver la barra o cambiar el peso`}
          onClick={() => onBar({
            title: itemName(item), key: Date.now(), weight, pct: item.load.value, base: load.base, rm: base?.rm,
            movement: item.load.type === 'percent' && load.base ? baseMove : null, plain: !isBarbellLine(item), coach: load.weight, item,
          })}>
          <span className="display num">{weight}<small>lb</small></span><Icon name="barbell" />
        </button>}
      {waiting && <Loading as="span" className="plan-weight-skeleton" label="Cargando tu peso"><WeightSkeleton /></Loading>}
    </div>
    {load.missing === 'pr' && !waiting && <button type="button" className="plan-missing" onClick={() => onAddRecord(baseMove, base.rm)}>
      <Icon name="plus" weight={2.8} />Agrega tu {base.rm}RM{baseMove === item.movement ? '' : ` de ${baseMove}`}
    </button>}
    {load.missing === 'item' && <p className="plan-missing">Registra primero el peso de la línea base para ver tu carga.</p>}
    {item.log && logging && <div className="plan-log">
      {/* Dumbbells and kettlebells take their weight from the tile's standard weights. */}
      {!picksWeight && <LogField label="Peso" unit="lb" inputMode="decimal" value={result.weight} parse={(text) => parseValue(text, 'weight')} onChange={(weight) => onChange({ weight })} />}
      <LogField label="Reps" unit="reps" inputMode="numeric" value={result.reps} parse={(text) => parseValue(text, 'reps')} onChange={(reps) => onChange({ reps })} />
    </div>}
  </div>;
}

/**
 * The coach's dumbbells, kettlebells or vest: the equipment on top and "2×50 lb" under it. Without
 * a division the athlete sees both weights. It is a button only when the athlete picks the weight.
 */
function LoadTile({ item, equipment, weight, division, tappable, onPick }) {
  const count = equipment.kind === 'unit' ? item.count ?? 1 : null;
  const both = weight == null && item.load.type === 'weight' && item.load.women && !DIVISIONS.includes(division);
  const shown = weight ?? (item.load.type === 'weight' ? divisionWeight(item.load, division) : null);
  const value = both ? <>{item.load.value}<span className="w2">/{item.load.women}</span></> : shown;
  const inner = <>
    <Icon name={equipmentIcon(item)} weight={1.9} />
    <span className="v display num">{count && <span className="x">{count}×</span>}{value ?? '—'}{value != null && <small>lb</small>}</span>
  </>;
  const words = both ? `${item.load.value} o ${item.load.women} lb` : shown != null ? `${shown} lb` : 'sin peso';
  const label = count ? `${count} ${count === 1 ? equipment.one : equipment.many} de ${words}` : `Chaleco de ${words}`;
  if (tappable) return <button type="button" className="plan-load" data-tap="true" aria-label={`${label}: elegir el peso que usaste`} onClick={onPick}>{inner}</button>;
  return <span className="plan-load" role="img" aria-label={label}>{inner}</span>;
}

// Saves on blur, so typing never triggers a request per key. An empty field clears the value.
function LogField({ label, unit, inputMode, value, parse, format = fieldText, onChange }) {
  const [text, setText] = useState(format(value));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setText(format(value)); }, [value, format]);
  function commit() {
    const clean = text.trim();
    if (!clean) { setInvalid(false); if (value != null) onChange(null); return; }
    const parsed = parse(clean);
    if (!(parsed > 0)) { setInvalid(true); return; }
    setInvalid(false);
    if (parsed !== value) onChange(parsed);
  }
  return <label className="log-field">
    <span>{label}</span>
    <input inputMode={inputMode} placeholder={unit} value={text} aria-invalid={invalid} enterKeyHint="done"
      onChange={(event) => setText(event.target.value)} onBlur={commit}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
  </label>;
}

function Thread({ session, plan, userId, active, focus }) {
  const alert = useAlert();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const section = useRef(null);
  const { id, unread } = session;
  const { markSeen } = plan;
  // Reading the thread is what clears the unread mark; the tab stays mounted while hidden, so it must be showing.
  useEffect(() => { if (active && unread > 0) markSeen(id); }, [active, id, unread, markSeen]);
  // Opened from the bell: bring the thread into view once its day is on screen.
  useEffect(() => {
    if (!focus || !active) return undefined;
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [focus, active]);

  async function send(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      await plan.addComment(id, body);
      setText('');
    } catch (err) {
      await alert({ title: 'No se pudo enviar', message: err.message });
    } finally { setSending(false); }
  }

  return <section ref={section} className="thread" aria-label="Comentarios">
    <h3 className="list-header">Comentarios con tu coach</h3>
    {session.comments.map((comment) => <p key={comment.id} className="bubble" data-mine={comment.authorId === userId}>
      {comment.body}<small>{clock(comment.createdAt)}</small>
    </p>)}
    <form className="thread-form" onSubmit={send}>
      <textarea rows={1} maxLength={2000} placeholder="Escribe cómo te fue…" value={text} onChange={(event) => setText(event.target.value)} />
      <button className="pill-btn" disabled={sending || !text.trim()}>Enviar</button>
    </form>
  </section>;
}

const NO_PLAN = { saveLog: async () => {}, deleteLog: async () => {}, addComment: async () => {}, markSeen: () => {} };
const noop = () => {};

/**
 * The plan as an athlete would see a session that is still being written: the week strip on its
 * day and the session card, with loads resolved from `records`. It is a picture, not a working
 * screen: nothing in it can be pressed.
 */
export function PlanPreview({ session, records, division = null }) {
  const monday = weekStart(session.date);
  return <div className="plan-preview" inert aria-label="Vista previa del atleta">
    <nav className="week-strip top" aria-hidden="true">
      <span className="week-arrow"><Icon name="chevronLeft" weight={2.6} /></span>
      {weekDays(monday).map((date, index) => <span key={date} className="week-day" aria-pressed={date === session.date}>
        <small>{DAY_LETTERS[index]}</small>
        <b className="num">{Number(date.slice(8))}</b>
        <i className="week-mark" data-state={date === session.date ? 'planned' : 'empty'} />
      </span>)}
      <span className="week-arrow"><Icon name="chevronRight" weight={2.6} /></span>
    </nav>
    <div className="plan-date-row"><p className="plan-date">{longDate(session.date)}</p></div>
    <SessionCard session={session} plan={{ ...NO_PLAN, division }} records={records} userId="" active={false} preview
      onAddRecord={noop} onSaveRecord={noop} />
  </div>;
}
