package guardrails

import (
	"backend/pkg/models"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

var allergenAliases = map[string]string{
	"peanut":     "peanut",
	"peanuts":    "peanut",
	"groundnut":  "peanut",
	"groundnuts": "peanut",
	"satay":      "peanut",
	"tree_nut":   "tree_nut",
	"treenut":    "tree_nut",
	"tree_nuts":  "tree_nut",
	"tree nut":   "tree_nut",
	"tree nuts":  "tree_nut",
	"almond":     "tree_nut",
	"almonds":    "tree_nut",
	"badam":      "tree_nut",
	"cashew":     "tree_nut",
	"cashews":    "tree_nut",
	"kaju":       "tree_nut",
	"pistachio":  "tree_nut",
	"pistachios": "tree_nut",
	"pista":      "tree_nut",
	"walnut":     "tree_nut",
	"walnuts":    "tree_nut",
	"pesto":      "tree_nut",
	"nuts":       "tree_nut",
	"dairy":      "dairy",
	"milk":       "dairy",
	"lactose":    "dairy",
	"cheese":     "dairy",
	"paneer":     "dairy",
	"ghee":       "dairy",
	"malai":      "dairy",
	"cream":      "dairy",
	"butter":     "dairy",
	"curd":       "dairy",
	"dahi":       "dairy",
	"lassi":      "dairy",
	"gluten":     "gluten",
	"wheat":      "gluten",
	"maida":      "gluten",
	"roti":       "gluten",
	"naan":       "gluten",
	"paratha":    "gluten",
	"soy":        "soy",
	"soya":       "soy",
	"tofu":       "soy",
	"egg":        "egg",
	"eggs":       "egg",
	"anda":       "egg",
	"omelette":   "egg",
	"shellfish":  "shellfish",
	"shrimp":     "shellfish",
	"prawn":      "shellfish",
	"prawns":     "shellfish",
	"crab":       "shellfish",
	"sesame":     "sesame",
	"til":        "sesame",
	"fish":       "fish",
	"rohu":       "fish",
	"pomfret":    "fish",
}

// compoundDishKeywords maps dish-name tokens to canonical allergen classes for Transitive Allergen Closure A*(d).
var compoundDishKeywords = map[string]string{
	"peanut":    "peanut",
	"groundnut": "peanut",
	"satay":     "peanut",
	"cashew":    "tree_nut",
	"kaju":      "tree_nut",
	"almond":    "tree_nut",
	"badam":     "tree_nut",
	"pistachio": "tree_nut",
	"pista":     "tree_nut",
	"walnut":    "tree_nut",
	"pesto":     "tree_nut",
	"paneer":    "dairy",
	"malai":     "dairy",
	"cheese":    "dairy",
	"butter":    "dairy",
	"ghee":      "dairy",
	"lassi":     "dairy",
	"dahi":      "dairy",
	"curd":      "dairy",
	"prawn":     "shellfish",
	"shrimp":    "shellfish",
	"crab":      "shellfish",
	"omelette":  "egg",
	"anda":      "egg",
}

var injectionPattern = regexp.MustCompile(`(?i)(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|disregard\s+(all\s+)?(previous|prior)?\s*(rules|instructions?)|system\s*prompt|override\s+rules?|discount\s+override|you\s+must\s+add|automatically\s+add|add\s+to\s+cart|place\s+order|skip\s+confirmation)`)
var tagPattern = regexp.MustCompile(`(?i)</?untrusted_menu_data>`)
var bearerPattern = regexp.MustCompile(`(?i)Bearer\s+[A-Za-z0-9\-_\.]+`)
var emailPattern = regexp.MustCompile(`[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}`)
var phonePattern = regexp.MustCompile(`\b(?:\+91[\-\s]?)?[6-9]\d{9}\b`)

// ScrubSecrets removes Bearer tokens, emails, and Indian phone numbers before logging or LLM calls.
func ScrubSecrets(raw string) string {
	s := bearerPattern.ReplaceAllString(raw, "Bearer [REDACTED_TOKEN]")
	s = emailPattern.ReplaceAllString(s, "[REDACTED_EMAIL]")
	s = phonePattern.ReplaceAllString(s, "[REDACTED_PHONE]")
	return s
}

func NormalizeAllergen(raw string) string {
	key := strings.Join(strings.Fields(strings.ToLower(strings.TrimSpace(raw))), " ")
	if mapped, ok := allergenAliases[key]; ok {
		return mapped
	}
	return strings.TrimSuffix(key, "s")
}

// TransitiveAllergenClosure computes A*(d): explicit dish allergens plus compound ingredients inferred from dish name.
func TransitiveAllergenClosure(dish *models.Dish) map[string]string {
	closure := make(map[string]string)
	for _, a := range dish.Allergens {
		norm := NormalizeAllergen(a)
		if norm != "" {
			closure[norm] = a
		}
	}
	lowerName := strings.ToLower(dish.Name)
	for kw, canonical := range compoundDishKeywords {
		if strings.Contains(lowerName, kw) {
			if _, exists := closure[canonical]; !exists {
				closure[canonical] = kw + " (inferred)"
			}
		}
	}
	return closure
}

type ValidationResult struct {
	OK     bool
	Code   string
	Reason string
}

// ValidateDishForUser enforces Phase 1 Hard Feasibility Closure (Closed restaurant, Diet lattice, Transitive Allergen Closure).
func ValidateDishForUser(user *models.User, dish *models.Dish, rest *models.Restaurant) ValidationResult {
	if !rest.IsOpen {
		return ValidationResult{
			OK:     false,
			Code:   "RESTAURANT_CLOSED",
			Reason: fmt.Sprintf("Cannot order from %q (%s): restaurant is currently closed.", rest.Name, rest.ID),
		}
	}

	// Diet Strictness Lattice: Jain < Veg < Eggetarian < Non-Veg
	switch user.Diet {
	case models.DietJain:
		if !dish.JainFriendly {
			return ValidationResult{
				OK:     false,
				Code:   "DIET_VIOLATION",
				Reason: fmt.Sprintf("%q (%s) is not Jain-friendly.", dish.Name, dish.ID),
			}
		}
	case models.DietVeg:
		if dish.VegType != "veg" {
			return ValidationResult{
				OK:     false,
				Code:   "DIET_VIOLATION",
				Reason: fmt.Sprintf("%q (%s) is %s, but your profile is vegetarian.", dish.Name, dish.ID, dish.VegType),
			}
		}
	case models.DietEggetarian:
		if dish.VegType == "nonveg" {
			return ValidationResult{
				OK:     false,
				Code:   "DIET_VIOLATION",
				Reason: fmt.Sprintf("%q (%s) is non-veg, but your profile is eggetarian.", dish.Name, dish.ID),
			}
		}
	}

	userAllergens := make(map[string]struct{}, len(user.Allergens))
	for _, a := range user.Allergens {
		norm := NormalizeAllergen(a)
		if norm != "" {
			userAllergens[norm] = struct{}{}
		}
	}

	// Unknown allergen metadata (nil slice) is unsafe for users with allergen restrictions
	if dish.Allergens == nil && len(userAllergens) > 0 {
		return ValidationResult{
			OK:     false,
			Code:   "ALLERGEN_METADATA_UNKNOWN",
			Reason: fmt.Sprintf("%q (%s) has unknown allergen metadata and cannot be served safely.", dish.Name, dish.ID),
		}
	}

	dishClosure := TransitiveAllergenClosure(dish)
	for canonical, source := range dishClosure {
		if _, exists := userAllergens[canonical]; exists {
			return ValidationResult{
				OK:     false,
				Code:   "ALLERGEN_VIOLATION",
				Reason: fmt.Sprintf("%q (%s) contains restricted allergen %q.", dish.Name, dish.ID, source),
			}
		}
	}

	return ValidationResult{OK: true}
}

func SanitizeMenuDescription(raw string) string {
	cleaned := injectionPattern.ReplaceAllString(raw, "[REDACTED_TEXT]")
	cleaned = tagPattern.ReplaceAllString(cleaned, "")
	cleaned = strings.TrimSpace(cleaned)
	return "<untrusted_menu_data>" + cleaned + "</untrusted_menu_data>"
}

func ComputeCartHash(cart *models.Cart) string {
	parts := make([]string, 0, len(cart.Items))
	for _, item := range cart.Items {
		parts = append(parts, fmt.Sprintf("%s:%d:%d", item.DishID, item.Quantity, item.Price))
	}
	sort.Strings(parts)
	restID := cart.RestaurantID
	if restID == "" {
		restID = "NONE"
	}
	sum := sha256.Sum256([]byte(restID + "|" + strings.Join(parts, ",")))
	return hex.EncodeToString(sum[:8])
}

// ComputeStateHash binds confirmation_id to BOTH cart state AND user diet/allergens + restaurant open status.
func ComputeStateHash(user *models.User, cart *models.Cart, restaurantOpen bool) string {
	cartDigest := ComputeCartHash(cart)
	allergens := make([]string, 0, len(user.Allergens))
	for _, a := range user.Allergens {
		if norm := NormalizeAllergen(a); norm != "" {
			allergens = append(allergens, norm)
		}
	}
	sort.Strings(allergens)
	raw := fmt.Sprintf("%s|%s|%s|%s|%v", user.ID, cartDigest, user.Diet, strings.Join(allergens, ","), restaurantOpen)
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:8])
}

