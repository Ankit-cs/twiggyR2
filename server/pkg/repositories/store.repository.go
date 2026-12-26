package repositories

import (
	"backend/data"
	"backend/pkg/models"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"hash/fnv"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type Store struct {
	mu                 sync.RWMutex
	Restaurants        []models.Restaurant
	RestaurantMap      map[string]models.Restaurant
	Dishes             []models.Dish
	DishMap            map[string]models.Dish
	DishesByRestaurant map[string][]models.Dish
	seenDishes         map[string]map[string]struct{}
	pendingNonces      map[string]string // userID -> latest confirmation nonce for immediate revocation
	groupOrders        map[string]*models.GroupOrder
	userStripes        [64]sync.Mutex // Per-user striped mutex for linearizable cart/checkout mutations
	state              models.PersistedState
	stateFile          string
}

func NewStore(datasetDir, stateFile string) (*Store, error) {
	restBytes, err := os.ReadFile(filepath.Join(datasetDir, "restaurants.json"))
	if err != nil {
		restBytes = data.RestaurantsJSON
	}
	dishBytes, err := os.ReadFile(filepath.Join(datasetDir, "dishes.json"))
	if err != nil {
		dishBytes = data.DishesJSON
	}

	var restaurants []models.Restaurant
	if err := json.Unmarshal(restBytes, &restaurants); err != nil {
		return nil, err
	}
	var dishes []models.Dish
	if err := json.Unmarshal(dishBytes, &dishes); err != nil {
		return nil, err
	}

	restMap := make(map[string]models.Restaurant, len(restaurants))
	for _, r := range restaurants {
		restMap[r.ID] = r
	}

	dishMap := make(map[string]models.Dish, len(dishes))
	dishesByRest := make(map[string][]models.Dish, len(restaurants))
	for _, d := range dishes {
		dishMap[d.ID] = d
		dishesByRest[d.RestaurantID] = append(dishesByRest[d.RestaurantID], d)
	}

	s := &Store{
		Restaurants:        restaurants,
		RestaurantMap:      restMap,
		Dishes:             dishes,
		DishMap:            dishMap,
		DishesByRestaurant: dishesByRest,
		seenDishes:         make(map[string]map[string]struct{}),
		pendingNonces:      make(map[string]string),
		groupOrders:        make(map[string]*models.GroupOrder),
		stateFile:          stateFile,
		state: models.PersistedState{
			Users:             []models.User{},
			Carts:             map[string]*models.Cart{},
			Orders:            []models.Order{},
			UsedConfirmations: map[string]int64{},
		},
	}
	s.loadState()
	return s, nil
}

func (s *Store) loadState() {
	if s.stateFile == "" {
		return
	}
	raw, err := os.ReadFile(s.stateFile)
	if err != nil {
		return
	}
	var loaded models.PersistedState
	if err := json.Unmarshal(raw, &loaded); err == nil {
		if loaded.Carts == nil {
			loaded.Carts = map[string]*models.Cart{}
		}
		if loaded.UsedConfirmations == nil {
			loaded.UsedConfirmations = map[string]int64{}
		}
		s.state = loaded
	}
}

func (s *Store) saveStateLocked() {
	if s.stateFile == "" {
		return
	}
	_ = os.MkdirAll(filepath.Dir(s.stateFile), 0o755)
	if data, err := json.MarshalIndent(s.state, "", "  "); err == nil {
		_ = os.WriteFile(s.stateFile, data, 0o644)
	}
}

func randomHex(nBytes int) string {
	b := make([]byte, nBytes)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (s *Store) LockUser(userID string) func() {
	h := fnv.New32a()
	_, _ = h.Write([]byte(userID))
	idx := h.Sum32() % 64
	s.userStripes[idx].Lock()
	return func() {
		s.userStripes[idx].Unlock()
	}
}

func (s *Store) GetUserByID(id string) (*models.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for i := range s.state.Users {
		if s.state.Users[i].ID == id {
			u := s.state.Users[i]
			return &u, true
		}
	}
	return nil, false
}

func (s *Store) GetUserByEmail(email string) (*models.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	target := strings.ToLower(strings.TrimSpace(email))
	for i := range s.state.Users {
		if strings.ToLower(s.state.Users[i].Email) == target {
			u := s.state.Users[i]
			return &u, true
		}
	}
	return nil, false
}

func (s *Store) CreateUserWithID(u models.User) models.User {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.state.Users {
		if s.state.Users[i].ID == u.ID {
			existing := s.state.Users[i]
			return existing
		}
	}
	if u.CreatedAt == "" {
		u.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}
	s.state.Users = append(s.state.Users, u)
	s.saveStateLocked()
	return u
}

func (s *Store) CreateUser(u models.User) models.User {
	s.mu.Lock()
	defer s.mu.Unlock()
	u.ID = "U_" + randomHex(6)
	u.Email = strings.ToLower(strings.TrimSpace(u.Email))
	u.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	s.state.Users = append(s.state.Users, u)
	s.saveStateLocked()
	return u
}

func (s *Store) UpdateUser(userID string, updateFn func(u *models.User)) (*models.User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.state.Users {
		if s.state.Users[i].ID == userID {
			updateFn(&s.state.Users[i])
			u := s.state.Users[i]
			s.saveStateLocked()
			return &u, true
		}
	}
	return nil, false
}

func (s *Store) CreateGroupOrder(host models.User) models.GroupOrder {
	s.mu.Lock()
	defer s.mu.Unlock()
	code := "GRP_" + strings.ToUpper(randomHex(3))
	g := &models.GroupOrder{
		Code:       code,
		HostUserID: host.ID,
		HostName:   host.Name,
		Items:      []models.GroupOrderItem{},
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
	}
	s.groupOrders[code] = g
	return *g
}

func (s *Store) GetGroupOrder(code string) (*models.GroupOrder, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	g, ok := s.groupOrders[strings.ToUpper(strings.TrimSpace(code))]
	if !ok {
		return nil, false
	}
	cp := *g
	cp.Items = append([]models.GroupOrderItem(nil), g.Items...)
	return &cp, true
}

func (s *Store) SaveGroupOrder(g models.GroupOrder) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cp := g
	cp.Items = append([]models.GroupOrderItem(nil), g.Items...)
	s.groupOrders[g.Code] = &cp
}

func (s *Store) GetCart(userID string) models.Cart {
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.state.Carts[userID]
	if !ok {
		c = &models.Cart{
			UserID:    userID,
			Items:     []models.CartItem{},
			UpdatedAt: time.Now().UTC().Format(time.RFC3339),
		}
		s.state.Carts[userID] = c
	}
	copyItems := make([]models.CartItem, len(c.Items))
	copy(copyItems, c.Items)
	return models.Cart{
		UserID:           c.UserID,
		RestaurantID:     c.RestaurantID,
		BudgetCeilingInr: c.BudgetCeilingInr,
		Items:            copyItems,
		UpdatedAt:        c.UpdatedAt,
	}
}

func (s *Store) SaveCart(cart models.Cart) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cart.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	copyItems := make([]models.CartItem, len(cart.Items))
	copy(copyItems, cart.Items)
	s.state.Carts[cart.UserID] = &models.Cart{
		UserID:           cart.UserID,
		RestaurantID:     cart.RestaurantID,
		BudgetCeilingInr: cart.BudgetCeilingInr,
		Items:            copyItems,
		UpdatedAt:        cart.UpdatedAt,
	}
	s.saveStateLocked()
}

