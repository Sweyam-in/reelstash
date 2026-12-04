import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@spatika/react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Copy, Database, Download, Film, HardDrive, Plug, Rocket, Sparkles, WifiOff, Wrench } from 'lucide-react';
import { artworkUrl, cancelJob, getAdminVideos, getAnalytics, getDownloads, getSetupStatus, getLibraries, getOverview, getStorageLocations, getUsageAnalytics } from '../../api';
import { FILTERS } from '../../downloadsModel';
import { isActive, jobName, jobProgress } from '../../pages/jobKinds';
import { EmptyState, ErrorState, PageHeader, Meter, PageStack, Panel, SkeletonRows, Status } from '../components';
import { formatBytes, formatHours, formatNumber, isLowSpace, plural, timeAgo, usedFraction } from '../lib/format';
import { useJobs } from '../lib/useJobs';
import { useNotify } from '../lib/notify';
import { useResource } from '../lib/useResource';
import { useSignals } from '../lib/signals';
import { useSession } from '../lib/session';

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const TONE_RANK = { crit: 0, warn: 1, info: 2 };

// What needs a human, most urgent first. Every row comes from a real signal; empty when all is well.
export function attentionItems({ overview, disks, reviewCount, health, downloads }) {
  const items = [];
  if (downloads?.configured && !downloads.connected) items.push({ key: 'qbit', tone: 'crit', icon: Download, title: 'qBittorrent can’t be reached', detail: downloads.error || 'Downloads are paused until it answers again.', action: 'Open download settings', href: '/downloads/settings' });
  const errored = (downloads?.torrents || []).filter(FILTERS.find(f => f.id === 'errored')?.test || (() => false));
  if (errored.length) items.push({ key: 'torrent-errors', tone: 'warn', icon: Download, title: `${plural(errored.length, 'torrent')} with errors`, detail: errored.slice(0, 3).map(t => t.name).join(', '), action: 'Open Arrivals', href: '/downloads?filter=errored' });
  const offline = disks.filter(d => !d.online);
  if (offline.length) items.push({ key: 'offline', tone: 'crit', icon: WifiOff, title: `${plural(offline.length, 'storage location')} offline`, detail: offline.map(d => d.name).join(', '), action: 'Check storage', to: '/admin/storage' });
  const full = disks.filter(d => d.online && isLowSpace(d));
  if (full.length) items.push({ key: 'space', tone: 'warn', icon: HardDrive, title: `Low space on ${plural(full.length, 'disk')}`, detail: full.map(d => `${d.name}: ${formatBytes(d.availableCapacity)} free`).join(' · '), action: 'Open storage', to: '/admin/storage' });
  if (overview?.failedBackgroundJobs > 0) items.push({ key: 'failed', tone: 'crit', icon: AlertTriangle, title: `${plural(overview.failedBackgroundJobs, 'job')} failed this week`, detail: 'Open the job to see what went wrong and retry it.', action: 'Review jobs', to: '/admin/jobs?tab=history&status=FAILED' });
  const CHECKS = { providers: { icon: Plug, action: 'Configure', to: '/admin/metadata/providers' }, tools: { icon: Wrench, action: 'Details', to: '/admin/system' }, database: { icon: Database, action: 'Details', to: '/admin/system' } };
  for (const check of health?.checks || []) {
    const meta = CHECKS[check.id];
    if (!meta || check.status === 'ok') continue;
    items.push({ key: `check-${check.id}`, tone: check.status === 'error' ? 'crit' : 'warn', icon: meta.icon, title: check.label, detail: check.detail, action: meta.action, to: meta.to });
  }
  if (reviewCount > 0) items.push({ key: 'review', tone: 'warn', icon: ClipboardCheck, title: `${plural(reviewCount, 'title')} waiting for review`, detail: 'Providers suggested matches. Nothing is applied until you choose.', action: 'Review', to: '/admin/review' });
  if (overview?.duplicateGroups > 0) items.push({ key: 'dupes', tone: 'warn', icon: Copy, title: plural(overview.duplicateGroups, 'duplicate group'), detail: 'Identical files taking up space.', action: 'Review', to: '/admin/duplicates' });
  if (overview?.filesMissingMetadata > 0) items.push({ key: 'meta', tone: 'info', icon: Sparkles, title: `${plural(overview.filesMissingMetadata, 'title')} without metadata`, detail: 'Named after their files so far.', action: 'Match', to: '/admin/videos?status=filename' });
  return items.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
}

