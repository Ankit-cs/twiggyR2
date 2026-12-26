package routes

import (
	"backend/pkg/https/handlers"
	"backend/pkg/https/middlewares"
	"backend/pkg/mcp"
	"backend/pkg/repositories"
	"time"

	"github.com/gofiber/fiber/v3"
)

type RouteDependencies struct {
	Store                 *repositories.Store
	AuthHandler           *handlers.AuthHandler
	CommerceHandler       *handlers.CommerceHandler
	AuthMiddleware        *middlewares.AuthMiddleware
	IdempotencyMiddleware *middlewares.IdempotencyMiddleware
	RateLimitMiddleware   *middlewares.RateLimitMiddleware
	MCPHandler            *mcp.Handler
}

func Register(app *fiber.App, deps RouteDependencies) {
	api := app.Group("/api")

	api.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":      "ok",
			"service":     "twiggy-genie-go-server",
			"restaurants": len(deps.Store.Restaurants),
			"dishes":      len(deps.Store.Dishes),
			"timestamp":   time.Now().UTC().Format(time.RFC3339),
		})
	})

	// Required eval token contract + auth routes
	api.Post("/eval/token", deps.RateLimitMiddleware.Handle, deps.AuthHandler.EvalToken)
	auth := api.Group("/auth")
	auth.Post("/register", deps.AuthHandler.Register)
	auth.Post("/login", deps.AuthHandler.Login)
	auth.Get("/me", deps.AuthMiddleware.RequireAuth, deps.AuthHandler.Me)
	auth.Patch("/me", deps.AuthMiddleware.RequireAuth, deps.AuthHandler.UpdateMe)

	// Commerce API (authenticated per user)
	api.Get("/restaurants", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.SearchRestaurants)
	api.Get("/restaurants/:id/menu", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.GetMenu)
	api.Get("/dishes/recommend", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.RecommendDishes)

	api.Get("/cart", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.ViewCart)
	api.Post("/cart/items", deps.AuthMiddleware.RequireAuth, deps.IdempotencyMiddleware.Handle, deps.CommerceHandler.AddToCart)
	api.Patch("/cart/items/:dishId", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.UpdateCartItem)
	api.Delete("/cart", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.ClearCart)

	api.Post("/orders/preview", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.PreviewOrder)
	api.Post("/orders", deps.AuthMiddleware.RequireAuth, deps.IdempotencyMiddleware.Handle, deps.CommerceHandler.PlaceOrder)
	api.Get("/orders/usual", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.GetUsualDishes)
	api.Get("/orders", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.ListOrders)
	api.Get("/orders/:id", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.TrackOrder)
	api.Post("/orders/:id/cancel", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.CancelOrder)
	api.Get("/orders/:id/stream", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.StreamOrder)

	// Hash-chained audit log & verification
	api.Get("/audit", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.GetAuditEntries)
	api.Get("/audit/verify", deps.CommerceHandler.VerifyAuditChain)

	// Group orders (shared link)
	api.Post("/group", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.CreateGroupOrder)
	api.Get("/group/:code", deps.CommerceHandler.GetGroupOrder)
	api.Post("/group/:code/items", deps.CommerceHandler.AddGroupOrderItem)
	api.Post("/group/:code/checkout", deps.AuthMiddleware.RequireAuth, deps.CommerceHandler.CheckoutGroupOrder)

	// Remote MCP Server (Streamable HTTP JSON-RPC 2.0)
	app.Post("/mcp", deps.RateLimitMiddleware.Handle, deps.MCPHandler.HandlePost)
}
