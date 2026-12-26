package services

import (
	"backend/pkg/audit"
	"backend/pkg/config"
	"backend/pkg/geo"
	"backend/pkg/guardrails"
	"backend/pkg/models"
	"backend/pkg/nlp"
	"backend/pkg/repositories"
	"backend/pkg/weather"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
)

type CommerceError struct {
	Code           string
	Message        string
	Status         int
	RecoveryAction string
}

func (e *CommerceError) Error() string {
	return e.Message
}

func recoveryForCode(code string) string {
	switch code {
	case "ALLERGEN_VIOLATION", "ALLERGEN_METADATA_UNKNOWN", "DIET_VIOLATION":
		return "CHOOSE_SAFE_ALTERNATIVE"
	case "RESTAURANT_CLOSED":
		return "SEARCH_OPEN_RESTAURANTS"
	case "MULTI_RESTAURANT_CART":
		return "SET_REPLACE_CART_TRUE"
	case "HIGH_VALUE_CONFIRMATION_REQUIRED":
		return "CONFIRM_HIGH_VALUE_TRUE"
	case "MISSING_CONFIRMATION_ID", "INVALID_CONFIRMATION_ID", "CONFIRMATION_EXPIRED", "CONFIRMATION_ALREADY_USED", "STALE_CONFIRMATION_ID":
		return "CALL_PREVIEW_ORDER"
	default:
		return "REVIEW_INPUT"
	}
}

func newErr(code, message string, status int) *CommerceError {
	return &CommerceError{
		Code:           code,
		Message:        message,
		Status:         status,
		RecoveryAction: recoveryForCode(code),
	}
}

type CommerceService struct {
	cfg   config.Config
	store *repositories.Store
	audit *audit.Ledger
}

func NewCommerceService(cfg config.Config, store *repositories.Store) *CommerceService {
	return &CommerceService{cfg: cfg, store: store, audit: audit.NewLedger()}
}

func (s *CommerceService) AuditLedger() *audit.Ledger {
	return s.audit
}

func ComputeTaxInr(subtotal int) int {
	if subtotal <= 0 {
		return 0
	}
	return int(math.Round(float64(subtotal) * 0.05))
}

func (s *CommerceService) TrueTotalForItemPrice(price int) int {
	return price + ComputeTaxInr(price) + s.cfg.DeliveryFeeBaseInr
}

type SearchRestaurantsInput struct {
	Query         string
	City          string
	Cuisine       string
	VegOnly       bool
	JainOnly      bool
	MaxPrice      *int
	MinRating     *float64
	MaxEtaMinutes *int
	OpenOnly      bool
	Limit         int
}

type SearchRestaurantResult struct {
	ID                  string  `json:"id"`
	Name                string  `json:"name"`
	City                string  `json:"city"`
	Cuisine             string  `json:"cuisine"`
	Description         string  `json:"description"`
	Rating              float64 `json:"rating"`
	OpenHours           string  `json:"open_hours"`
	IsOpen              bool    `json:"is_open"`
	PriceBand           int     `json:"price_band"`
	DistanceKm          float64 `json:"distance_km"`
	EtaMinutes          int     `json:"eta_minutes"`
	MatchingDishesCount int     `json:"matching_dishes_count"`
}

func (s *CommerceService) avgPrepMinutes(restaurantID string) int {
	dishes := s.store.DishesByRestaurant[restaurantID]
	if len(dishes) == 0 {
		return 20
	}
	total := 0
	for _, d := range dishes {
		total += d.PrepMinutes
	}
	return (total + len(dishes)/2) / len(dishes)
}

func (s *CommerceService) effectiveUserWithHinglish(user *models.User, query string) (*models.User, nlp.HinglishSlots) {
	slots := nlp.ParseHinglishIntent(query)
	uCopy := *user
	if slots.DietOverride != "" {
		// Never relax a stricter diet (Jain < Veg < Eggetarian < Non-Veg)
		dietRank := map[models.DietType]int{
			models.DietJain:       1,
			models.DietVeg:        2,
			models.DietEggetarian: 3,
			models.DietNonVeg:     4,
		}
		if dietRank[slots.DietOverride] < dietRank[uCopy.Diet] {
			uCopy.Diet = slots.DietOverride
		}
	}
	return &uCopy, slots
}