// Getting started: each step reads real state, so it ticks itself off. Stays until every step is
// done or the admin hides it (per browser).
const SETUP_HIDDEN_KEY = 'reelstash-admin-setup-hidden';
export function setupSteps({ setup, downloads, users }) {
  if (!setup) return [];
  return [
    { key: 'disk', title: 'Add a disk', detail: 'Where your videos live on this server.', done: setup.storageCount > 0, action: 'Add a disk', to: '/admin/storage?new=1' },
    { key: 'library', title: 'Make a library', detail: 'Folders people browse together, and what kind of videos they hold.', done: setup.libraryCount > 0, action: 'New library', to: '/admin/libraries?new=1' },
    { key: 'provider', title: 'Turn on a metadata source', detail: 'A free TMDB key gives posters, cast and descriptions.', done: setup.providerCount > 0, optional: true, action: 'Open Connections', to: '/admin/metadata/providers' },
    { key: 'scan', title: 'Run the first scan', detail: 'Indexes every video in your libraries.', done: setup.scanCount > 0, action: 'Open the setup guide', to: '/admin/setup' },
    { key: 'downloads', title: 'Connect qBittorrent', detail: 'Download from ReelStash and land files straight in a library.', done: !!downloads?.configured, optional: true, action: 'Connect', href: '/downloads/settings' },
    { key: 'people', title: 'Invite the people you live with', detail: 'Each person gets their own history and only the libraries you choose.', done: (users ?? 0) > 1, optional: true, action: 'Add a person', to: '/admin/users?new=1' },
  ];
}


// What kind of item it is, for the chip and the Inbox filter.
const KIND = {
  qbit: ['Downloads', 'crit', 'problems'], 'torrent-errors': ['Downloads', 'warn', 'problems'], offline: ['Storage', 'crit', 'problems'], space: ['Storage', 'warn', 'problems'],
  failed: ['Failed job', 'crit', 'problems'], review: ['Decisions', 'sig', 'decisions'], dupes: ['Clean-up', 'sig', 'decisions'], meta: ['Decisions', 'sig', 'decisions'],
};
const kindOf = item => KIND[item.key] || (item.tone === 'info' ? ['Update', 'info', 'updates'] : [item.tone === 'crit' ? 'Problem' : 'System', item.tone, 'problems']);
const FILTER_LABEL = { all: 'All', problems: 'Problems', decisions: 'Decisions', updates: 'Updates' };

// Snoozed inbox items stay hidden for a week, per browser.
const SNOOZE_KEY = 'reelstash-admin-snoozed';
const WEEK = 7 * 24 * 3600 * 1000;
function readSnoozed() { try { return JSON.parse(localStorage.getItem(SNOOZE_KEY) || '{}'); } catch { return {}; } }

