'use client';

import { useState } from 'react';
import { RECORD_TABS, bestRecord, firstRm, recordCatalog } from '../../lib/catalog';
import Icon from '../ui/icon';
import { List, Row } from '../ui/list';
import { LargeTitle } from '../ui/nav-bar';
import { SegmentedControl } from '../ui/controls';
import RecordValue from '../ui/record-value';
import Skeleton, { Loading, SkeletonList } from '../ui/skeleton';

// Placeholders while the records load: group chips and two groups of rows.
const CHIP_SKELETONS = 4;
const GROUP_SKELETONS = [3, 6];

export default function PrsView({ records, loading = false, banner, busy, onQuick, onOpen }) {
  const [tab, setTab] = useState('Lift');
  const [group, setGroup] = useState(null);
  const { type, groups } = recordCatalog()[tab];
  const visible = group ? groups.filter((g) => g.name === group) : groups;

  const label = (move) => {
    if (type === 'weight') {
      const rm = firstRm(records, move);
      return rm ? <>{bestRecord(records, move, rm).value}<small>lb</small>{rm > 1 && <em>{rm}RM</em>}</> : null;
    }
    const best = bestRecord(records, move);
    return best ? <RecordValue value={best.value} type={type} /> : null;
  };

  return <>
    <LargeTitle title="PRs" subtitle="Tus mejores marcas" wideAction
      trailing={<button type="button" className="pill-btn" data-tour="quick-upload" onClick={onQuick} disabled={busy}>
        <Icon name="bolt" fill /> Carga rápida
      </button>} />
    {banner}
    <SegmentedControl label="Categoría" value={tab} onChange={(next) => { setTab(next); setGroup(null); }}
      options={RECORD_TABS.map((key) => ({ value: key, label: key }))} />
    {loading ? <Loading label="Cargando tus PRs">
      <div className="chips" data-tour="prs-groups">
        {Array.from({ length: CHIP_SKELETONS }, (_, index) => <Skeleton key={index} className="skeleton-chip" />)}
      </div>
      {GROUP_SKELETONS.map((rows, index) => <SkeletonList key={index} rows={rows} header />)}
    </Loading> : <>
      <div className="chips" role="group" aria-label="Grupos" data-tour="prs-groups">
        {groups.map((g) => {
          const count = g.moves.filter((move) => records.some((r) => r.move === move)).length;
          return <button type="button" key={g.name} className="chip" aria-pressed={g.name === group} style={{ '--c': `var(${g.color})` }}
            onClick={() => setGroup(group === g.name ? null : g.name)}>
            <span>{g.name}</span><small className="num">{count}/{g.moves.length}</small>
          </button>;
        })}
      </div>
      {visible.map((g) => <List key={g.name} header={<><i className="dot" style={{ '--c': `var(${g.color})` }} />{g.name}</>}>
        {g.moves.map((move) => {
          const value = label(move);
          return <Row key={move} title={move} chevron onClick={() => onOpen(move)} value={!!value} detail={value || <span className="muted">—</span>} />;
        })}
      </List>)}
    </>}
  </>;
}
