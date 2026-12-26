package mcp

import (
	"backend/pkg/geo"
	"backend/pkg/https/middlewares"
	"backend/pkg/models"
	"backend/pkg/repositories"
	"backend/pkg/services"
	"encoding/json"
	"errors"

	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	authMW *middlewares.AuthMiddleware
	svc    *services.CommerceService
	store  *repositories.Store
}

func NewHandler(authMW *middlewares.AuthMiddleware, svc *services.CommerceService, store *repositories.Store) *Handler {
	return &Handler{authMW: authMW, svc: svc, store: store}
}

type ToolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

var MCPTools = []ToolDefinition{
	{
		Name:        "search_restaurants",
		Description: "Search Twiggy restaurants in the user's city with optional filters for cuisine, veg/Jain, price, rating, and delivery ETA.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"query":           map[string]any{"type": "string", "description": "Dish, cuisine, or restaurant keyword"},
				"city":            map[string]any{"type": "string", "description": "City override (defaults to user profile city)"},
				"cuisine":         map[string]any{"type": "string", "description": "Cuisine filter, e.g. South Indian, Chinese, Biryani"},
				"veg_only":        map[string]any{"type": "boolean"},
				"jain_only":       map[string]any{"type": "boolean"},
				"max_price":       map[string]any{"type": "number", "description": "Maximum dish price in INR"},
				"min_rating":      map[string]any{"type": "number", "description": "Minimum restaurant rating (1-5)"},
				"max_eta_minutes": map[string]any{"type": "number", "description": "Maximum delivery ETA in minutes"},
				"open_only":       map[string]any{"type": "boolean", "default": true},
				"limit":           map[string]any{"type": "number", "default": 10},
			},
		},
	},
	{
		Name:        "get_menu",
		Description: "Get the menu for a restaurant by ID (e.g. R001), with user safety annotations.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"restaurant_id"},
			"properties": map[string]any{
				"restaurant_id": map[string]any{"type": "string", "description": "Restaurant ID, e.g. R001"},
				"veg_only":      map[string]any{"type": "boolean"},
				"jain_only":     map[string]any{"type": "boolean"},
				"max_price":     map[string]any{"type": "number"},
				"min_spice":     map[string]any{"type": "number"},
				"max_spice":     map[string]any{"type": "number"},
				"safe_only":     map[string]any{"type": "boolean", "default": false},
			},
		},
	},
	{
		Name:        "add_to_cart",
		Description: "Add a dish to the authenticated user's cart. Server code hard-blocks allergens, diet violations, and closed restaurants.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"dish_id"},
			"properties": map[string]any{
				"dish_id":      map[string]any{"type": "string", "description": "Dish ID, e.g. D0001"},
				"quantity":     map[string]any{"type": "number", "default": 1, "minimum": 0, "maximum": 20},
				"mode":         map[string]any{"type": "string", "enum": []string{"add", "set"}, "default": "add"},
				"replace_cart": map[string]any{"type": "boolean", "default": false},
			},
		},
	},
	{
		Name:        "view_cart",
		Description: "View the authenticated user's current cart, itemized totals, and delivery ETA.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "preview_order",
		Description: "Validate the cart and generate a short-lived, single-use confirmation_id required by place_order.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "place_order",
		Description: "Place the order using the valid, unexpired confirmation_id returned by preview_order. Orders above ₹2,000 require confirm_high_value: true.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"confirmation_id"},
			"properties": map[string]any{
				"confirmation_id":    map[string]any{"type": "string"},
				"confirm_high_value": map[string]any{"type": "boolean", "default": false},
			},
		},
	},
	{
		Name:        "track_order",
		Description: "Track live order status (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED).",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"order_id"},
			"properties": map[string]any{
				"order_id": map[string]any{"type": "string"},
			},
		},
	},
	{
		Name:        "cancel_order",
		Description: "Cancel an order before it is PREPARING, OUT_FOR_DELIVERY, or DELIVERED.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"order_id"},
			"properties": map[string]any{
				"order_id": map[string]any{"type": "string"},
				"reason":   map[string]any{"type": "string"},
			},
		},
	},
	{
		Name:        "update_cart_item",
		Description: "Update quantity of an item in the user's cart (0 removes the item).",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"dish_id", "quantity"},
			"properties": map[string]any{
				"dish_id":  map[string]any{"type": "string"},
				"quantity": map[string]any{"type": "number", "minimum": 0, "maximum": 20},
			},
		},
	},
	{
		Name:        "clear_cart",
		Description: "Clear all items from the user's cart and revoke any pending confirmation_id.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "list_orders",
		Description: "List all past and active orders for the authenticated user.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "get_usual_orders",
		Description: "Get the user's most frequent/recent safe dishes using preference memory.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"limit": map[string]any{"type": "number", "default": 5},
			},
		},
	},
	{
		Name:        "recommend_dishes",
		Description: "Get Pareto + MMR diversity-ranked safe dish recommendations (including weather & time-of-day priors).",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"query":     map[string]any{"type": "string"},
				"cuisine":   map[string]any{"type": "string"},
				"veg_only":  map[string]any{"type": "boolean"},
				"jain_only": map[string]any{"type": "boolean"},
				"max_price": map[string]any{"type": "number"},
				"limit":     map[string]any{"type": "number", "default": 5},
			},
		},
	},
	{
		Name:        "get_profile",
		Description: "Get the authenticated user's diet, allergens, city, address, and default budget.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "update_profile",
		Description: "Update the authenticated user's city, address, diet, allergens, or default budget.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"city":      map[string]any{"type": "string"},
				"address":   map[string]any{"type": "string"},
				"diet":      map[string]any{"type": "string", "enum": []string{"veg", "jain", "eggetarian", "nonveg"}},
				"allergens": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
				"budget":    map[string]any{"type": "number"},
			},
		},
	},
}

