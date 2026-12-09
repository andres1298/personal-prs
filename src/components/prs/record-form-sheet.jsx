'use client';

import { useRef, useState } from 'react';
import { RMS, formatValue, getCatalog, moveInfo, parseValue, recordFormOptions, today } from '../../lib/catalog';
import { useAlert } from '../ui/alert';
import Sheet from '../ui/sheet';
import { SegmentedControl } from '../ui/controls';

const firstMove = () => getCatalog().Lift.groups[0]?.moves[0] ?? '';
// The value field for each measurement type.
const FIELD = {
  weight: { label: 'Peso', inputMode: 'decimal', placeholder: 'lb', error: 'Escribe un peso mayor que cero.' },
  time: { label: 'Tiempo', inputMode: 'numeric', placeholder: 'mm:ss', error: 'Escribe el tiempo como mm:ss, por ejemplo 4:45.' },
  reps: { label: 'Repeticiones', inputMode: 'numeric', placeholder: 'reps', error: 'Escribe un número entero de repeticiones mayor que cero.' },
};

// The value as the member types it: time as mm:ss, everything else as a plain number.
const valueText = (record) => (record ? (moveInfo(record.move).type === 'time' ? formatValue(record.value, 'time') : String(record.value)) : '');

// `initial.record` is an existing record being edited; without it the form adds a new one.
function RecordForm({ initial, onSave, onDelete, formId, onSavingChange }) {
  const alert = useAlert();
  const editing = initial.record;
  // Built from the requested (or edited) movement once, so it stays offered after picking another one.
  // It leaves out the programming-only WOD section.
  const [options] = useState(() => recordFormOptions(editing?.move || initial.move));
  // A programming-only movement keeps no records, so the form starts on the first one instead.
  const requested = options.refused ? null : initial.move;
  const [move, setMove] = useState(editing?.move || requested || firstMove());
  const [value, setValue] = useState(valueText(editing));
  const [rm, setRm] = useState(editing?.rm || initial.rm || 1);
  const [date, setDate] = useState(editing?.date || today());
  const [notes, setNotes] = useState(editing?.notes || '');
  const [deleting, setDeleting] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { type } = moveInfo(move);

  async function submit(event) {
    event.preventDefault();
    const record = { move, value: parseValue(value, type), date, notes: notes.trim() };
    if (type === 'weight') record.rm = rm;
    if (!(record.value > 0)) { setInvalid(true); return; }
    onSavingChange(true);
    try {
      await onSave(record, editing);
    } catch (err) {
      await alert({ title: 'No se pudo guardar', message: err.message });
    } finally {
      onSavingChange(false);
    }
  }

  async function remove() {
    const confirmed = await alert({
      title: '¿Eliminar este registro?',
      message: 'Se borrará de tu historial y no se puede deshacer.',
      actions: [{ label: 'Cancelar', role: 'cancel' }, { label: 'Eliminar', role: 'destructive', value: true }],
    });
    if (!confirmed) return;
    setDeleting(true);
    onSavingChange(true);
    try {
      await onDelete(editing);
    } catch (err) {
      await alert({ title: 'No se pudo eliminar', message: err.message });
    } finally {
      setDeleting(false);
      onSavingChange(false);
    }
  }

  return <form id={formId} className="form" onSubmit={submit} noValidate>
    <div className="list form-group">
      <label className="field">
        <span>Movimiento</span>
        <select value={move} onChange={(event) => { setMove(event.target.value); setInvalid(false); }}>
          {options.groups.map((group) => <optgroup key={group.key} label={group.label}>
            {group.moves.map((m) => <option key={m}>{m}</option>)}
          </optgroup>)}
        </select>
      </label>
      <label className="field">
        <span>{FIELD[type].label}</span>
        <input required inputMode={FIELD[type].inputMode} placeholder={FIELD[type].placeholder}
          value={value} aria-invalid={invalid} onChange={(event) => { setValue(event.target.value); setInvalid(false); }} />
      </label>
      <label className="field">
        <span>Fecha</span>
        <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
    </div>
    {invalid && <p className="field-error" role="alert">{FIELD[type].error}</p>}
    {options.hidden && move === requested && <p className="field-note">Tenías {move} oculto en tus movimientos. Al guardar vuelve a mostrarse.</p>}
    {type === 'weight' && <SegmentedControl label="Repeticiones máximas" value={rm} onChange={setRm}
      options={RMS.map((n) => ({ value: n, label: `${n}RM` }))} />}
    <div className="list form-group">
      <label className="field stacked">
        <span>Notas</span>
        <textarea rows={3} value={notes} placeholder="Opcional" onChange={(event) => setNotes(event.target.value)} />
      </label>
    </div>
    {editing && <div className="list form-group">
      <button type="button" className="row row-button danger-row" disabled={deleting} onClick={remove}>
        {deleting ? 'Eliminando…' : 'Eliminar registro'}
      </button>
    </div>}
  </form>;
}

export default function RecordFormSheet({ form, onClose, onSave, onDelete }) {
  const last = useRef(form);
  if (form) last.current = form;
  const [saving, setSaving] = useState(false);
  const formId = 'record-form';
  return <Sheet open={!!form} onClose={onClose} title={last.current?.record ? 'Editar registro' : 'Nuevo registro'} layer={1}
    trailing={<>
      <button type="button" className="nav-text" onClick={onClose}>Cancelar</button>
      <button type="submit" form={formId} className="nav-text strong" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
    </>}>
    {last.current && <RecordForm key={last.current.id} initial={last.current} onSave={onSave} onDelete={onDelete}
      formId={formId} onSavingChange={setSaving} />}
  </Sheet>;
}
