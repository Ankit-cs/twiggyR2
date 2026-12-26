package middlewares

import (
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"
)

type rateBucket struct {
	count   int
	resetAt time.Time
}

type RateLimitMiddleware struct {
	mu      sync.Mutex
	buckets map[string]*rateBucket
	limit   int
	window  time.Duration
}

func NewRateLimitMiddleware(limit int, window time.Duration) *RateLimitMiddleware {
	return &RateLimitMiddleware{
		buckets: make(map[string]*rateBucket),
		limit:   limit,
		window:  window,
	}
}

func (m *RateLimitMiddleware) Handle(c fiber.Ctx) error {
	key := c.IP() + "|" + c.Path()
	now := time.Now()

	m.mu.Lock()
	b, ok := m.buckets[key]
	if !ok || now.After(b.resetAt) {
		b = &rateBucket{count: 0, resetAt: now.Add(m.window)}
		m.buckets[key] = b
	}
	b.count++
	count := b.count
	m.mu.Unlock()

	if count > m.limit {
		return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
			"error":           "RATE_LIMITED",
			"message":         "Too many requests. Please slow down and retry shortly.",
			"recovery_action": "RETRY_AFTER_BACKOFF",
		})
	}
	return c.Next()
}