func (s *Store) ClearCart(userID string) models.Cart {
	empty := models.Cart{
		UserID:    userID,
		Items:     []models.CartItem{},
		UpdatedAt: time.Now().UTC().Format(time.RFC3339),
	}
	s.SaveCart(empty)
	return empty
}

func (s *Store) MarkDishesSeen(userID string, dishIDs []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	set, ok := s.seenDishes[userID]
	if !ok {
		set = make(map[string]struct{})
		s.seenDishes[userID] = set
	}
	for _, id := range dishIDs {
		set[id] = struct{}{}
	}
}

func (s *Store) HasSeenDish(userID, dishID string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	set, ok := s.seenDishes[userID]
	if !ok {
		return false
	}
	_, seen := set[dishID]
	return seen
}

func (s *Store) SetPendingConfirmationNonce(userID, nonce string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pendingNonces[userID] = nonce
}

// RevokePendingConfirmation immediately invalidates any unconsumed confirmation_id for userID on cart mutation.
func (s *Store) RevokePendingConfirmation(userID string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	nonce, ok := s.pendingNonces[userID]
	if !ok || nonce == "" {
		return false
	}
	s.state.UsedConfirmations[nonce] = time.Now().Add(10 * time.Minute).UnixMilli()
	delete(s.pendingNonces, userID)
	s.saveStateLocked()
	return true
}

