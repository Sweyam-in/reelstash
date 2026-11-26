import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, useToast } from '@spatika/react';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Download, FolderInput, MoreHorizontal, Pause, Play, Plus, RefreshCw, Search, Settings, ShieldCheck, Tag, Tags, Trash2 } from 'lucide-react';
import { deleteTorrents, fixDownloadFolders, moveTorrents, setTorrentCategory, setTorrentTags, torrentAction } from '../../api';
import { useDownloads } from './context';
import FolderPicker from '../../components/FolderPicker';
import { formatBytes } from '../../format';
import { DEFAULT_SORT, SORT_FIRST_DIR, etaLabel, torrentPipe, formatRate, formatPercent, formatRatio, formatSpeed, isComplete, sortTorrents, torrentTags, totals, visibleTorrents } from '../../downloadsModel';
import TorrentDetails from './TorrentDetails';

/** Delete torrents, optionally with their data; warns when the data is in a library. */
export function DeleteTorrentsDialog({ torrents, onClose, onDone }) {
  const { toast } = useToast();
  const [withFiles, setWithFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setWithFiles(false); }, [torrents]);
  const inLibrary = (torrents || []).filter(t => t.library);
  const libraries = [...new Set(inLibrary.map(t => t.library.name))];
  const count = torrents?.length || 0;
  async function run() {
    setBusy(true);
    try {
      await deleteTorrents(torrents.map(t => t.hash), withFiles);
      toast({ title: count === 1 ? 'Torrent removed' : `${count} torrents removed`, description: withFiles ? 'Their files were deleted too.' : 'Their files were kept.', tone: 'success' });
      onDone();
    } catch (err) { toast({ title: 'Could not remove', description: err.message, tone: 'danger' }); }
    finally { setBusy(false); }
  }
  return <Dialog open={!!count} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{count === 1 ? `Remove “${torrents[0].name}”?` : `Remove ${count} torrents?`}</DialogTitle>
        <DialogDescription>qBittorrent stops seeding {count === 1 ? 'it' : 'them'}. The files stay where they are unless you delete them too.</DialogDescription>
      </DialogHeader>
      <label className="rs-dl-check"><input type="checkbox" checked={withFiles} onChange={e => setWithFiles(e.target.checked)} /> Also delete the downloaded files</label>
      {withFiles && !!inLibrary.length && <p className="rs-dl-warn"><AlertTriangle size={15} /><span>
        {inLibrary.length === 1 ? `“${inLibrary[0].name}” is` : `${inLibrary.length} of these are`} in your {libraries.length === 1 ? `library “${libraries[0]}”` : `libraries ${libraries.map(l => `“${l}”`).join(', ')}`}.
        Deleting the files removes {inLibrary.length === 1 ? 'that title' : 'those titles'} from the library on its next scan, along with watch history.
      </span></p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={withFiles ? 'destructive' : 'default'} disabled={busy} onClick={run}>{withFiles ? 'Remove and delete files' : 'Remove'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

/** Move torrents to a folder through qBittorrent (it keeps seeding); the library there is scanned. */
export function MoveTorrentsDialog({ torrents, onClose, onDone }) {
  const { toast } = useToast();
  const count = torrents?.length || 0;
  async function pick(loc) {
    try {
      await moveTorrents(torrents.map(t => t.hash), loc.storageLocationId, loc.path);
      toast({ title: count === 1 ? 'Moving the torrent' : `Moving ${count} torrents`, description: 'qBittorrent keeps seeding from the new folder. A library there is scanned once the move finishes.', tone: 'success' });
      onDone();
    } catch (err) { toast({ title: 'Could not move', description: err.message, tone: 'danger' }); }
  }
  return <FolderPicker open={!!count} title={count === 1 ? `Move “${torrents[0].name}”` : `Move ${count} torrents`}
    description="qBittorrent moves the data and keeps seeding from the new place."
    initial={torrents?.[0]?.folder} confirmLabel="Move here" onPick={pick} onClose={onClose} />;
}

function Warnings({ warnings, onFixed }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  if (!warnings?.length) return null;
  async function fix(code) {
    setBusy(code);
    try { await fixDownloadFolders(code); toast({ title: 'Fixed', tone: 'success' }); onFixed(); }
    catch (err) { toast({ title: 'Could not fix it', description: err.message, tone: 'danger' }); }
    finally { setBusy(''); }
  }
  return <div className="rs-dl-warnings">
    {warnings.map(w => <div key={w.code} className="rs-dl-warning">
      <AlertTriangle size={16} /><span>{w.message}</span>
      {w.fix === 'protect-incomplete' && <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => fix(w.fix)}><ShieldCheck size={14} /> Protect it</Button>}
      {w.fix === 'apply-incomplete' && <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => fix(w.fix)}>Apply to qBittorrent</Button>}
      {!w.fix && <Button size="sm" variant="secondary" onClick={() => navigate('/downloads/settings')}>Open settings</Button>}
    </div>)}
  </div>;
}

