'use client';

import { useEffect, useMemo, useState } from 'react';
import { bestRecord, moveInfo } from '../../lib/catalog';
import {
  allItems, formatScore, itemName, itemResultText, ladderText, LIMITS, newBlock, newItem, PERCENT_LIMITS, resolveLoad, TARGET_LIMITS, targetValueText, volumeText, WEIGHT_LIMITS,
} from '../../lib/training';
import { useAlert } from '../ui/alert';
import { SegmentedControl } from '../ui/controls';
import Icon from '../ui/icon';
import LineEditor, { Choice } from './line-editor';
import { blockColor, PlanPreview } from '../plan/plan-view';
import BlockFormat, { commonValue, formatOf, TIMED } from './block-format';
import NewMovementSheet from '../movements/new-movement-sheet';
import { loadHint, targetFits } from '../../lib/line-editing';

const SCORE_OPTIONS = [{ value: 'none', label: 'Nada' }, { value: 'time', label: 'Tiempo' }, { value: 'rounds', label: 'Rondas + reps' }, { value: 'reps', label: 'Repeticiones' }, { value: 'calories', label: 'Calorías' }, { value: 'distance', label: 'Metros' }, { value: 'weight', label: 'Peso' }];
const letter = (index) => String.fromCharCode(65 + index);
const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const clock = (value) => new Date(value).toLocaleString('es-CR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function swap(list, index, direction) {
  const next = [...list];
  const other = index + direction;
  if (other < 0 || other >= next.length) return list;
  [next[index], next[other]] = [next[other], next[index]];
  return next;
}

/**
 * Full page to program one day for one target and to read what athletes did. "Previsualizar"
 * shows the day as the athlete's phone would, next to the form on a wide screen and instead of it
 * on a narrow one. Saving replaces the day's session; results already logged stay as written.
 */
