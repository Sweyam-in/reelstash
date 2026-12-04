import React, { useState } from 'react';
import { Button, Input } from '@spatika/react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { addSeriesMedia, createSeries, getSeries } from '../../api';
import { inTitleOrder, suggestSeriesName } from '../lib/seriesSelection';
import { plural } from '../lib/format';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { useResource } from '../lib/useResource';
import { Field, FormDialog } from './Form';

/** Puts the selected titles into a new or existing series, numbered in the order shown. */
export function SeriesAssignDialog({ videos, terms, onClose, onDone }) {
  const noun = terms.series.toLowerCase();
  const [ordered, setOrdered] = useState(() => inTitleOrder(videos));
  const [mode, setMode] = useState('new');
  const [name, setName] = useState(() => suggestSeriesName(inTitleOrder(videos).map(v => v.title)));
  const [target, setTarget] = useState('');
  const [query, setQuery] = useState('');
  const q = useDebouncedValue(query.trim(), 250);
  const existing = useResource(() => getSeries({ limit: 100, ...(q ? { q } : {}) }), [q]);
  // A series made here is kept if adding to it fails, so saving again doesn't try to create it twice.
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const options = existing.data?.items || [];
  const valid = mode === 'new' ? !!name.trim() : !!target;

  const move = (at, delta) => setOrdered(list => {
    const next = [...list];
    [next[at], next[at + delta]] = [next[at + delta], next[at]];
    return next;
  });

  async function save() {
    setSaving(true);
    setError('');
    try {
      let id = Number(target);
      let label = options.find(s => s.id === id)?.name;
      if (mode === 'new') {
        label = name.trim();
        if (created?.name === label) id = created.id;
        else {
          id = (await createSeries({ name: label })).id;
          setCreated({ id, name: label });
        }
      }
      const result = await addSeriesMedia(id, ordered.map(v => v.id));
      onDone({ name: label || terms.series, added: result.added });
    } catch (err) { setError(err.message || `Couldn't save the ${noun}.`); setSaving(false); }
  }

  return <FormDialog open onOpenChange={open => { if (!open) onClose(); }} title={`Add ${plural(videos.length, 'title')} to a ${noun}`}
    description={`A title belongs to one ${noun}; any that are in another one move here.`} dirty canSubmit={valid} submitting={saving}
    submitLabel={mode === 'new' ? `Create ${noun}` : `Add to ${noun}`} error={error} onSubmit={save}>
    <div className="booth-views" role="radiogroup" aria-label={`New or existing ${noun}`}>
      {[['new', `New ${noun}`], ['existing', `Existing ${noun}`]].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={mode === value} className="booth-chip booth-chip--btn" data-tone={mode === value ? 'teal' : undefined} onClick={() => setMode(value)}>{label}</button>)}
    </div>
    {mode === 'new'
      ? <Field label="Name" error={name.trim() ? undefined : 'Enter a name.'}>{props => <Input {...props} value={name} onChange={e => setName(e.target.value)} autoFocus />}</Field>
      : <>
        <Field label="Search">{props => <Input {...props} type="search" value={query} onChange={e => { setQuery(e.target.value); setTarget(''); }} autoFocus />}</Field>
        <Field label={terms.series} error={target ? undefined : `Choose a ${noun}.`} hint={existing.error ? `Couldn't load: ${existing.error.message}` : existing.data && !options.length ? 'Nothing found.' : 'New titles go after the ones already there.'}>
          {props => <select {...props} className="console-select" value={target} onChange={e => setTarget(e.target.value)}>
            <option value="">Choose…</option>
            {options.map(s => <option key={s.id} value={s.id}>{s.name} ({plural(s.mediaCount, 'title')})</option>)}
          </select>}
        </Field>
      </>}
    <ol className="booth-order" aria-label="Order of titles">
      {ordered.map((video, at) => <li key={video.id}>
        <span className="booth-order__n">{at + 1}</span>
        <span className="booth-order__title" title={video.title}>{video.title}</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${video.title} up`} disabled={at === 0} onClick={() => move(at, -1)}><ArrowUp size={14} /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${video.title} down`} disabled={at === ordered.length - 1} onClick={() => move(at, 1)}><ArrowDown size={14} /></Button>
      </li>)}
    </ol>
  </FormDialog>;
}
