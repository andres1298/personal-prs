'use client';

import { allItems, itemName, loadText } from '../../lib/training';
import { BlockHead } from '../plan/block-stats';
import { blockColor } from '../plan/plan-view';
import Icon from '../ui/icon';
import Skeleton from '../ui/skeleton';

const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });
const weekday = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'short' }).replace('.', '');
const SCORE_NAMES = { time: 'tiempo', rounds: 'rondas + reps', reps: 'reps', calories: 'calorías', distance: 'metros', weight: 'peso' };
const movementsOf = (block) => [...new Set(block.items.map(itemName))];

/**
 * The week view of the coach's calendar: the seven days with a preview of each, and under them the
 * selected day to read, block by block. Editing happens in the session editor.
 */
export default function CalendarAgenda({ dates, selected, byDate, loaded, now, athleteCount, onSelect, onOpen }) {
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
          {session && <p className="agenda-status">
            {session.title && <b>{session.title}</b>}
            {!session.published && <span className="agenda-hidden">Oculta</span>}
            {/* Nobody has had the chance to complete a day that has not arrived. */}
            {session.published && selected <= now && athleteCount > 0 && <span>{session.completed}/{athleteCount} completaron</span>}
          </p>}
        </div>
        {loaded && <button type="button" className="pill-btn agenda-edit" onClick={() => onOpen(selected)}>
          <Icon name={session ? 'pencil' : 'plus'} weight={2.4} />{session ? 'Editar día' : 'Programar día'}
        </button>}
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
        {blocks.map((block) => {
          const [first = block.title || 'Bloque', ...rest] = movementsOf(block);
          return <span key={block.id} style={{ '--b': `var(${blockColor(block)})` }}>{first}{rest.length > 0 && ` +${rest.length}`}</span>;
        })}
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

/**
 * The block's lines as rows. Consecutive lines that only differ in their load (a set at 50 %, the
 * next at 60 %…) read as one row with every load.
 */
function blockRows(block, content) {
  const rows = [];
  for (const item of block.items) {
    const name = itemName(item);
    const volume = item.sets > 1 ? `${item.sets}×${item.reps || ''}` : item.reps || '';
    const notes = [item.movement && item.label, item.notes].filter(Boolean).join(' · ');
    const load = loadText(item, content);
    const last = rows.at(-1);
    if (last && last.name === name && last.volume === volume && last.notes === notes) last.loads.push(load);
    else rows.push({ id: item.id, name, volume, notes, loads: [load] });
  }
  return rows;
}

/** "50 % de 1RM", "60 % de 1RM" → "50 / 60 % de 1RM"; loads that do not share a base are listed. */
function joinLoads(loads) {
  const written = loads.filter(Boolean);
  if (new Set(written).size < 2) return written[0] ?? '';
  const percents = written.map((load) => load.match(/^([\d.]+) %(.*)$/));
  if (percents.every((match) => match && match[2] === percents[0][2])) return `${percents.map((match) => match[1]).join(' / ')} %${percents[0][2]}`;
  return written.join(' / ');
}

function DayBlock({ block, letter, content }) {
  const rows = blockRows(block, content);
  const score = SCORE_NAMES[block.score];
  return <article className="agenda-block" style={{ '--b': `var(${blockColor(block)})` }}>
    <BlockHead block={block} letter={letter} extra={score ? [{ icon: 'pencil', before: 'anotan', value: score }] : []} />
    {block.notes && <p className="agenda-notes">{block.notes}</p>}
    {rows.length > 0 && <ul>
      {rows.map((row) => {
        const load = joinLoads(row.loads);
        return <li key={row.id}>
          <span className="agenda-reps display num">{row.volume}</span>
          <div>
            <b>{row.name}</b>
            {row.notes && <p className="agenda-notes">{row.notes}</p>}
          </div>
          {load && <span className="agenda-load num">{load}</span>}
        </li>;
      })}
    </ul>}
  </article>;
}
