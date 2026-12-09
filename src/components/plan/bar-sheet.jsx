'use client';

import { useState } from 'react';
import { EQUIPMENT, moveInfo, parseValue } from '../../lib/catalog';
import { ALL_PLATES, computeLoad } from '../../lib/plates';
import { ANY_UNIT, standardWeights, startExercise } from '../../lib/workout-view';
import { LoadPanel, WeightCard } from '../execute/execute-view';
import Icon from '../ui/icon';
import Sheet from '../ui/sheet';

const DEFAULT_SETTINGS = { bar: 45, plates: [...ALL_PLATES] };
const MAX_WEIGHT = 2000;

/**
 * The weight of one line of the plan, over the session. A barbell line opens the Execute calculator
 * (`request` carries the movement and RM its percentage is based on); a dumbbell or kettlebell line
 * the coach asks to log opens the standard weights (`kind: 'unit'`); any other line with a weight
 * (free text) opens a plain weight. The chosen weight is logged for that line.
 */
export default function BarSheet({ request, settings = DEFAULT_SETTINGS, records, onUse, onClose }) {
  const Body = request?.kind === 'unit' ? UnitWeightSheetBody : request?.plain ? WeightSheetBody : BarSheetBody;
  return <Sheet open={Boolean(request)} onClose={onClose} title={request?.title ?? ''} className="bar-sheet">
    {request && <Body key={request.key} request={request} settings={settings} records={records} onUse={onUse} onClose={onClose} />}
  </Sheet>;
}

function UseButton({ weight, count = null, onUse, onClose }) {
  return <button type="button" className="filled-button bar-sheet-use" disabled={!(weight > 0)} onClick={() => { onUse(weight); onClose(); }}>
    Usar {count ? `${count}×` : ''}{weight > 0 ? weight : '—'} lb hoy
  </button>;
}

function BarSheetBody({ request, settings, records, onUse, onClose }) {
  const [ex, setExState] = useState(() => startExercise(request));
  const setEx = (patch) => setExState((current) => ({ ...current, ...patch }));
  const color = ex.free || !ex.move ? '--b-gray' : moveInfo(ex.move).group.color;
  const { target } = computeLoad(ex, settings, !!settings.simple);
  return <div className="workbench bar-sheet-body" style={{ '--b': `var(${color})` }}>
    <WeightCard ex={ex} setEx={setEx} settings={settings} records={records} editable />
    <LoadPanel ex={ex} setEx={setEx} settings={settings} />
    <UseButton weight={ex.base > 0 ? target : null} onUse={onUse} onClose={onClose} />
  </div>;
}

const STEPS = [-5, -2.5, 2.5, 5];
const clampWeight = (value) => Math.min(MAX_WEIGHT, Math.max(0, Math.round(value * 10) / 10));

/** A weight that is not loaded on a barbell: typed in lb, or moved in small steps. */
function WeightSheetBody({ request, onUse, onClose }) {
  const [weight, setWeight] = useState(request.weight > 0 ? request.weight : null);
  const [text, setText] = useState(weight == null ? '' : String(weight));
  const set = (value) => { const next = clampWeight(value); setWeight(next || null); setText(next ? String(next) : ''); };
  function commit() {
    const parsed = parseValue(text, 'weight');
    if (parsed > 0) set(parsed); else setText(weight == null ? '' : String(weight));
  }
  return <div className="weight-sheet-body" style={{ '--b': `var(${request.color ?? '--b-gray'})` }}>
    <label className="weight-sheet-field">
      <span className="visually-hidden">Peso en libras</span>
      <input inputMode="decimal" enterKeyHint="done" value={text} placeholder="0" onChange={(event) => setText(event.target.value)}
        onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      <small>lb</small>
    </label>
    <div className="weight-sheet-steps">
      {STEPS.map((step) => <button key={step} type="button" disabled={step < 0 && !(weight + step > 0)} onClick={() => set((weight ?? 0) + step)}>
        {step > 0 ? '+' : '−'}{Math.abs(step)}
      </button>)}
    </div>
    {request.coach != null && request.coach !== weight && <p className="weight-sheet-hint">El coach puso {request.coach} lb</p>}
    <UseButton weight={weight} onUse={onUse} onClose={onClose} />
  </div>;
}

/**
 * Dumbbells or kettlebells: one drawing per unit with the chosen weight, then the standard weights
 * as buttons (the same for everyone; the coach's is marked, and added when it is not one of them).
 * No typing and no small steps: the athlete taps what they used. The weight is per unit.
 */
function UnitWeightSheetBody({ request, onUse, onClose }) {
  // A movement the catalog no longer knows is still dumbbells or kettlebells (both lists).
  const equipment = request.equipment ? EQUIPMENT[request.equipment] : ANY_UNIT;
  const coach = request.coach ?? [];
  const list = standardWeights(request.equipment, [...coach, request.weight]);
  const [chosen, setChosen] = useState(request.weight > 0 ? request.weight : null);
  const { count } = request;
  return <div className="weight-sheet-body" style={{ '--b': `var(${request.color ?? '--b-gray'})` }}>
    <div className="unit-visual" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div className="unit" key={index}>
        <Icon name={equipment.icon} weight={1.6} /><b className="num">{chosen ?? '—'}<small>lb</small></b>
      </div>)}
    </div>
    {coach.length > 0 && <p className="pick-note">El coach puso <b>{count} × {coach.join(' / ')} lb</b>{count === 2 ? ', peso de cada una' : ''}.</p>}
    <div className="pick-grid" role="radiogroup" aria-label={`Peso de cada ${equipment.one} en libras`}>
      {list.map((weight) => <button type="button" key={weight} role="radio" aria-checked={weight === chosen} data-coach={coach.includes(weight)}
        aria-label={`${weight} lb${coach.includes(weight) ? ', el del coach' : ''}`} onClick={() => setChosen(weight)}>{weight}</button>)}
    </div>
    <UseButton weight={chosen} count={count} onUse={onUse} onClose={onClose} />
  </div>;
}