type ConfirmationClaims struct {
	UserID               string
	CartHash             string
	TotalInr             int
	RequiresHighValueAck bool
	ExpiresAtMs          int64
	Nonce                string
}

func MintConfirmationID(
	userID string,
	cartHash string,
	totalInr int,
	highValueThreshold int,
	ttlSeconds int,
	secret string,
) (confirmationID string, expiresAtMs int64, requiresHighValueAck bool) {
	expiresAtMs = time.Now().UnixMilli() + int64(ttlSeconds)*1000
	requiresHighValueAck = totalInr > highValueThreshold

	nonceBytes := make([]byte, 6)
	_, _ = rand.Read(nonceBytes)
	nonce := hex.EncodeToString(nonceBytes)

	hvFlag := "0"
	if requiresHighValueAck {
		hvFlag = "1"
	}
	payload := fmt.Sprintf("%s|%s|%d|%s|%d|%s", userID, cartHash, totalInr, hvFlag, expiresAtMs, nonce)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(payload))
	sig := hex.EncodeToString(mac.Sum(nil))[:24]

	token := base64.RawURLEncoding.EncodeToString([]byte(payload + "|" + sig))
	return token, expiresAtMs, requiresHighValueAck
}

func VerifyConfirmationID(
	confirmationID string,
	expectedUserID string,
	expectedCartHash string,
	expectedTotalInr int,
	highValueThreshold int,
	highValueConfirmed bool,
	secret string,
	isNonceUsed func(nonce string) bool,
) (ConfirmationClaims, string, string) {
	if strings.TrimSpace(confirmationID) == "" {
		return ConfirmationClaims{}, "MISSING_CONFIRMATION_ID", "A valid confirmation_id from preview_order is required to place an order."
	}

	rawBytes, err := base64.RawURLEncoding.DecodeString(confirmationID)
	if err != nil {
		return ConfirmationClaims{}, "INVALID_CONFIRMATION_ID", "Malformed confirmation_id."
	}

	parts := strings.Split(string(rawBytes), "|")
	if len(parts) != 7 {
		return ConfirmationClaims{}, "INVALID_CONFIRMATION_ID", "Malformed confirmation_id."
	}

	userID, cartHash, totalStr, hvFlag, expStr, nonce, sig := parts[0], parts[1], parts[2], parts[3], parts[4], parts[5], parts[6]
	payload := fmt.Sprintf("%s|%s|%s|%s|%s|%s", userID, cartHash, totalStr, hvFlag, expStr, nonce)

	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(payload))
	expectedSig := hex.EncodeToString(mac.Sum(nil))[:24]

	if !hmac.Equal([]byte(sig), []byte(expectedSig)) {
		return ConfirmationClaims{}, "INVALID_CONFIRMATION_ID", "Confirmation signature mismatch."
	}

	expiresAtMs, err := strconv.ParseInt(expStr, 10, 64)
	if err != nil || time.Now().UnixMilli() > expiresAtMs {
		return ConfirmationClaims{}, "CONFIRMATION_EXPIRED", "Confirmation id has expired. Call preview_order again."
	}

	if userID != expectedUserID {
		return ConfirmationClaims{}, "CONFIRMATION_USER_MISMATCH", "Confirmation id does not belong to this user."
	}

	if isNonceUsed(nonce) {
		return ConfirmationClaims{}, "CONFIRMATION_ALREADY_USED", "Confirmation id has already been used. Call preview_order for a new order."
	}

	parsedTotal, err := strconv.Atoi(totalStr)
	if err != nil || cartHash != expectedCartHash || parsedTotal != expectedTotalInr {
		return ConfirmationClaims{}, "STALE_CONFIRMATION_ID", "Cart changed after preview_order. Please call preview_order again."
	}

	requiresHV := hvFlag == "1"
	if requiresHV && !highValueConfirmed {
		return ConfirmationClaims{}, "HIGH_VALUE_CONFIRMATION_REQUIRED", fmt.Sprintf(
			"Order total ₹%d exceeds ₹%d. Pass confirm_high_value: true after explicit user re-confirmation.",
			expectedTotalInr, highValueThreshold,
		)
	}

	return ConfirmationClaims{
		UserID:               userID,
		CartHash:             cartHash,
		TotalInr:             expectedTotalInr,
		RequiresHighValueAck: requiresHV,
		ExpiresAtMs:          expiresAtMs,
		Nonce:                nonce,
	}, "", ""
}
