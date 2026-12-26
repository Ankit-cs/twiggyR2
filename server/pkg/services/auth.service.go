package services

import (
	"backend/pkg/config"
	"backend/pkg/models"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

type AuthService struct {
	cfg config.Config
}

type TokenClaims struct {
	UserID    string          `json:"sub"`
	Email     string          `json:"email"`
	Name      string          `json:"name,omitempty"`
	Address   string          `json:"address,omitempty"`
	City      string          `json:"city,omitempty"`
	Lat       float64         `json:"lat,omitempty"`
	Lng       float64         `json:"lng,omitempty"`
	Diet      models.DietType `json:"diet,omitempty"`
	Allergens []string        `json:"allergens,omitempty"`
	Budget    int             `json:"budget,omitempty"`
	jwt.RegisteredClaims
}

func NewAuthService(cfg config.Config) *AuthService {
	return &AuthService{cfg: cfg}
}

func (s *AuthService) HashPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

func (s *AuthService) VerifyPassword(password, hash string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

func (s *AuthService) GenerateJWT(user models.User) (string, error) {
	now := time.Now().UTC()
	exp := now.Add(time.Duration(s.cfg.JWTExpirationSeconds) * time.Second)
	claims := TokenClaims{
		UserID:    user.ID,
		Email:     user.Email,
		Name:      user.Name,
		Address:   user.Address,
		City:      user.City,
		Lat:       user.Lat,
		Lng:       user.Lng,
		Diet:      user.Diet,
		Allergens: user.Allergens,
		Budget:    user.Budget,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.cfg.JWTSecretKey))
}

func (s *AuthService) VerifyJWT(tokenStr string) (*TokenClaims, error) {
	parsed, err := jwt.ParseWithClaims(tokenStr, &TokenClaims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method")
		}
		return []byte(s.cfg.JWTSecretKey), nil
	})
	if err != nil {
		return nil, err
	}
	claims, ok := parsed.Claims.(*TokenClaims)
	if !ok || !parsed.Valid || claims.UserID == "" {
		return nil, fmt.Errorf("invalid token claims")
	}
	return claims, nil
}
