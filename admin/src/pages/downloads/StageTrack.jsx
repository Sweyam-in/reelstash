import React from 'react';
import { torrentStages } from '../../downloadsModel';

const STAGE_WORD = { done: 'done', active: 'in progress', failed: 'failed', skipped: 'not needed', waiting: 'waiting' };
// The three stages a download goes through before anyone can watch it.
export default function StageTrack({ torrent, wide }) {
  const stages = torrentStages(torrent);
  return <ol className={`rs-dl-stages${wide ? ' is-wide' : ''}`} aria-label="Progress into the library">
    {stages.map(s => <li key={s.id} data-state={s.state} title={s.detail || `${s.label}: ${STAGE_WORD[s.state]}`}><span className="rs-dl-stage-dot" aria-hidden="true" />{s.label}<span className="rs-visually-hidden">: {STAGE_WORD[s.state]}</span></li>)}
  </ol>;
}

