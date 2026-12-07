import { blockStats, isShortReps } from '../../lib/workout-view';
import { TEMPLATES } from '../timer/timer-views';
import Icon from '../ui/icon';

/** What the block's header says it is: its title and its format ("Fuerza · EMOM"), or "Bloque A". */
export function blockKind(block, letter) {
  const format = block.timer ? TEMPLATES[block.timer.type].name : '';
  return [block.title, format].filter(Boolean).join(' · ') || `Bloque ${letter}`;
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

/**
 * A line's reps, big in the block's color. Short ones ("12", "5×3") get their own column beside the
 * movement; longer ones ("21-15-9") sit above it, so the movement keeps its width. Nothing for none.
 */
export function Reps({ text, className, place }) {
  if (!text || isShortReps(text) !== (place === 'column')) return null;
  // A ladder breaks between words only, never inside "3-2-1".
  return <span className={`${className} display num`} data-place={place}>
    {text.split(' ').map((word, index) => <span key={index} className="nowrap">{index > 0 && ' '}{word}</span>)}
  </span>;
}
