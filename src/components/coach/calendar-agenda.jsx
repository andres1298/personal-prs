'use client';

import { allItems, itemName, ladderText, loadText, volumeText } from '../../lib/training';
import { blockColor, blockTags, restText } from '../plan/plan-view';
import Icon from '../ui/icon';
import Skeleton from '../ui/skeleton';

const SCORE_NAMES = { time: 'tiempo', rounds: 'rondas + reps', reps: 'repeticiones', calories: 'calorías', distance: 'metros', weight: 'peso' };

const longDate = (date) => new Date(`${date}T12:00`).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * The week and day views of the coach's calendar: the programmed content of each date, to read.
 * Nothing is edited here; opening a day goes to the session editor.
 */
export default function CalendarAgenda({ view, dates, byDate, loaded, now, athleteCount, onOpen }) {
  return <div className="agenda" data-view={view} aria-busy={!loaded}>
    {!loaded && <span className="visually-hidden" role="status">Cargando el calendario</span>}
    {dates.map((date) => {
      const session = byDate.get(date);
      return <section className="agenda-day" key={date} data-today={date === now} aria-label={longDate(date)}>
        <header>
          {/* In the day view the page title already says the date. */}
          <h2>{view === 'week' ? longDate(date) : ''}</h2>
          {loaded && <button type="button" className="tinted-button small" aria-label={`${session ? 'Abrir' : 'Programar'} el ${longDate(date)}`} onClick={() => onOpen(date)}>
            {session ? 'Abrir' : 'Programar'}
          </button>}
        </header>
        {!loaded ? <Skeleton height={88} radius={12} />
          : session ? <AgendaSession session={session} athleteCount={athleteCount} />
            : <p className="agenda-empty">Sin sesión programada.</p>}
      </section>;
    })}
  </div>;
}

function AgendaSession({ session, athleteCount }) {
  const { content } = session;
  return <>
    <div className="agenda-title">
      <h3>{session.title || 'Sesión'}</h3>
      <p data-draft={!session.published}>
        {session.published ? 'Visible' : 'Oculta'}{session.published && athleteCount > 0 && ` · ${session.completed}/${athleteCount} completaron`}
      </p>
    </div>
    {session.notes && <p className="agenda-notes">{session.notes}</p>}
    {content.blocks.map((block, index) => <AgendaBlock key={block.id} block={block} letter={String.fromCharCode(65 + index)} content={content} />)}
    {!session.notes && !content.blocks.length && !allItems(content).length && <p className="agenda-empty">La sesión todavía no tiene bloques.</p>}
  </>;
}

function AgendaBlock({ block, letter, content }) {
  const tags = blockTags(block);
  return <div className="agenda-block" style={{ '--b': `var(${blockColor(block)})` }}>
    <h4><span className="plan-letter display" aria-hidden="true">{letter}</span>{block.title || `Bloque ${letter}`}</h4>
    {tags.length > 0 && <p className="plan-tags">
      {tags.map((tag, index) => <span key={tag} data-kind={index === 0 && block.timer ? 'format' : undefined}>{tag}</span>)}
    </p>}
    {block.notes && <p className="agenda-notes">{block.notes}</p>}
    {block.rounds > 1 && <p className="plan-rounds"><Icon name="repeat" weight={2.4} />{block.rounds} rondas de:</p>}
    {block.ladder && <p className="plan-rounds"><Icon name="stairs" weight={2.4} />Escalera <span className="num">{ladderText(block.ladder)}</span> de:</p>}
    {block.items.length > 0 && <ul>
      {block.items.map((item) => {
        const prescription = [volumeText(item), loadText(item, content)].filter(Boolean).join(' · ');
        return <li key={item.id}>
          <b>{itemName(item)}</b>
          {item.movement && item.label && <span>{item.label}</span>}
          {prescription && <span className="num">{prescription}</span>}
          {item.notes && <p className="agenda-notes">{item.notes}</p>}
        </li>;
      })}
    </ul>}
    {SCORE_NAMES[block.score] && <p className="agenda-notes">Resultado: {SCORE_NAMES[block.score]}</p>}
    {block.rest && <p className="plan-rest"><Icon name="pause" weight={2.4} />{restText(block)}</p>}
  </div>;
}