export default function SessionEditor({ date, session, targetName, group, athletes, movements, initialTab, focusAthleteId, api, onSave, onDelete, onCopy, onClose, onDirty }) {
  const alert = useAlert();
  const [draft, setDraft] = useState(() => ({
    title: session?.title ?? '', notes: session?.notes ?? '', content: session?.content ?? { blocks: [] }, published: session?.published ?? true,
  }));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState(session && initialTab === 'results' ? 'results' : 'program');
  // Whose numbers the percentages show: the only athlete of a 1:1 day, or one picked from the group.
  const [previewId, setPreviewId] = useState(athletes.length === 1 ? athletes[0].id : '');
  const [previewRecords, setPreviewRecords] = useState(null);
  // One line shows its options at a time; every line is edited in its own row.
  const [openId, setOpenId] = useState(null);
  // The line just added takes the keyboard, so a block is typed line after line.
  const [focusId, setFocusId] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  // A free-text line being made into a movement: { blockId, itemId, name }.
  const [creating, setCreating] = useState(null);
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  // Leaving the site with unsaved work asks first, as leaving the page does.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  // The workspace asks before a notice replaces this page with unsaved work.
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    setPreviewRecords(null);
    if (!previewId) return undefined;
    let current = true;
    api.recordsOf(previewId).then((records) => { if (current) setPreviewRecords(records); }).catch(() => {});
    return () => { current = false; };
  }, [previewId, api]);

  const change = (patch) => { setDraft((current) => ({ ...current, ...patch })); setDirty(true); };
  const setBlocks = (update) => change({ content: { blocks: update(draft.content.blocks) } });
  const patchBlock = (id, patch) => setBlocks((blocks) => blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)));
  const names = useMemo(() => movements.filter((movement) => !movement.hidden).map((movement) => movement.name), [movements]);
  const weightNames = useMemo(() => names.filter((name) => moveInfo(name).type === 'weight'), [names]);
  const previewDivision = athletes.find((athlete) => athlete.id === previewId)?.division ?? null;
  const bestOf = (movement, rm) => (previewRecords ? bestRecord(previewRecords, movement, rm)?.value ?? null : null);

  async function close() {
    if (dirty && !(await alert({
      title: '¿Salir sin guardar?', message: 'Los cambios de esta sesión se perderán.',
      actions: [{ label: 'Seguir editando', role: 'cancel' }, { label: 'Salir', role: 'destructive', value: true }],
    }))) return;
    onClose();
  }
  useEffect(() => {
    // Escape closes an open help bubble or alert first, not the editor.
    const onKey = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('.alert-root, .info-tip-bubble, .sheet-root')) close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  async function save() {
    // Lines left without a name are dropped instead of blocking the save.
    // So are the parts of a complex that never got their movement.
    // A weight or percentage left empty means the line carries no load.
    // So is a machine target left empty.
    // Before that, what was typed but cannot be saved stops the save and names its line.
    const named = draft.content.blocks.flatMap((block) => block.items).filter((item) => item.movement || item.label.trim());
    const ladderOnly = named.find((item) => item.movement && item.target?.fromReps && item.target.value == null && item.target.women == null);
    if (ladderOnly) {
      await alert({ title: 'Falta una meta', message: `«${itemName(ladderOnly)}» tenía «${ladderOnly.target.fromReps}» en reps. Una máquina usa una meta en cal, m o tiempo: escríbela, o elige otro movimiento.` });
      return;
    }
    const badLoad = named.find((item) => loadHint(item.load));
    if (badLoad) {
      const percent = badLoad.load.type === 'percent';
      const [min, max] = percent ? PERCENT_LIMITS : WEIGHT_LIMITS;
      await alert({ title: percent ? 'Revisa el porcentaje' : 'Revisa el peso', message: `${percent ? 'El porcentaje' : 'El peso'} de «${itemName(badLoad)}» debe ser un número entre ${min} y ${max} ${percent ? '%' : 'lb'}.` });
      return;
    }
    const content = { blocks: draft.content.blocks.map((block) => ({
      ...block,
      items: block.items.filter((item) => item.movement || item.label.trim())
        .map((item) => (item.parts ? { ...item, parts: item.parts.filter((part) => part.movement) } : item))
        .map((item) => (['weight', 'percent'].includes(item.load.type) && !(item.load.value > 0) && !(item.load.women > 0)
          ? { ...item, load: { type: 'none', value: null, base: null } } : item))
        .map((item) => (item.target && item.target.value == null && item.target.women == null ? { ...item, target: undefined } : item))
        // Free text keeps a movement's count or target only while its name is being retyped.
        .map((item) => (!item.movement && (item.count != null || item.target) ? { ...item, count: undefined, target: undefined } : item)),
    })) };
    const items = content.blocks.flatMap((block) => block.items);
    const targetless = items.find((item) => item.target && item.target.value == null);
    if (targetless) {
      await alert({ title: 'Falta una meta', message: `«${itemName(targetless)}» tiene meta para chicas pero no para chicos. Escribe las dos, o solo la primera si es la misma para todos.` });
      return;
    }
    const outside = items.find((item) => item.target && [item.target.value, item.target.women].some((value) => value != null
      && !targetFits(value, item.target.unit)));
    if (outside) {
      const [min, max] = TARGET_LIMITS[outside.target.unit];
      const range = outside.target.unit === 'time' ? `un tiempo en m:ss entre ${targetValueText(min, 'time')} y ${targetValueText(max, 'time')}`
        : `un número entero entre ${min} y ${max} ${outside.target.unit === 'cal' ? 'cal' : 'm'}`;
      await alert({ title: 'Revisa la meta', message: `La meta de «${itemName(outside)}» debe ser ${range}.` });
      return;
    }
    const incomplete = content.blocks.flatMap((block) => block.items).find((item) => item.load.type === 'weight' && !(item.load.value > 0));
    if (incomplete) {
      await alert({ title: 'Falta un peso', message: `«${itemName(incomplete)}» tiene peso para chicas pero no para chicos. Escribe los dos, o solo el primero si es el mismo para todos.` });
      return;
    }
    const baseless = content.blocks.flatMap((block) => block.items)
      .find((item) => item.load.type === 'percent' && item.load.base.kind === 'pr' && !item.movement && !item.load.base.movement);
    if (baseless) {
      await alert({ title: 'Falta la base del porcentaje', message: `«${itemName(baseless)}» no tiene récord propio. Elige de qué movimiento se calcula su porcentaje, o cambia su tipo de carga.` });
      return;
    }
    if (session?.logged > 0 && !(await alert({
      title: 'Esta sesión ya tiene resultados',
      message: `${session.logged === 1 ? '1 atleta ya registró' : `${session.logged} atletas ya registraron`} resultados. Sus registros se conservan tal como los anotaron, aunque cambies la sesión.`,
      actions: [{ label: 'Cancelar', role: 'cancel' }, { label: 'Guardar cambios', value: true }],
    }))) return;
    setSaving(true);
    try {
      await onSave({ ...draft, content });
      setDraft((current) => ({ ...current, content }));
      setDirty(false);
    } catch (err) {
      await alert({ title: 'No se pudo guardar', message: err.message });
    } finally { setSaving(false); }
  }

  // With results already logged the coach must confirm: their logs and comments are deleted too.
  async function remove() {
    const logged = session?.logged ?? 0;
    if (!(await alert({
      title: logged > 0 ? '¿Borrar la sesión con resultados?' : '¿Borrar esta sesión?',
      message: logged > 0
        ? `${logged === 1 ? '1 atleta ya anotó' : `${logged} atletas ya anotaron`} resultados. Si borras la sesión, también se borran sus registros y comentarios. No se puede deshacer.`
        : 'Se quita del calendario de tus atletas.',
      actions: [{ label: 'Cancelar', role: 'cancel' }, { label: logged > 0 ? 'Borrar todo' : 'Borrar', role: 'destructive', value: true }],
    }))) return;
    try { await onDelete({ confirmLogs: logged > 0 }); }
    catch (err) { await alert({ title: 'No se pudo borrar', message: err.message }); }
  }

  // The sheet asks for the section and the equipment; the line then takes the new movement and its fields.
  async function createMovement(input) {
    const { movement } = await api.send('/api/movements', 'POST', input);
    await api.reloadMovements();
    const { blockId, itemId } = creating;
    const item = allItems(draft.content).find((other) => other.id === itemId);
    patchItem(blockId, itemId, { movement: movement.name, label: '', ...newMovementFields(movement, item) });
  }
  const patchItem = (blockId, itemId, patch) => setBlocks((blocks) => blocks.map((block) => (block.id !== blockId ? block
    : { ...block, items: block.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)) })));

  // A new line, at the end or right after the line where Enter was pressed, takes the block's
  // rep scheme (For Time), ready to type its movement.
  function addLine(block, at = block.items.length) {
    if (block.items.length >= LIMITS.items) return;
    const format = formatOf(block);
    const item = newItem({ reps: format === 'fortime' && !block.ladder ? commonValue(block.items, 'reps') ?? '' : '' });
    patchBlock(block.id, { items: [...block.items.slice(0, at), item, ...block.items.slice(at)] });
    setOpenId(null);
    setFocusId(item.id);
  }
  const full = draft.content.blocks.length >= LIMITS.blocks;
  function addBlock() {
    const item = newItem();
    setBlocks((blocks) => [...blocks, newBlock({ items: [item] })]);
    setFocusId(item.id);
  }

  const earlier = [];
  // What the athlete would get if the day were saved now: lines without a name are left out.
  const previewSession = {
    id: 'preview', date, title: draft.title, notes: draft.notes, group: group ? { name: group.name, color: group.color } : null,
    content: { blocks: draft.content.blocks.map((block) => ({ ...block, items: block.items.filter((item) => item.movement || item.label.trim()) })) },
    results: { items: {}, blocks: {} }, completedAt: null, comments: [], unread: 0,
  };
  const previewName = athletes.find((athlete) => athlete.id === previewId)?.name;
  const canPreview = tab === 'program';

  return <div className="editor-page" data-preview={previewing && canPreview}>
    <section className="editor-main" aria-label={`Sesión del ${longDate(date)}`}>
      <header className="editor-head">
        <button type="button" className="nav-back" onClick={close}><Icon name="chevronLeft" weight={2.8} /><span>Calendario</span></button>
        <div className="editor-head-title">
          <p className="drawer-kicker">{targetName}</p>
          <h1 className="display">{longDate(date)}</h1>
        </div>
        {/* Always in the header, so switching tabs never moves the title; from Results it opens the program with its preview. */}
        <button type="button" className="nav-text preview-toggle" aria-pressed={previewing && canPreview}
          onClick={() => { if (canPreview) setPreviewing(!previewing); else { setTab('program'); setPreviewing(true); } }}>
          <Icon name="person" />{previewing && canPreview ? 'Ocultar vista previa' : 'Previsualizar'}
        </button>
      </header>
      {/* One row: which view, and whether athletes see the day (it is part of the program, so only there). */}
      <div className="editor-bar">
        {session && <SegmentedControl label="Vista" value={tab} onChange={setTab}
          options={[{ value: 'program', label: 'Programación' }, { value: 'results', label: `Resultados${session.logged ? ` · ${session.logged}` : ''}` }]} />}
        {tab === 'program' && <Visibility published={draft.published} onChange={(published) => change({ published })} />}
      </div>

      {tab === 'results' ? <Results sessionId={session.id} content={session.content} focusAthleteId={focusAthleteId} api={api} /> : <>
        <div className="editor-meta">
          <input className="editor-title" value={draft.title} maxLength={LIMITS.title} placeholder="Título de la sesión (opcional)"
            aria-label="Título de la sesión" onChange={(event) => change({ title: event.target.value })} />
          <textarea rows={2} value={draft.notes} maxLength={LIMITS.notes} placeholder="Notas del día: calentamiento, enfoque, recordatorios…"
            aria-label="Notas del día" onChange={(event) => change({ notes: event.target.value })} />
          {athletes.length > 1 && <label className="editor-preview">
            <span>Ver los pesos de</span>
            <select value={previewId} onChange={(event) => setPreviewId(event.target.value)}>
              <option value="">Nadie · solo porcentajes</option>
              {athletes.map((athlete) => <option key={athlete.id} value={athlete.id}>{athlete.name}</option>)}
            </select>
          </label>}
        </div>

        {draft.content.blocks.map((block, blockIndex) => {
          const rows = block.items.map((item) => {
            const row = <LineEditor key={item.id} item={item} earlier={[...earlier]} names={names} weightNames={weightNames}
              timed={TIMED.includes(formatOf(block))} ladder={Boolean(block.ladder)} autoFocus={focusId === item.id}
              preview={previewId ? resolveLoad(item, null, bestOf, previewDivision) : null} open={openId === item.id}
              onOpen={() => setOpenId(item.id)} onClose={() => setOpenId(null)}
              onChange={(patch) => patchItem(block.id, item.id, patch)}
              onEnter={() => addLine(block, block.items.indexOf(item) + 1)}
              onMove={(direction) => patchBlock(block.id, { items: swap(block.items, block.items.indexOf(item), direction) })}
              onRemove={() => patchBlock(block.id, { items: block.items.filter((other) => other.id !== item.id) })}
              onCreateMovement={() => setCreating({ blockId: block.id, itemId: item.id, name: item.label.trim() })} />;
            earlier.push(item);
            return row;
          });
          return <section className="editor-block" key={block.id} style={{ '--b': `var(${blockColor(block)})` }}>
            <header className="editor-block-head">
              <span className="plan-letter display" aria-hidden="true">{letter(blockIndex)}</span>
              <input value={block.title} maxLength={LIMITS.title} placeholder={`Bloque ${letter(blockIndex)} · p. ej. Fuerza, Metcon, Accesorios`}
                aria-label={`Título del bloque ${letter(blockIndex)}`} onChange={(event) => patchBlock(block.id, { title: event.target.value })} />
              <button type="button" className="icon-button" aria-label="Subir bloque" disabled={blockIndex === 0}
                onClick={() => setBlocks((blocks) => swap(blocks, blockIndex, -1))}><Icon name="arrowUp" /></button>
              <button type="button" className="icon-button" aria-label="Bajar bloque" disabled={blockIndex === draft.content.blocks.length - 1}
                onClick={() => setBlocks((blocks) => swap(blocks, blockIndex, 1))}><Icon name="arrowDown" /></button>
              <button type="button" className="icon-button danger" aria-label="Quitar bloque"
                onClick={() => setBlocks((blocks) => blocks.filter((other) => other.id !== block.id))}><Icon name="xmark" /></button>
            </header>
            <BlockFormat block={block} onChange={(patch) => patchBlock(block.id, patch)} />
            <div className="block-lines" data-rounds={block.rounds > 1 || Boolean(block.ladder)}>
              {block.rounds > 1 && <p className="block-rounds"><Icon name="repeat" weight={2.4} />Todo se repite <b>{block.rounds} rondas</b></p>}
              {block.ladder && <p className="block-rounds"><Icon name="stairs" weight={2.4} />Todas las líneas en escalera <b>{ladderText(block.ladder)}</b></p>}
              {rows.length > 0 && <div className="line-columns" aria-hidden="true"><span>Reps</span><span>Movimiento</span><span>Peso lb · chicos / chicas</span></div>}
              {rows}
              <button type="button" className="line-add" disabled={block.items.length >= LIMITS.items}
                onClick={() => addLine(block)}><Icon name="plus" weight={2.8} />Agregar línea</button>
            </div>
            <footer className="editor-block-foot">
              <label className="block-note">
                <span className="line-label">Nota del bloque</span>
                <textarea rows={2} value={block.notes} maxLength={LIMITS.notes} aria-label={`Nota del bloque ${letter(blockIndex)}`}
                  placeholder="Opcional. P. ej. «las rondas de 15 y 5 son squat cleans»"
                  onChange={(event) => patchBlock(block.id, { notes: event.target.value })} />
              </label>
              <div className="block-score">
                <span className="line-label">Al terminar, el atleta anota</span>
                <Choice label="Resultado del bloque" size="small" options={SCORE_OPTIONS} value={block.score} onChange={(score) => patchBlock(block.id, { score })} />
              </div>
            </footer>
          </section>;
        })}
        <button type="button" className="editor-add" disabled={full} onClick={addBlock}><Icon name="plus" weight={2.8} />Agregar bloque</button>
      </>}

      {tab === 'program' && <footer className="editor-foot">
        <span className="editor-foot-actions">
          {session && <button type="button" className="nav-text danger" onClick={remove}>Borrar</button>}
          {session && <button type="button" className="nav-text" disabled={dirty} title={dirty ? 'Guarda antes de copiar' : undefined} onClick={onCopy}>Copiar día</button>}
          <button type="button" className="nav-text strong" disabled={saving || (!dirty && Boolean(session))} onClick={save}>{saving ? 'Guardando…' : 'Guardar'}</button>
        </span>
      </footer>}
    </section>

    <NewMovementSheet preset={creating && { name: creating.name, tab: 'WOD', programming: true }} onClose={() => setCreating(null)} onCreate={createMovement} />

    {previewing && canPreview && <aside className="editor-aside" aria-label="Vista previa">
      <div className="preview-bar">
        <p><b>Así lo verá {previewName ?? 'un atleta sin PRs registrados'}</b>{dirty ? ' · incluye lo que aún no guardas' : ''}</p>
        <button type="button" className="nav-text preview-close" onClick={() => setPreviewing(false)}>Volver a editar</button>
      </div>
      <div className="phone">
        <PlanPreview session={previewSession} records={previewRecords ?? []} division={previewDivision} />
      </div>
      {!draft.published && <p className="line-hint">Está oculta: tus atletas no la ven hasta que la hagas visible.</p>}
    </aside>}
  </div>;
}

