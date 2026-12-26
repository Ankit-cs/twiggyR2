package middlewares

import (
	"backend/pkg/models"
	"backend/pkg/repositories"
	"backend/pkg/services"
	"strings"

	"github.com/gofiber/fiber/v3"
)

type AuthMiddleware struct {
	authService *services.AuthService
	store       *repositories.Store
}

func NewAuthMiddleware(authService *services.AuthService, store *repositories.Store) *AuthMiddleware {
	return &AuthMiddleware{authService: authService, store: store}
}

func (m *AuthMiddleware) Authenticate(c fiber.Ctx) (*models.User, bool) {
	authHeader := strings.TrimSpace(c.Get("Authorization"))
	if !strings.HasPrefix(authHeader, "Bearer ") {
		return nil, false
	}
	token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if token == "" {
		return nil, false
	}
	claims, err := m.authService.VerifyJWT(token)
	if err != nil {
		return nil, false
	}
	user, ok := m.store.GetUserByID(claims.UserID)
	if !ok {
		// Serverless cold-start resilience: hydrate user from signed JWT claims
		if claims.Diet == "" {
			return nil, false
		}
		hydrated := m.store.CreateUserWithID(models.User{
			ID:           claims.UserID,
			Email:        claims.Email,
			Name:         claims.Name,
			PasswordHash: "jwt-hydrated",
			Address:      claims.Address,
			City:         claims.City,
			Lat:          claims.Lat,
			Lng:          claims.Lng,
			Diet:         claims.Diet,
			Allergens:    claims.Allergens,
			Budget:       claims.Budget,
			IsEvalUser:   true,
		})
		return &hydrated, true
	}
	return user, true
}

func (m *AuthMiddleware) RequireAuth(c fiber.Ctx) error {
	user, ok := m.Authenticate(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "UNAUTHORIZED",
			"message": "Valid Bearer token required.",
		})
	}
	c.Locals("user", user)
	return c.Next()
}

func CurrentUser(c fiber.Ctx) *models.User {
	u, _ := c.Locals("user").(*models.User)
	return u
}