function Inbox({ items: all, loading }) {
  const navigate = useNavigate();
  const [snoozed, setSnoozed] = useState(readSnoozed);
  const [filter, setFilter] = useState('all');
  const now = Date.now();
  const awake = all.filter(item => !(snoozed[item.key] > now));
  const hidden = all.length - awake.length;
  const count = f => (f === 'all' ? awake.length : awake.filter(i => kindOf(i)[2] === f).length);
  const items = filter === 'all' ? awake : awake.filter(i => kindOf(i)[2] === filter);
  function snooze(key) {
    const next = { ...snoozed, [key]: Date.now() + WEEK };
    setSnoozed(next);
    try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(next)); } catch { /* convenience only */ }
  }
  const go = item => navigate(item.href || item.to);
  return <section className="console-panel" aria-label="Inbox">
    <div className="console-table-toolbar">
      <div className="booth-seg" role="radiogroup" aria-label="Filter inbox">
        {Object.keys(FILTER_LABEL).map(f => <button key={f} type="button" role="radio" aria-checked={filter === f} className={filter === f ? 'on' : undefined} onClick={() => setFilter(f)}>{FILTER_LABEL[f]} · {count(f)}</button>)}
      </div>
      <span className="booth-sp" />
      <span className="console-muted" style={{ fontSize: 12 }}>Most serious first{hidden ? ` · snoozed ${hidden}` : ''}</span>
    </div>
    {loading ? <SkeletonRows rows={3} label="Loading alerts" />
      : !items.length ? <EmptyState compact icon={CheckCircle2} title="Nothing needs you" message={hidden ? `${plural(hidden, 'item')} snoozed for now.` : filter === 'all' ? 'Storage is online, no job failed this week, and nothing waits for review.' : `No ${FILTER_LABEL[filter].toLowerCase()} right now.`} />
        : <ul className="console-attention booth-inbox">
          {items.map(item => {
            const [kind, chip] = kindOf(item);
            const Icon = item.icon;
            return <li key={item.key} data-tone={item.tone}>
              <span className="booth-inbox__icon" data-tone={chip} aria-hidden="true"><Icon size={17} /></span>
              <div className="console-attention__copy">
                <div className="booth-inbox__head"><p className="console-attention__title">{item.title}<span className="console-sr-only"> ({item.tone === 'crit' ? 'critical' : item.tone === 'warn' ? 'warning' : 'info'})</span></p><span className="booth-chip" data-tone={chip}>{kind}</span></div>
                <p className="console-attention__detail">{item.detail}</p>
              </div>
              <div className="booth-inbox__actions">
                <Button size="sm" onClick={() => go(item)}>{item.action}</Button>
                <Button size="sm" variant="ghost" onClick={() => snooze(item.key)} aria-label={`Snooze ${item.title} for a week`}>Snooze a week</Button>
              </div>
            </li>;
          })}
        </ul>}
  </section>;
}

// Arrivals at a glance: how many are in each stage on the way into a library.
function Arriving({ downloads, jobs, reviewCount }) {
  const navigate = useNavigate();
  const configured = !!downloads?.configured;
  const torrents = downloads?.torrents || [];
  const test = id => FILTERS.find(f => f.id === id)?.test || (() => false);
  const downloading = torrents.filter(test('downloading')).sort((a, b) => (b.progress || 0) - (a.progress || 0));
  const moving = torrents.filter(t => t.move?.status === 'MOVING').length;
  const scanning = jobs.filter(j => isActive(j) && j.kind === 'SCAN').length;
  const top = downloading[0];
  return <section className="console-panel" aria-label="Arriving">
    <div className="console-panel__head"><h2 className="console-panel__title">Arriving</h2><a className="console-section__link console-panel__actions" href="/downloads">Arrivals</a></div>
    <div className="console-panel__body booth-arriving">
      {!configured ? <div className="booth-arriving__empty"><span className="console-muted">Connect qBittorrent to download from here and land files straight in a library.</span><Button size="sm" variant="outline" onClick={() => navigate('/downloads/settings')}>Connect</Button></div>
        : !downloads.connected ? <span className="console-muted">qBittorrent can’t be reached. Downloads show here again once it answers.</span>
          : <>
            <div className="booth-stages">
              <div className="booth-stage"><b data-hot={downloading.length > 0 || undefined}>{downloading.length}</b>Downloading</div><span className="console-muted">›</span>
              <div className="booth-stage"><b>{moving}</b>Moving</div><span className="console-muted">›</span>
              <div className="booth-stage"><b>{scanning}</b>Scanning</div><span className="console-muted">›</span>
              <div className="booth-stage"><b data-hot={reviewCount > 0 || undefined}>{formatNumber(reviewCount)}</b>To review</div>
            </div>
            {top && <><div className="console-row booth-flat"><div className="console-row__main"><span className="console-row__title">{top.name}</span><span className="console-row__meta">{Math.round((top.progress || 0) * 100)}%{top.category ? ` · then ${top.category}` : ''}</span></div></div>
              <div className="booth-bar" data-tone="live"><i style={{ width: `${Math.round((top.progress || 0) * 100)}%` }} /></div></>}
          </>}
    </div>
  </section>;
}

