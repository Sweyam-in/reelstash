import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, NativeSelect } from '@spatika/react';
import { HardDrive, Pencil, Plus, Trash2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@spatika/react';
import { createStorageLocation, deleteStorageLocation, getLibraries, getScanJobs, getStorageInsights, getStorageLocations, startScan, updateStorageLocation } from '../../api';
import { ConsoleAreaChart, EmptyState, ErrorState, Field, FormDialog, MoreMenu, PageHeader, PageStack, Panel, SkeletonRows, Status, useConfirm } from '../components';
import { formatBytes, formatNumber, isLowSpace, plural, timeAgo, usedFraction } from '../lib/format';
import { describeError } from '../lib/errors';
import { useNotify } from '../lib/notify';
import { useResource } from '../lib/useResource';
import { NAV_ENTRIES } from '../lib/navigation';

const STORAGE_TYPES = ['LOCAL', 'EXTERNAL', 'NAS', 'NETWORK_SHARE', 'ARCHIVE'];
export const TYPE_LABEL = { LOCAL: 'Local', EXTERNAL: 'External', NAS: 'NAS', NETWORK_SHARE: 'Network share', ARCHIVE: 'Archive' };
export const storageTabs = NAV_ENTRIES.filter(e => e.parent.id === 'storage');
const BLANK = { name: '', type: 'LOCAL', mountPath: '' };

export function DiskDialog({ open, onOpenChange, disk, onSaved }) {
  const notify = useNotify();
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setForm(disk ? { name: disk.name, type: disk.type, mountPath: disk.mountPath } : BLANK); setError(null); } }, [open, disk]);
  const initial = disk ? { name: disk.name, type: disk.type, mountPath: disk.mountPath } : BLANK;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const problems = { name: form.name.trim() ? null : 'Enter a name.', mountPath: !form.mountPath.trim() ? 'Enter the mount path.' : form.mountPath.trim().startsWith('/') ? null : 'Use an absolute path, starting with /.' };

  async function save() {
    setBusy(true); setError(null);
    try {
      if (disk) await updateStorageLocation(disk.id, { name: form.name.trim(), mountPath: form.mountPath.trim() }); else await createStorageLocation({ ...form, name: form.name.trim(), mountPath: form.mountPath.trim() });
      notify.success(disk ? 'Storage location updated' : 'Storage location added');
      onOpenChange(false);
      onSaved();
    } catch (err) { setError(describeError(disk ? 'update the storage location' : 'add the storage location', err)); }
    finally { setBusy(false); }
  }

  return <FormDialog open={open} onOpenChange={onOpenChange} title={disk ? `Edit ${disk.name}` : 'Add storage location'} description="Where ReelStash looks for media."
    submitLabel={disk ? 'Save changes' : 'Add location'} dirty={dirty} canSubmit={!problems.name && !problems.mountPath} submitting={busy} error={error} onSubmit={save}>
    <Field label="Name" error={problems.name}>{props => <Input {...props} autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />}</Field>
    <Field label="Type" hint={disk ? 'The type can’t change after it is added.' : undefined}>{props => <NativeSelect {...props} disabled={!!disk} value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{STORAGE_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</NativeSelect>}</Field>
    <Field label="Mount path" error={problems.mountPath} hint="Absolute path as seen by the ReelStash server or container.">{props => <Input {...props} value={form.mountPath} onChange={e => setForm({ ...form, mountPath: e.target.value })} placeholder="/mnt/media" />}</Field>
  </FormDialog>;
}

export function useDiskActions(reload) {
  const notify = useNotify();
  const confirm = useConfirm();
  return async function remove(disk) {
    const ok = await confirm({
      title: `Delete “${disk.name}”?`,
      consequence: 'Removes this storage location from ReelStash. It only works once no indexed files are left on it. Files on the disk itself are never deleted.',
      affects: `${disk.mountPath}${disk.online ? '' : ' (offline)'}`, reversible: 'You can add the location again, but you would have to scan it again.', confirmLabel: 'Delete location', tone: 'danger', typeToConfirm: disk.name, reason: { label: 'Reason', placeholder: 'Why are you doing this? Recorded in the audit log.' },
    });
    if (!ok) return false;
    try { await deleteStorageLocation(disk.id, { reason: ok.reason }); notify.success('Storage location deleted'); await reload(); return true; }
    catch (err) { notify.error('delete the storage location', err); return false; }
  };
}

