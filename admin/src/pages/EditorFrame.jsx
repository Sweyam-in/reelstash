import React, { useState } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Tabs, TabsList, TabsTrigger } from '@spatika/react';
import { X } from 'lucide-react';
import { mediaHref } from '../appLinks';

/**
 * The board's metadata editor (PersonEditor / StudioEditor / SeriesEditor): a header with the
 * picture, name, chips and a line of facts; a rail of sections with change dots and counts; the
 * section's body; and a save bar. The Details form keeps its own save logic: it carries `formId`,
 * and the save bar's Save submits that form.
 *
 * sections: [{ id, label, dirty, count }]; children are the TabsContent panels.
 */
export function EditorFrame({
  open, onOpenChange, loading, name, kind, art, artShape = 'poster', chips = [], facts, libraryPath,
  sections, tab, onTab, dirty, invalid, saving, formId, onDiscard, note, children, after,
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent size="xl" className="rs-pm rs-ed-dialog">
      <header className="rs-ed-head">
        <EditorArt src={art} shape={artShape} name={name} />
        <div className="rs-ed-title">
          <div className="rs-ed-title__line">
            <DialogTitle className="rs-ed-name">{name || `Loading ${kind.toLowerCase()}…`}</DialogTitle>
            {chips.filter(Boolean).map(chip => <span key={chip.label} className={`booth-chip${chip.tone ? '' : ' booth-chip--o'}`} data-tone={chip.tone}>{chip.label}</span>)}
          </div>
          <DialogDescription className="rs-ed-facts">{[kind, ...(facts || [])].filter(Boolean).join(' · ')}</DialogDescription>
        </div>
        {name && libraryPath && <Button size="sm" variant="outline" asChild><a href={mediaHref(libraryPath)} target="_blank" rel="noopener">Open in library</a></Button>}
        <Button variant="ghost" size="icon-sm" aria-label="Close editor" onClick={() => onOpenChange(false)}><X size={16} /></Button>
      </header>
      <div className="rs-ed-wrap">
        {loading ? <p className="rs-pm-muted rs-ed-loading">Loading…</p>
          : <Tabs value={tab} onValueChange={onTab} orientation="vertical" className="rs-ed">
            <div className="rs-ed-rail">
              <TabsList aria-label="Editor sections">
                {sections.map(s => <TabsTrigger key={s.id} value={s.id}>{s.label}{s.dirty ? <span className="rs-ed-dot" aria-label="Unsaved changes" /> : s.count ? <span className="rs-ed-ct">{s.count}</span> : null}</TabsTrigger>)}
              </TabsList>
              {note && <p className="rs-ed-rail__note">{note}</p>}
            </div>
            <div className="rs-pm-panel rs-ed-body rs-ed-body--form">{children}</div>
          </Tabs>}
      </div>
      {!loading && <div className="booth-savebar rs-ed-save">
        {dirty ? <span className="booth-chip" data-tone="sig">Unsaved changes on Details</span> : <span className="console-muted console-small">No unsaved changes</span>}
        <span className="booth-sp" />
        <Button variant="ghost" disabled={!dirty || saving} onClick={onDiscard}>Discard</Button>
        <Button type="submit" form={formId} disabled={!dirty || invalid || saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>}
    </DialogContent>
    {after}
  </Dialog>;
}

function EditorArt({ src, shape, name }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  return <span className={`rs-ed-art rs-ed-art--${shape}`} aria-hidden="true">
    {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : <span>{shape === 'poster' ? '' : initials}</span>}
  </span>;
}