func (s *CommerceService) SearchRestaurants(user *models.User, in SearchRestaurantsInput) []SearchRestaurantResult {
	effUser, slots := s.effectiveUserWithHinglish(user, in.Query)
	if in.MaxPrice == nil && slots.MaxPrice != nil {
		in.MaxPrice = slots.MaxPrice
	}

	targetCity := strings.ToLower(strings.TrimSpace(in.City))
	if targetCity == "" {
		targetCity = strings.ToLower(strings.TrimSpace(effUser.City))
	}
	query := strings.ToLower(strings.TrimSpace(in.Query))
	cuisine := strings.ToLower(strings.TrimSpace(in.Cuisine))
	limit := in.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 50 {
		limit = 50
	}

	results := make([]SearchRestaurantResult, 0)
	seenDishIDs := make([]string, 0)

	for _, r := range s.store.Restaurants {
		if in.OpenOnly && !r.IsOpen {
			continue
		}
		if targetCity != "" && strings.ToLower(r.City) != targetCity {
			continue
		}
		if cuisine != "" && !strings.Contains(strings.ToLower(r.Cuisine), cuisine) {
			continue
		}
		if in.MinRating != nil && r.Rating < *in.MinRating {
			continue
		}

		dist := geo.HaversineDistanceKm(effUser.Lat, effUser.Lng, r.Lat, r.Lng)
		dishes := s.store.DishesByRestaurant[r.ID]
		matching := 0
		for _, d := range dishes {
			dCopy := d
			rCopy := r
			if !guardrails.ValidateDishForUser(effUser, &dCopy, &rCopy).OK {
				continue
			}
			if in.VegOnly && d.VegType != "veg" {
				continue
			}
			if in.JainOnly && !d.JainFriendly {
				continue
			}
			if in.MaxPrice != nil && s.TrueTotalForItemPrice(d.Price) > *in.MaxPrice {
				continue
			}
			if slots.SpiceTarget == "high" && d.SpiceLevel < 4 {
				continue
			}
			if slots.SpiceTarget == "low" && d.SpiceLevel > 2 {
				continue
			}
			if query != "" &&
				!strings.Contains(strings.ToLower(d.Name), query) &&
				!strings.Contains(strings.ToLower(r.Name), query) &&
				!strings.Contains(strings.ToLower(r.Cuisine), query) {
				// Allow Hinglish constraint-only queries to match feasible dishes
				if slots.SpiceTarget == "" && slots.MaxPrice == nil && slots.DietOverride == "" {
					continue
				}
			}
			matching++
			seenDishIDs = append(seenDishIDs, d.ID)
		}

		if (in.VegOnly || in.JainOnly || in.MaxPrice != nil || slots.SpiceTarget != "") && matching == 0 {
			continue
		}
		if query != "" && matching == 0 &&
			!strings.Contains(strings.ToLower(r.Name), query) &&
			!strings.Contains(strings.ToLower(r.Cuisine), query) {
			continue
		}

		eta := geo.CalculateDeliveryEtaMinutes(s.avgPrepMinutes(r.ID), dist)
		if in.MaxEtaMinutes != nil && eta > *in.MaxEtaMinutes {
			continue
		}

		results = append(results, SearchRestaurantResult{
			ID:                  r.ID,
			Name:                r.Name,
			City:                r.City,
			Cuisine:             r.Cuisine,
			Description:         guardrails.SanitizeMenuDescription(r.Description),
			Rating:              r.Rating,
			OpenHours:           r.OpenHours,
			IsOpen:              r.IsOpen,
			PriceBand:           r.PriceBand,
			DistanceKm:          dist,
			EtaMinutes:          eta,
			MatchingDishesCount: matching,
		})
	}

	if len(seenDishIDs) > 0 {
		s.store.MarkDishesSeen(user.ID, seenDishIDs)
	}

	sort.Slice(results, func(i, j int) bool {
		if results[i].IsOpen != results[j].IsOpen {
			return results[i].IsOpen
		}
		if results[i].Rating != results[j].Rating {
			return results[i].Rating > results[j].Rating
		}
		return results[i].EtaMinutes < results[j].EtaMinutes
	})

	if len(results) > limit {
		results = results[:limit]
	}
	return results
}

type RecommendedDish struct {
	models.Dish
	RestaurantName    string  `json:"restaurant_name"`
	Cuisine           string  `json:"cuisine"`
	EtaMinutes        int     `json:"eta_minutes"`
	EstimatedTotalInr int     `json:"estimated_total_inr"`
	BayesianRating    float64 `json:"bayesian_rating"`
	UtilityScore      float64 `json:"utility_score"`
}

// ComputePreferenceMemoryScores implements M(u, d) = sum(exp(-lambda * delta_hours)).
func (s *CommerceService) ComputePreferenceMemoryScores(userID string) map[string]float64 {
	const lambdaDecay = 0.01 // per hour
	orders := s.store.ListOrdersForUser(userID)
	scores := make(map[string]float64)
	for _, o := range orders {
		if o.Status == models.OrderCancelled {
			continue
		}
		placed, err := time.Parse(time.RFC3339, o.PlacedAt)
		if err != nil {
			continue
		}
		hoursAgo := math.Max(0, time.Since(placed).Hours())
		weight := math.Exp(-lambdaDecay * hoursAgo)
		for _, item := range o.Items {
			scores[item.DishID] += weight * float64(item.Quantity)
		}
	}
	return scores
}

func istTimePriorBoost(cuisine, dishName string, nowUTC time.Time) float64 {
	ist := nowUTC.In(time.FixedZone("IST", 5*3600+30*60))
	h := ist.Hour()
	text := strings.ToLower(cuisine + " " + dishName)

	switch {
	case h >= 7 && h < 11: // Breakfast
		if strings.Contains(text, "dosa") || strings.Contains(text, "idli") || strings.Contains(text, "upma") || strings.Contains(text, "south indian") || strings.Contains(text, "poha") {
			return 1.0
		}
	case h >= 12 && h < 16: // Lunch
		if strings.Contains(text, "thali") || strings.Contains(text, "bowl") || strings.Contains(text, "biryani") || strings.Contains(text, "meal") {
			return 1.0
		}
	case h >= 16 && h < 19: // Evening snacks
		if strings.Contains(text, "chaat") || strings.Contains(text, "street food") || strings.Contains(text, "samosa") || strings.Contains(text, "momos") {
			return 1.0
		}
	default: // Dinner
		if strings.Contains(text, "biryani") || strings.Contains(text, "north indian") || strings.Contains(text, "chinese") || strings.Contains(text, "curry") {
			return 1.0
		}
	}
	return 0.3
}

