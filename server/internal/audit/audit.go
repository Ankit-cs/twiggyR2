package audit

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"sync"
	"time"
)

type Entry struct {
	Seq       int64          `json:"seq"`
	Timestamp string         `json:"timestamp"`
	UserID    string         `json:"user_id"`
	Action    string         `json:"action"`
	Outcome   string         `json:"outcome"` // "ALLOW" | "BLOCK" | "COMMIT" | "REVOKE"
	Details   map[string]any `json:"details,omitempty"`
	PrevHash  string         `json:"prev_hash"`
	EntryHash string         `json:"entry_hash"`
}

type Ledger struct {
	mu      sync.RWMutex
	entries []Entry
}

func NewLedger() *Ledger {
	return &Ledger{entries: make([]Entry, 0, 128)}
}

func computeHash(e Entry) string {
	detBytes, _ := json.Marshal(e.Details)
	raw := string(detBytes)
	payload := e.Timestamp + "|" + e.UserID + "|" + e.Action + "|" + e.Outcome + "|" + raw + "|" + e.PrevHash
	sum := sha256.Sum256([]byte(payload))
	return hex.EncodeToString(sum[:])
}

func (l *Ledger) Append(userID, action, outcome string, details map[string]any) Entry {
	l.mu.Lock()
	defer l.mu.Unlock()

	prevHash := "GENESIS"
	var seq int64 = 1
	if len(l.entries) > 0 {
		last := l.entries[len(l.entries)-1]
		prevHash = last.EntryHash
		seq = last.Seq + 1
	}

	entry := Entry{
		Seq:       seq,
		Timestamp: time.Now().UTC().Format(time.RFC3339Nano),
		UserID:    userID,
		Action:    action,
		Outcome:   outcome,
		Details:   details,
		PrevHash:  prevHash,
	}
	entry.EntryHash = computeHash(entry)
	l.entries = append(l.entries, entry)
	return entry
}

func (l *Ledger) VerifyChain() (bool, int, string) {
	l.mu.RLock()
	defer l.mu.RUnlock()

	expectedPrev := "GENESIS"
	for i, e := range l.entries {
		if e.PrevHash != expectedPrev {
			return false, len(l.entries), "broken prev_hash link at seq " + string(rune('0'+i))
		}
		if computeHash(e) != e.EntryHash {
			return false, len(l.entries), "hash mismatch"
		}
		expectedPrev = e.EntryHash
	}
	return true, len(l.entries), ""
}

func (l *Ledger) RecentForUser(userID string, limit int) []Entry {
	l.mu.RLock()
	defer l.mu.RUnlock()
	if limit <= 0 {
		limit = 20
	}
	out := make([]Entry, 0, limit)
	for i := len(l.entries) - 1; i >= 0 && len(out) < limit; i-- {
		if l.entries[i].UserID == userID {
			out = append(out, l.entries[i])
		}
	}
	return out
}
