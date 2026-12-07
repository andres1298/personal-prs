import { ladderText } from '../../lib/training';
import { formatClock } from '../../lib/timer-engine';
import { TEMPLATES } from '../timer/timer-views';
import Icon from '../ui/icon';

const seconds = (ms) => (ms < 60_000 ? `${ms / 1000}s` : formatClock(ms));

/** What the block's header says it is: its title and its format ("Fuerza · EMOM"), or "Bloque A". */
export function blockKind(block, letter) {
  const format = block.timer ? TEMPLATES[block.timer.type].name : '';
  return [block.title, format].filter(Boolean).join(' · ') || `Bloque ${letter}`;
}

/**
 * The block's numbers as pills, always in this order: rounds, clock, work and rest. Each one is an
 * icon, a value and a short word, so a tired athlete reads them by their icon.
 */
export function blockStats({ timer, rounds, ladder, rest }) {
  const count = timer?.type === 'emom' || timer?.type === 'tabata' ? timer.rounds : rounds;
  const stats = [];
  if (count > 1) stats.push({ icon: 'repeat', value: count, label: 'rondas' });
  if (ladder) stats.push({ icon: 'stairs', value: ladderText(ladder), label: 'reps' });
  if (timer?.type === 'fortime') stats.push({ icon: 'timer', value: formatClock(timer.cap), label: 'cap' });
  if (timer?.type === 'amrap') stats.push({ icon: 'timer', value: formatClock(timer.duration), label: 'total' });
  if (timer?.type === 'emom') stats.push({ icon: 'timer', before: 'cada', value: seconds(timer.interval) });
  if (timer?.type === 'tabata') {
    stats.push({ icon: 'bolt', value: seconds(timer.work), label: 'on' });
    stats.push({ icon: 'coffee', value: seconds(timer.rest), label: 'off' });
  }
  if (rest) stats.push({ icon: 'coffee', value: formatClock(rest), label: 'desc.' });
  return stats;
}

/** The block's name in its color, then its pills on one row. */
export function BlockHead({ block, letter, extra = [] }) {
  const stats = [...blockStats(block), ...extra];
  return <header className="block-head">
    <h3 className="block-kind">{blockKind(block, letter)}</h3>
    {stats.length > 0 && <p className="block-pills">
      {stats.map((stat) => <span key={`${stat.icon}${stat.before ?? ''}${stat.value}${stat.label ?? ''}`} className="block-pill">
        <Icon name={stat.icon} weight={2.4} />
        <span>{stat.before && `${stat.before} `}<b className="num">{stat.value}</b>{stat.label && ` ${stat.label}`}</span>
      </span>)}
    </p>}
  </header>;
}