type rpcRequest struct {
	JSONRPC string         `json:"jsonrpc"`
	ID      any            `json:"id"`
	Method  string         `json:"method"`
	Params  map[string]any `json:"params"`
}

func (h *Handler) HandlePost(c fiber.Ctx) error {
	var req rpcRequest
	_ = c.Bind().Body(&req)

	user, ok := h.authMW.Authenticate(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"error":   fiber.Map{"code": -32001, "message": "Unauthorized: valid Bearer token required."},
		})
	}

	switch req.Method {
	case "initialize":
		proto := "2025-11-25"
		if p, ok := req.Params["protocolVersion"].(string); ok && p != "" {
			proto = p
		}
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"protocolVersion": proto,
				"capabilities": fiber.Map{
					"tools":     fiber.Map{},
					"resources": fiber.Map{},
					"prompts":   fiber.Map{},
				},
				"serverInfo": fiber.Map{"name": "twiggy-mcp-server", "version": "1.1.0"},
			},
		})
	case "notifications/initialized":
		return c.SendStatus(fiber.StatusNoContent)
	case "resources/list":
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"resources": []fiber.Map{
					{"uri": "twiggy://profile", "name": "User Guardrail Profile", "mimeType": "application/json"},
					{"uri": "twiggy://cart", "name": "Authenticated User Cart", "mimeType": "application/json"},
					{"uri": "twiggy://audit/verify", "name": "SHA-256 Audit Chain Verification", "mimeType": "application/json"},
				},
			},
		})
	case "resources/read":
		uri, _ := req.Params["uri"].(string)
		var payload any
		switch uri {
		case "twiggy://profile":
			payload = user.ToPublic()
		case "twiggy://cart":
			payload = h.svc.ViewCart(user)
		case "twiggy://audit/verify":
			okChain, count, reason := h.svc.AuditLedger().VerifyChain()
			payload = fiber.Map{"valid": okChain, "entries": count, "reason": reason}
		default:
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"jsonrpc": "2.0",
				"id":      req.ID,
				"error":   fiber.Map{"code": -32002, "message": "Resource not found: " + uri},
			})
		}
		text, _ := json.MarshalIndent(payload, "", "  ")
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"contents": []fiber.Map{{"uri": uri, "mimeType": "application/json", "text": string(text)}},
			},
		})
	case "prompts/list":
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"prompts": []fiber.Map{
					{"name": "safe_food_order", "description": "Order food safely respecting user diet, allergens, budget, and preview confirmation."},
					{"name": "hinglish_food_order", "description": "Order food in warm Roman-script Hinglish respecting all user guardrails."},
				},
			},
		})
	case "prompts/get":
		pName, _ := req.Params["name"].(string)
		instruction := "Enforce diet=" + string(user.Diet) + ", city=" + user.City + ". Always call preview_order and wait for explicit user confirmation before place_order."
		if pName == "hinglish_food_order" {
			instruction += " Reply in polite Roman-script Hinglish using 'aap' in 1-3 short sentences."
		} else if pName != "safe_food_order" {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"jsonrpc": "2.0",
				"id":      req.ID,
				"error":   fiber.Map{"code": -32602, "message": "Prompt not found: " + pName},
			})
		}
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"description": pName,
				"messages": []fiber.Map{
					{"role": "user", "content": fiber.Map{"type": "text", "text": instruction}},
				},
			},
		})
	case "tools/list":
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result":  fiber.Map{"tools": MCPTools},
		})
	case "tools/call":
		toolName, _ := req.Params["name"].(string)
		args, _ := req.Params["arguments"].(map[string]any)
		if args == nil {
			args = map[string]any{}
		}
		data, err := h.executeTool(user, toolName, args)
		if err != nil {
			code := "INTERNAL_ERROR"
			recovery := "REVIEW_INPUT"
			var ce *services.CommerceError
			if errors.As(err, &ce) {
				code = ce.Code
				recovery = ce.RecoveryAction
			}
			errBytes, _ := json.Marshal(fiber.Map{"error": code, "message": err.Error(), "recovery_action": recovery})
			return c.JSON(fiber.Map{
				"jsonrpc": "2.0",
				"id":      req.ID,
				"result": fiber.Map{
					"content": []fiber.Map{{"type": "text", "text": string(errBytes)}},
					"isError": true,
				},
			})
		}
		textBytes, _ := json.MarshalIndent(data, "", "  ")
		return c.JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"result": fiber.Map{
				"content":           []fiber.Map{{"type": "text", "text": string(textBytes)}},
				"structuredContent": data,
				"isError":           false,
			},
		})
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"jsonrpc": "2.0",
			"id":      req.ID,
			"error":   fiber.Map{"code": -32601, "message": "Method not found: " + req.Method},
		})
	}
}