export function RunningNow({ jobsApi }) {
  const notify = useNotify();
  const running = (jobsApi.data?.items || []).filter(isActive);
  async function stop(job) {
    try { await cancelJob(job.id); notify.success(`${jobName(job)} stopped`); await jobsApi.reload(); }
    catch (err) { notify.error('stop the job', err); }
  }
  return <section className="console-panel" aria-label="Running now">
    <div className="console-panel__head"><h2 className="console-panel__title">Running now</h2>{running.length > 0 && <Status tone="accent">{running.length}</Status>}<Link className="console-section__link console-panel__actions" to="/admin/activity">Activity</Link></div>
    {jobsApi.loading ? <SkeletonRows rows={2} /> : !running.length ? <div className="console-panel__body console-muted">Nothing is running. Scans and other tasks show here while they work.</div>
      : <ul className="console-rows">{running.slice(0, 5).map(job => {
        const p = jobProgress(job);
        return <li key={job.id} className="console-row">
          <div className="console-row__main"><span className="console-row__title">{jobName(job)}</span><span className="console-row__meta">{p.label}</span>
            {p.percent != null && <span className="booth-bar booth-job-bar" data-tone="live" aria-hidden="true"><i style={{ width: `${p.percent}%` }} /></span>}</div>
          {p.percent != null && <span className="console-num console-muted">{p.percent}%</span>}
          <Button size="sm" variant="ghost" onClick={() => stop(job)}>{job.status === 'PENDING' ? 'Cancel' : 'Stop'}</Button>
        </li>;
      })}</ul>}
  </section>;
}

// Seven small bars, one a day, oldest first. Decorative: the figure beside it says the same.
function Spark({ values }) {
  if (!values.some(v => v > 0)) return null;
  const max = Math.max(...values);
  return <span className="booth-spark" aria-hidden="true">{values.map((v, i) => <i key={i} data-empty={!v || undefined} style={{ height: `${v ? Math.max(12, (v / max) * 100) : 6}%` }} />)}</span>;
}

function Vital({ to, label, value, detail, children, tone }) {
  return <Link className="booth-vital" to={to} data-tone={tone}>
    <span className="booth-cap">{label}</span>
    <span className="booth-vital__row"><b className="booth-vital__value">{value}</b>{children}</span>
    <span className="booth-vital__detail">{detail}</span>
  </Link>;
}

function capacityOf(disks) {
  const sized = disks.filter(d => d.totalCapacity);
  return { total: sized.reduce((t, d) => t + d.totalCapacity, 0), used: sized.reduce((t, d) => t + (d.usedCapacity || 0), 0), free: sized.reduce((t, d) => t + (d.availableCapacity || 0), 0) };
}

// The server at a glance: what it holds, what was watched, how full it is and whether it is well.
function Vitals({ analytics, usage, disks, libraries, health, running }) {
  const { total, used, free } = capacityOf(disks);
  const percent = total ? Math.round((used / total) * 100) : null;
  const low = disks.some(d => !d.online || isLowSpace(d));
  const added = usage?.library?.addedItems || 0;
  return <section className="booth-vitals" aria-label="At a glance">
    <Vital to="/admin/videos" label="Library" value={formatNumber(analytics?.totalMediaItems)}
      detail={`${added ? `+${formatNumber(added)} in 7 days` : 'Nothing new in 7 days'} · ${plural(libraries.length, 'library', 'libraries')}`}>
      <Spark values={(usage?.library?.daily || []).map(d => d.items)} />
    </Vital>
    <Vital to="/admin/insights" label="Watched · 7 days" value={usage ? formatHours(usage.watch.hours) : '—'}
      detail={usage?.users.active ? `by ${plural(usage.users.active, 'person', 'people')}` : 'Nobody has watched yet'}>
      <Spark values={(usage?.watch.daily || []).map(d => d.hours)} />
    </Vital>
    <Vital to="/admin/storage" label="Storage" value={percent == null ? '—' : `${percent}%`} tone={low ? 'warn' : undefined}
      detail={total ? `${formatBytes(free)} free of ${formatBytes(total)}` : 'No capacity reported yet'}>
      {percent != null && <span className="booth-bar" data-tone={low ? 'warn' : undefined} aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>}
    </Vital>
    <Vital to="/admin/system" label="System" tone={health.tone === 'neutral' ? undefined : health.tone}
      value={<><span className="booth-dot" data-tone={health.tone} aria-hidden="true" />{health.label}</>}
      detail={running ? `${plural(running, 'job')} running` : 'No jobs running'} />
  </section>;
}