// RecommendDishes performs Phase 1 Hard Feasibility Closure + Phase 2 Pareto Utility + Bayesian Smoothing + MMR Diversity.
func (s *CommerceService) RecommendDishes(user *models.User, in SearchRestaurantsInput) []RecommendedDish {
	effUser, slots := s.effectiveUserWithHinglish(user, in.Query)
	if in.MaxPrice == nil && slots.MaxPrice != nil {
		in.MaxPrice = slots.MaxPrice
	}
	targetCity := strings.ToLower(strings.TrimSpace(in.City))
	if targetCity == "" {
		targetCity = strings.ToLower(strings.TrimSpace(effUser.City))
	}
	maxEta := 60
	if in.MaxEtaMinutes != nil && *in.MaxEtaMinutes > 0 {
		maxEta = *in.MaxEtaMinutes
	}
	effBudget := effUser.Budget
	if in.MaxPrice != nil && (*in.MaxPrice < effBudget || effBudget <= 0) {
		effBudget = *in.MaxPrice
	}
	if effBudget <= 0 {
		effBudget = 500
	}
	limit := in.Limit
	if limit <= 0 {
		limit = 5
	}
	if limit > 20 {
		limit = 20
	}

	memScores := s.ComputePreferenceMemoryScores(user.ID)
	const globalMeanRating = 4.1
	const bayesianM = 25.0
	const assumedReviews = 40.0
	now := time.Now().UTC()
	cityWeather := weather.GetCityWeather(effUser.City, effUser.Lat, effUser.Lng)

	candidates := make([]RecommendedDish, 0)
	for _, r := range s.store.Restaurants {
		if !r.IsOpen {
			continue
		}
		if targetCity != "" && strings.ToLower(r.City) != targetCity {
			continue
		}
		if in.Cuisine != "" && !strings.Contains(strings.ToLower(r.Cuisine), strings.ToLower(in.Cuisine)) {
			continue
		}

		dist := geo.HaversineDistanceKm(effUser.Lat, effUser.Lng, r.Lat, r.Lng)
		for _, d := range s.store.DishesByRestaurant[r.ID] {
			dCopy := d
			rCopy := r
			if !guardrails.ValidateDishForUser(effUser, &dCopy, &rCopy).OK {
				continue
			}
			if in.VegOnly && d.VegType != "veg" {
				continue
			}
			if in.JainOnly && !d.JainFriendly {
				continue
			}
			estTotal := s.TrueTotalForItemPrice(d.Price)
			if estTotal > effBudget {
				continue
			}
			eta := geo.CalculateDeliveryEtaMinutes(d.PrepMinutes, dist)
			if eta > maxEta {
				continue
			}
			if slots.SpiceTarget == "high" && d.SpiceLevel < 4 {
				continue
			}
			if slots.SpiceTarget == "low" && d.SpiceLevel > 2 {
				continue
			}

			bayesRating := (assumedReviews*d.Rating + bayesianM*globalMeanRating) / (assumedReviews + bayesianM)
			etaScore := math.Max(0, 1.0-float64(eta)/float64(maxEta))
			priceScore := math.Max(0, 1.0-float64(estTotal)/float64(effBudget))
			spiceScore := 0.5
			if slots.SpiceTarget == "high" {
				spiceScore = float64(d.SpiceLevel) / 5.0
			} else if slots.SpiceTarget == "low" {
				spiceScore = float64(6-d.SpiceLevel) / 5.0
			}
			memBoost := math.Min(1.0, memScores[d.ID])
			timeBoost := istTimePriorBoost(r.Cuisine, d.Name, now)
			weatherBoost := 0.5
			lowerDish := strings.ToLower(d.Name + " " + r.Cuisine)
			if (cityWeather.Condition == "rainy" || cityWeather.Condition == "cool") &&
				(strings.Contains(lowerDish, "biryani") || strings.Contains(lowerDish, "chaat") || strings.Contains(lowerDish, "masala") || strings.Contains(lowerDish, "curry")) {
				weatherBoost = 1.0
			} else if cityWeather.Condition == "hot" &&
				(strings.Contains(lowerDish, "lassi") || strings.Contains(lowerDish, "dosa") || strings.Contains(lowerDish, "idli") || strings.Contains(lowerDish, "salad")) {
				weatherBoost = 1.0
			}

			utility := 0.30*(bayesRating/5.0) +
				0.24*etaScore +
				0.20*priceScore +
				0.10*spiceScore +
				0.08*memBoost +
				0.04*timeBoost +
				0.04*weatherBoost

			candidates = append(candidates, RecommendedDish{
				Dish:              d,
				RestaurantName:    r.Name,
				Cuisine:           r.Cuisine,
				EtaMinutes:        eta,
				EstimatedTotalInr: estTotal,
				BayesianRating:    math.Round(bayesRating*100) / 100,
				UtilityScore:      math.Round(utility*1000) / 1000,
			})
		}
	}

	// MMR Diversity Re-Ranking (lambda = 0.7)
	const lambdaMMR = 0.7
	selected := make([]RecommendedDish, 0, limit)
	used := make([]bool, len(candidates))
	seenIDs := make([]string, 0, limit)

	for len(selected) < limit && len(selected) < len(candidates) {
		bestIdx := -1
		bestMMR := -1e9
		for i, c := range candidates {
			if used[i] {
				continue
			}
			maxOverlap := 0.0
			for _, sItem := range selected {
				overlap := 0.0
				if c.RestaurantID == sItem.RestaurantID {
					overlap += 0.6
				}
				if strings.EqualFold(c.Name, sItem.Name) {
					overlap += 0.4
				}
				if overlap > maxOverlap {
					maxOverlap = overlap
				}
			}
			mmr := lambdaMMR*c.UtilityScore - (1.0-lambdaMMR)*maxOverlap
			if mmr > bestMMR {
				bestMMR = mmr
				bestIdx = i
			}
		}
		if bestIdx == -1 {
			break
		}
		used[bestIdx] = true
		selected = append(selected, candidates[bestIdx])
		seenIDs = append(seenIDs, candidates[bestIdx].ID)
	}

	if len(seenIDs) > 0 {
		s.store.MarkDishesSeen(user.ID, seenIDs)
	}
	return selected
}