function NotConnected({ snap, error }) {
  const navigate = useNavigate();
  if (!snap) return <div className="rs-file-empty"><RefreshCw size={28} className="rs-spin" /><h2>Connecting to qBittorrent</h2>{error && <p>{error}</p>}</div>;
  return <div className="rs-file-empty">
    <Download size={32} />
    <h2>{snap.configured ? 'qBittorrent can’t be reached' : 'Connect qBittorrent'}</h2>
    <p>{snap.configured ? snap.error || `ReelStash is trying ${snap.url}.` : 'Add qBittorrent’s address and sign-in, and manage your downloads from here.'}</p>
    <Button onClick={() => navigate('/downloads/settings')}><Settings size={15} /> Settings</Button>
  </div>;
}


/** A column header that sorts the list. The first click uses that column's natural direction; the next click reverses it. */

function storedSort() {
  try {
    const saved = JSON.parse(localStorage.getItem('reelstash-downloads-sort') || 'null');
    if (saved && Object.prototype.hasOwnProperty.call(SORT_FIRST_DIR, saved.key) && (saved.dir === 'asc' || saved.dir === 'desc')) {
      return { key: saved.key, dir: saved.dir };
    }
  } catch { /* storage off or an old value */ }
  return DEFAULT_SORT;
}

const SORT_OPTIONS = [['added', 'Recently added'], ['name', 'Name'], ['status', 'Status'], ['down', 'Download speed'], ['up', 'Upload speed'], ['size', 'Size'], ['eta', 'Time left'], ['peers', 'Peers'], ['ratio', 'Share ratio']];
const PIPE_TONE = { live: 'accent', crit: 'crit', ok: 'ok', idle: 'neutral' };
const CATEGORY_COLORS = ['#2D4A43', '#3D4660', '#5B4632', '#4B5A3A', '#6A3B2B', '#545454'];

// A torrent as the board draws it: name and file, the download · move · scan · match pipe, speed, category.
function TorrentRow({ t, selected, onToggle, onOpen, tone }) {
  const pipe = torrentPipe(t);
  const down = formatSpeed(t.dlspeed);
  const eta = etaLabel(t);
  const meta = !isComplete(t) ? [down === '—' ? null : down, eta].filter(Boolean).join(' · ') || formatPercent(t.progress)
    : `${formatBytes(Number(t.size) || 0)} · ratio ${formatRatio(t.ratio)}`;
  return <div className={`booth-trow${selected ? ' is-selected' : ''}`} role="row" aria-selected={selected}>
    <span role="gridcell" className="booth-trow__check">
      <input type="checkbox" checked={selected} aria-label={`Select ${t.name}`}
        onPointerDown={e => { e.currentTarget.dataset.shift = e.shiftKey ? '1' : ''; }}
        onChange={e => { const shift = e.currentTarget.dataset.shift === '1'; e.currentTarget.dataset.shift = ''; onToggle(shift); }} />
    </span>
    <span className="booth-poster booth-poster--thumb" style={{ background: `linear-gradient(160deg, ${tone}, #101a18)` }} aria-hidden="true" />
    <button type="button" className="booth-trow__main" onClick={onOpen} role="gridcell" title={t.name}>
      <b>{t.name}</b>
      <small className="console-mono">{t.content_path || t.save_path || t.hash}</small>
      {torrentTags(t).length > 0 && <span className="booth-trow__tags">{torrentTags(t).map(tag => <span key={tag} className="booth-chip booth-chip--o">{tag}</span>)}</span>}
    </button>
    <div className="booth-trow__pipe" role="gridcell">
      <div className="booth-pipe" aria-hidden="true">{pipe.segments.map((seg, i) => <span key={i} data-s={seg || undefined} />)}</div>
      <span className="console-status" data-tone={PIPE_TONE[pipe.tone]}>{pipe.text}</span>
    </div>
    <span className="booth-trow__meta console-num" role="gridcell">{meta}</span>
    <span className="booth-chip booth-chip--o booth-trow__cat" role="gridcell">{t.category || 'none'}</span>
    <Button size="sm" variant="outline" className="booth-trow__act" onClick={onOpen}>Details</Button>
  </div>;
}