function Disks({ disks, loading }) {
  return <section className="console-panel" aria-label="Disks">
    <div className="console-panel__head"><h2 className="console-panel__title">Disks</h2><Link className="console-section__link console-panel__actions" to="/admin/storage">Storage</Link></div>
    {loading ? <SkeletonRows rows={2} /> : !disks.length ? <div className="console-panel__body console-muted">No disks yet. Add one in Storage.</div>
      : <ul className="console-rows">{disks.slice(0, 5).map(disk => {
        const fraction = usedFraction(disk);
        return <li key={disk.id} className="console-row booth-diskrow">
          <div className="booth-diskrow__head"><Link className="console-row__title" to={`/admin/storage/${disk.id}`}>{disk.name}</Link>
            {!disk.online ? <span className="booth-chip" data-tone="crit">Offline</span> : <span className="console-muted console-num">{fraction == null ? 'Not measured' : `${formatBytes(disk.availableCapacity)} free`}</span>}</div>
          {fraction != null && <Meter fraction={fraction} label={`${disk.name} used`} />}
        </li>;
      })}</ul>}
  </section>;
}

function RecentTile({ video }) {
  const [failed, setFailed] = useState(false);
  return <li><Link className="booth-recent__item" to={`/admin/videos?edit=${video.id}`}>
    <span className="booth-recent__frame">{failed ? <Film size={20} aria-hidden="true" /> : <img src={artworkUrl(video.id, 'thumbnail', video.posterImageId)} alt="" loading="lazy" onError={() => setFailed(true)} />}</span>
    <span className="booth-recent__title" title={video.title}>{video.title}</span>
    <span className="booth-recent__when">{timeAgo(video.dateAdded)}</span>
  </Link></li>;
}

function RecentlyAdded({ videos }) {
  if (!videos.length) return null;
  return <section className="console-panel" aria-label="Recently added">
    <div className="console-panel__head"><h2 className="console-panel__title">Recently added</h2><Link className="console-section__link console-panel__actions" to="/admin/videos">All videos</Link></div>
    <ul className="booth-recent">{videos.map(video => <RecentTile key={video.id} video={video} />)}</ul>
  </section>;
}

// First run: the whole of Home is the checklist, as on the board. Each step reads real state.
function SetupHome({ steps, onHide }) {
  const navigate = useNavigate();
  const done = steps.filter(s => s.done).length;
  const current = steps.find(s => !s.done)?.key;
  return <PageStack>
    <div className="booth-narrow">
      <PageHeader title="Let’s get ReelStash ready" subtitle="Six steps, most of the time is the first scan. Skip anything and come back; this checklist stays on Home until it is done."
        actions={<><span className="console-num booth-progress-label">{done} of {steps.length}</span><div className="booth-bar" data-tone="ok" style={{ width: 160 }} role="progressbar" aria-label="Setup progress" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length}><i style={{ width: `${(done / steps.length) * 100}%` }} /></div></>} />
      <section className="console-panel" aria-label="Getting started"><ul className="console-rows">
        {steps.map((step, i) => <li key={step.key} className="console-row booth-step" data-state={step.done ? 'done' : step.key === current ? 'now' : 'next'}>
          <span className="booth-step__mark" aria-hidden="true">{step.done ? '✓' : i + 1}</span>
          <div className="console-row__main">
            <span className="console-row__title">{step.title}{step.optional ? ' (optional)' : ''}{step.done && <span className="console-sr-only"> (done)</span>}</span>
            <span className="console-row__meta">{step.detail}</span>
          </div>
          {!step.done && <Button size="sm" variant={step.key === current ? undefined : 'outline'} onClick={() => navigate(step.to || step.href)}>{step.action}</Button>}
        </li>)}
      </ul></section>
      <div className="console-callout booth-note">Nothing here touches your files. ReelStash only reads the folders you point at, and writes artwork and NFO files only when you turn that on in Storage › Organize.</div>
      <div className="booth-setup-foot"><Link className="console-link" to="/admin/setup"><Rocket size={14} aria-hidden="true" /> Start the setup guide</Link><Button variant="ghost" size="sm" onClick={onHide}>Hide checklist and show Home</Button></div>
    </div>
  </PageStack>;
}

