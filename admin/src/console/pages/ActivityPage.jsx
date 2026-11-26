import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@spatika/react';
import { History } from 'lucide-react';
import { getAuditEvents, getAutomation, getDownloadHistory } from '../../api';
import { describeCron, jobKindLabel } from '../../cronUtil';
import { RunningNow } from './DashboardPage';
import { WatchStatus } from './AutomationPage';
import { jobName, resultSummary, isActive } from '../../pages/jobKinds';
import { auditLabel } from '../lib/audit';
import { EmptyState, ErrorState, PageHeader, PageStack, SkeletonRows, Status } from '../components';
import { formatDateTime, timeAgo, timeUntil } from '../lib/format';
import { useJobs } from '../lib/useJobs';
import { useResource } from '../lib/useResource';
import { useUrlState } from '../lib/useUrlState';

// Activity › Timeline: what ReelStash did (jobs), what people changed (audit log) and what the
// download move rules did, merged into one feed, newest first. Each row links to its own page.

const KINDS = [
  { value: 'all', label: 'Everything' },
  { value: 'job', label: 'Jobs' },
  { value: 'change', label: 'Changes by people' },
  { value: 'download', label: 'Downloads' },
  { value: 'failed', label: 'Failures' },
];

const JOB_TONE = { COMPLETED: 'ok', FAILED: 'crit', CANCELLED: 'neutral', RUNNING: 'accent', PENDING: 'neutral' };
const JOB_STATE = { COMPLETED: 'Done', FAILED: 'Failed', CANCELLED: 'Stopped', RUNNING: 'Running', PENDING: 'Queued' };
const MOVE_TONE = { MOVED: 'ok', DONE: 'ok', FAILED: 'crit', SKIPPED: 'neutral', MOVING: 'accent' };

export function timelineEvents({ jobs = [], audit = [], downloads = [] }) {
  const events = [];
  for (const job of jobs) {
    const at = job.finishedAt || job.startedAt || job.createdAt;
    if (!at) continue;
    events.push({ key: `job-${job.id}`, kind: 'job', at, title: jobName(job), detail: isActive(job) ? 'In progress' : resultSummary(job), tone: JOB_TONE[job.status] || 'neutral', state: JOB_STATE[job.status] || job.status, failed: job.status === 'FAILED', to: `/admin/jobs?job=${job.id}` });
  }
  for (const e of audit) {
    events.push({ key: `audit-${e.id}`, kind: 'change', at: e.at, title: `${e.actorName || 'Someone'}: ${auditLabel(e.action)}${e.targetLabel ? ` · ${e.targetLabel}` : ''}`, detail: e.reason ? `Reason: ${e.reason}` : 'No reason given', tone: 'neutral', state: 'Recorded', failed: false, to: `/admin/audit?event=${e.id}` });
  }
  for (const h of downloads) {
    if (!h.updatedAt) continue;
    const moved = h.status !== 'SKIPPED' && h.status !== 'FAILED';
    events.push({ key: `dl-${h.hash}-${h.updatedAt}`, kind: 'download', at: h.updatedAt, title: h.status === 'FAILED' ? `${h.name}: move failed` : moved ? `${h.name} moved${h.library ? ` to ${h.library}` : ''}` : `${h.name} left in place`, detail: h.message || [h.ruleName && `Rule ${h.ruleName}`, h.dest].filter(Boolean).join(' · ') || 'No rule matched', tone: MOVE_TONE[h.status] || 'neutral', state: h.status === 'FAILED' ? 'Failed' : moved ? 'Moved' : 'Skipped', failed: h.status === 'FAILED', href: '/downloads/history' });
  }
  return events.sort((a, b) => new Date(b.at) - new Date(a.at));
}

function dayOf(value) {
  const d = new Date(value);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}

const KIND_LABEL = { job: 'Job', change: 'Change', download: 'Download' };