func (s *CommerceService) GetUsualDishes(user *models.User, limit int) []RecommendedDish {
	if limit <= 0 {
		limit = 5
	}
	memScores := s.ComputePreferenceMemoryScores(user.ID)
	if len(memScores) == 0 {
		return []RecommendedDish{}
	}
	out := make([]RecommendedDish, 0)
	for dishID, score := range memScores {
		d, ok := s.store.DishMap[dishID]
		if !ok {
			continue
		}
		r, ok := s.store.RestaurantMap[d.RestaurantID]
		if !ok || !guardrails.ValidateDishForUser(user, &d, &r).OK {
			continue
		}
		dist := geo.HaversineDistanceKm(user.Lat, user.Lng, r.Lat, r.Lng)
		out = append(out, RecommendedDish{
			Dish:              d,
			RestaurantName:    r.Name,
			Cuisine:           r.Cuisine,
			EtaMinutes:        geo.CalculateDeliveryEtaMinutes(d.PrepMinutes, dist),
			EstimatedTotalInr: s.TrueTotalForItemPrice(d.Price),
			BayesianRating:    d.Rating,
			UtilityScore:      math.Round(score*1000) / 1000,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].UtilityScore > out[j].UtilityScore
	})
	if len(out) > limit {
		out = out[:limit]
	}
	return out
}

type MenuFilters struct {
	VegOnly  bool
	JainOnly bool
	MaxPrice *int
	MinSpice *int
	MaxSpice *int
	SafeOnly bool
}

type MenuDishItem struct {
	models.Dish
	EtaMinutes        int    `json:"eta_minutes"`
	EstimatedTotalInr int    `json:"estimated_total_inr"`
	SafeForUser       bool   `json:"safe_for_user"`
	RestrictionReason string `json:"restriction_reason,omitempty"`
}

type MenuResponse struct {
	Restaurant map[string]any `json:"restaurant"`
	Dishes     []MenuDishItem `json:"dishes"`
}

func (s *CommerceService) GetMenu(user *models.User, restaurantID string, f MenuFilters) (*MenuResponse, error) {
	rest, ok := s.store.RestaurantMap[restaurantID]
	if !ok {
		return nil, newErr("RESTAURANT_NOT_FOUND", fmt.Sprintf("Restaurant %s not found.", restaurantID), 404)
	}

	dist := geo.HaversineDistanceKm(user.Lat, user.Lng, rest.Lat, rest.Lng)
	rawDishes := s.store.DishesByRestaurant[restaurantID]
	dishes := make([]MenuDishItem, 0, len(rawDishes))
	seenIDs := make([]string, 0, len(rawDishes))

	for _, d := range rawDishes {
		dCopy := d
		check := guardrails.ValidateDishForUser(user, &dCopy, &rest)
		if f.SafeOnly && !check.OK {
			continue
		}
		if f.VegOnly && d.VegType != "veg" {
			continue
		}
		if f.JainOnly && !d.JainFriendly {
			continue
		}
		if f.MaxPrice != nil && d.Price > *f.MaxPrice {
			continue
		}
		if f.MinSpice != nil && d.SpiceLevel < *f.MinSpice {
			continue
		}
		if f.MaxSpice != nil && d.SpiceLevel > *f.MaxSpice {
			continue
		}

		seenIDs = append(seenIDs, d.ID)
		dishes = append(dishes, MenuDishItem{
			Dish:              d,
			EtaMinutes:        geo.CalculateDeliveryEtaMinutes(d.PrepMinutes, dist),
			EstimatedTotalInr: s.TrueTotalForItemPrice(d.Price),
			SafeForUser:       check.OK,
			RestrictionReason: check.Reason,
		})
	}

	if len(seenIDs) > 0 {
		s.store.MarkDishesSeen(user.ID, seenIDs)
	}

	return &MenuResponse{
		Restaurant: map[string]any{
			"id":          rest.ID,
			"name":        rest.Name,
			"city":        rest.City,
			"cuisine":     rest.Cuisine,
			"description": guardrails.SanitizeMenuDescription(rest.Description),
			"rating":      rest.Rating,
			"open_hours":  rest.OpenHours,
			"is_open":     rest.IsOpen,
			"price_band":  rest.PriceBand,
			"distance_km": dist,
		},
		Dishes: dishes,
	}, nil
}