export default function TorrentsPage({ filter, category, tag, onAdd }) {
  const { snap, error, torrents, reload, openCategory } = useDownloads();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(storedSort);
  const [selected, setSelected] = useState(() => new Set());
  const [openHash, setOpenHash] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [moving, setMoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tagName, setTagName] = useState('');
  const anchor = useRef(null);

  useEffect(() => { try { localStorage.setItem('reelstash-downloads-sort', JSON.stringify(sort)); } catch { /* storage off */ } }, [sort]);
  useEffect(() => { setSelected(new Set()); anchor.current = null; }, [filter, category, tag]);

  const shown = useMemo(() => sortTorrents(visibleTorrents(torrents, { filter, category, tag, query }), sort.key, sort.dir), [torrents, filter, category, tag, query, sort]);
  // Forget selections that left the list.
  useEffect(() => {
    setSelected(current => {
      const keep = new Set([...current].filter(h => shown.some(t => t.hash === h)));
      return keep.size === current.size ? current : keep;
    });
  }, [shown]);
  const picked = shown.filter(t => selected.has(t.hash));
  const sum = totals(picked.length ? picked : shown);
  const open = torrents.find(t => t.hash === openHash) || null;
  const activeCategory = (snap?.categories || []).find(c => c.name === category) || null;

  if (!snap?.connected) return <><Warnings warnings={snap?.warnings} onFixed={reload} /><NotConnected snap={snap} error={error} /></>;

  const toggle = (hash, shiftKey) => {
    setSelected(current => {
      const next = new Set(current);
      const ids = shown.map(t => t.hash);
      const index = ids.indexOf(hash);
      if (shiftKey && anchor.current) {
        const from = ids.indexOf(anchor.current);
        if (from >= 0 && index >= 0) {
          const [start, end] = from < index ? [from, index] : [index, from];
          const select = !current.has(hash);
          for (let i = start; i <= end; i += 1) {
            if (select) next.add(ids[i]);
            else next.delete(ids[i]);
          }
          return next;
        }
      }
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });
    anchor.current = hash;
  };
  const allPicked = shown.length > 0 && picked.length === shown.length;
  const pickedTags = [...new Set(picked.flatMap(torrentTags))].sort((a, b) => a.localeCompare(b));

  async function act(action, label) {
    setBusy(true);
    try { await torrentAction(picked.map(t => t.hash), action); await reload(); }
    catch (err) { toast({ title: `Could not ${label}`, description: err.message, tone: 'danger' }); }
    finally { setBusy(false); }
  }
  async function categorize(name) {
    setBusy(true);
    try { await setTorrentCategory(picked.map(t => t.hash), name); await reload(); }
    catch (err) { toast({ title: 'Could not change the category', description: err.message, tone: 'danger' }); }
    finally { setBusy(false); }
  }
  async function applyTags(add, remove) {
    const clean = names => names.flatMap(name => String(name).split(',')).map(name => name.trim()).filter(Boolean);
    const adding = clean(add);
    const removing = clean(remove);
    if (!adding.length && !removing.length) return;
    setBusy(true);
    try {
      await setTorrentTags(picked.map(t => t.hash), { add: adding, remove: removing });
      setTagName('');
      await reload();
    } catch (err) { toast({ title: 'Could not change tags', description: err.message, tone: 'danger' }); }
    finally { setBusy(false); }
  }

  const none = !picked.length || busy;
  const catTone = name => CATEGORY_COLORS[Math.max(0, (snap.categories || []).findIndex(c => c.name === name)) % CATEGORY_COLORS.length];
  return <div className="booth-col">
    <Warnings warnings={snap.warnings} onFixed={reload} />
    <section className="console-panel rs-dl">
    {picked.length > 0 && <div className="booth-bulk" role="toolbar" aria-label="Torrent actions">
      <b>{picked.length} selected</b>
      <button type="button" className="booth-bulk__btn" disabled={none} onClick={() => act('start', 'start')}><Play size={15} /> Start</button>
      <button type="button" className="booth-bulk__btn" disabled={none} onClick={() => act('stop', 'stop')}><Pause size={15} /> Stop</button>
      <button type="button" className="booth-bulk__btn" disabled={none} onClick={() => act('recheck', 'recheck')}><RefreshCw size={15} /> Recheck</button>
      <button type="button" className="booth-bulk__btn" disabled={none} onClick={() => setMoving(picked)}><FolderInput size={15} /> Move…</button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" className="booth-bulk__btn" disabled={none}><Tag size={15} /> Category <ChevronDown size={13} /></button></DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Set category</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => categorize('')}>None</DropdownMenuItem>
          {(snap.categories || []).map(c => <DropdownMenuItem key={c.name} onSelect={() => categorize(c.name)}>{c.name}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" className="booth-bulk__btn" disabled={none}><Tags size={15} /> Tag <ChevronDown size={13} /></button></DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <form className="rs-dl-menu-form" onSubmit={e => { e.preventDefault(); applyTags([tagName], []); }}>
            <input value={tagName} onChange={e => setTagName(e.target.value)} placeholder="New tag" aria-label="New tag"
              onKeyDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} />
            <Button type="submit" size="sm" variant="secondary" disabled={!tagName.trim() || busy}>Add</Button>
          </form>
          {!!(snap.tags || []).length && <DropdownMenuLabel>Add a tag</DropdownMenuLabel>}
          {(snap.tags || []).map(name => <DropdownMenuItem key={name} onSelect={() => applyTags([name], [])}>{name}</DropdownMenuItem>)}
          {!!pickedTags.length && <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Remove a tag</DropdownMenuLabel>
            {pickedTags.map(name => <DropdownMenuItem key={`remove-${name}`} onSelect={() => applyTags([], [name])}>{name}</DropdownMenuItem>)}
          </>}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" className="booth-bulk__btn" disabled={none}><MoreHorizontal size={15} /> More</button></DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => act('forceStart', 'force start')}>Force start</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => act('reannounce', 'reannounce')}>Reannounce to trackers</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => act('topPrio', 'move to the top of the queue')}>Move to top of queue</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => act('bottomPrio', 'move to the bottom of the queue')}>Move to bottom of queue</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button" className="booth-bulk__btn is-danger" disabled={none} onClick={() => setDeleting(picked)}><Trash2 size={15} /> Remove…</button>
      <button type="button" className="booth-bulk__btn" onClick={() => setSelected(new Set())}>Clear</button>
    </div>}
    <div className="console-table-toolbar">
      <input type="checkbox" checked={allPicked} onChange={() => setSelected(allPicked ? new Set() : new Set(shown.map(t => t.hash)))} aria-label="Select all" />
      <label className="booth-search"><Search size={14} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, tag, or hash" aria-label="Filter by name, tag, or hash" /></label>
      <select className="console-select" aria-label="Sort" value={sort.key} onChange={e => setSort({ key: e.target.value, dir: SORT_FIRST_DIR[e.target.value] || 'desc' })}>{SORT_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <button type="button" className="spk-btn spk-btn--ghost spk-btn--icon-sm" aria-label={sort.dir === 'asc' ? 'Sorted ascending, reverse' : 'Sorted descending, reverse'} onClick={() => setSort(cur => ({ ...cur, dir: cur.dir === 'asc' ? 'desc' : 'asc' }))}>{sort.dir === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}</button>
      <span className="booth-sp" />
      {activeCategory && <Button size="sm" variant="ghost" onClick={() => openCategory(activeCategory)}><Settings size={14} /> Category folder</Button>}
      <span className="console-muted" style={{ fontSize: 12 }}>Stages: download · move · scan · match</span>
    </div>
    <div className="booth-trows" role="grid" aria-label="Torrents">
      {shown.map(t => <TorrentRow key={t.hash} t={t} tone={catTone(t.category)} selected={selected.has(t.hash)} onToggle={shift => toggle(t.hash, shift)} onOpen={() => setOpenHash(t.hash)} />)}
      {!shown.length && <div className="rs-file-empty">
        <Download size={30} />
        <h2>{torrents.length ? 'Nothing here' : 'No torrents yet'}</h2>
        <p>{torrents.length ? 'No torrent matches this view.' : 'Add a magnet link or a .torrent file to start a download.'}</p>
        {!torrents.length && <Button onClick={onAdd}><Plus size={15} /> Add torrent</Button>}
      </div>}
    </div>
    <div className="rs-fm-status rs-dl-statusbar">
      <span>{picked.length ? `${picked.length} of ${shown.length} selected` : `${shown.length} ${shown.length === 1 ? 'torrent' : 'torrents'}`}</span>
      <span>{formatBytes(sum.size)}</span>
      <span className="rs-dl-status-speeds" aria-label={picked.length ? 'Speed of the selection' : 'Speed of this list'}>
        <span className="is-down"><ArrowDown size={13} />{formatRate(sum.down)}</span>
        <span className="is-up"><ArrowUp size={13} />{formatRate(sum.up)}</span>
      </span>
      {snap.server?.free_space_on_disk > 0 && <span>{formatBytes(snap.server.free_space_on_disk)} free</span>}
      {snap.version && <span className="rs-dl-version">qBittorrent {snap.version}</span>}
    </div>
    <TorrentDetails torrent={open} onClose={() => setOpenHash(null)} onChanged={reload} onMove={t => setMoving([t])} onDelete={t => setDeleting([t])} />
    <DeleteTorrentsDialog torrents={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); setSelected(new Set()); setOpenHash(null); reload(); }} />
    <MoveTorrentsDialog torrents={moving} onClose={() => setMoving(null)} onDone={() => { setMoving(null); reload(); }} />
    </section>
  </div>;
}
