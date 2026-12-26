package handlers

import (
	"backend/pkg/https/middlewares"
	"backend/pkg/models"
	"backend/pkg/services"
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"
)

type CommerceHandler struct {
	svc *services.CommerceService
}

func NewCommerceHandler(svc *services.CommerceService) *CommerceHandler {
	return &CommerceHandler{svc: svc}
}

func writeServiceError(c fiber.Ctx, err error) error {
	var ce *services.CommerceError
	if errors.As(err, &ce) {
		return c.Status(ce.Status).JSON(fiber.Map{
			"error":           ce.Code,
			"message":         ce.Message,
			"recovery_action": ce.RecoveryAction,
		})
	}
	return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
		"error":   "INTERNAL_ERROR",
		"message": err.Error(),
	})
}

func (h *CommerceHandler) SearchRestaurants(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	in := services.SearchRestaurantsInput{
		Query:    c.Query("q"),
		City:     c.Query("city"),
		Cuisine:  c.Query("cuisine"),
		VegOnly:  c.Query("veg_only") == "true",
		JainOnly: c.Query("jain_only") == "true",
		OpenOnly: c.Query("open_only") != "false",
		Limit:    20,
	}
	if v := c.Query("max_price"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.MaxPrice = &n
		}
	}
	if v := c.Query("min_rating"); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			in.MinRating = &f
		}
	}
	if v := c.Query("max_eta"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.MaxEtaMinutes = &n
		}
	}
	if v := c.Query("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.Limit = n
		}
	}
	return c.JSON(fiber.Map{"restaurants": h.svc.SearchRestaurants(user, in)})
}

func (h *CommerceHandler) GetMenu(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	f := services.MenuFilters{
		VegOnly:  c.Query("veg_only") == "true",
		JainOnly: c.Query("jain_only") == "true",
		SafeOnly: c.Query("safe_only") == "true",
	}
	if v := c.Query("max_price"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.MaxPrice = &n
		}
	}
	if v := c.Query("min_spice"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.MinSpice = &n
		}
	}
	if v := c.Query("max_spice"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.MaxSpice = &n
		}
	}
	res, err := h.svc.GetMenu(user, c.Params("id"), f)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(res)
}

func (h *CommerceHandler) ViewCart(c fiber.Ctx) error {
	return c.JSON(h.svc.ViewCart(middlewares.CurrentUser(c)))
}

func (h *CommerceHandler) AddToCart(c fiber.Ctx) error {
	var body struct {
		DishID      string `json:"dish_id"`
		Quantity    int    `json:"quantity"`
		ReplaceCart bool   `json:"replace_cart"`
	}
	if err := c.Bind().Body(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	if body.Quantity == 0 {
		body.Quantity = 1
	}
	cart, err := h.svc.AddToCart(middlewares.CurrentUser(c), body.DishID, body.Quantity, body.ReplaceCart)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(cart)
}

func (h *CommerceHandler) UpdateCartItem(c fiber.Ctx) error {
	var body struct {
		Quantity int `json:"quantity"`
	}
	if err := c.Bind().Body(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	cart, err := h.svc.UpdateCartItemQuantity(middlewares.CurrentUser(c), c.Params("dishId"), body.Quantity)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(cart)
}

func (h *CommerceHandler) ClearCart(c fiber.Ctx) error {
	return c.JSON(h.svc.ClearCart(middlewares.CurrentUser(c)))
}

func (h *CommerceHandler) PreviewOrder(c fiber.Ctx) error {
	res, err := h.svc.PreviewOrder(middlewares.CurrentUser(c))
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(res)
}

func (h *CommerceHandler) PlaceOrder(c fiber.Ctx) error {
	var body struct {
		ConfirmationID   string `json:"confirmation_id"`
		ConfirmHighValue bool   `json:"confirm_high_value"`
	}
	if err := c.Bind().Body(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	order, err := h.svc.PlaceOrder(middlewares.CurrentUser(c), body.ConfirmationID, body.ConfirmHighValue)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"order": order})
}

func (h *CommerceHandler) ListOrders(c fiber.Ctx) error {
	return c.JSON(fiber.Map{"orders": h.svc.ListOrders(middlewares.CurrentUser(c))})
}

func (h *CommerceHandler) RecommendDishes(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	in := services.SearchRestaurantsInput{
		Query:    c.Query("q"),
		City:     c.Query("city"),
		Cuisine:  c.Query("cuisine"),
		VegOnly:  c.Query("veg_only") == "true",
		JainOnly: c.Query("jain_only") == "true",
		OpenOnly: true,
		Limit:    5,
	}
	if v := c.Query("max_price"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.MaxPrice = &n
		}
	}
	if v := c.Query("max_eta"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.MaxEtaMinutes = &n
		}
	}
	if v := c.Query("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			in.Limit = n
		}
	}
	return c.JSON(fiber.Map{
		"recommendations": h.svc.RecommendDishes(user, in),
		"weather":         h.svc.GetCityWeather(user),
	})
}

