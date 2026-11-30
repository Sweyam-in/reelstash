import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@spatika/react';
import { Check, ClipboardCheck, ExternalLink, Layers, Search, Sparkles, Undo2, Zap } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@spatika/react';
import { artworkUrl, confirmReview, dismissMatchSuggestion, getMatchSuggestions, getOverview, getReviewQueue, matchMediaProvider, unmatchMediaProvider } from '../../api';
import { bestCandidate, laneItems, reasonFor } from '../lib/reviewLanes';
import { useResource } from '../lib/useResource';
import { mediaHref } from '../../appLinks';
import { EmptyState, ErrorState, PageHeader, PageStack, Panel, ProgressBar, SkeletonRows, Status, useConfirm } from '../components';
import { formatNumber, plural } from '../lib/format';
import { LibraryScopeSelect, useAdminLibrary } from '../lib/libraryScope';
import { useNotify } from '../lib/notify';
import { useUrlState } from '../lib/useUrlState';

// The server pages at most 200 suggestions per request; Review pages through up to LOAD of them.
const PAGE = 200;
const LOAD = 1000;

export async function loadSuggestions(params) {
  const first = await getMatchSuggestions({ limit: PAGE, offset: 0, ...params });
  const items = [...(first.items || [])];
  const total = first.total || items.length;
  while (items.length < Math.min(total, LOAD)) {
    const next = await getMatchSuggestions({ limit: PAGE, offset: items.length, ...params });
    if (!next.items?.length) break;
    items.push(...next.items);
  }
  return { items, total };
}
const scoreTone = score => (score >= 90 ? 'ok' : score >= 70 ? 'warn' : 'neutral');

