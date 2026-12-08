'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CATALOG_TABS, CUSTOM_GROUP, EQUIPMENT, EQUIPMENT_KEYS, LIFT_EQUIPMENT, RECORD_TABS, TAB_CATEGORIES, TARGET_UNIT_KEYS, TARGET_UNITS, getCatalog,
} from '../../lib/catalog';
import { useAlert } from '../ui/alert';
import Icon from '../ui/icon';
import Sheet from '../ui/sheet';
import { SegmentedControl } from '../ui/controls';

const NAME_MAX = 40;
const GROUP_MAX = 24;
const NEW_GROUP = '';
const TAB_HINTS = {
  Lift: 'Se mide en libras con 1RM, 3RM o 5RM. Aparece en Execute y en la carga rápida.',
  Cardio: 'Se mide en tiempo (mm:ss); un tiempo menor es mejor.',
  Benchmarks: 'Se mide en tiempo (mm:ss); un tiempo menor es mejor.',
  Gymnastics: 'Se mide en repeticiones máximas sin pausa; más es mejor. Aparece en Execute y en la carga rápida.',
  WOD: 'Solo para programar, sin récord. Aparece en el editor del coach y en el plan del atleta, no en Execute, la carga rápida ni Récords.',
};
// The equipment a section suggests; the coach can pick any other.
// What a section starts with. Cardio is not always a machine (a run), so it starts without equipment.
const TAB_EQUIPMENT = { Lift: 'barbell', Cardio: 'none', Benchmarks: 'none', Gymnastics: 'none' };
const EQUIPMENT_HINTS = {
  barbell: 'Como siempre: lb o % de un PR y la calculadora de discos.',
  vest: 'Escribes el peso del chaleco en cada línea; el atleta lo ve fijo.',
  none: 'Sin carga.',
};

// The section's groups, with "Mis movimientos" always offered as the default place.
function groupsOf(tab) {
  const groups = getCatalog()[tab].groups.map(({ name, color }) => ({ name, color }));
  if (!groups.some((group) => group.name === CUSTOM_GROUP.name)) groups.push(CUSTOM_GROUP);
  return groups;
}

/**
 * Creates an own movement. `preset` opens the sheet ({ tab, group, name, programming }) and can
 * preselect the section, the category and the name. `programming` (the coach's editor) adds the WOD
 * section and the equipment, which decides the fields of the lines that use the movement.
 */
