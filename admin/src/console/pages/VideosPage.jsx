import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from '@spatika/react';
import { Captions, CheckCheck, Columns3, ExternalLink, Film, ListPlus, Settings2, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@spatika/react';
import { artworkUrl, confirmAdminVideos, deleteMediaItem, getAdminVideos, getStorageLocations, matchAdminVideos } from '../../api';
import { mediaHref } from '../../appLinks';
import MediaSettings from '../../pages/MediaSettings';
import {
  BulkBar, EmptyState, ErrorState, PageHeader, PageStack, Panel, SavedViews, SegmentedTabs, SkeletonRows, SortHeader, Status, TablePagination, TableToolbar, rowActivation, useConfirm,
} from '../components';
import { SeriesAssignDialog } from '../components/SeriesAssignDialog';
import { SELECT_LIMIT, fetchAllMatching } from '../lib/allMatching';
import { toggleSelection } from '../lib/seriesSelection';
import { SORTS, nextSort, sortState } from '../lib/titleSort';
import { useStickyList } from '../lib/useStickyList';
import { formatBytes, formatDuration, formatNumber, formatResolution, plural, timeAgo } from '../lib/format';
import { useColumnVisibility } from '../lib/useFilterPresets';
import { LibraryScopeSelect, useAdminLibrary } from '../lib/libraryScope';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { useNotify } from '../lib/notify';
import { useResource } from '../lib/useResource';
import { useUrlState } from '../lib/useUrlState';
import { useEditLink } from '../lib/useEditLink';

const STATUSES = [['', 'All', 'all'], ['review', 'Needs review', 'review'], ['filename', 'Filename only', 'filename'], ['matched', 'Matched', 'matched'], ['rejected', 'Rejected', 'rejected']];
const missingOptions = terms => [['', 'Any metadata'], ['performers', `No ${terms.people.toLowerCase()}`], ['studio', 'No studio'], ['poster', 'No poster']];
const TRACK_FILTERS = [['', 'Any tracks'], ['subtitles', 'Has subtitles'], ['nosubtitles', 'No subtitles'], ['multiaudio', 'Several audio tracks'], ['unread', 'Tracks not read yet']];
const SOURCE_LABEL = { NFO: 'NFO', MANUAL: 'Edited', FOLDER: 'Folder', INFERRED: 'Inferred' };

// Status as the board's chip: to confirm (signal), matched, wrong match, guessed, or where it came from.
function MetadataStatus({ video }) {
  if (video.suggestions > 0) return <span className="booth-chip" data-tone="sig">To confirm · {video.suggestions}</span>;
  if (video.matchStatus === 'matched') return <span className="booth-chip" data-tone="ok">Matched</span>;
  if (video.matchStatus === 'rejected') return <span className="booth-chip" data-tone="crit">Wrong match</span>;
  if (video.metadataSource === 'FILENAME') return <span className="booth-chip" data-tone="warn">Guessed</span>;
  return <span className="booth-chip booth-chip--o">{SOURCE_LABEL[video.metadataSource] || video.metadataSource}</span>;
}

function Thumb({ video }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="console-thumb console-thumb--empty" aria-hidden="true"><Film size={14} /></span>;
  return <img className="console-thumb" src={artworkUrl(video.id, 'thumbnail', video.posterImageId)} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function Tracks({ video }) {
  const tracks = video.file?.tracks;
  if (!tracks) return <span className="console-muted" title="Not read yet. Run “Read audio & subtitle tracks” under Jobs.">Not read</span>;
  const notes = [];
  if (tracks.subtitles) notes.push(plural(tracks.subtitles, 'subtitle'));
  if (tracks.audio > 1) notes.push(`${tracks.audio} audio tracks`);
  if (tracks.image) notes.push(`${tracks.image} picture subtitles the browser can’t show`);
  return <span className="console-nowrap" title={notes.join(' · ') || 'No subtitles, one audio track'}>
    {tracks.subtitles > 0 ? <><Captions size={13} aria-hidden="true" /> {tracks.subtitles}</> : <span className="console-muted">No subtitles</span>}{tracks.audio > 1 && <span className="console-muted"> · {tracks.audio} audio</span>}
  </span>;
}

// Wide screens keep the list and the editor side by side; narrow ones open the editor as a dialog.
function useWide(query = '(min-width: 1280px)') {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setWide(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return wide;
}

export function VideosPage() {
  const admin = useAdminLibrary();
  const { libraryId, terms } = admin;
  const confirm = useConfirm();
  const notify = useNotify();
  const [filters, setFilters] = useUrlState({ q: '', status: '', missing: '', tracks: '', disk: '', sort: '', page: '0', size: '50' });
  const [search, setSearch] = useState(filters.q);
  const debounced = useDebouncedValue(search.trim(), 300);
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [grouping, setGrouping] = useState(false);
  // Titles picked up by "Select all matching": the selection may then reach beyond this page.
  const [matching, setMatching] = useState(null);
  const [gathering, setGathering] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [progress, setProgress] = useState('');
  const anchor = useRef(null);
  const shift = useRef(false);
  const stickyList = useStickyList();
  const editLink = useEditLink();
  useEffect(() => { if (editLink.id) setEditing({ id: editLink.id, tab: editLink.tab || 'details' }); }, [editLink.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeEditor = () => { setEditing(null); setExpanded(false); dirtyRef.current = false; if (editLink.id) editLink.clear(); };
  const wide = useWide();
  const [expanded, setExpanded] = useState(false);
  const docked = wide && !expanded;
  const dirtyRef = useRef(false);
  // Switching titles in the docked editor would drop unsaved edits, so ask first.
  async function openEditor(next) {
    if (editing && editing.id !== next.id && dirtyRef.current) {
      const ok = await confirm({ title: 'Discard unsaved changes?', consequence: 'Your edits to the open title have not been saved.', confirmLabel: 'Discard', tone: 'danger', reversible: false });
      if (!ok) return;
    }
    dirtyRef.current = false;
    setEditing(next);
  }
  const [busy, setBusy] = useState(false);
  const disks = useResource(() => getStorageLocations().then(r => r.items || []), []);

  useEffect(() => { if (debounced !== filters.q) setFilters({ q: debounced }); }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = Number(filters.size) || 50;
  const page = Number(filters.page) || 0;
  const filterQuery = () => {
    const query = { q: filters.q, status: filters.status, missing: filters.missing, tracks: filters.tracks, sort: filters.sort, storageLocationId: filters.disk, libraryId: libraryId || '' };
    Object.keys(query).forEach(key => { if (query[key] === '') delete query[key]; });
    return query;
  };
  const videos = useResource(() => getAdminVideos({ ...filterQuery(), limit: size, offset: page * size }),
    [filters.q, filters.status, filters.missing, filters.tracks, filters.sort, filters.disk, page, size, libraryId]);
  const clearSelection = () => { setSelected([]); setMatching(null); };
  const scope = [filters.q, filters.status, filters.missing, filters.tracks, filters.disk, libraryId].join('|');
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  useEffect(clearSelection, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  // A selection made on one page is dropped on leaving it; "all matching" stays.
  useEffect(() => { if (!matching) setSelected([]); }, [filters.sort, page, size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!selected.length) setMatching(null); }, [selected.length]);
  const COLUMNS = useMemo(() => [
    { id: 'studio', label: terms.studio, defaultHidden: true }, { id: 'people', label: terms.people, defaultHidden: true }, { id: 'length', label: 'Length', defaultHidden: true }, { id: 'disk', label: 'Came from' }, { id: 'quality', label: 'Quality' },
    { id: 'size', label: 'Size' }, { id: 'tracks', label: 'Tracks', defaultHidden: true }, { id: 'added', label: 'Added' }, { id: 'thumb', label: 'Thumbnails' },
  ], [terms]);
  const cols = useColumnVisibility('reelstash-admin-columns:videos', COLUMNS);
  const data = videos.data;
  const items = data?.items || [];
  const counts = data?.counts || {};
  const filtered = !!(filters.q || filters.missing || filters.tracks || filters.disk || libraryId);
  const known = new Map([...(matching || []), ...items].map(v => [v.id, v]));
  const selectedVideos = selected.map(id => known.get(id)).filter(Boolean);
  const pageIds = items.map(v => v.id);
  const total = data?.total || 0;
  const reachable = Math.min(total, SELECT_LIMIT);
  const sort = sortState(filters.sort);
  const sortBy = column => setFilters({ sort: nextSort(filters.sort, column) });
  const sortHead = (column, label) => ({ 'aria-sort': sort.by === column ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined, children: <SortHeader label={label} column={column} sort={sort} onSort={() => sortBy(column)} /> });
  const activeFilters = [libraryId, filters.disk, filters.missing, filters.tracks, filters.sort].filter(Boolean).length;
  // ↑ / ↓ in the docked editor walk the rows on this page.
  const step = delta => {
    const at = items.findIndex(v => v.id === editing?.id);
    const next = items[at + delta];
    return at >= 0 && next ? () => openEditor({ id: next.id, tab: 'details' }) : undefined;
  };
  const filenameSelected = selectedVideos.filter(v => v.metadataSource === 'FILENAME');
  const reset = () => { setSearch(''); setFilters({ q: '', missing: '', tracks: '', disk: '', status: '' }); };

  async function selectAllMatching() {
    const asked = scope;
    setGathering(true);
    try {
      const found = await fetchAllMatching(getAdminVideos, filterQuery());
      // The filters may have moved on while the pages were being read.
      if (scopeRef.current !== asked) return;
      setMatching(found);
      setSelected(found.map(v => v.id));
    } catch (err) { notify.error('select all titles', err); }
    finally { setGathering(false); }
  }

  async function findMatches() {
    setBusy(true);
    try { await matchAdminVideos(selected); notify.success(`Looking up ${plural(selected.length, 'title')}`, 'Suggestions appear under Needs review as they come in.'); clearSelection(); }
    catch (err) { notify.error('start matching', err); }
    finally { setBusy(false); }
  }
  async function confirmMetadata() {
    const ok = await confirm({
      title: `Confirm metadata for ${plural(filenameSelected.length, 'title')}?`,
      consequence: 'Their filename-guessed titles are accepted as final and stop appearing in the review queue. Titles that already have metadata are left as they are.',
      affects: `${plural(filenameSelected.length, 'selected title')} with filename-only metadata`, reversible: 'Partly. You can still edit any title afterwards.', confirmLabel: 'Confirm metadata',
    });
    if (!ok) return;
    setBusy(true);
    try { const r = await confirmAdminVideos(selected); notify.success(`Confirmed ${plural(r.confirmed, 'title')}`, r.confirmed < selected.length ? 'Titles that already had metadata were left as they are.' : undefined); clearSelection(); await videos.reload(); }
    catch (err) { notify.error('confirm titles', err); }
    finally { setBusy(false); }
  }

  // Deleting removes files from disk, so it is always confirmed; several at once need the word typed.
  async function deleteTitles(targets) {
    const one = targets.length === 1 ? targets[0] : null;
    const bytes = targets.reduce((sum, v) => sum + (v.file?.size || 0), 0);
    const names = targets.slice(0, 3).map(v => v.title).join(', ') + (targets.length > 3 ? ` and ${targets.length - 3} more` : '');
    const ok = await confirm({
      title: one ? `Delete “${one.title}”?` : `Delete ${plural(targets.length, 'title')}?`,
      consequence: `${one ? 'Its video files and NFO are' : 'Their video files and NFOs are'} deleted from disk and removed from the library.${editing && dirtyRef.current && targets.some(v => v.id === editing.id) ? ' Unsaved edits in the open editor are lost.' : ''}`,
      affects: `${one ? one.file?.relativePath || one.title : names}${bytes ? ` · ${formatBytes(bytes)}` : ''}`,
      reversible: false, confirmLabel: 'Delete permanently', tone: 'danger', typeToConfirm: one ? undefined : 'delete',
    });
    if (!ok) return;
    setBusy(true);
    const gone = [];
    const failed = [];
    // One at a time: a title on a protected or read-only disk must not stop the rest.
    for (const [index, video] of targets.entries()) {
      if (targets.length > 1) setProgress(`Deleting ${formatNumber(index + 1)} of ${formatNumber(targets.length)}`);
      try { await deleteMediaItem(video.id); gone.push(video.id); }
      catch (err) { failed.push({ video, err }); }
    }
    setSelected(s => s.filter(id => !gone.includes(id)));
    if (editing && gone.includes(editing.id)) closeEditor();
    if (gone.length) notify.success(`Deleted ${plural(gone.length, 'title')}`);
    if (failed.length) notify.error(`delete ${failed.length === 1 ? `“${failed[0].video.title}”` : plural(failed.length, 'title')}`, failed[0].err);
    // Emptying the last page would otherwise leave you past the end of the list.
    if (page > 0 && items.every(v => gone.includes(v.id))) setFilters({ page: String(gone.length > items.length ? 0 : page - 1) }, { keepPage: true });
    else await videos.reload();
    setProgress('');
    setBusy(false);
  }

  const colSpan = 3 + COLUMNS.filter(c => cols.isVisible(c.id)).length + 1;
  return <PageStack>
    <div className="console-dock" data-open={(docked && !!editing) || undefined}>
    <div className="booth-col booth-dock-main">
    <PageHeader title="Titles" subtitle={`${libraryId ? `Every title in ${admin.library.name}` : 'Every title across your libraries'}. Open one to edit its metadata, or select several to look up matches.`} />
    <div className="booth-views" role="radiogroup" aria-label="Views">
      <span className="booth-cap">Views</span>
      {STATUSES.map(([value, label, key]) => <button key={value || 'all'} type="button" role="radio" aria-checked={filters.status === value} className="booth-chip booth-chip--btn" data-tone={filters.status === value ? 'teal' : undefined} onClick={() => setFilters({ status: value })}>{label}{data && key !== 'all' && counts[key] != null ? ` · ${formatNumber(counts[key])}` : ''}</button>)}
      <SavedViews storageKey="reelstash-admin-views:videos" />
    </div>
    <Panel bodyless>
      <div className="booth-list" ref={stickyList}>
      <div className="booth-list-head">
      <BulkBar count={selected.length} noun={selected.length === 1 ? 'title' : 'titles'} onClear={clearSelection}
        extra={progress ? <span role="status">{progress}…</span>
          : selected.length < reachable ? <button type="button" className="console-link" disabled={busy || gathering} onClick={selectAllMatching}>{gathering ? 'Selecting…' : total > SELECT_LIMIT ? `Select the first ${formatNumber(SELECT_LIMIT)} of ${formatNumber(total)}` : `Select all ${formatNumber(total)}${filtered || filters.status ? ' matching' : ''}`}</button> : null}>
        <Button size="sm" disabled={busy} onClick={() => setGrouping(true)} leadingIcon={<ListPlus size={14} />}>Add to {terms.series.toLowerCase()}</Button>
        <Button size="sm" disabled={busy} onClick={findMatches} leadingIcon={<Sparkles size={14} />}>Match</Button>
        <Button size="sm" variant="outline" disabled={busy || !filenameSelected.length} title={filenameSelected.length ? 'Accept filename-guessed metadata as final' : 'None of the selected titles has filename-only metadata'} onClick={confirmMetadata} leadingIcon={<CheckCheck size={14} />}>Confirm</Button>
        <Button size="sm" variant="outline" disabled={busy || !selectedVideos.length} onClick={() => deleteTitles(selectedVideos)} leadingIcon={<Trash2 size={14} />}>Delete</Button>
      </BulkBar>
      <TableToolbar search={search} onSearch={setSearch} label="Search videos" placeholder={`Search title, file, studio or ${terms.person.toLowerCase()}`}>
        <Button className="booth-title-filters-toggle" variant="outline" size="sm" aria-expanded={showFilters} aria-controls="title-filters" onClick={() => setShowFilters(v => !v)} leadingIcon={<SlidersHorizontal size={14} />}>Filters{activeFilters ? ` · ${activeFilters}` : ''}</Button>
        <div className="booth-title-filters" id="title-filters" data-open={showFilters || undefined}>
          <LibraryScopeSelect />
          <select className="console-select" aria-label="Filter by disk" value={filters.disk} onChange={e => setFilters({ disk: e.target.value })}><option value="">All disks</option>{(disks.data || []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <select className="console-select" aria-label="Filter by missing metadata" value={filters.missing} onChange={e => setFilters({ missing: e.target.value })}>{missingOptions(terms).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select className="console-select" aria-label="Filter by audio and subtitle tracks" value={filters.tracks} onChange={e => setFilters({ tracks: e.target.value })}>{TRACK_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select className="console-select" aria-label="Sort" value={filters.sort} onChange={e => setFilters({ sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {(filtered || filters.status) && <button type="button" className="console-link" onClick={reset}>Reset</button>}
          {filters.status === 'review' && counts.review > 0 && <Button size="sm" variant="outline" asChild><Link to="/admin/review">Review all matches</Link></Button>}
          <div className="console-table-toolbar__end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" leadingIcon={<Columns3 size={14} />}>Columns</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                {COLUMNS.map(c => <DropdownMenuCheckboxItem key={c.id} checked={cols.isVisible(c.id)} onSelect={e => e.preventDefault()} onCheckedChange={() => cols.toggle(c.id)}>{c.label}</DropdownMenuCheckboxItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </TableToolbar>
      </div>

      {videos.error && !data ? <ErrorState title="Couldn't load videos" error={videos.error} onRetry={videos.reload} />
        : videos.loading ? <SkeletonRows rows={8} label="Loading videos" />
          : items.length === 0 ? <EmptyState icon={Film} title={filtered || filters.status ? 'No videos match' : 'No videos yet'} message={filtered || filters.status ? 'Try another filter or search.' : 'Add a disk under Storage and scan it to fill the library.'}
            action={(filtered || filters.status) ? <Button size="sm" variant="outline" onClick={reset}>Clear filters</Button> : <Button size="sm" asChild><Link to="/admin/storage">Open storage</Link></Button>} />
            : <div className="console-table-responsive" aria-busy={videos.refreshing || undefined}><Table className="console-stack-table" data-actions>
              <TableHeader><TableRow>
                <TableHead className="console-table-check"><input type="checkbox" aria-label="Select all videos on this page" checked={items.length > 0 && items.every(v => selected.includes(v.id))} onChange={e => { const checked = e.target.checked; setSelected(s => checked ? [...s, ...pageIds.filter(id => !s.includes(id))] : s.filter(id => !pageIds.includes(id))); }} /></TableHead>
                <TableHead className="booth-title-head" {...sortHead('title', 'Title')} />
                <TableHead>Status</TableHead>
                {cols.isVisible('studio') && <TableHead>{terms.studio}</TableHead>}
                {cols.isVisible('people') && <TableHead>{terms.people}</TableHead>}
                {cols.isVisible('length') && <TableHead className="console-num-cell" {...sortHead('length', 'Length')} />}
                {cols.isVisible('disk') && <TableHead>Came from</TableHead>}
                {cols.isVisible('quality') && <TableHead>Quality</TableHead>}
                {cols.isVisible('size') && <TableHead className="console-num-cell" {...sortHead('size', 'Size')} />}
                {cols.isVisible('tracks') && <TableHead>Tracks</TableHead>}
                {cols.isVisible('added') && <TableHead {...sortHead('added', 'Added')} />}
                <TableHead><span className="console-sr-only">Actions</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {items.map(video => <TableRow key={video.id} {...rowActivation(() => openEditor({ id: video.id, tab: video.suggestions > 0 ? 'match' : 'details' }), { selected: selected.includes(video.id) })} data-current={(docked && editing?.id === video.id) || undefined} aria-label={`${video.title}, edit metadata`}>
                  <TableCell className="console-table-check"><input type="checkbox" aria-label={`Select ${video.title}`} checked={selected.includes(video.id)} onClick={e => { shift.current = e.shiftKey; }} onChange={e => {
                    const checked = e.target.checked;
                    const from = anchor.current;
                    const range = shift.current;
                    anchor.current = video.id;
                    shift.current = false;
                    setSelected(s => toggleSelection(s, items.map(v => v.id), video.id, checked, from, range));
                  }} /></TableCell>
                  <TableCell className="booth-title-col"><div className="console-title-cell">{cols.isVisible('thumb') && <Thumb video={video} />}<span className="console-title-cell__copy"><span className="console-title-cell__name" title={video.title}>{video.title}{video.releaseDate && <span className="console-muted" style={{ fontWeight: 400 }}> {String(video.releaseDate).slice(0, 4)}</span>}</span><span className="console-title-cell__sub" title={video.file?.relativePath}>{video.performers?.length ? video.performers.slice(0, 2).join(', ') : video.file ? video.file.fileName : 'No file'}{video.fileCount > 1 ? ` · ${video.fileCount} files` : ''}</span></span></div></TableCell>
                  <TableCell><MetadataStatus video={video} /></TableCell>
                  {cols.isVisible('studio') && <TableCell className="console-truncate-cell">{video.studioName || '—'}</TableCell>}
                  {cols.isVisible('people') && <TableCell className="console-truncate-cell" title={video.performers.join(', ')}>{video.performers.length ? `${video.performers.slice(0, 2).join(', ')}${video.performers.length > 2 ? ` +${video.performers.length - 2}` : ''}` : '—'}</TableCell>}
                  {cols.isVisible('length') && <TableCell className="console-num-cell">{formatDuration(video.durationSeconds)}</TableCell>}
                  {cols.isVisible('disk') && <TableCell className="console-truncate-cell">{video.file ? (video.file.available ? video.file.storageLocationName : <Status tone="crit">{video.file.storageLocationName} (missing)</Status>) : '—'}</TableCell>}
                  {cols.isVisible('quality') && <TableCell>{video.file?.height ? <span className="booth-chip booth-chip--o">{[formatResolution(video.file.height), video.file.videoCodec && String(video.file.videoCodec).toUpperCase().replace('H265', 'HEVC')].filter(Boolean).join(' · ')}</span> : '—'}</TableCell>}
                  {cols.isVisible('size') && <TableCell className="console-num-cell">{formatBytes(video.file?.size)}</TableCell>}
                  {cols.isVisible('tracks') && <TableCell><Tracks video={video} /></TableCell>}
                  {cols.isVisible('added') && <TableCell className="console-nowrap console-muted">{timeAgo(video.dateAdded)}</TableCell>}
                  <TableCell><span className="console-nowrap">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${video.title}`} title="Edit metadata" onClick={e => { e.stopPropagation(); openEditor({ id: video.id, tab: 'details' }); }}><Settings2 size={15} /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Open ${video.title} in the library`} title="Open in library" onClick={() => window.location.assign(mediaHref(`/library/${video.id}`))}><ExternalLink size={15} /></Button>
                    <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={`Delete ${video.title}`} title="Delete" onClick={e => { e.stopPropagation(); deleteTitles([video]); }}><Trash2 size={15} /></Button>
                  </span></TableCell>
                </TableRow>)}
              </TableBody>
            </Table></div>}
      </div>
      {data && <TablePagination limit={size} offset={page * size} total={data.total} noun={data.total === 1 ? 'video' : 'videos'} onChange={({ limit, offset }) => setFilters({ size: String(limit), page: String(offset / limit) }, { keepPage: true })} />}
    </Panel>
    </div>
    {editing && <MediaSettings key={docked ? editing.id : 'dialog'} docked={docked}
      onPrev={step(-1)} onNext={step(1)} onExpand={() => setExpanded(true)} onDirtyChange={d => { dirtyRef.current = d; }} mediaItemId={editing.id} initialTab={editing.tab} open canDelete onOpenChange={next => { if (!next) closeEditor(); }} onChanged={videos.reload} onDeleted={() => { closeEditor(); videos.reload(); }} />}
    </div>
    {grouping && selectedVideos.length > 0 && <SeriesAssignDialog videos={selectedVideos} terms={terms} onClose={() => setGrouping(false)}
      onDone={({ name, added }) => { setGrouping(false); clearSelection(); notify.success(`Added ${plural(added, 'title')} to ${name}`, added < selectedVideos.length ? 'The rest were already in it.' : undefined); videos.reload(); }} />}
  </PageStack>;
}
