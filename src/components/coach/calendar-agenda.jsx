'use client';

import { allItems, itemName } from '../../lib/training';
import { blockRows, equipmentIcon, hasRepsColumn, lineEquipment } from '../../lib/workout-view';
import { BlockHead, blockKind, useRepsColumn, Volume, Words } from '../plan/block-stats';
import { blockColor } from '../plan/plan-view';
import Icon from '../ui/icon';
import Skeleton from '../ui/skeleton';

const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });
const weekday = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'short' }).replace('.', '');
const SCORE_NAMES = { time: 'tiempo', rounds: 'rondas + reps', reps: 'reps', calories: 'calorías', distance: 'metros', weight: 'peso' };
const movementsOf = (block) => [...new Set(block.items.map(itemName))];
// Blocks a day's preview lists; the rest are counted, so every day keeps a similar height.
const PREVIEW_BLOCKS = 4;

/**
 * The week view of the coach's calendar: the seven days with a preview of each, and under them the
 * selected day to read, block by block. Editing happens in the session editor; a copied day can be
 * pasted onto the selected day (pasteFrom is the date it was copied from).
 */
export default function CalendarAgenda({ dates, selected, byDate, loaded, now, athleteCount, pasteFrom, onSelect, onOpen, onPaste }) {
  const session = byDate.get(selected);
  return <div className="agenda" aria-busy={!loaded}>
    {!loaded && <span className="visually-hidden" role="status">Cargando el calendario</span>}
    <div className="agenda-strip">
      {dates.map((date) => <DayButton key={date} date={date} session={byDate.get(date)} loaded={loaded}
        selected={date === selected} today={date === now} onSelect={onSelect} />)}
    </div>
    <section className="agenda-detail" aria-label={longDate(selected)}>
      <header>
        <div>
          <h2 className="display">{longDate(selected)}</h2>
          {loaded && session && <p className="agenda-status">
            {session.title && <b>{session.title}</b>}
            {!session.published && <span className="agenda-hidden">Oculta</span>}
            {/* Nobody has had the chance to complete a day that has not arrived. */}
            {session.published && selected <= now && athleteCount > 0 && <span>{session.completed}/{athleteCount} completaron</span>}
          </p>}
        </div>
        {loaded && <div className="agenda-actions">
          {pasteFrom && pasteFrom !== selected && <button type="button" className="tinted-button agenda-paste" onClick={() => onPaste(selected)}>
            <Icon name="check" weight={2.4} />{session ? 'Pegar día (reemplaza)' : 'Pegar día'}
          </button>}
          <button type="button" className="pill-btn agenda-edit" onClick={() => onOpen(selected)}>
            <Icon name={session ? 'pencil' : 'plus'} weight={2.4} />{session ? 'Editar día' : 'Programar día'}
          </button>
        </div>}
      </header>
      {!loaded ? <Skeleton height={140} radius={22} />
        : session ? <DaySession session={session} />
          : <p className="agenda-empty">Todavía no hay sesión para este día.</p>}
    </section>
  </div>;
}

function DayButton({ date, session, loaded, selected, today, onSelect }) {
  const blocks = session?.content.blocks ?? [];
  return <button type="button" className="agenda-day" aria-pressed={selected} data-today={today}
    aria-label={`${longDate(date)}${loaded ? (session ? ', con sesión' : ', sin sesión') : ''}`} onClick={() => onSelect(date)}>
    <small>{weekday(date)}</small>
    <b className="num">{Number(date.slice(8))}</b>
    <i className="agenda-mark" data-on={Boolean(session)} />
    {!loaded ? <Skeleton height={32} />
      : <span className="agenda-preview">
        {blocks.slice(0, PREVIEW_BLOCKS).map((block, index) => {
          const [first = blockKind(block, String.fromCharCode(65 + index)), ...rest] = movementsOf(block);
          return <span key={block.id} style={{ '--b': `var(${blockColor(block)})` }}>{first}{rest.length > 0 && ` +${rest.length}`}</span>;
        })}
        {blocks.length > PREVIEW_BLOCKS && <em>+{blocks.length - PREVIEW_BLOCKS} más</em>}
        {!session && <em>Sin sesión</em>}
        {session && !session.published && <em>Oculta</em>}
      </span>}
  </button>;
}

function DaySession({ session }) {
  const { content } = session;
  return <>
    {session.notes && <p className="agenda-notes">{session.notes}</p>}
    {content.blocks.map((block, index) => <DayBlock key={block.id} block={block} letter={String.fromCharCode(65 + index)} content={content} />)}
    {!content.blocks.length && !allItems(content).length && <p className="agenda-empty">La sesión todavía no tiene bloques.</p>}
  </>;
}

// The coach always reads both divisions: the women's value is second and muted.
function DayBlock({ block, letter, content }) {
  const rows = blockRows(block, content);
  const repsColumn = hasRepsColumn(block);
  const score = SCORE_NAMES[block.score];
  const scope = useRepsColumn([block]);
  return <article className="agenda-block" style={{ '--b': `var(${blockColor(block)})` }}>
    <BlockHead block={block} letter={letter} extra={score ? [{ icon: 'pencil', before: 'anotan', value: score }] : []} />
    {block.notes && <p className="agenda-notes">{block.notes}</p>}
    {rows.length > 0 && <ul ref={scope} data-reps={repsColumn}>
      {rows.map((row) => {
        const equipment = row.item.parts ? null : lineEquipment(row.item);
        return <li key={row.id}>
          {repsColumn && <span className="agenda-reps-cell"><Volume volume={row.cell} className="agenda-reps" place="column" /></span>}
          <div>
            <Volume volume={row.cell} className="agenda-reps" place="above" />
            <b>{equipment?.kind === 'machine'
              ? <span className="name-eq"><span><Words text={row.name} /></span><Icon name={equipment.icon} weight={1.9} /></span>
              : <Words text={row.name} />}</b>
            {row.notes && <p className="agenda-notes">{row.notes}</p>}
            {(row.item.log || row.item.load.type === 'max') && equipment?.kind !== 'machine' && <p className="agenda-notes log-note"><Icon name="pencil" weight={2.4} />anotan peso</p>}
          </div>
          {row.load && <span className="agenda-load num"><CoachLoad row={row} equipment={equipment} /></span>}
        </li>;
      })}
    </ul>}
  </article>;
}

/** The load as the coach wrote it. Dumbbells, kettlebells and a vest stack their glyph over "2 × 50 / 35 lb". */
function CoachLoad({ row, equipment }) {
  const { item } = row;
  if (item.load.type !== 'weight' || row.load.includes('%')) return row.load;
  const weights = <>{item.load.value}{item.load.women && <span className="w2"> / {item.load.women}</span>} lb</>;
  if (equipment?.kind !== 'unit' && equipment?.kind !== 'vest') return weights;
  return <span className="load-stack">
    <Icon name={equipmentIcon(item)} weight={1.9} />
    <span>{equipment.kind === 'unit' && <span className="x">{item.count ?? 1} × </span>}{weights}</span>
  </span>;
}
