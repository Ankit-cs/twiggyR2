package server

import (
	"backend/pkg/config"
	"backend/pkg/https/handlers"
	"backend/pkg/https/middlewares"
	"backend/pkg/https/routes"
	"backend/pkg/mcp"
	"backend/pkg/repositories"
	"backend/pkg/services"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/logger"
	recovermw "github.com/gofiber/fiber/v3/middleware/recover"
)

func New(cfg config.Config, store *repositories.Store) *fiber.App {
	app := fiber.New()

	app.Use(logger.New())
	app.Use(recovermw.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL, "https://twiggy2.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "Mcp-Session-Id", "Mcp-Method", "Mcp-Name"},
		AllowCredentials: true,
	}))

	authService := services.NewAuthService(cfg)
	commerceService := services.NewCommerceService(cfg, store)

	authHandler := handlers.NewAuthHandler(authService, store)
	commerceHandler := handlers.NewCommerceHandler(commerceService)
	authMiddleware := middlewares.NewAuthMiddleware(authService, store)
	idempotencyMiddleware := middlewares.NewIdempotencyMiddleware(10 * time.Minute)
	rateLimitMiddleware := middlewares.NewRateLimitMiddleware(120, time.Minute)
	mcpHandler := mcp.NewHandler(authMiddleware, commerceService, store)

	routes.Register(app, routes.RouteDependencies{
		Store:                 store,
		AuthHandler:           authHandler,
		CommerceHandler:       commerceHandler,
		AuthMiddleware:        authMiddleware,
		IdempotencyMiddleware: idempotencyMiddleware,
		RateLimitMiddleware:   rateLimitMiddleware,
		MCPHandler:            mcpHandler,
	})

	return app
}