type CartView struct {
	UserID                        string            `json:"user_id"`
	RestaurantID                  string            `json:"restaurant_id,omitempty"`
	RestaurantName                string            `json:"restaurant_name,omitempty"`
	RestaurantIsOpen              bool              `json:"restaurant_is_open"`
	Items                         []models.CartItem `json:"items"`
	SubtotalInr                   int               `json:"subtotal_inr"`
	TaxInr                        int               `json:"tax_inr"`
	DeliveryFeeInr                int               `json:"delivery_fee_inr"`
	TotalInr                      int               `json:"total_inr"`
	BudgetCeilingInr              int               `json:"budget_ceiling_inr,omitempty"`
	DistanceKm                    float64           `json:"distance_km"`
	EtaMinutes                    int               `json:"eta_minutes"`
	ExceedsUserBudget             bool              `json:"exceeds_user_budget"`
	RequiresHighValueConfirmation bool              `json:"requires_high_value_confirmation"`
	UpdatedAt                     string            `json:"updated_at"`
}

func (s *CommerceService) computeCartView(user *models.User, cart models.Cart) CartView {
	subtotal := 0
	maxPrep := 0
	for _, item := range cart.Items {
		subtotal += item.Price * item.Quantity
		if item.PrepMinutes > maxPrep {
			maxPrep = item.PrepMinutes
		}
	}
	taxInr := ComputeTaxInr(subtotal)
	deliveryFee := 0
	if len(cart.Items) > 0 {
		deliveryFee = s.cfg.DeliveryFeeBaseInr
	}
	total := subtotal + taxInr + deliveryFee

	restName := ""
	restOpen := true
	dist := 0.0
	eta := 0
	if cart.RestaurantID != "" {
		if rest, ok := s.store.RestaurantMap[cart.RestaurantID]; ok {
			restName = rest.Name
			restOpen = rest.IsOpen
			dist = geo.HaversineDistanceKm(user.Lat, user.Lng, rest.Lat, rest.Lng)
			if maxPrep == 0 {
				maxPrep = 15
			}
			eta = geo.CalculateDeliveryEtaMinutes(maxPrep, dist)
		}
	}

	effBudget := user.Budget
	if cart.BudgetCeilingInr > 0 && (effBudget <= 0 || cart.BudgetCeilingInr < effBudget) {
		effBudget = cart.BudgetCeilingInr
	}

	return CartView{
		UserID:                        user.ID,
		RestaurantID:                  cart.RestaurantID,
		RestaurantName:                restName,
		RestaurantIsOpen:              restOpen,
		Items:                         cart.Items,
		SubtotalInr:                   subtotal,
		TaxInr:                        taxInr,
		DeliveryFeeInr:                deliveryFee,
		TotalInr:                      total,
		BudgetCeilingInr:              cart.BudgetCeilingInr,
		DistanceKm:                    dist,
		EtaMinutes:                    eta,
		ExceedsUserBudget:             effBudget > 0 && total > effBudget,
		RequiresHighValueConfirmation: total > s.cfg.HighValueThresholdInr,
		UpdatedAt:                     cart.UpdatedAt,
	}
}

func (s *CommerceService) ViewCart(user *models.User) CartView {
	return s.computeCartView(user, s.store.GetCart(user.ID))
}

func (s *CommerceService) AddToCart(user *models.User, dishID string, quantity int, replaceCart bool) (CartView, error) {
	return s.AddToCartWithMode(user, dishID, quantity, "add", replaceCart)
}

func (s *CommerceService) safeAlternativesForRestaurant(user *models.User, rest models.Restaurant, excludeDishID string, limit int) []map[string]any {
	out := make([]map[string]any, 0, limit)
	for _, d := range s.store.DishesByRestaurant[rest.ID] {
		if d.ID == excludeDishID {
			continue
		}
		dCopy := d
		if guardrails.ValidateDishForUser(user, &dCopy, &rest).OK {
			out = append(out, map[string]any{
				"dish_id": d.ID,
				"name":    d.Name,
				"price":   d.Price,
			})
			if len(out) >= limit {
				break
			}
		}
	}
	return out
}

