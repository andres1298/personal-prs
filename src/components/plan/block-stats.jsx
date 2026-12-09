'use client';

import { Fragment, useLayoutEffect, useRef } from 'react';
import { blockStats, fitsColumn, isShortReps } from '../../lib/workout-view';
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
  return <span className={`${className} display num`} data-place={place}><Words text={text} /></span>;
}

/**
 * A line's volume from lineVolume: reps as Reps does, or a machine target with its unit small under
 * it ("20" over "cal"). With both divisions the men's is big and the women's goes small under it
 * with the unit ("20" over "/ 15 cal"). Short ones go in the column, long ones above the movement.
 */
export function Volume({ volume, className, place }) {
  if (!volume || fitsColumn(volume) !== (place === 'column')) return null;
  if (!volume.unit && !volume.women) return <Reps text={volume.num} className={className} place={place} />;
  const under = volume.women ? `/ ${volume.women}${volume.unit ? ` ${volume.unit}` : ''}` : volume.unit;
  return <span className={`${className} display num reps-stack`} data-place={place}>
    <span className="nowrap">{volume.num}</span><small>{under}</small>
  </span>;
}

/**
 * Text that wraps only between words, never at a hyphen ("Step-overs", "3-2-1"). The spaces stay
 * outside the words, so the line can break there; a single word longer than the line (a pasted link)
 * still breaks inside as a last resort instead of pushing the page sideways (see .word).
 */
export function Words({ text }) {
  return String(text).split(' ').map((word, index) => <Fragment key={index}>{index > 0 && ' '}<span className="word">{word}</span></Fragment>);
}

/**
 * Lines up a block's reps column: every cell takes the width of the widest, so a machine target
 * ("1000" over "m") never pushes its movement out of line with the others. Sets --rc on the element.
 */
export function useRepsColumn(deps) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const scope = ref.current;
    if (!scope) return undefined;
    const measure = () => {
      const cells = [...scope.querySelectorAll('[data-place="column"]')];
      // Measure each cell at its own width: under the current --rc a cell is already squeezed to it,
      // so a column set too narrow (before the fonts arrive) would otherwise never grow back.
      scope.style.removeProperty('--rc');
      if (!cells.length) return;
      const width = Math.ceil(Math.max(...cells.map((cell) => cell.getBoundingClientRect().width)));
      scope.style.setProperty('--rc', `${width}px`);
    };
    measure();
    // Fonts arriving and the window changing size change the widths.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(scope);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => observer?.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