export function ActivityPage() {
  const [filters, setFilters] = useUrlState({ kind: 'all' });
  const jobsApi = useJobs({ limit: 100 });
  const audit = useResource(() => getAuditEvents({ limit: 100 }), []);
  // Downloads may not be set up; the timeline works without them.
  const downloads = useResource(() => getDownloadHistory(100).catch(() => ({ items: [] })), []);
  const automation = useResource(() => getAutomation().catch(() => null), [], { interval: 30_000 });

  const all = useMemo(() => timelineEvents({
    jobs: jobsApi.data?.items || [],
    audit: audit.data?.items || [],
    downloads: downloads.data?.items || downloads.data || [],
  }), [jobsApi.data, audit.data, downloads.data]);

  const shown = all.filter(e => filters.kind === 'all' || (filters.kind === 'failed' ? e.failed : e.kind === filters.kind));
  const failures = all.filter(e => e.failed).length;
  const loading = (!jobsApi.data && jobsApi.loading) || (!audit.data && audit.loading);
  const error = jobsApi.error && audit.error ? audit.error : null;

  const upcoming = (automation.data?.schedules || []).filter(x => x.enabled && x.nextRunAt).sort((x, y) => new Date(x.nextRunAt) - new Date(y.nextRunAt)).slice(0, 5);
  const days = [];
  for (const event of shown.slice(0, 200)) {
    const day = dayOf(event.at);
    if (!days.length || days[days.length - 1].day !== day) days.push({ day, events: [] });
    days[days.length - 1].events.push(event);
  }

  const kindChip = { job: 'teal', change: 'info', download: 'sig' };
  return <PageStack>
    <PageHeader title="Activity" subtitle="What ReelStash did, what people changed, and what runs next, in one timeline."
      actions={<><Button variant="outline" asChild><Link to="/admin/automation?new=1">New schedule</Link></Button><Button asChild><Link to="/admin/jobs">Run a task</Link></Button></>} />
    <div className="booth-activity">
      <section className="console-panel" aria-label="Timeline">
        <div className="console-table-toolbar">
          <div className="booth-seg" role="radiogroup" aria-label="Filter the timeline">
            {KINDS.map(k => <button key={k.value} type="button" role="radio" aria-checked={filters.kind === k.value} className={filters.kind === k.value ? 'on' : undefined} onClick={() => setFilters({ kind: k.value })}>{k.label}{k.value === 'failed' && failures ? ` · ${failures}` : ''}</button>)}
          </div>
        </div>
        {error ? <ErrorState title="Couldn't load activity" error={error} onRetry={() => { jobsApi.reload(); audit.reload(); }} />
          : loading ? <SkeletonRows rows={6} label="Loading activity" />
            : !shown.length ? <EmptyState icon={History} title="Nothing here yet" message="Jobs, changes and download moves show up here as they happen." />
              : <div className="console-timeline">
                {days.map(group => <section key={group.day} aria-label={group.day}>
                  <h3 className="booth-cap booth-timeline__day">{group.day}</h3>
                  <ul className="console-rows">
                    {group.events.map(e => {
                      const body = <>
                        <span className="console-num console-muted booth-timeline__time" title={formatDateTime(e.at)}>{new Date(e.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="booth-chip" data-tone={kindChip[e.kind]}>{KIND_LABEL[e.kind]}</span>
                        <span className="console-row__main"><span className="console-row__title">{e.title}</span><span className="console-row__meta">{e.detail} · {timeAgo(e.at)}</span></span>
                        <Status tone={e.tone}>{e.state}</Status>
                      </>;
                      return <li key={e.key} className="console-row console-timeline__row">{e.to ? <Link to={e.to} className="console-timeline__link">{body}</Link> : <a href={e.href} className="console-timeline__link">{body}</a>}</li>;
                    })}
                  </ul>
                </section>)}
              </div>}
      </section>
      <div className="booth-col">
        <RunningNow jobsApi={jobsApi} />
        <section className="console-panel" aria-label="Coming up">
          <div className="console-panel__head"><h2 className="console-panel__title">Coming up</h2><Link className="console-section__link console-panel__actions" to="/admin/automation">Schedules</Link></div>
          {!upcoming.length ? <div className="console-panel__body console-muted">No schedules yet. Add one to scan or tidy up on its own.</div>
            : <ul className="console-rows">{upcoming.map(s => <li key={s.id} className="console-row">
              <span className="console-num booth-when">{timeUntil(s.nextRunAt)}</span>
              <span className="console-row__main"><span className="console-row__title">{jobKindLabel(s.jobKind)}{s.libraryName ? ` ${s.libraryName}` : ''}</span></span>
              <span className="console-muted console-small">{describeCron(s.cron)}</span>
            </li>)}</ul>}
        </section>
        <section className="console-panel" aria-label="Watching for new files">
          <div className="console-panel__head"><h2 className="console-panel__title">Watching for new files</h2></div>
          {!(automation.data?.libraries || []).length ? <div className="console-panel__body console-muted">No libraries yet.</div>
            : <ul className="console-rows">{automation.data.libraries.map(l => <li key={l.id} className="console-row">
              <WatchStatus library={l} />
              <span className="console-row__main"><span className="console-row__title">{l.name}</span></span>
              {!l.watchEnabled && <Button size="sm" variant="outline" asChild><Link to="/admin/automation">Turn on</Link></Button>}
            </li>)}</ul>}
        </section>
      </div>
    </div>
  </PageStack>;
}
