'use client';

import { allItems, itemName, ladderText } from '../../lib/training';
import { blockColor, blockTags } from '../plan/plan-view';
import Icon from '../ui/icon';
import Skeleton from '../ui/skeleton';

const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });
/** A week card has a fixed height, so it lists this many blocks and counts the rest. */
const WEEK_BLOCKS = 4;

/**
 * The week and day views of the coach's calendar: a summary card per date. The whole card opens
 * that date in the session editor.
 */
export default function CalendarAgenda({ view, dates, byDate, loaded, now, athleteCount, onOpen }) {
  return <div className="agenda" data-view={view} aria-busy={!loaded}>
    {!loaded && <span className="visually-hidden" role="status">Cargando el calendario</span>}
    {dates.map((date) => {
      const session = byDate.get(date);
      return <section className="agenda-day" key={date} data-today={date === now} aria-label={longDate(date)}>
        {/* In the day view the page title already says the date. */}
        {view === 'week' && <h2>{longDate(date)}</h2>}
        {!loaded ? <Skeleton height={88} radius={12} />
          : session ? <AgendaSession session={session} athleteCount={athleteCount} limit={view === 'week' ? WEEK_BLOCKS : Infinity} />
            : <p className="agenda-empty">Sin sesión programada.</p>}
        {loaded && <button type="button" className="agenda-open" aria-label={`${session ? 'Editar' : 'Programar'} el ${longDate(date)}`} onClick={() => onOpen(date)}>
          <Icon name={session ? 'pencil' : 'plus'} weight={2.4} />{session ? 'Editar día' : 'Programar día'}
        </button>}
      </section>;
    })}
  </div>;
}

function AgendaSession({ session, athleteCount, limit }) {
  const { content } = session;
  const hidden = content.blocks.length - limit;
  return <div className="agenda-body">
    <div className="agenda-title">
      <h3>{session.title || 'Sesión'}</h3>
      <p data-draft={!session.published}>
        {session.published ? 'Visible' : 'Oculta'}{session.published && athleteCount > 0 && ` · ${session.completed}/${athleteCount} completaron`}
      </p>
    </div>
    {content.blocks.length > 0 && <ul>
      {content.blocks.slice(0, limit).map((block, index) => <AgendaBlock key={block.id} block={block} letter={String.fromCharCode(65 + index)} />)}
    </ul>}
    {hidden > 0 && <p className="agenda-empty">+ {hidden} {hidden === 1 ? 'bloque' : 'bloques'} más</p>}
    {!content.blocks.length && !allItems(content).length && <p className="agenda-notes">{session.notes || 'La sesión todavía no tiene bloques.'}</p>}
  </div>;
}

/** One block in two lines: its name or format, then its movements, each named once. */
function AgendaBlock({ block, letter }) {
  const format = [...blockTags(block), block.rounds > 1 && `${block.rounds} rondas`, block.ladder && ladderText(block.ladder)].filter(Boolean).join(' · ');
  const movements = [...new Set(block.items.map(itemName))].join(', ');
  return <li style={{ '--b': `var(${blockColor(block)})` }}>
    <span className="plan-letter display" aria-hidden="true">{letter}</span>
    <b>{block.title || format || `Bloque ${letter}`}</b>
    <span>{[block.title && format, movements || block.notes].filter(Boolean).join(' · ')}</span>
  </li>;
}