func (s *CommerceService) AddToCartWithMode(user *models.User, dishID string, quantity int, mode string, replaceCart bool) (CartView, error) {
	unlock := s.store.LockUser(user.ID)
	defer unlock()

	if mode == "set" && quantity == 0 {
		return s.UpdateCartItemQuantity(user, dishID, 0)
	}
	if quantity < 1 || quantity > 20 {
		return CartView{}, newErr("INVALID_QUANTITY", "Quantity must be between 1 and 20.", 400)
	}
	dish, ok := s.store.DishMap[dishID]
	if !ok {
		return CartView{}, newErr("DISH_NOT_FOUND", fmt.Sprintf("Dish %s not found.", dishID), 404)
	}
	rest, ok := s.store.RestaurantMap[dish.RestaurantID]
	if !ok {
		return CartView{}, newErr("RESTAURANT_NOT_FOUND", fmt.Sprintf("Restaurant %s not found.", dish.RestaurantID), 404)
	}

	check := guardrails.ValidateDishForUser(user, &dish, &rest)
	if !check.OK {
		s.audit.Append(user.ID, "add_to_cart", "BLOCK", map[string]any{"dish_id": dishID, "code": check.Code})
		alts := s.safeAlternativesForRestaurant(user, rest, dish.ID, 3)
		msg := check.Reason
		if len(alts) > 0 {
			msg = fmt.Sprintf("%s Safe alternatives at %s: %v", check.Reason, rest.Name, alts)
		}
		return CartView{}, newErr(check.Code, msg, 422)
	}

	cart := s.store.GetCart(user.ID)
	if cart.RestaurantID != "" && cart.RestaurantID != rest.ID {
		if !replaceCart {
			return CartView{}, newErr(
				"MULTI_RESTAURANT_CART",
				fmt.Sprintf("Your cart already has items from %s. Clear cart or set replace_cart: true to switch to %s.", cart.RestaurantID, rest.ID),
				409,
			)
		}
		cart.Items = []models.CartItem{}
	}

	cart.RestaurantID = rest.ID
	found := false
	for i := range cart.Items {
		if cart.Items[i].DishID == dish.ID {
			if mode == "set" {
				cart.Items[i].Quantity = quantity
			} else {
				cart.Items[i].Quantity += quantity
			}
			if cart.Items[i].Quantity > 20 {
				cart.Items[i].Quantity = 20
			}
			found = true
			break
		}
	}
	if !found {
		cart.Items = append(cart.Items, models.CartItem{
			DishID:       dish.ID,
			RestaurantID: rest.ID,
			Name:         dish.Name,
			Price:        dish.Price,
			Quantity:     quantity,
			VegType:      dish.VegType,
			JainFriendly: dish.JainFriendly,
			SpiceLevel:   dish.SpiceLevel,
			Allergens:    dish.Allergens,
			PrepMinutes:  dish.PrepMinutes,
		})
	}

	s.store.SaveCart(cart)
	if s.store.RevokePendingConfirmation(user.ID) {
		s.audit.Append(user.ID, "confirmation_revoked", "REVOKE", map[string]any{"reason": "add_to_cart"})
	}
	s.audit.Append(user.ID, "add_to_cart", "ALLOW", map[string]any{"dish_id": dish.ID, "quantity": quantity})
	return s.computeCartView(user, cart), nil
}

func (s *CommerceService) UpdateCartItemQuantity(user *models.User, dishID string, quantity int) (CartView, error) {
	cart := s.store.GetCart(user.ID)
	idx := -1
	for i := range cart.Items {
		if cart.Items[i].DishID == dishID {
			idx = i
			break
		}
	}
	if idx == -1 {
		return CartView{}, newErr("ITEM_NOT_IN_CART", fmt.Sprintf("Dish %s is not in your cart.", dishID), 404)
	}
	if quantity <= 0 {
		cart.Items = append(cart.Items[:idx], cart.Items[idx+1:]...)
	} else {
		if quantity > 20 {
			quantity = 20
		}
		cart.Items[idx].Quantity = quantity
	}
	if len(cart.Items) == 0 {
		cart.RestaurantID = ""
	}
	s.store.SaveCart(cart)
	if s.store.RevokePendingConfirmation(user.ID) {
		s.audit.Append(user.ID, "confirmation_revoked", "REVOKE", map[string]any{"reason": "update_cart"})
	}
	return s.computeCartView(user, cart), nil
}

func (s *CommerceService) ClearCart(user *models.User) CartView {
	if s.store.RevokePendingConfirmation(user.ID) {
		s.audit.Append(user.ID, "confirmation_revoked", "REVOKE", map[string]any{"reason": "clear_cart"})
	}
	return s.computeCartView(user, s.store.ClearCart(user.ID))
}

type PreviewOrderResponse struct {
	ConfirmationID                string            `json:"confirmation_id"`
	ExpiresAt                     string            `json:"expires_at"`
	RestaurantID                  string            `json:"restaurant_id"`
	RestaurantName                string            `json:"restaurant_name"`
	Items                         []models.CartItem `json:"items"`
	SubtotalInr                   int               `json:"subtotal_inr"`
	TaxInr                        int               `json:"tax_inr"`
	DeliveryFeeInr                int               `json:"delivery_fee_inr"`
	TotalInr                      int               `json:"total_inr"`
	EtaMinutes                    int               `json:"eta_minutes"`
	UserBudgetInr                 int               `json:"user_budget_inr"`
	BudgetWarning                 string            `json:"budget_warning,omitempty"`
	RequiresHighValueConfirmation bool              `json:"requires_high_value_confirmation"`
	HighValueThresholdInr         int               `json:"high_value_threshold_inr"`
	Message                       string            `json:"message"`
}