/** A just-created movement's fields on its line, before the catalog has reloaded: its count or its target. */
function newMovementFields(movement, item) {
  const fixedOnly = item && (item.load.type === 'percent' || item.load.type === 'max') ? { load: { type: 'none', value: null, base: null } } : {};
  // The free text's plain weight was not per dumbbell: the coach writes it again.
  if (movement.equipment === 'dumbbell' || movement.equipment === 'kettlebell') {
    return { count: movement.defaultCount ?? 1, ...(item?.load.type === 'weight' ? { load: { type: 'none', value: null, base: null } } : fixedOnly) };
  }
  if (movement.equipment === 'vest') return fixedOnly;
  if (movement.equipment === 'none') return { load: { type: 'none', value: null, base: null } };
  if (['row', 'ski', 'bike', 'airbike'].includes(movement.equipment)) {
    const unit = movement.defaultTarget ?? 'cal';
    const reps = item?.reps.trim() ?? '';
    const value = /^\d+$/.test(reps) ? Number(reps) * (unit === 'time' ? 60 : 1) : null;
    return { target: { unit, value, women: null, ...(reps && value == null ? { fromReps: reps } : {}) }, reps: '', load: { type: 'none', value: null, base: null }, log: false };
  }
  return {};
}

const VISIBILITY = [
  { value: true, label: 'Visible', icon: 'eye', hint: 'Visible: tus atletas la ven' },
  { value: false, label: 'Oculta', icon: 'eyeOff', hint: 'Oculta: solo tú la ves' },
];

