'use client';

import { useEffect, useRef, useState } from 'react';
import { isEmptyDraft, readScoreDraft, SCORE_KINDS, sameScore, scoreDraft } from '../../lib/block-score';
import { formatClock } from '../../lib/timer-engine';
import { formatScore } from '../../lib/training';
import { useAlert } from '../ui/alert';
import Icon from '../ui/icon';

// How long the card says "Guardado" after a save.
const SAVED_NOTICE_MS = 2500;

/**
 * A block's result, in three steps: an "Agregar …" button for its kind of result, then its field
 * with Guardar and Cancelar, then the saved value as a card that opens the field again to change or
 * remove it. Nothing is saved until Guardar. `onSave(score | null)` resolves true once the server
 * kept it; on a failure the field stays open with what was typed. `cap` is a For Time's limit (ms).
 */
export default function BlockScore({ type, score, cap = null, onSave }) {
  const alert = useAlert();
  const kind = SCORE_KINDS[type];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => scoreDraft(type, score));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(''); // '', 'saved' or 'removed'
  // Whether there was a saved result when the field opened: only that one can be removed.
  const [removable, setRemovable] = useState(false);
  const form = useRef(null);
  const trigger = useRef(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = setTimeout(() => setNotice(''), SAVED_NOTICE_MS);
    return () => clearTimeout(timeout);
  }, [notice]);
  // Opening the field puts the cursor in it, so the number pad comes up at once; closing it gives
  // the focus back to the button or card that took its place.
  useEffect(() => {
    if (editing) form.current?.querySelector('input')?.focus();
    else if (wasEditing.current) trigger.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [editing]);

  if (!kind) return null;

  function open() {
    setDraft(scoreDraft(type, score));
    setError('');
    setNotice('');
    setRemovable(score != null);
    setEditing(true);
  }
  const close = () => { setEditing(false); setError(''); };

  async function save(next) {
    setSaving(true);
    const saved = await onSave(next);
    setSaving(false);
    if (!saved) return;
    close();
    setNotice(next == null ? 'removed' : 'saved');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const read = readScoreDraft(type, draft);
    if (read.error) { setError(read.error); return; }
    if (read.score == null) return;
    if (sameScore(read.score, score)) { close(); setNotice('saved'); return; }
    // A time over the coach's cap usually means a typo, so it is saved only once confirmed.
    if (type === 'time' && cap && read.score.value * 1000 > cap) {
      const keep = await alert({
        title: 'Terminaste fuera del tiempo límite',
        message: `Registraste ${formatScore(read.score, 'time')} y el límite del coach era ${formatClock(cap)}. ¿Quieres guardarlo así?`,
        actions: [{ label: 'Corregir', role: 'cancel' }, { label: 'Guardar así', value: true }],
      });
      if (!keep) return;
    }
    await save(read.score);
  }

  async function remove() {
    const sure = await alert({
      title: `¿Quitar ${kind.label.toLowerCase()}?`,
      message: 'Se borra el resultado que registraste en este bloque.',
      actions: [{ label: 'Cancelar', role: 'cancel' }, { label: 'Quitar', role: 'destructive', value: true }],
    });
    if (sure) await save(null);
  }

  const status = notice === 'saved' && score != null ? `Resultado guardado: ${formatScore(score, type)}` : notice === 'removed' ? 'Resultado quitado' : '';
  return <div className="plan-score">
    <p className="visually-hidden" role="status">{status}</p>
    {editing ? <form ref={form} className="score-form" noValidate aria-label={kind.label} onSubmit={submit}
      onKeyDown={(event) => { if (event.key === 'Escape' && !saving) close(); }}>
      <ScoreInputs type={type} kind={kind} draft={draft} cap={cap} invalid={Boolean(error)}
        onChange={(patch) => { setDraft((current) => ({ ...current, ...patch })); setError(''); }} />
      {error && <p className="score-error" role="alert">{error}</p>}
      <div className="score-form-actions">
        <button type="button" className="plan-action" disabled={saving} onClick={close}>Cancelar</button>
        <button type="submit" className="plan-action go" disabled={saving || isEmptyDraft(draft)}>
          <Icon name="check" weight={3} />{saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
      {removable && <button type="button" className="score-remove" disabled={saving} onClick={remove}>
        <Icon name="xmark" weight={2.6} />Quitar {kind.label.toLowerCase()}
      </button>}
    </form>
      : score != null ? <button ref={trigger} type="button" className="score-card" data-notice={notice === 'saved'} onClick={open}
        aria-label={`${kind.label}: ${formatScore(score, type)}. Cambiar o quitar`}>
        <span className="score-check"><Icon name="check" weight={3.4} /></span>
        <span className="score-card-text">
          <span className="score-card-top">
            <small>{kind.label}</small>
            {notice === 'saved'
              ? <span className="score-card-side saved"><Icon name="check" weight={3} />Guardado</span>
              : <span className="score-card-side"><Icon name="pencil" weight={2.4} />Editar</span>}
          </span>
          <b className="display num">{formatScore(score, type)}</b>
        </span>
      </button>
        : <button ref={trigger} type="button" className="plan-action score-add" onClick={open}>
          <Icon name="plus" weight={2.8} />Agregar {kind.noun}
        </button>}
  </div>;
}

const digits = (text, max) => text.replace(/\D/g, '').slice(0, max);

/** The boxes of one kind of result: minutes and seconds, rounds and extra reps, or one number. */
function ScoreInputs({ type, kind, draft, cap, invalid, onChange }) {
  const seconds = useRef(null);
  if (type === 'time') return <div className="log-field time-field score-field">
    <span>{kind.label}</span>
    <span className="time-inputs">
      <input inputMode="numeric" aria-label="Minutos" placeholder="min" value={draft.min} enterKeyHint="next" aria-invalid={invalid}
        onChange={(event) => onChange({ min: digits(event.target.value, 3) })}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); seconds.current?.focus(); } }} />
      <b aria-hidden="true">:</b>
      <input ref={seconds} inputMode="numeric" aria-label="Segundos" placeholder="seg" value={draft.sec} enterKeyHint="done" aria-invalid={invalid}
        onChange={(event) => onChange({ sec: digits(event.target.value, 2) })} />
    </span>
    {cap ? <small className="time-cap">Límite {formatClock(cap)}</small> : null}
  </div>;
  if (type === 'rounds') return <div className="score-fields">
    <label className="log-field score-field">
      <span>Rondas</span>
      <input inputMode="numeric" placeholder="0" value={draft.rounds} enterKeyHint="next" aria-invalid={invalid}
        onChange={(event) => onChange({ rounds: digits(event.target.value, 3) })} />
    </label>
    <label className="log-field score-field">
      <span>+ Reps</span>
      <input inputMode="numeric" placeholder="0" value={draft.reps} enterKeyHint="done" aria-invalid={invalid}
        onChange={(event) => onChange({ reps: digits(event.target.value, 4) })} />
    </label>
  </div>;
  // Weights take a decimal with comma or dot; the rest are whole numbers.
  const clean = (text) => (type === 'weight' ? text.replace(/[^\d.,]/g, '').slice(0, 10) : digits(text, 6));
  return <label className="log-field score-field">
    <span>{kind.label}</span>
    <input inputMode={kind.inputMode} placeholder="0" value={draft.value} enterKeyHint="done" aria-invalid={invalid}
      onChange={(event) => onChange({ value: clean(event.target.value) })} />
    <small className="score-unit">{kind.unit}</small>
  </label>;
}