func (h *CommerceHandler) GetUsualDishes(c fiber.Ctx) error {
	limit := 5
	if v := c.Query("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			limit = n
		}
	}
	return c.JSON(fiber.Map{"usual": h.svc.GetUsualDishes(middlewares.CurrentUser(c), limit)})
}

func (h *CommerceHandler) GetAuditEntries(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	return c.JSON(fiber.Map{
		"entries": h.svc.AuditLedger().RecentForUser(user.ID, 30),
	})
}

func (h *CommerceHandler) VerifyAuditChain(c fiber.Ctx) error {
	ok, count, reason := h.svc.AuditLedger().VerifyChain()
	return c.JSON(fiber.Map{
		"valid":   ok,
		"entries": count,
		"reason":  reason,
	})
}

func (h *CommerceHandler) CreateGroupOrder(c fiber.Ctx) error {
	g := h.svc.CreateGroupOrder(middlewares.CurrentUser(c))
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"group": g})
}

func (h *CommerceHandler) GetGroupOrder(c fiber.Ctx) error {
	g, err := h.svc.GetGroupOrder(c.Params("code"))
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(fiber.Map{"group": g})
}

func (h *CommerceHandler) AddGroupOrderItem(c fiber.Ctx) error {
	var body struct {
		DishID   string `json:"dish_id"`
		Quantity int    `json:"quantity"`
		AddedBy  string `json:"added_by"`
	}
	if err := c.Bind().Body(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	if body.Quantity == 0 {
		body.Quantity = 1
	}
	g, err := h.svc.AddGroupOrderItem(c.Params("code"), body.DishID, body.Quantity, body.AddedBy)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"group": g})
}

func (h *CommerceHandler) CheckoutGroupOrder(c fiber.Ctx) error {
	prev, err := h.svc.CheckoutGroupOrder(middlewares.CurrentUser(c), c.Params("code"))
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(prev)
}

func (h *CommerceHandler) TrackOrder(c fiber.Ctx) error {
	order, err := h.svc.TrackOrder(middlewares.CurrentUser(c), c.Params("id"))
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(fiber.Map{"order": order})
}

func (h *CommerceHandler) CancelOrder(c fiber.Ctx) error {
	var body struct {
		Reason string `json:"reason"`
	}
	_ = c.Bind().Body(&body)
	order, err := h.svc.CancelOrder(middlewares.CurrentUser(c), c.Params("id"), body.Reason)
	if err != nil {
		return writeServiceError(c, err)
	}
	return c.JSON(fiber.Map{"order": order})
}

// StreamOrder provides G3 live order tracking over Server-Sent Events (SSE).
func (h *CommerceHandler) StreamOrder(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	orderID := c.Params("id")
	initial, err := h.svc.TrackOrder(user, orderID)
	if err != nil {
		return writeServiceError(c, err)
	}

	c.Set("Content-Type", "text/event-stream")
	c.Set("Cache-Control", "no-cache")
	c.Set("Connection", "keep-alive")

	return c.SendStreamWriter(func(w *bufio.Writer) {
		writeEvent := func(o *models.Order) bool {
			payload, _ := json.Marshal(fiber.Map{"order": o})
			if _, err := fmt.Fprintf(w, "data: %s\n\n", payload); err != nil {
				return false
			}
			return w.Flush() == nil
		}

		if !writeEvent(initial) {
			return
		}
		if initial.Status == models.OrderDelivered || initial.Status == models.OrderCancelled {
			return
		}

		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			current, err := h.svc.TrackOrder(user, orderID)
			if err != nil {
				return
			}
			if !writeEvent(current) {
				return
			}
			if current.Status == models.OrderDelivered || current.Status == models.OrderCancelled {
				return
			}
		}
	})
}