func (s *Store) IsConfirmationNonceUsed(nonce string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	_, exists := s.state.UsedConfirmations[nonce]
	return exists
}

func (s *Store) MarkConfirmationNonceUsed(nonce string, expiresAtMs int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UnixMilli()
	for k, exp := range s.state.UsedConfirmations {
		if exp < now {
			delete(s.state.UsedConfirmations, k)
		}
	}
	s.state.UsedConfirmations[nonce] = expiresAtMs
	s.saveStateLocked()
}

func ComputeLiveOrderStatus(order models.Order) models.OrderStatus {
	if order.Status == models.OrderCancelled {
		return models.OrderCancelled
	}
	placed, err := time.Parse(time.RFC3339, order.PlacedAt)
	if err != nil {
		return order.Status
	}
	elapsedSec := time.Since(placed).Seconds()
	switch {
	case elapsedSec < 15:
		return models.OrderPlaced
	case elapsedSec < 30:
		return models.OrderAccepted
	case elapsedSec < 60:
		return models.OrderPreparing
	case elapsedSec < 90:
		return models.OrderOutForDelivery
	default:
		return models.OrderDelivered
	}
}

func (s *Store) CreateOrder(o models.Order) models.Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	o.ID = "ORD_" + strings.ToUpper(randomHex(5))
	o.Status = models.OrderPlaced
	o.PlacedAt = time.Now().UTC().Format(time.RFC3339)
	s.state.Orders = append(s.state.Orders, o)
	s.saveStateLocked()
	return o
}

func (s *Store) GetOrderForUser(orderID, userID string) (*models.Order, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, o := range s.state.Orders {
		if o.ID == orderID && o.UserID == userID {
			o.Status = ComputeLiveOrderStatus(o)
			return &o, true
		}
	}
	return nil, false
}

func (s *Store) ListOrdersForUser(userID string) []models.Order {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []models.Order{}
	for _, o := range s.state.Orders {
		if o.UserID == userID {
			o.Status = ComputeLiveOrderStatus(o)
			out = append(out, o)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].PlacedAt > out[j].PlacedAt
	})
	return out
}

func (s *Store) CancelOrderForUser(orderID, userID, reason string) (*models.Order, string, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.state.Orders {
		if s.state.Orders[i].ID == orderID && s.state.Orders[i].UserID == userID {
			live := ComputeLiveOrderStatus(s.state.Orders[i])
			if live == models.OrderCancelled {
				return nil, "ALREADY_CANCELLED", "Order is already cancelled."
			}
			if live == models.OrderPreparing || live == models.OrderOutForDelivery || live == models.OrderDelivered {
				return nil, "CANCELLATION_NOT_ALLOWED", "Cannot cancel order in status " + string(live) + "."
			}
			s.state.Orders[i].Status = models.OrderCancelled
			s.state.Orders[i].CancelledAt = time.Now().UTC().Format(time.RFC3339)
			if strings.TrimSpace(reason) == "" {
				reason = "Cancelled by user"
			}
			s.state.Orders[i].CancelReason = reason
			o := s.state.Orders[i]
			s.saveStateLocked()
			return &o, "", ""
		}
	}
	return nil, "ORDER_NOT_FOUND", "Order not found."
}