// Keys for working through the queue without the mouse: J/K move, 1–9 pick a candidate, X rejects them all.
function isTyping(event) {
  const el = event.target;
  return event.metaKey || event.ctrlKey || event.altKey || el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

function Candidate({ candidate, number, busy, onAccept }) {
  const score = Math.round(candidate.score || 0);
  return <li className="console-candidate">
    <div className="console-candidate__main">
      <span className="console-candidate__title" title={candidate.title}>{candidate.title}</span>
      <span className="console-row__meta">{[candidate.site, candidate.date].filter(Boolean).join(' · ') || 'No details'}{candidate.performers?.length ? ` · ${candidate.performers.slice(0, 4).join(', ')}${candidate.performers.length > 4 ? ` +${candidate.performers.length - 4}` : ''}` : ''}</span>
    </div>
    <div className="console-candidate__flags">
      <Status tone={scoreTone(score)}>{score}% match</Status>
      <span className="console-tag">{candidate.provider}</span>
      {candidate.siteMatch && <span className="console-tag" data-tone="accent">Studio</span>}
      {candidate.dateMatch && <span className="console-tag" data-tone="accent">Date</span>}
    </div>
    <Button size="sm" disabled={busy} onClick={() => onAccept(candidate)} leadingIcon={<Check size={14} />}>Use this{number <= 9 && <kbd className="console-kbd">{number}</kbd>}</Button>
  </li>;
}

const MatchRow = React.forwardRef(function MatchRow({ item, busy, focused, onFocus, onAccept, onDismiss }, ref) {
  return <section ref={ref} className="console-panel console-match" data-focused={focused || undefined} onClick={onFocus} aria-label={`Matches for ${item.fileName || item.title}`}>
    <header className="console-panel__head">
      <div className="console-match__source">
        <img className="console-thumb" src={artworkUrl(item.mediaItemId, 'thumbnail', item.posterImageId)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
        <div><p className="console-panel__sub">Your file · {reasonFor(item)}</p><h3 title={item.fileName}>{item.fileName || item.title}</h3></div>
      </div>
      <div className="console-panel__actions">
        <Button size="sm" variant="outline" asChild><a href={mediaHref(`/library/${item.mediaItemId}`)}><Search size={14} /> Search manually</a></Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDismiss(item)}>None of these<kbd className="console-kbd">X</kbd></Button>
      </div>
    </header>
    <ul className="console-candidates">
      {(item.candidates || []).map((candidate, index) => <Candidate key={`${candidate.provider}:${candidate.externalId}`} candidate={candidate} number={index + 1} busy={busy} onAccept={c => onAccept(item, c)} />)}
    </ul>
  </section>;
});


// Several matches applied in one go (quick wins, a batch): one confirm, then one request per title.
function useBulkAccept({ onDone }) {
  const notify = useNotify();
  const confirm = useConfirm();
  const [progress, setProgress] = useState(null);
  async function run(pairs, { title, affects }) {
    if (!pairs.length) return;
    const ok = await confirm({ title, consequence: 'Each title gets the poster, cast, studio and details of its match, and its NFO is written. Titles you skip stay in Review.', affects, reversible: 'Yes, one title at a time from its editor (Match › Unlink).', confirmLabel: `Confirm ${plural(pairs.length, 'match', 'matches')}` });
    if (!ok) return;
    const done = [];
    setProgress({ done: 0, total: pairs.length });
    for (const [item, candidate] of pairs) {
      try { await matchMediaProvider(item.mediaItemId, candidate.provider, candidate.externalId); done.push(item); }
      catch (err) { notify.error(`match ${item.fileName || item.title}`, err); }
      setProgress({ done: done.length, total: pairs.length });
    }
    setProgress(null);
    if (done.length) notify.success(`${plural(done.length, 'match', 'matches')} confirmed`);
    onDone(done);
  }
  return { run, progress };
}

function CandidateCell({ item }) {
  const best = bestCandidate(item);
  if (!best) return <span className="console-muted">No candidate</span>;
  return <span className="console-review-pick"><span className="console-row__title">{best.title}</span><span className="console-row__meta">{[best.provider, best.site, best.date].filter(Boolean).join(' · ')}</span></span>;
}

function PickTable({ items, picked, onToggle, label }) {
  return <div className="console-table-responsive"><Table className="console-stack-table">
    <TableHeader><TableRow><TableHead className="console-check-cell"><span className="console-sr-only">Include</span></TableHead><TableHead>Your file</TableHead><TableHead>Becomes</TableHead><TableHead className="console-num-cell">Match</TableHead></TableRow></TableHeader>
    <TableBody>{items.map(item => {
      const best = bestCandidate(item);
      return <TableRow key={item.mediaItemId} data-selected={picked.has(item.mediaItemId) || undefined}>
        <TableCell className="console-check-cell"><input type="checkbox" checked={picked.has(item.mediaItemId)} onChange={() => onToggle(item.mediaItemId)} aria-label={`${label}: ${item.fileName || item.title}`} /></TableCell>
        <TableCell><span className="console-mono console-small" title={item.fileName}>{item.fileName || item.title}</span></TableCell>
        <TableCell><CandidateCell item={item} /></TableCell>
        <TableCell className="console-num-cell">{best ? <Status tone={scoreTone(Math.round(best.score || 0))}>{Math.round(best.score || 0)}%</Status> : '—'}</TableCell>
      </TableRow>;
    })}</TableBody>
  </Table></div>;
}

function usePicked(items, test = () => true) {
  const [picked, setPicked] = useState(() => new Set(items.filter(test).map(i => i.mediaItemId)));
  const ids = items.map(i => i.mediaItemId).join(',');
  useEffect(() => { setPicked(new Set(items.filter(test).map(i => i.mediaItemId))); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = id => setPicked(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  return [picked, toggle];
}

function QuickLane({ items, onAccepted }) {
  const [picked, toggle] = usePicked(items);
  const bulk = useBulkAccept({ onDone: onAccepted });
  const chosen = items.filter(i => picked.has(i.mediaItemId));
  if (!items.length) return <Panel bodyless><EmptyState icon={Zap} title="No quick wins right now" message="Matches land here when one candidate scores 90% or more and is clearly ahead of the rest." /></Panel>;
  return <Panel title="Quick wins" subtitle="One clear winner each: 90% or more, at least 10 points ahead of the next candidate. Untick any you want to look at first."
    actions={<Button disabled={!chosen.length || !!bulk.progress} onClick={() => bulk.run(chosen.map(i => [i, bestCandidate(i)]), { title: `Confirm ${plural(chosen.length, 'match', 'matches')}?`, affects: plural(chosen.length, 'title') })} leadingIcon={<Check size={14} />}>Confirm {chosen.length}</Button>} bodyless>
    {bulk.progress && <div className="console-panel__body"><ProgressBar percent={Math.round((bulk.progress.done / bulk.progress.total) * 100)} label="Confirming matches" /></div>}
    <PickTable items={items} picked={picked} onToggle={toggle} label="Include" />
  </Panel>;
}

function Batch({ batch, onAccepted }) {
  const [picked, toggle] = usePicked(batch.items, i => (bestCandidate(i)?.score || 0) >= 70);
  const bulk = useBulkAccept({ onDone: onAccepted });
  const chosen = batch.items.filter(i => picked.has(i.mediaItemId));
  const weak = batch.items.length - batch.items.filter(i => (bestCandidate(i)?.score || 0) >= 70).length;
  return <Panel title={batch.key} subtitle={`${plural(batch.items.length, 'file')}${weak ? ` · ${weak} under 70%, left unticked` : ' · all 70% or more'}`}
    actions={<Button disabled={!chosen.length || !!bulk.progress} onClick={() => bulk.run(chosen.map(i => [i, bestCandidate(i)]), { title: `Confirm ${plural(chosen.length, 'episode')} of ${batch.key}?`, affects: batch.key })} leadingIcon={<Check size={14} />}>Confirm {chosen.length}</Button>} bodyless>
    {bulk.progress && <div className="console-panel__body"><ProgressBar percent={Math.round((bulk.progress.done / bulk.progress.total) * 100)} label="Confirming episodes" /></div>}
    <PickTable items={batch.items} picked={picked} onToggle={toggle} label="Include" />
  </Panel>;
}

function LookLane({ items, onAccept, onDismiss, busyId }) {
  const [focus, setFocus] = useState(0);
  const rowRefs = useRef([]);
  useEffect(() => { if (focus >= items.length) setFocus(Math.max(0, items.length - 1)); }, [items, focus]);
  useEffect(() => { rowRefs.current[focus]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [focus]);
  useEffect(() => {
    const onKey = event => {
      if (!items.length || isTyping(event) || document.querySelector('[role=dialog]')) return;
      const item = items[focus];
      const key = event.key.toLowerCase();
      if (key === 'j') setFocus(i => Math.min(items.length - 1, i + 1));
      else if (key === 'k') setFocus(i => Math.max(0, i - 1));
      else if (key === 'x' && item && busyId == null) onDismiss(item);
      else if (/^[1-9]$/.test(key) && item && busyId == null) { const candidate = item.candidates?.[Number(key) - 1]; if (candidate) onAccept(item, candidate); else return; }
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!items.length) return <Panel bodyless><EmptyState icon={Sparkles} title="Nothing needs a closer look" message="Close calls and low scores land here. Right now every suggestion is a quick win or part of a batch." /></Panel>;
  return <>
    <p className="console-muted console-small">{plural(items.length, 'title')} with close or weak candidates. <span className="console-keys"><kbd className="console-kbd">J</kbd>/<kbd className="console-kbd">K</kbd> move · <kbd className="console-kbd">1</kbd>–<kbd className="console-kbd">9</kbd> use a match · <kbd className="console-kbd">X</kbd> none of these</span></p>
    {items.map((item, index) => <MatchRow key={item.mediaItemId} ref={el => { rowRefs.current[index] = el; }} item={item} focused={index === focus} onFocus={() => setFocus(index)} busy={busyId === item.mediaItemId} onAccept={onAccept} onDismiss={onDismiss} />)}
  </>;
}

function LaneCard({ id, active, tone, title, count, detail, action, onSelect, to }) {
  const body = <><span className="console-lane__title" data-tone={tone}>{title}</span><b className="console-lane__count">{count ?? '—'}</b><span className="console-lane__detail">{detail}</span>
    {active ? <span className="console-lane__here">You are here</span> : action && <span className="spk-btn spk-btn--outline spk-btn--sm console-lane__action">{action}</span>}</>;
  return to ? <Link to={to} className="console-lane">{body}</Link>
    : <button type="button" className="console-lane" aria-pressed={active} data-lane={id} onClick={onSelect}>{body}</button>;
}

// The board's focus mode: one title at a time, the file against its best candidate.
const yearOf = text => (String(text || '').match(/\b(19|20)\d{2}\b/) || [])[0] || null;
const norm = text => String(text || '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function compareRows(item, best) {
  const fileTitle = item.title || item.fileName;
  const fileYear = yearOf(item.fileName) || yearOf(item.title);
  const candYear = yearOf(best.date);
  const titleOk = !!norm(best.title) && (norm(fileTitle).includes(norm(best.title)) || norm(best.title).includes(norm(fileTitle)));
  return [
    { k: 'Title', f: fileTitle, c: best.title, ok: titleOk, mono: true },
    { k: 'Year', f: fileYear || '—', c: best.date || '—', ok: best.dateMatch ? true : fileYear && candYear ? fileYear === candYear : null },
    { k: 'Studio', f: '—', c: best.site || '—', ok: best.siteMatch ? true : null },
    { k: 'People', f: '—', c: best.performers?.length ? best.performers.slice(0, 4).join(', ') : '—', ok: null },
    { k: 'Source', f: item.fileName || '—', c: best.provider, ok: null, mono: true },
  ];
}

function Focus({ item, position, total, busy, onAccept, onDismiss, onLater, onMove }) {
  const navigate = useNavigate();
  const candidates = item.candidates || [];
  const best = candidates[0];
  const editHref = tab => `/admin/videos?edit=${item.mediaItemId}&tab=${tab}`;
  useEffect(() => {
    const onKey = event => {
      if (isTyping(event) || document.querySelector('[role=dialog]') || busy) return;
      const key = event.key.toLowerCase();
      if (key === 'enter' && best) onAccept(item, best);
      else if (key === 'j') onMove(1);
      else if (key === 'k') onMove(-1);
      else if (key === 'x') onDismiss(item);
      else if (key === 's') onLater(item);
      else if (key === 'e') navigate(editHref('details'));
      else if (key === '/' || key === 'l') navigate(editHref('match'));
      else if (/^[1-9]$/.test(key) && candidates[Number(key) - 1]) onAccept(item, candidates[Number(key) - 1]);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const score = best ? Math.round(best.score || 0) : null;
  return <section className="console-panel booth-focus" aria-label={`Matches for ${item.fileName || item.title}`}>
    <div className="console-panel__head">
      <span className="booth-chip" data-tone="sig">Match · {position} of {total}</span>
      {best && <span className="booth-chip booth-chip--o">{best.provider}</span>}
      <span className="booth-sp" />
      <span className="console-muted" style={{ fontSize: 12.5 }}>Here because: {reasonFor(item)}</span>
    </div>
    <div className="console-panel__body booth-focus__pair">
      <div className="booth-focus__side"><span className="booth-cap">From the file</span>
        <img className="booth-focus__frame" src={artworkUrl(item.mediaItemId, 'thumbnail', item.posterImageId)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
        <span className="console-mono booth-wrap">{item.fileName || item.title}</span>
        <a className="console-link console-small" href={mediaHref(`/library/${item.mediaItemId}`)}>Open in the library</a>
      </div>
      {best ? <div className="booth-focus__side"><span className="booth-cap">Best candidate · {best.provider}</span>
        <div className="booth-focus__cand">
          {best.poster ? <img className="booth-poster" src={best.poster} alt="" loading="lazy" /> : <span className="booth-poster booth-poster--empty" aria-hidden="true" />}
          <div className="booth-focus__candcopy"><b className="booth-focus__title">{best.title}</b><span className="console-muted">{[best.date, best.site].filter(Boolean).join(' · ') || 'No details'}</span>
            {best.performers?.length > 0 && <span className="console-small" style={{ color: 'var(--ink-2)' }}>{best.performers.slice(0, 4).join(', ')}</span>}
            <span className="booth-focus__score"><b className="console-num">{score}%</b><span className="console-muted console-small">confidence</span></span></div>
        </div>
      </div> : <div className="booth-focus__side console-muted">No candidates left for this title.</div>}
    </div>
    {best && <table className="booth-cmp"><thead><tr><th style={{ width: '18%' }}>Detail</th><th style={{ width: '34%' }}>File says</th><th style={{ width: '34%' }}>{best.title}</th><th><span className="console-sr-only">Agreement</span></th></tr></thead>
      <tbody>{compareRows(item, best).map(row => <tr key={row.k}><td className="console-muted">{row.k}</td><td className={row.mono ? 'console-mono booth-wrap' : undefined}>{row.f}</td><td>{row.c}</td>
        <td className={row.ok === true ? 'booth-yes' : row.ok === false ? 'booth-no' : 'console-muted'} style={{ textAlign: 'right' }}>{row.ok === true ? '✓ match' : row.ok === false ? '≠ differs' : '—'}</td></tr>)}</tbody></table>}
    {candidates.length > 1 && <div className="console-panel__body booth-focus__alts"><span className="booth-cap">Other candidates</span>
      {candidates.slice(1, 9).map((c, i) => <button type="button" key={`${c.provider}:${c.externalId}`} className="booth-alt" disabled={busy} onClick={() => onAccept(item, c)} aria-label={`Use ${c.title}`}>
        <span className="spk-kbd">{i + 2}</span>
        {c.poster ? <img className="booth-poster booth-poster--thumb" src={c.poster} alt="" loading="lazy" /> : <span className="booth-poster booth-poster--thumb booth-poster--empty" aria-hidden="true" />}
        <span className="booth-alt__copy"><b>{c.title}</b> <span className="console-muted">{[c.date, c.site, c.provider].filter(Boolean).join(' · ')}</span></span>
        {c.dateMatch && <span className="booth-chip" data-tone="ok">date</span>}{c.siteMatch && <span className="booth-chip" data-tone="ok">studio</span>}
        <b className="console-num">{Math.round(c.score || 0)}%</b>
      </button>)}
    </div>}
    <div className="booth-savebar">
      <Button disabled={busy || !best} onClick={() => onAccept(item, best)}>Confirm {best?.title || ''} <span className="spk-kbd booth-kbd--on-brand">↵</span></Button>
      <Button variant="ghost" onClick={() => navigate(editHref('match'))}>Search <span className="spk-kbd">/</span></Button>
      <Button variant="ghost" onClick={() => navigate(editHref('details'))}>Edit by hand <span className="spk-kbd">E</span></Button>
      <span className="booth-sp" />
      <Button variant="ghost" disabled={busy} onClick={() => onLater(item)}>Later <span className="spk-kbd">S</span></Button>
      <Button variant="destructive-soft" disabled={busy} onClick={() => onDismiss(item)}>None fit <span className="spk-kbd">X</span></Button>
    </div>
  </section>;
}

function UpNext({ items, index, onPick, view, onView, guessCount }) {
  return <section className="console-panel" aria-label="Up next">
    <div className="console-panel__head"><h2 className="console-panel__title">Up next</h2></div>
    <div className="console-table-toolbar" style={{ gap: 6 }}>
      <button type="button" className="booth-chip booth-chip--btn" data-tone={view === 'matches' ? 'teal' : undefined} aria-pressed={view === 'matches'} onClick={() => onView('matches')}>Matches {items.length}</button>
      <button type="button" className="booth-chip booth-chip--btn" data-tone={view === 'guesses' ? 'teal' : undefined} aria-pressed={view === 'guesses'} onClick={() => onView('guesses')}>Filename guesses {guessCount ?? '…'}</button>
      <Link className="booth-chip booth-chip--btn" to="/admin/people">Look-alike people</Link>
    </div>
    {view === 'matches' && <ul className="console-rows">{items.slice(0, 12).map((item, i) => <li key={item.mediaItemId}>
      <button type="button" className="console-row booth-next" aria-current={i === index || undefined} onClick={() => onPick(i)}>
        <img className="booth-poster booth-poster--thumb" src={artworkUrl(item.mediaItemId, 'thumbnail', item.posterImageId)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
        <span className="console-row__main"><span className="console-row__title">{item.fileName || item.title}</span><span className="console-row__meta">{reasonFor(item)}</span></span>
      </button>
    </li>)}
      {items.length > 12 && <li className="console-row console-muted console-small">and {formatNumber(items.length - 12)} more</li>}</ul>}
  </section>;
}

// Confirmations counted per day in this browser, for the "done today" figure.
const DONE_KEY = 'reelstash-admin-review-done';
function readDone() { try { const v = JSON.parse(localStorage.getItem(DONE_KEY) || '{}'); return v.day === new Date().toDateString() ? v.n : 0; } catch { return 0; } }
function bumpDone(n) { const next = readDone() + n; try { localStorage.setItem(DONE_KEY, JSON.stringify({ day: new Date().toDateString(), n: next })); } catch { /* convenience only */ } return next; }

function FilenameGuesses({ libraryId }) {
  const notify = useNotify();
  const confirm = useConfirm();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const load = () => getReviewQueue(libraryId ? { libraryId } : {}).then(r => { setError(null); setItems(r.items || []); }).catch(err => { setError(err); setItems(c => c || []); });
  useEffect(() => { setItems(null); load(); }, [libraryId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function confirmAsIs(item) {
    const ok = await confirm({ title: `Confirm “${item.title}” as it is?`, consequence: 'The title and details guessed from its filename are accepted as final, and it leaves the review queue.', affects: item.title, reversible: 'Partly. You can still edit the title afterwards.', confirmLabel: 'Confirm as it is' });
    if (!ok) return;
    setBusyId(item.mediaItemId);
    try { await confirmReview(item.mediaItemId); await load(); }
    catch (err) { notify.error('confirm the title', err); }
    finally { setBusyId(null); }
  }

  if (error && !items?.length) return <Panel bodyless><ErrorState title="Couldn't load the review queue" error={error} onRetry={load} /></Panel>;
  return <Panel title="Filename guesses" subtitle="Titles whose metadata was only guessed from a filename. Confirm or edit before it counts as final." bodyless>
    {!items ? <SkeletonRows rows={4} /> : items.length === 0 ? <EmptyState icon={ClipboardCheck} title="Nothing to review" message="Nothing needs review right now." />
      : <div className="console-table-responsive"><Table className="console-stack-table" data-actions>
        <TableHeader><TableRow><TableHead>Title</TableHead><TableHead className="console-num-cell">Files</TableHead><TableHead><span className="console-sr-only">Actions</span></TableHead></TableRow></TableHeader>
        <TableBody>{items.map(item => <TableRow key={item.mediaItemId}>
          <TableCell><a className="console-link" href={mediaHref(`/library/${item.mediaItemId}`)}>{item.title}</a></TableCell>
          <TableCell className="console-num-cell">{item.fileCount}</TableCell>
          <TableCell><span className="console-nowrap">
            <Button size="sm" variant="ghost" asChild><a href={mediaHref(`/library/${item.mediaItemId}`)}><ExternalLink size={14} /> Edit</a></Button>
            <Button size="sm" variant="outline" disabled={busyId === item.mediaItemId} onClick={() => confirmAsIs(item)}>Confirm as it is</Button>
          </span></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}
  </Panel>;
}

export function ReviewPage() {
  const [filters, setFilters] = useUrlState({ lane: '' });
  const admin = useAdminLibrary();
  const notify = useNotify();
  const libraryId = admin.libraryId;
  const [items, setItems] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [undo, setUndo] = useState(null);
  const overview = useResource(() => getOverview(), []);
  const guesses = useResource(() => getReviewQueue(libraryId ? { libraryId } : {}).then(r => r.total ?? (r.items || []).length), [libraryId]);

  const load = () => loadSuggestions(libraryId ? { libraryId } : {})
    .then(result => { setError(null); setItems(result.items || []); setTotal(result.total || 0); })
    .catch(err => { setError(err); setItems(current => current || []); });
  useEffect(() => { setItems(null); load(); }, [libraryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const lanes = useMemo(() => laneItems(items || []), [items]);
  const lane = filters.lane || (lanes.quick.length ? 'quick' : lanes.batches.length ? 'batches' : 'look');
  const removeAll = done => { const ids = new Set(done.map(i => i.mediaItemId)); setItems(list => list.filter(i => !ids.has(i.mediaItemId))); setTotal(t => t - done.length); };

  async function accept(item, candidate) {
    setBusyId(item.mediaItemId);
    try { await matchMediaProvider(item.mediaItemId, candidate.provider, candidate.externalId); removeAll([item]); setUndo({ item, candidate }); }
    catch (err) { notify.error('apply the match', err); }
    finally { setBusyId(null); }
  }
  async function dismiss(item) {
    setBusyId(item.mediaItemId);
    try { await dismissMatchSuggestion(item.mediaItemId); removeAll([item]); }
    catch (err) { notify.error('dismiss the suggestions', err); }
    finally { setBusyId(null); }
  }
  async function undoLast() {
    const last = undo;
    setUndo(null);
    try { await unmatchMediaProvider(last.item.mediaItemId, { markWrong: false, provider: last.candidate.provider }); notify.success('Match undone', last.item.fileName || last.item.title); await load(); }
    catch (err) { notify.error('undo the match', err); }
  }

  const [focusAt, setFocusAt] = useState(0);
  const [mode, setMode] = useState('focus');
  const [side, setSide] = useState('matches');
  const [doneToday, setDoneToday] = useState(readDone);
  const look = lanes.look;
  const sideView = side === 'matches' && !look.length && guesses.data > 0 ? 'guesses' : side;
  const at = Math.min(focusAt, Math.max(0, look.length - 1));
  const later = item => setItems(list => [...list.filter(i => i.mediaItemId !== item.mediaItemId), item]);
  const acceptCounted = async (item, candidate) => { await accept(item, candidate); setDoneToday(bumpDone(1)); };
  const removeCounted = done => { removeAll(done); setDoneToday(bumpDone(done.length)); };
  const left = items ? total + (guesses.data || 0) : null;
  const batchFiles = lanes.batches.reduce((n, b) => n + b.items.length, 0);
  const share = left != null && left + doneToday > 0 ? Math.round((doneToday / (left + doneToday)) * 100) : 0;

  return <PageStack>
    <PageHeader title="Review" subtitle="Sorted by how much thought each item needs. Clear the easy ones in one go, then work the rest one at a time."
      actions={<div className="booth-review-head">
        <span className="console-num" style={{ fontSize: 12.5 }}><b>{left == null ? '…' : `${formatNumber(left)} left`}</b> · {doneToday} done today</span>
        <div className="booth-bar" data-tone="ok" style={{ width: 140 }}><i style={{ width: `${share}%` }} /></div>
        {admin.libraries.length > 1 && <LibraryScopeSelect />}
        {lane === 'look' && <div className="booth-seg" role="radiogroup" aria-label="View"><button type="button" role="radio" aria-checked={mode === 'focus'} className={mode === 'focus' ? 'on' : undefined} onClick={() => setMode('focus')}>Focus</button><button type="button" role="radio" aria-checked={mode === 'list'} className={mode === 'list' ? 'on' : undefined} onClick={() => setMode('list')}>List</button></div>}
      </div>} />
    <div className="console-lanes booth-lanes" role="group" aria-label="Review lanes">
      <LaneCard id="quick" active={lane === 'quick'} tone="ok" title="Quick wins" count={items ? lanes.quick.length : null} detail="Matches at 90% or more, at least 10 points clear of the next candidate." action="Preview and confirm all" onSelect={() => setFilters({ lane: 'quick' })} />
      <LaneCard id="batches" active={lane === 'batches'} tone="accent" title="Batches" count={items ? lanes.batches.length : null} detail={batchFiles ? `${lanes.batches.slice(0, 2).map(b => `${b.key} (${b.items.length})`).join(' and ')}: one decision each.` : 'Episodes of one show and season, decided together.'} action="Open batches" onSelect={() => setFilters({ lane: 'batches' })} />
      <LaneCard id="look" active={lane === 'look'} tone="warn" title="Needs a look" count={items ? look.length + (guesses.data || 0) : null} detail="Close candidates, weak scores and filename guesses." action="Start" onSelect={() => setFilters({ lane: 'look' })} />
      <LaneCard id="cleanup" tone="neutral" title="Clean-up" count={overview.data?.duplicateGroups} detail="Duplicate groups. Renames and DVDs wait under Storage." action="Open clean-up" to="/admin/duplicates" />
    </div>
    {total > (items?.length || 0) && <p className="console-muted console-small">Showing the first {formatNumber(items.length)} of {formatNumber(total)} suggestions.</p>}
    {error && !items?.length ? <Panel bodyless><ErrorState title="Couldn't load matches" error={error} onRetry={load} /></Panel>
      : !items ? <Panel bodyless><SkeletonRows rows={4} label="Loading matches" /></Panel>
        : lane === 'quick' ? (lanes.quick.length ? <QuickLane items={lanes.quick} onAccepted={removeCounted} /> : <Panel bodyless><EmptyState icon={Zap} title="No quick wins right now" message="Clear matches at 90% or more show here." /></Panel>)
          : lane === 'batches' ? (lanes.batches.length ? lanes.batches.map(batch => <Batch key={batch.key} batch={batch} onAccepted={removeCounted} />)
            : <Panel bodyless><EmptyState icon={Layers} title="No batches right now" message="When two or more episodes of one show and season wait for review, they are grouped here." /></Panel>)
            : <div className="booth-review">
              <div className="booth-col">
                {sideView === 'guesses' ? <FilenameGuesses libraryId={libraryId} />
                  : !look.length ? <Panel bodyless><EmptyState icon={ClipboardCheck} title="Nothing needs a closer look" message="Close calls and low scores land here. Right now every suggestion is a quick win or part of a batch." /></Panel>
                    : mode === 'list' ? <LookLane items={look} onAccept={acceptCounted} onDismiss={dismiss} busyId={busyId} />
                      : <Focus item={look[at]} position={at + 1} total={look.length} busy={busyId === look[at].mediaItemId}
                        onAccept={acceptCounted} onDismiss={dismiss} onLater={later} onMove={d => setFocusAt(i => Math.max(0, Math.min(look.length - 1, i + d)))} />}
              </div>
              <aside className="booth-col booth-review__aside">
                {undo && <div className="booth-note booth-note--ok"><b>Confirmed {undo.candidate.title}</b><span>Matched to {undo.item.fileName || undo.item.title}.</span><Button size="sm" variant="outline" onClick={undoLast} leadingIcon={<Undo2 size={14} />}>Undo</Button></div>}
                <UpNext items={look} index={at} onPick={i => { setSide('matches'); setMode('focus'); setFocusAt(i); }} view={sideView} onView={setSide} guessCount={guesses.data} />
                <div className="booth-keys"><span><span className="spk-kbd">J</span> <span className="spk-kbd">K</span> next / previous</span><span><span className="spk-kbd">1</span>–<span className="spk-kbd">9</span> pick</span><span><span className="spk-kbd">↵</span> confirm</span><span><span className="spk-kbd">S</span> later</span></div>
              </aside>
            </div>}
  </PageStack>;
}
