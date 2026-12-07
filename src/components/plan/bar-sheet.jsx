'use client';

import { useState } from 'react';
import { moveInfo } from '../../lib/catalog';
import { ALL_PLATES, DEFAULT_PCT, computeLoad } from '../../lib/plates';
import { LoadPanel, WeightCard } from '../execute/execute-view';
import Sheet from '../ui/sheet';

const DEFAULT_SETTINGS = { bar: 45, plates: [...ALL_PLATES] };
const CLEAN = { extra: [], minus: [], sel: 0, panel: 'load' };

/**
 * The Execute calculator for one line of the plan, over the session. `request` is the line's load:
 * the movement and RM its percentage is based on, and the weight the athlete starts from (the
 * coach's, or the one they already logged). The chosen weight is logged for that line.
 */
export function startExercise({ movement, rm, base, pct, weight }) {
  if (movement && base > 0) return { ...CLEAN, view: 'run', free: false, move: movement, rm: rm ?? 1, base, pct: weight / base * 100 || pct || DEFAULT_PCT };
  return { ...CLEAN, view: 'run', free: true, move: null, rm: 1, base: weight, pct: 100 };
}

export default function BarSheet({ request, settings = DEFAULT_SETTINGS, records, onUse, onClose }) {
  return <Sheet open={Boolean(request)} onClose={onClose} title={request?.title ?? ''} className="bar-sheet">
    {request && <BarSheetBody key={request.key} request={request} settings={settings} records={records} onUse={onUse} onClose={onClose} />}
  </Sheet>;
}

function BarSheetBody({ request, settings, records, onUse, onClose }) {
  const [ex, setExState] = useState(() => startExercise(request));
  const setEx = (patch) => setExState((current) => ({ ...current, ...patch }));
  const color = ex.free || !ex.move ? '--b-gray' : moveInfo(ex.move).group.color;
  const { target } = computeLoad(ex, settings, !!settings.simple);
  return <div className="workbench bar-sheet-body" style={{ '--b': `var(${color})` }}>
    <WeightCard ex={ex} setEx={setEx} settings={settings} records={records} editable />
    <LoadPanel ex={ex} setEx={setEx} settings={settings} />
    <button type="button" className="filled-button bar-sheet-use" disabled={!(ex.base > 0)} onClick={() => { onUse(target); onClose(); }}>
      Usar {target} lb hoy
    </button>
  </div>;
}