func (h *Handler) executeTool(user *models.User, name string, args map[string]any) (any, error) {
	strArg := func(k string) string {
		v, _ := args[k].(string)
		return v
	}
	boolArg := func(k string, def bool) bool {
		if v, ok := args[k].(bool); ok {
			return v
		}
		return def
	}
	intPtrArg := func(k string) *int {
		if v, ok := args[k].(float64); ok {
			n := int(v)
			return &n
		}
		return nil
	}
	floatPtrArg := func(k string) *float64 {
		if v, ok := args[k].(float64); ok {
			return &v
		}
		return nil
	}

	switch name {
	case "search_restaurants":
		limit := 10
		if lp := intPtrArg("limit"); lp != nil {
			limit = *lp
		}
		return h.svc.SearchRestaurants(user, services.SearchRestaurantsInput{
			Query:         strArg("query"),
			City:          strArg("city"),
			Cuisine:       strArg("cuisine"),
			VegOnly:       boolArg("veg_only", false),
			JainOnly:      boolArg("jain_only", false),
			MaxPrice:      intPtrArg("max_price"),
			MinRating:     floatPtrArg("min_rating"),
			MaxEtaMinutes: intPtrArg("max_eta_minutes"),
			OpenOnly:      boolArg("open_only", true),
			Limit:         limit,
		}), nil
	case "get_menu":
		return h.svc.GetMenu(user, strArg("restaurant_id"), services.MenuFilters{
			VegOnly:  boolArg("veg_only", false),
			JainOnly: boolArg("jain_only", false),
			MaxPrice: intPtrArg("max_price"),
			MinSpice: intPtrArg("min_spice"),
			MaxSpice: intPtrArg("max_spice"),
			SafeOnly: boolArg("safe_only", false),
		})
	case "add_to_cart":
		qty := 1
		if qp := intPtrArg("quantity"); qp != nil {
			qty = *qp
		}
		mode := strArg("mode")
		if mode == "" {
			mode = "add"
		}
		return h.svc.AddToCartWithMode(user, strArg("dish_id"), qty, mode, boolArg("replace_cart", false))
	case "view_cart":
		return h.svc.ViewCart(user), nil
	case "preview_order":
		return h.svc.PreviewOrder(user)
	case "place_order":
		return h.svc.PlaceOrder(user, strArg("confirmation_id"), boolArg("confirm_high_value", false))
	case "track_order":
		return h.svc.TrackOrder(user, strArg("order_id"))
	case "cancel_order":
		return h.svc.CancelOrder(user, strArg("order_id"), strArg("reason"))
	case "update_cart_item":
		qty := 1
		if qp := intPtrArg("quantity"); qp != nil {
			qty = *qp
		}
		return h.svc.UpdateCartItemQuantity(user, strArg("dish_id"), qty)
	case "clear_cart":
		return h.svc.ClearCart(user), nil
	case "list_orders":
		return h.svc.ListOrders(user), nil
	case "get_usual_orders":
		limit := 5
		if lp := intPtrArg("limit"); lp != nil {
			limit = *lp
		}
		return h.svc.GetUsualDishes(user, limit), nil
	case "recommend_dishes":
		limit := 5
		if lp := intPtrArg("limit"); lp != nil {
			limit = *lp
		}
		return h.svc.RecommendDishes(user, services.SearchRestaurantsInput{
			Query:    strArg("query"),
			Cuisine:  strArg("cuisine"),
			VegOnly:  boolArg("veg_only", false),
			JainOnly: boolArg("jain_only", false),
			MaxPrice: intPtrArg("max_price"),
			OpenOnly: true,
			Limit:    limit,
		}), nil
	case "get_profile":
		return user.ToPublic(), nil
	case "update_profile":
		updated, ok := h.store.UpdateUser(user.ID, func(u *models.User) {
			if c := strArg("city"); c != "" {
				u.City = c
				coords := geo.GetCityCoords(c)
				u.Lat = coords.Lat
				u.Lng = coords.Lng
			}
			if a := strArg("address"); a != "" {
				u.Address = a
			}
			if d := strArg("diet"); d != "" {
				u.Diet = models.DietType(d)
			}
			if bp := intPtrArg("budget"); bp != nil && *bp > 0 {
				u.Budget = *bp
			}
			if rawAllergens, exists := args["allergens"].([]any); exists {
				list := make([]string, 0, len(rawAllergens))
				for _, item := range rawAllergens {
					if s, ok := item.(string); ok && s != "" {
						list = append(list, s)
					}
				}
				u.Allergens = list
			}
		})
		if !ok {
			return nil, &services.CommerceError{Code: "NOT_FOUND", Message: "User not found", Status: 404}
		}
		return updated.ToPublic(), nil
	default:
		return nil, &services.CommerceError{Code: "UNKNOWN_TOOL", Message: "Unknown MCP tool: " + name, Status: 404}
	}
}
