package namer

import (
	"context"
	"encoding/json"
	"log"
)

// linkedKeys returns "provider:externalId" for each provider record the title is linked to.
func (e *Engine) linkedKeys(ctx context.Context, mediaItemID int64) map[string]bool {
	keys := map[string]bool{}
	rows, err := e.DB.Query(ctx, `SELECT provider, external_id FROM match_link WHERE kind = 'media' AND entity_id = $1`, mediaItemID)
	if err != nil {
		return keys
	}
	defer rows.Close()
	for rows.Next() {
		var p, id string
		if rows.Scan(&p, &id) == nil {
			keys[p+":"+id] = true
		}
	}
	return keys
}

// withoutLinked drops candidates the title is already linked to: confirming them would change nothing.
func withoutLinked(cands []CandidateView, linked map[string]bool) []CandidateView {
	out := make([]CandidateView, 0, len(cands))
	for _, c := range cands {
		if !linked[c.Provider+":"+c.ExternalID] {
			out = append(out, c)
		}
	}
	return out
}

// saveSuggestions keeps the candidates for a title that needs manual review.
// Records the title is already linked to are left out, and a title with
// nothing else to confirm gets no review entry.
func (e *Engine) saveSuggestions(ctx context.Context, mediaItemID int64, cands []CandidateView) {
	cands = withoutLinked(cands, e.linkedKeys(ctx, mediaItemID))
	if len(cands) == 0 {
		e.clearSuggestions(ctx, mediaItemID)
		return
	}
	raw, err := json.Marshal(cands)
	if err != nil {
		return
	}
	e.DB.Exec(ctx, `
		INSERT INTO media_match_suggestion (media_item_id, candidates) VALUES ($1, $2)
		ON CONFLICT (media_item_id) DO UPDATE SET candidates = EXCLUDED.candidates, updated_at = now()
	`, mediaItemID, raw)
}

// clearSuggestions drops a title's waiting candidates (it was matched, or the
// search found nothing).
func (e *Engine) clearSuggestions(ctx context.Context, mediaItemID int64) {
	e.DB.Exec(ctx, `DELETE FROM media_match_suggestion WHERE media_item_id = $1`, mediaItemID)
}

// PruneLinkedSuggestions removes, from every waiting review entry, the records
// its title is already linked to, and drops entries left with nothing to
// confirm. Older lookups re-saved a matched title's own record as a suggestion,
// which kept matched titles in the review queue as "To confirm".
func (e *Engine) PruneLinkedSuggestions(ctx context.Context) {
	rows, err := e.DB.Query(ctx, `SELECT media_item_id, candidates FROM media_match_suggestion`)
	if err != nil {
		log.Printf("namer: prune suggestions: %v", err)
		return
	}
	type entry struct {
		id    int64
		cands []CandidateView
	}
	var entries []entry
	for rows.Next() {
		var id int64
		var raw []byte
		if rows.Scan(&id, &raw) != nil {
			continue
		}
		var cands []CandidateView
		if json.Unmarshal(raw, &cands) == nil {
			entries = append(entries, entry{id, cands})
		}
	}
	rows.Close()
	pruned := 0
	for _, en := range entries {
		kept := withoutLinked(en.cands, e.linkedKeys(ctx, en.id))
		if len(kept) == len(en.cands) {
			continue
		}
		pruned++
		if len(kept) == 0 {
			e.clearSuggestions(ctx, en.id)
			continue
		}
		if raw, err := json.Marshal(kept); err == nil {
			e.DB.Exec(ctx, `UPDATE media_match_suggestion SET candidates = $2 WHERE media_item_id = $1`, en.id, raw)
		}
	}
	if pruned > 0 {
		log.Printf("namer: removed already-linked records from %d review entries", pruned)
	}
}