export default function NewMovementSheet({ preset, onClose, onCreate }) {
  const alert = useAlert();
  const [name, setName] = useState('');
  const [tab, setTab] = useState('Lift');
  const [group, setGroup] = useState(CUSTOM_GROUP.name);
  const [newGroup, setNewGroup] = useState('');
  const [saving, setSaving] = useState(false);
  const [equipment, setEquipment] = useState('none');
  const [count, setCount] = useState(2);
  const [unit, setUnit] = useState('cal');
  const programming = Boolean(preset?.programming);
  const tabs = programming ? CATALOG_TABS : RECORD_TABS;
  const newGroupInput = useRef(null);
  const groups = groupsOf(tab);
  const creatingGroup = group === NEW_GROUP;
  const canSave = name.trim() && (!creatingGroup || newGroup.trim()) && !saving;

  useEffect(() => {
    if (!preset) return;
    const startTab = (preset.programming ? CATALOG_TABS : RECORD_TABS).includes(preset.tab) ? preset.tab : 'Lift';
    setName(preset.name ?? ''); setNewGroup(''); setTab(startTab);
    setEquipment(TAB_EQUIPMENT[startTab] ?? 'dumbbell'); setCount(2); setUnit('cal');
    setGroup(preset.group && groupsOf(startTab).some((g) => g.name === preset.group) ? preset.group : CUSTOM_GROUP.name);
  }, [preset]);

  function changeTab(next) {
    setTab(next);
    if (TAB_EQUIPMENT[next]) setEquipment(TAB_EQUIPMENT[next]);
    if (!creatingGroup) setGroup(CUSTOM_GROUP.name);
  }

  function startNewGroup() {
    setGroup(NEW_GROUP);
    requestAnimationFrame(() => newGroupInput.current?.focus());
  }

  async function save(event) {
    event.preventDefault();
    if (!canSave) return;
    const input = { name, category: TAB_CATEGORIES[tab] };
    if (programming) {
      input.equipment = equipment;
      if (EQUIPMENT[equipment].kind === 'unit') input.defaultCount = count;
      if (EQUIPMENT[equipment].kind === 'machine') input.defaultTarget = unit;
    }
    // Without a group the server keeps the movement in "Mis movimientos".
    if (creatingGroup) input.groupName = newGroup;
    else if (group !== CUSTOM_GROUP.name) input.groupName = group;
    setSaving(true);
    try {
      await onCreate(input);
      onClose();
    } catch (err) {
      await alert({ title: 'No se pudo crear', message: err.message });
    } finally { setSaving(false); }
  }

  return <Sheet open={!!preset} onClose={onClose} title="Nuevo movimiento" layer={3}
    trailing={<>
      <button type="button" className="nav-text" onClick={onClose}>Cancelar</button>
      <button type="submit" form="new-movement-form" className="nav-text strong" disabled={!canSave}>
        {saving ? 'Guardando…' : 'Guardar'}
      </button>
    </>}>
    <form id="new-movement-form" className="form" onSubmit={save} noValidate>
      <div className="list form-group">
        <label className="field">
          <span>Nombre</span>
          <input required maxLength={NAME_MAX} autoComplete="off" placeholder="Thruster" value={name}
            onChange={(event) => setName(event.target.value)} />
        </label>
      </div>

      <h3 className="list-header">Sección</h3>
      <SegmentedControl label="Sección" value={tab} onChange={changeTab}
        options={tabs.map((key) => ({ value: key, label: key }))} />
      <p className="list-footer form-group">{TAB_HINTS[tab]}</p>

      {programming && <EquipmentPicker equipment={equipment} lift={tab === 'Lift'} count={count} unit={unit} onEquipment={setEquipment} onCount={setCount} onUnit={setUnit} />}

      <h3 className="list-header">Categoría</h3>
      <div className="chips wrap" role="group" aria-label="Categoría">
        {groups.map((g) => <button type="button" key={g.name} className="chip" aria-pressed={g.name === group}
          style={{ '--c': `var(${g.color})` }} onClick={() => setGroup(g.name)}>{g.name}</button>)}
        <button type="button" className="chip add" aria-pressed={creatingGroup} onClick={startNewGroup}>
          <Icon name="plus" weight={2.6} />Nueva categoría
        </button>
      </div>
      {creatingGroup && <div className="list form-group">
        <label className="field">
          <span>Categoría</span>
          <input ref={newGroupInput} required maxLength={GROUP_MAX} autoComplete="off" placeholder="Gimnasia" value={newGroup}
            onChange={(event) => setNewGroup(event.target.value)} />
        </label>
      </div>}
      <p className="list-footer">
        {creatingGroup
          ? `Se crea en ${tab} y la puedes usar en tus próximos movimientos.`
          : programming ? `Aparecerá en ${tab} dentro de ${group}. Tus atletas lo ven en su plan.` : `Aparecerá en ${tab} dentro de ${group}. Solo tú lo ves.`}
      </p>
    </form>
  </Sheet>;
}

/** What the movement is done with, and what its lines start with: 1 or 2 units, or a target unit. */
function EquipmentPicker({ equipment, lift, count, unit, onEquipment, onCount, onUnit }) {
  const chosen = EQUIPMENT[equipment];
  return <>
    <h3 className="list-header">Implemento</h3>
    <div className="eq-grid form-group" role="radiogroup" aria-label="Implemento">
      {/* A lift's record is a weight: it is always loaded and never a machine. */}
      {EQUIPMENT_KEYS.filter((key) => !lift || LIFT_EQUIPMENT.includes(key)).map((key) => <button type="button" key={key} role="radio" aria-checked={key === equipment} onClick={() => onEquipment(key)}>
        <Icon name={EQUIPMENT[key].icon} weight={1.8} />{EQUIPMENT[key].label}
      </button>)}
    </div>
    {chosen.kind === 'unit' && <>
      <h3 className="list-header">Cantidad por defecto</h3>
      <div className="choice count-choice" role="radiogroup" aria-label="Cantidad por defecto">
        {[1, 2].map((option) => <button type="button" key={option} role="radio" aria-checked={option === count} onClick={() => onCount(option)}>
          <Icon name={option === 2 ? chosen.pair : chosen.icon} weight={1.9} />{option}
        </button>)}
      </div>
      <p className="list-footer form-group">La línea empieza con {count} {count === 1 ? chosen.one : chosen.many}; puedes cambiarlo en cada línea.</p>
    </>}
    {chosen.kind === 'machine' && <>
      <h3 className="list-header">Meta por defecto</h3>
      <div className="choice" role="radiogroup" aria-label="Meta por defecto">
        {TARGET_UNIT_KEYS.map((key) => <button type="button" key={key} role="radio" aria-checked={key === unit} onClick={() => onUnit(key)}>{TARGET_UNITS[key].long}</button>)}
      </div>
      <p className="list-footer form-group">La meta va en la columna de reps; sin peso.</p>
    </>}
    {EQUIPMENT_HINTS[chosen.kind] && <p className="list-footer form-group">{EQUIPMENT_HINTS[chosen.kind]}</p>}
  </>;
}
