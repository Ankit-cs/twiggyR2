package nlp

import (
	"backend/internal/models"
	"regexp"
	"strconv"
	"strings"
)

type HinglishSlots struct {
	NormalizedQuery string          `json:"normalized_query"`
	DietOverride    models.DietType `json:"diet_override,omitempty"`
	SpiceTarget     string          `json:"spice_target,omitempty"` // "high" | "low"
	MaxPrice        *int            `json:"max_price,omitempty"`
	Quantity        *int            `json:"quantity,omitempty"`
	Action          string          `json:"action,omitempty"` // "confirm" | "remove" | ""
}

var underBudgetRegex = regexp.MustCompile(`(?i)(?:under|below|within|ke\s+andar|tak|less\s+than)\s*₹?\s*(\d{2,5})`)
var budgetSuffixRegex = regexp.MustCompile(`(?i)₹?\s*(\d{2,5})\s*(?:ke\s+andar|tak|mein|rs|inr)`)

var indianNumberWords = []struct {
	word  string
	value string
}{
	{"ek hazaar", "1000"},
	{"do hazaar", "2000"},
	{"paanch sau", "500"},
	{"char sau", "400"},
	{"teen sau", "300"},
	{"do sau", "200"},
	{"ek sau", "100"},
	{"paanch", "5"},
	{"char", "4"},
	{"teen", "3"},
	{"do", "2"},
	{"ek", "1"},
}

func NormalizeIndianNumbers(text string) string {
	out := strings.ToLower(text)
	for _, nw := range indianNumberWords {
		re := regexp.MustCompile(`\b` + nw.word + `\b`)
		out = re.ReplaceAllString(out, nw.value)
	}
	return out
}

func ParseHinglishIntent(text string) HinglishSlots {
	lower := NormalizeIndianNumbers(strings.TrimSpace(text))
	slots := HinglishSlots{
		NormalizedQuery: lower,
	}

	// Diet mappings
	switch {
	case strings.Contains(lower, "bina pyaz lehsun") || strings.Contains(lower, "no onion no garlic") || strings.Contains(lower, "jain"):
		slots.DietOverride = models.DietJain
	case strings.Contains(lower, "shuddh shakahari") || strings.Contains(lower, "shakahari") || strings.Contains(lower, "pure veg"):
		slots.DietOverride = models.DietVeg
	case strings.Contains(lower, "anda") || strings.Contains(lower, "eggetarian"):
		slots.DietOverride = models.DietEggetarian
	}

	// Spice mappings
	switch {
	case strings.Contains(lower, "teekha") || strings.Contains(lower, "chatpata") || strings.Contains(lower, "mirchi") || strings.Contains(lower, "spicy"):
		slots.SpiceTarget = "high"
	case strings.Contains(lower, "kam mirchi") || strings.Contains(lower, "halka") || strings.Contains(lower, "feeka") || strings.Contains(lower, "mild") || strings.Contains(lower, "less spicy"):
		slots.SpiceTarget = "low"
	}

	// Budget extraction (supports normalized Indian number words)
	if m := underBudgetRegex.FindStringSubmatch(lower); len(m) == 2 {
		if n, err := strconv.Atoi(m[1]); err == nil && n > 0 {
			slots.MaxPrice = &n
		}
	} else if m := budgetSuffixRegex.FindStringSubmatch(lower); len(m) == 2 {
		if n, err := strconv.Atoi(m[1]); err == nil && n > 0 {
			slots.MaxPrice = &n
		}
	}

	// Quantity extraction (e.g. "2 kar do", "do plate")
	if m := regexp.MustCompile(`\b([1-9]|1[0-9]|20)\s*(?:kar\s+do|plate|plates|piece|pieces)\b`).FindStringSubmatch(lower); len(m) == 2 {
		if n, err := strconv.Atoi(m[1]); err == nil && n > 0 {
			slots.Quantity = &n
		}
	}

	// Action mappings
	switch {
	case strings.Contains(lower, "haan kar do") || strings.Contains(lower, "book kar do") || strings.Contains(lower, "order kar do"):
		slots.Action = "confirm"
	case strings.Contains(lower, "hata do") || strings.Contains(lower, "nikal do"):
		slots.Action = "remove"
	}

	return slots
}