function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function DashboardPage() {
  const session = useSession();
  const { health, reviewCount, summary: healthPill } = useSignals();
  const jobsApi = useJobs({ limit: 30 });
  const overview = useResource(() => getOverview(), [], { interval: 30_000 });
  const analytics = useResource(() => getAnalytics(), []);
  const usage = useResource(() => getUsageAnalytics(7, TIME_ZONE), []);
  const libs = useResource(() => getLibraries().then(r => r.items || []), [], { interval: 30_000 });
  const disks = useResource(() => getStorageLocations().then(r => r.items || []), [], { interval: 30_000 });
  // Downloads are optional; when qBittorrent isn't set up the inbox leaves them out.
  const downloads = useResource(() => getDownloads().catch(() => null), [], { interval: 30_000 });
  const setup = useResource(() => getSetupStatus(), []);
  const recent = useResource(() => getAdminVideos({ limit: 8 }).then(r => r.items || []), [], { interval: 60_000 });
  const [setupHidden, setSetupHidden] = useState(() => { try { return localStorage.getItem(SETUP_HIDDEN_KEY) === '1'; } catch { return false; } });

  const diskList = disks.data || [];
  const attention = useMemo(() => attentionItems({ overview: overview.data, disks: diskList, reviewCount, health, downloads: downloads.data }), [overview.data, diskList, reviewCount, health, downloads.data]);
  const steps = setupSteps({ setup: setup.data, downloads: downloads.data, users: usage.data?.users.total });
  const requiredLeft = steps.some(s => !s.done && !s.optional);
  if (steps.length && requiredLeft && !setupHidden) {
    return <SetupHome steps={steps} onHide={() => { setSetupHidden(true); try { localStorage.setItem(SETUP_HIDDEN_KEY, '1'); } catch { /* convenience only */ } }} />;
  }

  const jobs = jobsApi.data?.items || [];
  const running = jobs.filter(isActive).length;
  const dl = (downloads.data?.torrents || []).filter(FILTERS.find(f => f.id === 'downloading')?.test || (() => false)).length;
  const name = (session?.displayName || session?.username || '').trim().split(/\s+/)[0];
  const lastFailed = jobs.find(j => j.status === 'FAILED');
  const summary = [
    attention.length ? `${plural(attention.length, 'thing')} need${attention.length === 1 ? 's' : ''} you.` : 'Nothing needs you.',
    running || dl ? `${plural(running, 'job')}${dl ? ` and ${plural(dl, 'download')}` : ''} ${running + dl === 1 ? 'is' : 'are'} running.` : 'Nothing is running.',
    lastFailed ? `Last failure ${timeAgo(lastFailed.finishedAt || lastFailed.createdAt)}.` : 'Nothing failed recently.',
  ].join(' ');

  return <PageStack>
    <PageHeader title={name ? `${greeting()}, ${name}` : greeting()} subtitle={summary} />
    <Vitals analytics={analytics.data} usage={usage.data} disks={diskList} libraries={libs.data || []} health={healthPill} running={running} />
    <div className="booth-home">
      <div className="booth-col">
      {overview.error && !overview.data ? <Panel bodyless><ErrorState title="Couldn't load the overview" error={overview.error} onRetry={overview.reload} /></Panel>
        : <Inbox items={attention} loading={overview.loading || disks.loading} />}
        <RecentlyAdded videos={recent.data || []} />
      </div>
      <div className="booth-col">
        <Arriving downloads={downloads.data} jobs={jobs} reviewCount={reviewCount} />
        <RunningNow jobsApi={jobsApi} />
        <Disks disks={diskList} loading={disks.loading} />
      </div>
    </div>
  </PageStack>;
}