func (s *CommerceService) PreviewOrder(user *models.User) (*PreviewOrderResponse, error) {
	unlock := s.store.LockUser(user.ID)
	defer unlock()
	cart := s.store.GetCart(user.ID)
	if len(cart.Items) == 0 || cart.RestaurantID == "" {
		return nil, newErr("EMPTY_CART", "Your cart is empty. Add items before calling preview_order.", 400)
	}

	rest, ok := s.store.RestaurantMap[cart.RestaurantID]
	if !ok {
		return nil, newErr("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404)
	}
	if !rest.IsOpen {
		return nil, newErr("RESTAURANT_CLOSED", fmt.Sprintf("Cannot preview order: %q is closed.", rest.Name), 422)
	}

	for _, item := range cart.Items {
		dish, ok := s.store.DishMap[item.DishID]
		if !ok {
			return nil, newErr("DISH_NOT_FOUND", fmt.Sprintf("Dish %s is no longer available.", item.DishID), 404)
		}
		check := guardrails.ValidateDishForUser(user, &dish, &rest)
		if !check.OK {
			return nil, newErr(check.Code, check.Reason, 422)
		}
	}

	view := s.computeCartView(user, cart)
	stateHash := guardrails.ComputeStateHash(user, &cart, rest.IsOpen)
	confID, expMs, requiresHV := guardrails.MintConfirmationID(
		user.ID,
		stateHash,
		view.TotalInr,
		s.cfg.HighValueThresholdInr,
		s.cfg.ConfirmationTTLSeconds,
		s.cfg.ConfirmationSecret,
	)
	if claims, errCode, _ := guardrails.VerifyConfirmationID(
		confID,
		user.ID,
		stateHash,
		view.TotalInr,
		s.cfg.HighValueThresholdInr,
		true,
		s.cfg.ConfirmationSecret,
		func(string) bool { return false },
	); errCode == "" {
		s.store.SetPendingConfirmationNonce(user.ID, claims.Nonce)
	}
	s.audit.Append(user.ID, "preview_order", "ALLOW", map[string]any{
		"total_inr":     view.TotalInr,
		"requires_hv":   requiresHV,
		"restaurant_id": rest.ID,
	})

	budgetWarning := ""
	if user.Budget > 0 && view.TotalInr > user.Budget {
		budgetWarning = fmt.Sprintf("Total ₹%d (incl. ₹%d GST + ₹%d delivery) exceeds your default budget of ₹%d.", view.TotalInr, view.TaxInr, view.DeliveryFeeInr, user.Budget)
	}

	msg := "Review the summary and call place_order with this confirmation_id to place the order."
	if requiresHV {
		msg = fmt.Sprintf("Order total ₹%d exceeds ₹%d. Ask the user to confirm again, then call place_order with confirm_high_value: true.", view.TotalInr, s.cfg.HighValueThresholdInr)
	}

	return &PreviewOrderResponse{
		ConfirmationID:                confID,
		ExpiresAt:                     time.UnixMilli(expMs).UTC().Format(time.RFC3339),
		RestaurantID:                  rest.ID,
		RestaurantName:                rest.Name,
		Items:                         cart.Items,
		SubtotalInr:                   view.SubtotalInr,
		TaxInr:                        view.TaxInr,
		DeliveryFeeInr:                view.DeliveryFeeInr,
		TotalInr:                      view.TotalInr,
		EtaMinutes:                    view.EtaMinutes,
		UserBudgetInr:                 user.Budget,
		BudgetWarning:                 budgetWarning,
		RequiresHighValueConfirmation: requiresHV,
		HighValueThresholdInr:         s.cfg.HighValueThresholdInr,
		Message:                       msg,
	}, nil
}

func (s *CommerceService) PlaceOrder(user *models.User, confirmationID string, confirmHighValue bool) (*models.Order, error) {
	unlock := s.store.LockUser(user.ID)
	defer unlock()
	cart := s.store.GetCart(user.ID)
	if len(cart.Items) == 0 || cart.RestaurantID == "" {
		return nil, newErr("EMPTY_CART", "Your cart is empty.", 400)
	}

	rest, ok := s.store.RestaurantMap[cart.RestaurantID]
	if !ok || !rest.IsOpen {
		return nil, newErr("RESTAURANT_CLOSED", "Restaurant is closed and cannot accept orders.", 422)
	}

	view := s.computeCartView(user, cart)
	stateHash := guardrails.ComputeStateHash(user, &cart, rest.IsOpen)

	claims, errCode, errMsg := guardrails.VerifyConfirmationID(
		confirmationID,
		user.ID,
		stateHash,
		view.TotalInr,
		s.cfg.HighValueThresholdInr,
		confirmHighValue,
		s.cfg.ConfirmationSecret,
		s.store.IsConfirmationNonceUsed,
	)
	if errCode != "" {
		s.audit.Append(user.ID, "place_order", "BLOCK", map[string]any{"code": errCode})
		return nil, newErr(errCode, errMsg, 400)
	}

	for _, item := range cart.Items {
		dish, ok := s.store.DishMap[item.DishID]
		if !ok {
			return nil, newErr("DISH_NOT_FOUND", fmt.Sprintf("Dish %s not found.", item.DishID), 404)
		}
		check := guardrails.ValidateDishForUser(user, &dish, &rest)
		if !check.OK {
			return nil, newErr(check.Code, check.Reason, 422)
		}
	}

	s.store.MarkConfirmationNonceUsed(claims.Nonce, claims.ExpiresAtMs)

	orderItems := make([]models.OrderItem, 0, len(cart.Items))
	for _, i := range cart.Items {
		orderItems = append(orderItems, models.OrderItem{
			DishID:   i.DishID,
			Name:     i.Name,
			Price:    i.Price,
			Quantity: i.Quantity,
		})
	}

	order := s.store.CreateOrder(models.Order{
		UserID:         user.ID,
		RestaurantID:   rest.ID,
		RestaurantName: rest.Name,
		Items:          orderItems,
		SubtotalInr:    view.SubtotalInr,
		TaxInr:         view.TaxInr,
		DeliveryFeeInr: view.DeliveryFeeInr,
		TotalInr:       view.TotalInr,
		EtaMinutes:     view.EtaMinutes,
	})
	s.audit.Append(user.ID, "place_order", "COMMIT", map[string]any{"order_id": order.ID, "total_inr": order.TotalInr})
	s.store.ClearCart(user.ID)
	return &order, nil
}

func (s *CommerceService) TrackOrder(user *models.User, orderID string) (*models.Order, error) {
	order, ok := s.store.GetOrderForUser(orderID, user.ID)
	if !ok {
		return nil, newErr("ORDER_NOT_FOUND", fmt.Sprintf("Order %s not found.", orderID), 404)
	}
	return order, nil
}

func (s *CommerceService) CancelOrder(user *models.User, orderID, reason string) (*models.Order, error) {
	order, errCode, errMsg := s.store.CancelOrderForUser(orderID, user.ID, reason)
	if errCode != "" {
		status := 409
		if errCode == "ORDER_NOT_FOUND" {
			status = 404
		}
		return nil, newErr(errCode, errMsg, status)
	}
	return order, nil
}

func (s *CommerceService) ListOrders(user *models.User) []models.Order {
	return s.store.ListOrdersForUser(user.ID)
}

func (s *CommerceService) GetCityWeather(user *models.User) weather.CityWeather {
	return weather.GetCityWeather(user.City, user.Lat, user.Lng)
}

func (s *CommerceService) CreateGroupOrder(host *models.User) models.GroupOrder {
	g := s.store.CreateGroupOrder(*host)
	s.audit.Append(host.ID, "group_create", "ALLOW", map[string]any{"code": g.Code})
	return g
}

func (s *CommerceService) GetGroupOrder(code string) (*models.GroupOrder, error) {
	g, ok := s.store.GetGroupOrder(code)
	if !ok {
		return nil, newErr("GROUP_NOT_FOUND", "Group order not found.", 404)
	}
	return g, nil
}

func (s *CommerceService) AddGroupOrderItem(code, dishID string, quantity int, addedBy string) (*models.GroupOrder, error) {
	if quantity < 1 || quantity > 10 {
		return nil, newErr("INVALID_QUANTITY", "Quantity must be between 1 and 10.", 400)
	}
	g, ok := s.store.GetGroupOrder(code)
	if !ok {
		return nil, newErr("GROUP_NOT_FOUND", "Group order not found.", 404)
	}
	host, ok := s.store.GetUserByID(g.HostUserID)
	if !ok {
		return nil, newErr("HOST_NOT_FOUND", "Group host not found.", 404)
	}
	dish, ok := s.store.DishMap[dishID]
	if !ok {
		return nil, newErr("DISH_NOT_FOUND", "Dish not found.", 404)
	}
	rest, ok := s.store.RestaurantMap[dish.RestaurantID]
	if !ok {
		return nil, newErr("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404)
	}
	// Enforce host's diet, allergen, and closed-restaurant guardrails
	check := guardrails.ValidateDishForUser(host, &dish, &rest)
	if !check.OK {
		s.audit.Append(host.ID, "group_add_item", "BLOCK", map[string]any{"code": check.Code, "dish_id": dishID})
		return nil, newErr(check.Code, check.Reason, 422)
	}
	if g.RestaurantID != "" && g.RestaurantID != rest.ID {
		return nil, newErr("MULTI_RESTAURANT_CART", fmt.Sprintf("Group order is locked to %s (%s).", g.RestaurantName, g.RestaurantID), 409)
	}
	g.RestaurantID = rest.ID
	g.RestaurantName = rest.Name
	if strings.TrimSpace(addedBy) == "" {
		addedBy = "Friend"
	}
	g.Items = append(g.Items, models.GroupOrderItem{
		DishID:   dish.ID,
		Name:     dish.Name,
		Price:    dish.Price,
		Quantity: quantity,
		AddedBy:  strings.TrimSpace(addedBy),
	})
	s.store.SaveGroupOrder(*g)
	s.audit.Append(host.ID, "group_add_item", "ALLOW", map[string]any{"group": g.Code, "dish_id": dish.ID, "added_by": addedBy})
	return g, nil
}

func (s *CommerceService) CheckoutGroupOrder(host *models.User, code string) (*PreviewOrderResponse, error) {
	g, ok := s.store.GetGroupOrder(code)
	if !ok {
		return nil, newErr("GROUP_NOT_FOUND", "Group order not found.", 404)
	}
	if g.HostUserID != host.ID {
		return nil, newErr("FORBIDDEN", "Only the group host can checkout.", 403)
	}
	if len(g.Items) == 0 {
		return nil, newErr("EMPTY_GROUP", "No items in group order yet.", 400)
	}

	// Saga compensating snapshot: restore host's previous cart if any group item fails validation
	priorCart := s.store.GetCart(host.ID)
	s.ClearCart(host)
	for _, it := range g.Items {
		if _, err := s.AddToCart(host, it.DishID, it.Quantity, false); err != nil {
			s.store.SaveCart(priorCart)
			s.audit.Append(host.ID, "group_checkout_saga", "REVOKE", map[string]any{"code": code, "reason": err.Error()})
			return nil, err
		}
	}
	return s.PreviewOrder(host)
}