export function StoragePage() {
  const [params, setParams] = useSearchParams();
  const disks = useResource(() => getStorageLocations().then(r => r.items || []), []);
  const [editing, setEditing] = useState(null); // null closed, {} new, disk to edit
  const remove = useDiskActions(disks.reload);
  useEffect(() => { if (params.get('new') === '1') { setEditing({}); setParams(prev => { const n = new URLSearchParams(prev); n.delete('new'); return n; }, { replace: true }); } }, [params, setParams]);

  const list = disks.data || [];
  const removeDisk = remove;
  const notify = useNotify();
  const [scanning, setScanning] = useState(false);
  async function scanAll() {
    setScanning(true);
    const online = list.filter(d => d.online);
    const results = await Promise.allSettled(online.map(d => startScan(d.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed) notify.error('start every scan', results.find(r => r.status === 'rejected').reason);
    else notify.success(`Scanning ${plural(online.length, 'disk')}`);
    setScanning(false);
  }
  const selectedId = params.get('disk') || (list[0] ? String(list[0].id) : null);
  const selectedDisk = list.find(d => String(d.id) === selectedId) || null;
  const pick = disk => setParams(p => { const n = new URLSearchParams(p); n.set('disk', disk.id); return n; }, { replace: true });

  return <PageStack>
    <PageHeader title="Storage" subtitle="Your disks, what is on them, how they are laid out, and how to make room."
      actions={<><Button variant="outline" onClick={() => setEditing({})} leadingIcon={<Plus size={14} />}>Add location</Button><Button disabled={!list.some(d => d.online) || scanning} onClick={scanAll}>Scan all disks</Button></>} />
    {disks.error && !disks.data ? <Panel bodyless><ErrorState title="Couldn't load storage locations" error={disks.error} onRetry={disks.reload} /></Panel>
      : disks.loading ? <Panel bodyless><SkeletonRows rows={3} label="Loading storage" /></Panel>
        : list.length === 0 ? <Panel bodyless><EmptyState icon={HardDrive} title="No storage locations yet" message="Add one to start scanning your library." action={<Button size="sm" onClick={() => setEditing({})}>Add storage location</Button>} /></Panel>
          : <div className="booth-storage">
            <div className="booth-col booth-disks" role="list" aria-label="Disks">
              {list.map(disk => {
                const used = usedFraction(disk);
                const low = isLowSpace(disk);
                return <button key={disk.id} type="button" role="listitem" className="console-panel booth-disk" aria-current={String(disk.id) === selectedId || undefined} onClick={() => pick(disk)}>
                  <span className="booth-disk__head"><b>{disk.name}</b><span className="booth-chip booth-chip--o">{TYPE_LABEL[disk.type] || disk.type || 'Local'}</span><Status tone={!disk.online ? 'crit' : low ? 'warn' : 'ok'}>{!disk.online ? 'Offline' : low ? 'Low space' : 'Online'}</Status></span>
                  <span className="console-mono console-muted booth-wrap">{disk.mountPath}</span>
                  <span className="booth-bar booth-bar--thick" data-tone={!disk.online ? 'crit' : low ? 'warn' : undefined}><i style={{ width: `${Math.round((used || 0) * 100)}%` }} /></span>
                  <span className="booth-disk__foot"><span className="console-num">{used != null ? <><b>{formatBytes(disk.availableCapacity)}</b> free of {formatBytes(disk.totalCapacity)}</> : 'Capacity not read yet'}</span><span className="console-muted">{disk.lastScanAt ? `scanned ${timeAgo(disk.lastScanAt)}` : 'never scanned'}</span></span>
                </button>;
              })}
            </div>
            {selectedDisk && <DiskSummary disk={selectedDisk} onEdit={() => setEditing(selectedDisk)} onRemove={() => removeDisk(selectedDisk)} />}
          </div>}
    <DiskDialog open={!!editing} onOpenChange={next => { if (!next) setEditing(null); }} disk={editing?.id ? editing : null} onSaved={disks.reload} />
  </PageStack>;
}

// The selected disk on Storage, as on the board: space over 90 days, largest folders, the libraries
// using it and its recent scans. Everything else is one click away on the disk's own page.
function DiskSummary({ disk, onEdit, onRemove }) {
  const notify = useNotify();
  const insights = useResource(() => getStorageInsights(disk.id, 90).catch(() => null), [disk.id]);
  const scans = useResource(() => getScanJobs().then(r => (r.items || []).filter(s => String(s.storageLocationId) === String(disk.id)).slice(0, 4)).catch(() => []), [disk.id]);
  const libs = useResource(() => getLibraries().then(r => (r.items || []).filter(l => (l.roots || []).some(root => String(root.storageLocationId) === String(disk.id)))).catch(() => []), [disk.id]);
  const data = insights.data;
  const history = data?.history || [];
  const used = usedFraction(disk);
  const top = (data?.topFolders || []).slice(0, 5);
  const topMax = Math.max(1, ...top.map(f => f.bytes || 0));
  async function scan() {
    try { await startScan(disk.id); notify.success(`Scanning ${disk.name}`); setTimeout(scans.reload, 800); }
    catch (err) { notify.error('start the scan', err); }
  }
  return <section className="console-panel" aria-label={disk.name}>
    <div className="console-panel__head">
      <h2 className="console-panel__title">{disk.name}</h2><span className="booth-chip booth-chip--o">{TYPE_LABEL[disk.type] || disk.type || 'Local'}</span><span className="console-mono console-muted">{disk.mountPath}</span>
      <span className="booth-sp" />
      <Button size="sm" variant="outline" onClick={() => window.location.assign(`/files/${disk.id}`)}>Browse files</Button>
      <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>
      <Button size="sm" variant="outline" disabled={!disk.online} onClick={scan}>Scan</Button>
      <MoreMenu iconOnly label={`More for ${disk.name}`} items={[{ label: 'Open full details', icon: HardDrive, onSelect: () => window.location.assign(`/admin/storage/${disk.id}`) }, 'separator', { label: 'Delete…', icon: Trash2, danger: true, onSelect: onRemove }]} />
    </div>
    {isLowSpace(disk) && <div className="booth-inline-note" data-tone="warn"><b>{used != null ? `${Math.round(used * 100)}% full.` : 'Low on space.'}</b><span>{formatBytes(disk.availableCapacity)} left.</span><Button size="sm" variant="outline" asChild><Link to="/admin/housekeeping">Free up space</Link></Button></div>}
    {!disk.online && <div className="booth-inline-note" data-tone="crit"><b>Offline.</b><span>Its titles can’t play until the disk is mounted again.</span></div>}
    <div className="console-panel__body booth-disk-grid">
      <div className="booth-col" style={{ gap: 8 }}><span className="booth-cap">Used space · 90 days</span>
        {history.length < 2 ? <span className="console-muted console-small">{insights.loading ? 'Loading…' : 'The chart fills in as hourly readings arrive.'}</span>
          : <ConsoleAreaChart height={140} series={[{ id: 'used', label: 'Used', data: history.map(h => h.used), area: true }]} labels={history.map(h => new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))} yFormat={formatBytes} yMax={Math.max(...history.map(h => h.total))} />}
      </div>
      <div className="booth-col" style={{ gap: 8 }}><span className="booth-cap">Largest folders</span>
        {!top.length ? <span className="console-muted console-small">{insights.loading ? 'Loading…' : 'Scan this disk to see its folders.'}</span>
          : top.map(f => <div key={f.name} className="booth-folder"><span className="console-mono booth-folder__name" title={f.name}>{f.name}</span><span className="booth-bar" data-tone="warn"><i style={{ width: `${Math.round(((f.bytes || 0) / topMax) * 100)}%` }} /></span><span className="console-num console-muted">{formatBytes(f.bytes)}</span></div>)}
      </div>
      <div className="booth-col" style={{ gap: 8 }}><span className="booth-cap">Libraries using it</span>
        <div className="booth-views">{(libs.data || []).length ? libs.data.map(l => <Link key={l.id} className="booth-chip" data-tone="teal" to={`/admin/libraries/${l.id}`}>{l.name}</Link>) : <span className="console-muted console-small">None yet</span>}</div>
      </div>
      <div className="booth-col" style={{ gap: 8 }}><span className="booth-cap">Recent scans</span>
        {!(scans.data || []).length ? <span className="console-muted console-small">No scans yet</span>
          : scans.data.map(s => <Status key={s.id} tone={s.completedAt ? 'ok' : 'accent'}>{s.completedAt ? `${timeAgo(s.completedAt)} · +${s.discoveredCount || 0}` : 'Scanning now'}</Status>)}
      </div>
    </div>
  </section>;
}
