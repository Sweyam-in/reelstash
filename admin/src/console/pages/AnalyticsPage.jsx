import React, { useState } from 'react';
import { getAnalytics, getDownloadHistory, getUsageAnalytics } from '../../api';
import { ConsoleBarChart, DetailList, EmptyState, ErrorState, MetricStrip, PageHeader, PageStack, Panel, RangeTabs, RankedList, SegmentedTabs, SkeletonRows } from '../components';
import { formatBytes, formatHours, formatNumber, plural, timeAgo } from '../lib/format';
import { useResource } from '../lib/useResource';
import { useUrlState } from '../lib/useUrlState';

const RANGES = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '1 year' }];
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const dayLabel = (date, days) => { const d = new Date(`${date}T00:00`); return days > 90 ? d.toLocaleDateString(undefined, { month: 'short' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const hourLabel = hour => new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: 'numeric' });

const VIEWS = [{ value: 'usage', label: 'Usage' }, { value: 'growth', label: 'Library growth' }, { value: 'streaming', label: 'Storage & streaming' }, { value: 'downloads', label: 'Downloads' }];
const SERIES = [{ value: 'hours', label: 'Watch time' }, { value: 'viewers', label: 'Viewers' }, { value: 'added', label: 'Added' }, { value: 'streamed', label: 'Streamed' }];
const TOP = [{ value: 'titles', label: 'Titles' }, { value: 'performers', label: 'People' }, { value: 'studios', label: 'Studios' }];

function Seg({ label, value, onChange, options }) {
  return <div className="booth-seg" role="radiogroup" aria-label={label}>{options.map(o => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : undefined} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}

function Downloads({ days }) {
  const history = useResource(() => getDownloadHistory(500).catch(() => null), []);
  const items = (history.data?.items || history.data || []).filter(i => i.finishedAt || i.createdAt);
  const since = Date.now() - days * 86400000;
  const recent = items.filter(i => new Date(i.finishedAt || i.createdAt).getTime() >= since);
  const moved = recent.filter(i => i.status === 'MOVED' || i.status === 'DONE').length;
  const failed = recent.filter(i => i.status === 'FAILED').length;
  return <>
    <MetricStrip label="Downloads" loading={history.loading && !history.data} items={[
      { label: 'Arrived by download', value: formatNumber(recent.length), detail: `in the last ${plural(days, 'day')}` },
      { label: 'Moved into a library', value: formatNumber(moved) },
      { label: 'Moves that failed', value: formatNumber(failed), tone: failed ? 'danger' : undefined },
    ]} />
    <Panel title="Recent arrivals" actions={<a className="console-section__link" href="/downloads/history">All in Arrivals</a>} bodyless>
      {!recent.length ? <EmptyState compact title="Nothing arrived by download in this period" message="Downloads moved by a rule show up here." />
        : <ul className="console-rows">{recent.slice(0, 12).map((i, n) => <li key={i.id ?? n} className="console-row"><span className="console-row__main"><span className="console-row__title">{i.name || i.title}</span><span className="console-row__meta">{[i.ruleName, i.destination || i.newPath].filter(Boolean).join(' · ')}</span></span><span className="console-muted console-small">{timeAgo(i.finishedAt || i.createdAt)}</span></li>)}</ul>}
    </Panel>
  </>;
}

export function AnalyticsPage() {
  const [filters, setFilters] = useUrlState({ days: '30', view: 'usage' });
  const [ranking, setRanking] = useState('studios');
  const [series, setSeries] = useState('hours');
  const [topKind, setTopKind] = useState('titles');
  const days = Number(filters.days) || 30;
  const view = VIEWS.some(v => v.value === filters.view) ? filters.view : 'usage';
  const usage = useResource(() => getUsageAnalytics(days, TIME_ZONE), [days]);
  const catalog = useResource(() => getAnalytics(), []);
  const data = usage.data;
  const period = RANGES.find(r => r.value === String(days))?.label || `${days} days`;

  return <PageStack>
    <PageHeader title="Insights" subtitle="How the library is used and how it grows. Totals across everyone; nobody’s own watch history is shown."
      actions={<RangeTabs label="Time range" value={String(days)} onChange={v => setFilters({ days: v })} options={RANGES} />} />
    <nav className="console-segmented-tabs console-segmented-tabs--page" aria-label="Insights sections">
      {VIEWS.map(v => <button key={v.value} type="button" aria-current={view === v.value ? 'page' : undefined} onClick={() => setFilters({ view: v.value })}>{v.label}</button>)}
    </nav>
    {view === 'downloads' ? <Downloads days={days} />
      : usage.error && !data ? <Panel bodyless><ErrorState title="Couldn't load analytics" error={usage.error} onRetry={usage.reload} /></Panel>
        : !data ? <><MetricStrip label="Usage" loading items={[{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }]} /><Panel bodyless><SkeletonRows rows={4} /></Panel></> : (() => {
          const { users, watch, streaming, library, top } = data;
          const streamed = streaming.directBytes + streaming.hlsBytes;
          const labels = watch.daily.map(d => dayLabel(d.date, days));
          const recent = catalog.data?.itemsAddedByDay || [];
          const chart = {
            hours: { data: watch.daily.map(d => Number(d.hours.toFixed(2))), labels, fmt: v => `${v} h`, has: watch.hours >= 0.01, empty: 'No watch time in this period' },
            viewers: { data: watch.daily.map(d => d.viewers), labels, has: !!watch.sessions, empty: 'No viewers in this period' },
            added: { data: library.daily.map(d => d.items), labels: library.daily.map(d => dayLabel(d.date, days)), has: !!library.addedItems, empty: 'Nothing added in this period' },
            streamed: { data: streaming.daily.map(d => d.directBytes + d.hlsBytes), labels: streaming.daily.map(d => dayLabel(d.date, days)), fmt: formatBytes, has: !!streamed, empty: 'Nothing streamed in this period' },
          }[series];
          if (view === 'usage') return <>
            <MetricStrip label="Usage" items={[
              { label: 'Watch time', value: formatHours(watch.hours), detail: `${formatNumber(watch.completed)} finished` },
              { label: 'Plays', value: formatNumber(watch.sessions), detail: `${(watch.sessions / days).toFixed(watch.sessions / days < 10 ? 1 : 0)} a day` },
              { label: 'Viewers', value: formatNumber(users.active), detail: `of ${formatNumber(users.total)}` },
              { label: 'Streamed', value: formatBytes(streamed), detail: streamed ? `${Math.round((streaming.directBytes / streamed) * 100)}% direct` : 'Nothing streamed' },
              { label: 'Added', value: formatNumber(library.addedItems), detail: formatBytes(library.addedBytes) },
              { label: 'Streaming now', value: formatNumber(streaming.now.streams), detail: `peak ${streaming.peakStreams}` },
            ]} />
            <div className="booth-insights">
              <Panel title="Watch time and additions" actions={<Seg label="Chart" value={series} onChange={setSeries} options={SERIES} />}>
                {chart.has ? <ConsoleBarChart height={230} series={[{ id: series, label: SERIES.find(x => x.value === series).label, data: chart.data }]} labels={chart.labels} yFormat={chart.fmt} /> : <EmptyState compact title={chart.empty} />}
              </Panel>
              <Panel title="Most watched" actions={<Seg label="Most watched" value={topKind} onChange={setTopKind} options={TOP} />}>
                <RankedList items={top[topKind]} value={i => i.hours} format={(v, i) => `${formatHours(v)} · ${i.plays}`} empty="No plays yet." />
              </Panel>
            </div>
            <Panel title="When people watch" subtitle={`Plays by hour of day (${TIME_ZONE}).`}>
              {watch.sessions ? <ConsoleBarChart height={160} series={[{ id: 'plays', label: 'Plays', data: watch.byHour }]} labels={watch.byHour.map((_, h) => hourLabel(h))} /> : <EmptyState compact title="No plays yet" />}
            </Panel>
          </>;
          if (view === 'growth') return <>
            <MetricStrip label="Library" items={[
              { label: 'Titles', value: formatNumber(library.items), detail: `${formatHours(library.hours)} of video` },
              { label: 'Added', value: formatNumber(library.addedItems), detail: `${formatBytes(library.addedBytes)} in ${period}` },
              { label: 'People', value: formatNumber(library.performers) },
              { label: 'Studios', value: formatNumber(library.studios) },
              { label: 'Collections', value: formatNumber(library.series) },
            ]} />
            <div className="console-grid-2">
              <Panel title="Library growth" subtitle={`${plural(library.addedItems, 'title')} and ${formatBytes(library.addedBytes)} added in ${period}.`}>
                {library.addedItems ? <ConsoleBarChart height={200} series={[{ id: 'items', label: 'Titles added', data: library.daily.map(d => d.items) }]} labels={library.daily.map(d => dayLabel(d.date, days))} /> : <EmptyState compact title="Nothing added in this period" />}
              </Panel>
              {catalog.data && <Panel title="Added in the last 14 days" subtitle="New titles per day, whatever the range above.">
                {recent.some(d => d.count > 0) ? <ConsoleBarChart height={200} series={[{ id: 'added', label: 'Titles added', data: recent.map(d => d.count) }]} labels={recent.map(d => dayLabel(d.date, 14))} /> : <EmptyState compact title="No new titles in the last two weeks" />}
              </Panel>}
            </div>
            <div className="console-grid-2">
              {catalog.data && <Panel title={`Top ${ranking}`} subtitle="By number of titles." actions={<SegmentedTabs label="Ranking" value={ranking} onChange={setRanking} options={[{ value: 'studios', label: 'Studios' }, { value: 'categories', label: 'Categories' }]} />}>
                <RankedList items={ranking === 'studios' ? catalog.data.topStudios : catalog.data.topCategories} value={i => i.count} empty={`No ${ranking} yet.`} />
              </Panel>}
              <Panel title="Library and users" bodyless><DetailList flush items={[
                { term: 'Titles', details: `${formatNumber(library.items)} · ${formatHours(library.hours)} of video` }, { term: 'Size', details: formatBytes(library.bytes) }, { term: 'People', details: formatNumber(library.performers) },
                { term: 'Studios', details: formatNumber(library.studios) }, { term: 'Collections / series', details: formatNumber(library.series) },
                { term: 'Users', details: `${users.total} (${plural(users.admins, 'admin')}${users.disabled ? `, ${users.disabled} disabled` : ''})` }, { term: 'New users', details: `${users.new} in ${period}` },
              ]} /></Panel>
            </div>
          </>;
          return <>
            <MetricStrip label="Streaming" items={[
              { label: 'Data streamed', value: formatBytes(streamed), detail: streamed ? `${Math.round((streaming.hlsBytes / streamed) * 100)}% transcoded` : 'Nothing streamed' },
              { label: 'Direct play', value: formatBytes(streaming.directBytes) },
              { label: 'Transcoded', value: formatBytes(streaming.hlsBytes) },
              { label: 'Streaming now', value: formatNumber(streaming.now.streams), detail: `Peak ${streaming.peakStreams} at once in ${period}` },
              { label: 'Library size', value: formatBytes(library.bytes) },
            ]} />
            <Panel title="Data streamed" subtitle="Bytes sent to players each day: played directly, or transcoded to HLS.">
              {streamed ? <ConsoleBarChart height={230} stacked hideLegend={false} series={[{ id: 'direct', label: 'Direct play', data: streaming.daily.map(d => d.directBytes), stack: 'bytes' }, { id: 'hls', label: 'Transcoded', data: streaming.daily.map(d => d.hlsBytes), stack: 'bytes' }]} labels={streaming.daily.map(d => dayLabel(d.date, days))} yFormat={formatBytes} />
                : <EmptyState compact title="Nothing streamed in this period" message="Counting started with this version of ReelStash." />}
            </Panel>
            <Panel title="Viewers per day" subtitle="Different people who watched something.">
              {watch.sessions ? <ConsoleBarChart height={200} series={[{ id: 'viewers', label: 'Viewers', data: watch.daily.map(d => d.viewers) }]} labels={labels} /> : <EmptyState compact title="No viewers yet" />}
            </Panel>
            <p className="console-muted console-small">Disk space over time is on each disk under <a className="console-link" href="/admin/storage">Storage</a>.</p>
          </>;
        })()}
  </PageStack>;
}