/**
 * Whether athletes see the day: green while visible, grey while hidden. On a phone the chosen side
 * shows its name and the other only its icon, as in the tab bar, so it fits beside the view switch.
 */
function Visibility({ published, onChange }) {
  return <div className="visibility" role="radiogroup" aria-label="Visibilidad para tus atletas" data-visible={published}>
    {VISIBILITY.map((option) => <button type="button" key={option.label} role="radio" aria-checked={option.value === published}
      aria-label={option.hint} title={option.hint} onClick={() => { if (option.value !== published) onChange(option.value); }}>
      <Icon name={option.icon} weight={2.4} /><span>{option.label}</span>
    </button>)}
  </div>;
}

/** What each athlete did in a saved session, with the private thread the coach can answer. */
function Results({ sessionId, content, focusAthleteId, api }) {
  const alert = useAlert();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    api.send(`/api/coach/sessions/${sessionId}`, 'GET').then((data) => {
      if (!current) return;
      setDetail(data.session);
      // The threads are on screen now, so their comments are read.
      if (data.session.athletes.some((athlete) => athlete.comments.length)) api.markThreadsSeen?.(sessionId);
    }).catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [sessionId, api]);

  async function reply(athleteId, body) {
    try {
      const { comment } = await api.send(`/api/coach/sessions/${sessionId}/comments`, 'POST', { athleteId, body });
      setDetail((current) => ({ ...current, athletes: current.athletes.map((athlete) => (athlete.id === athleteId ? { ...athlete, comments: [...athlete.comments, comment] } : athlete)) }));
      return true;
    } catch (err) {
      await alert({ title: 'No se pudo enviar', message: err.message });
      return false;
    }
  }

  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (!detail) return <p className="empty compact">Cargando…</p>;
  if (!detail.athletes.length) return <p className="empty">Todavía no hay atletas en este grupo.</p>;
  const items = allItems(content);
  // The athlete the coach came for goes first.
  const athletes = [...detail.athletes].sort((a, b) => Number(b.id === focusAthleteId) - Number(a.id === focusAthleteId));
  return athletes.map((athlete) => {
    const lines = items.filter((item) => athlete.results.items[item.id]);
    const scores = content.blocks.filter((block) => athlete.results.blocks[block.id]);
    return <section className="result-card" key={athlete.id}>
      <header>
        <h3>{athlete.name}</h3>
        <span className="result-state" data-done={Boolean(athlete.completedAt)}>{athlete.completedAt ? `Completada · ${clock(athlete.completedAt)}` : 'Sin completar'}</span>
      </header>
      {!lines.length && !scores.length && <p className="result-empty">Sin resultados anotados.</p>}
      {lines.map((item) => {
        const result = athlete.results.items[item.id];
        return <p className="result-line" key={item.id}>
          <span>{itemName(item)} <small>{volumeText(item)}</small></span>
          <b className="num">{itemResultText(item, result)}</b>
        </p>;
      })}
      {scores.map((block) => <p className="result-line" key={block.id}>
        <span>{block.title || 'Resultado'}</span><b className="num">{formatScore(athlete.results.blocks[block.id], block.score)}</b>
      </p>)}
      {athlete.comments.map((comment) => <p key={comment.id} className="bubble" data-mine={comment.authorId !== athlete.id}>
        {comment.body}<small>{clock(comment.createdAt)}</small>
      </p>)}
      <ReplyForm onSend={(body) => reply(athlete.id, body)} name={athlete.name} />
    </section>;
  });
}

function ReplyForm({ onSend, name }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setSending(true);
    if (await onSend(text.trim())) setText('');
    setSending(false);
  }
  return <form className="thread-form" onSubmit={submit}>
    <textarea rows={1} maxLength={LIMITS.comment} placeholder={`Comentario para ${name}…`} value={text} onChange={(event) => setText(event.target.value)} />
    <button className="pill-btn" disabled={sending || !text.trim()}>Enviar</button>
  </form>;
}
