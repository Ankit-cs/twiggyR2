package models

type DietType string

const (
	DietVeg        DietType = "veg"
	DietJain       DietType = "jain"
	DietEggetarian DietType = "eggetarian"
	DietNonVeg     DietType = "nonveg"
)

type OrderStatus string

const (
	OrderPlaced         OrderStatus = "PLACED"
	OrderAccepted       OrderStatus = "ACCEPTED"
	OrderPreparing      OrderStatus = "PREPARING"
	OrderOutForDelivery OrderStatus = "OUT_FOR_DELIVERY"
	OrderDelivered      OrderStatus = "DELIVERED"
	OrderCancelled      OrderStatus = "CANCELLED"
)

type Restaurant struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	City        string  `json:"city"`
	Cuisine     string  `json:"cuisine"`
	Description string  `json:"description"`
	Lat         float64 `json:"lat"`
	Lng         float64 `json:"lng"`
	Rating      float64 `json:"rating"`
	OpenHours   string  `json:"open_hours"`
	IsOpen      bool    `json:"is_open"`
	PriceBand   int     `json:"price_band"`
}

type Dish struct {
	ID           string   `json:"id"`
	RestaurantID string   `json:"restaurant_id"`
	Name         string   `json:"name"`
	VegType      string   `json:"veg_type"`
	JainFriendly bool     `json:"jain_friendly"`
	SpiceLevel   int      `json:"spice_level"`
	Allergens    []string `json:"allergens"`
	Price        int      `json:"price"`
	PrepMinutes  int      `json:"prep_minutes"`
	Rating       float64  `json:"rating"`
}

type User struct {
	ID           string   `json:"id"`
	Email        string   `json:"email"`
	Name         string   `json:"name"`
	PasswordHash string   `json:"password_hash"`
	Address      string   `json:"address"`
	City         string   `json:"city"`
	Lat          float64  `json:"lat"`
	Lng          float64  `json:"lng"`
	Diet         DietType `json:"diet"`
	Allergens    []string `json:"allergens"`
	Budget       int      `json:"budget"`
	IsEvalUser   bool     `json:"is_eval_user"`
	CreatedAt    string   `json:"created_at"`
}

type PublicUser struct {
	ID        string   `json:"id"`
	Email     string   `json:"email"`
	Name      string   `json:"name"`
	Address   string   `json:"address"`
	City      string   `json:"city"`
	Lat       float64  `json:"lat"`
	Lng       float64  `json:"lng"`
	Diet      DietType `json:"diet"`
	Allergens []string `json:"allergens"`
	Budget    int      `json:"budget"`
	CreatedAt string   `json:"created_at"`
}

func (u *User) ToPublic() PublicUser {
	return PublicUser{
		ID:        u.ID,
		Email:     u.Email,
		Name:      u.Name,
		Address:   u.Address,
		City:      u.City,
		Lat:       u.Lat,
		Lng:       u.Lng,
		Diet:      u.Diet,
		Allergens: u.Allergens,
		Budget:    u.Budget,
		CreatedAt: u.CreatedAt,
	}
}

type CartItem struct {
	DishID       string   `json:"dish_id"`
	RestaurantID string   `json:"restaurant_id"`
	Name         string   `json:"name"`
	Price        int      `json:"price"`
	Quantity     int      `json:"quantity"`
	VegType      string   `json:"veg_type"`
	JainFriendly bool     `json:"jain_friendly"`
	SpiceLevel   int      `json:"spice_level"`
	Allergens    []string `json:"allergens"`
	PrepMinutes  int      `json:"prep_minutes"`
}

type Cart struct {
	UserID           string     `json:"user_id"`
	RestaurantID     string     `json:"restaurant_id,omitempty"`
	BudgetCeilingInr int        `json:"budget_ceiling_inr,omitempty"`
	Items            []CartItem `json:"items"`
	UpdatedAt        string     `json:"updated_at"`
}

type OrderItem struct {
	DishID   string `json:"dish_id"`
	Name     string `json:"name"`
	Price    int    `json:"price"`
	Quantity int    `json:"quantity"`
}

type Order struct {
	ID             string      `json:"id"`
	UserID         string      `json:"user_id"`
	RestaurantID   string      `json:"restaurant_id"`
	RestaurantName string      `json:"restaurant_name"`
	Items          []OrderItem `json:"items"`
	SubtotalInr    int         `json:"subtotal_inr"`
	TaxInr         int         `json:"tax_inr"`
	DeliveryFeeInr int         `json:"delivery_fee_inr"`
	TotalInr       int         `json:"total_inr"`
	EtaMinutes     int         `json:"eta_minutes"`
	Status         OrderStatus `json:"status"`
	CancelledAt    string      `json:"cancelled_at,omitempty"`
	CancelReason   string      `json:"cancel_reason,omitempty"`
	PlacedAt       string      `json:"placed_at"`
}

type PersistedState struct {
	Users             []User           `json:"users"`
	Carts             map[string]*Cart `json:"carts"`
	Orders            []Order          `json:"orders"`
	UsedConfirmations map[string]int64 `json:"used_confirmations"`
}

type GroupOrderItem struct {
	DishID    string `json:"dish_id"`
	Name      string `json:"name"`
	Price     int    `json:"price"`
	Quantity  int    `json:"quantity"`
	AddedBy   string `json:"added_by"`
}

type GroupOrder struct {
	Code           string           `json:"code"`
	HostUserID     string           `json:"host_user_id"`
	HostName       string           `json:"host_name"`
	RestaurantID   string           `json:"restaurant_id,omitempty"`
	RestaurantName string           `json:"restaurant_name,omitempty"`
	Items          []GroupOrderItem `json:"items"`
	CreatedAt      string           `json:"created_at"`
}
