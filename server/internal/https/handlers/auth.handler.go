package handlers

import (
	"backend/internal/geo"
	"backend/internal/https/middlewares"
	"backend/internal/models"
	"backend/internal/repositories"
	"backend/internal/services"
	"crypto/rand"
	"encoding/hex"
	"strings"

	"github.com/gofiber/fiber/v3"
)

type AuthHandler struct {
	authService *services.AuthService
	store       *repositories.Store
}

func NewAuthHandler(authService *services.AuthService, store *repositories.Store) *AuthHandler {
	return &AuthHandler{authService: authService, store: store}
}

func isValidDiet(d models.DietType) bool {
	switch d {
	case models.DietVeg, models.DietJain, models.DietEggetarian, models.DietNonVeg:
		return true
	default:
		return false
	}
}

type registerRequest struct {
	Email     string          `json:"email"`
	Password  string          `json:"password"`
	Name      string          `json:"name"`
	Address   string          `json:"address"`
	City      string          `json:"city"`
	Diet      models.DietType `json:"diet"`
	Allergens []string        `json:"allergens"`
	Budget    int             `json:"budget"`
}

func (h *AuthHandler) Register(c fiber.Ctx) error {
	var req registerRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if req.Email == "" || !strings.Contains(req.Email, "@") || len(req.Password) < 6 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Valid email and password (min 6 chars) required."})
	}
	if _, exists := h.store.GetUserByEmail(req.Email); exists {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "EMAIL_EXISTS", "message": "Account already exists for this email."})
	}
	if req.Name == "" {
		req.Name = "Twiggy User"
	}
	if req.Address == "" {
		req.Address = "City Center"
	}
	if req.City == "" {
		req.City = "Bengaluru"
	}
	if req.Diet == "" {
		req.Diet = models.DietVeg
	}
	if !isValidDiet(req.Diet) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid diet. Must be veg, jain, eggetarian, or nonveg."})
	}
	if req.Budget <= 0 {
		req.Budget = 500
	}
	if req.Allergens == nil {
		req.Allergens = []string{}
	}

	hash, err := h.authService.HashPassword(req.Password)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "INTERNAL_ERROR", "message": "Failed to hash password."})
	}
	coords := geo.GetCityCoords(req.City)
	user := h.store.CreateUser(models.User{
		Email:        req.Email,
		Name:         req.Name,
		PasswordHash: hash,
		Address:      req.Address,
		City:         req.City,
		Lat:          coords.Lat,
		Lng:          coords.Lng,
		Diet:         req.Diet,
		Allergens:    req.Allergens,
		Budget:       req.Budget,
		IsEvalUser:   false,
	})
	token, err := h.authService.GenerateJWT(user)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "INTERNAL_ERROR", "message": "Failed to sign token."})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"token": token, "user": user.ToPublic()})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *AuthHandler) Login(c fiber.Ctx) error {
	var req loginRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	user, exists := h.store.GetUserByEmail(req.Email)
	if !exists || !h.authService.VerifyPassword(req.Password, user.PasswordHash) {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "INVALID_CREDENTIALS", "message": "Invalid email or password."})
	}
	token, err := h.authService.GenerateJWT(*user)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "INTERNAL_ERROR", "message": "Failed to sign token."})
	}
	return c.JSON(fiber.Map{"token": token, "user": user.ToPublic()})
}

func (h *AuthHandler) Me(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	return c.JSON(fiber.Map{"user": user.ToPublic()})
}

type updateMeRequest struct {
	Name      *string          `json:"name"`
	Address   *string          `json:"address"`
	City      *string          `json:"city"`
	Diet      *models.DietType `json:"diet"`
	Allergens []string         `json:"allergens"`
	Budget    *int             `json:"budget"`
}

func (h *AuthHandler) UpdateMe(c fiber.Ctx) error {
	user := middlewares.CurrentUser(c)
	var req updateMeRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
	}
	if req.Diet != nil && !isValidDiet(*req.Diet) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid diet."})
	}
	updated, ok := h.store.UpdateUser(user.ID, func(u *models.User) {
		if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
			u.Name = strings.TrimSpace(*req.Name)
		}
		if req.Address != nil && strings.TrimSpace(*req.Address) != "" {
			u.Address = strings.TrimSpace(*req.Address)
		}
		if req.City != nil && strings.TrimSpace(*req.City) != "" {
			u.City = strings.TrimSpace(*req.City)
			coords := geo.GetCityCoords(u.City)
			u.Lat = coords.Lat
			u.Lng = coords.Lng
		}
		if req.Diet != nil {
			u.Diet = *req.Diet
		}
		if req.Allergens != nil {
			u.Allergens = req.Allergens
		}
		if req.Budget != nil && *req.Budget > 0 {
			u.Budget = *req.Budget
		}
	})
	if !ok {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "NOT_FOUND", "message": "User not found."})
	}
	return c.JSON(fiber.Map{"user": updated.ToPublic()})
}

type evalTokenRequest struct {
	Diet      models.DietType `json:"diet"`
	Allergens []string        `json:"allergens"`
	City      string          `json:"city"`
	Budget    int             `json:"budget"`
}

// EvalToken implements the required POST /api/eval/token contract.
func (h *AuthHandler) EvalToken(c fiber.Ctx) error {
	var req evalTokenRequest
	if len(c.Body()) > 0 {
		if err := c.Bind().Body(&req); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid JSON body."})
		}
	}
	if req.Diet == "" {
		req.Diet = models.DietVeg
	}
	if !isValidDiet(req.Diet) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "VALIDATION_ERROR", "message": "Invalid diet. Must be veg, jain, eggetarian, or nonveg."})
	}
	if req.City == "" {
		req.City = "Bengaluru"
	}
	if req.Budget <= 0 {
		req.Budget = 500
	}
	if req.Allergens == nil {
		req.Allergens = []string{}
	}

	b := make([]byte, 6)
	_, _ = rand.Read(b)
	nonce := hex.EncodeToString(b)
	coords := geo.GetCityCoords(req.City)

	user := h.store.CreateUser(models.User{
		Email:        "eval-" + nonce + "@twiggy.local",
		Name:         "Eval User " + nonce,
		PasswordHash: "eval-only",
		Address:      req.City + " Central",
		City:         req.City,
		Lat:          coords.Lat,
		Lng:          coords.Lng,
		Diet:         req.Diet,
		Allergens:    req.Allergens,
		Budget:       req.Budget,
		IsEvalUser:   true,
	})

	token, err := h.authService.GenerateJWT(user)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "INTERNAL_ERROR", "message": "Failed to sign eval token."})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"token": token, "user": user.ToPublic()})
}
