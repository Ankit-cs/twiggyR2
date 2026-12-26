package middlewares

import (
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"
)

type idempotencyEntry struct {
	status    int
	body      []byte
	expiresAt time.Time
}

type IdempotencyMiddleware struct {
	mu      sync.Mutex
	entries map[string]idempotencyEntry
	ttl     time.Duration
}

func NewIdempotencyMiddleware(ttl time.Duration) *IdempotencyMiddleware {
	if ttl <= 0 {
		ttl = 10 * time.Minute
	}
	return &IdempotencyMiddleware{
		entries: make(map[string]idempotencyEntry),
		ttl:     ttl,
	}
}

// Handle caches responses by (user_id, Idempotency-Key) so network retries never duplicate orders or cart mutations.
func (m *IdempotencyMiddleware) Handle(c fiber.Ctx) error {
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return c.Next()
	}

	userID := "anon"
	if u := CurrentUser(c); u != nil {
		userID = u.ID
	}
	cacheKey := userID + "|" + c.Path() + "|" + key

	m.mu.Lock()
	if entry, ok := m.entries[cacheKey]; ok && time.Now().Before(entry.expiresAt) {
		m.mu.Unlock()
		c.Set("Content-Type", "application/json")
		c.Set("X-Idempotency-Replay", "true")
		return c.Status(entry.status).Send(entry.body)
	}
	m.mu.Unlock()

	if err := c.Next(); err != nil {
		return err
	}

	status := c.Response().StatusCode()
	if status >= 200 && status < 300 {
		bodyCopy := append([]byte(nil), c.Response().Body()...)
		m.mu.Lock()
		now := time.Now()
		for k, v := range m.entries {
			if now.After(v.expiresAt) {
				delete(m.entries, k)
			}
		}
		m.entries[cacheKey] = idempotencyEntry{
			status:    status,
			body:      bodyCopy,
			expiresAt: now.Add(m.ttl),
		}
		m.mu.Unlock()
	}
	return nil
}
