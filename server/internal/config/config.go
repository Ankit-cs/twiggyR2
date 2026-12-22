package config

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv                  string
	ServicePort             string
	DatabaseURL             string
	FrontendURL             string
	JWTSecretKey            string
	ConfirmationSecret      string
	JWTExpirationSeconds    int
	DatasetDir              string
	StateFile               string
	DeliveryFeeBaseInr      int
	HighValueThresholdInr   int
	ConfirmationTTLSeconds  int
	GeminiAPIKey            string
	GroqAPIKey              string
}

func Load() (Config, error) {
	loadEnvFile()

	datasetDir := getEnv("DATASET_DIR", filepath.Join("data"))
	stateFile := getEnv("STATE_FILE", filepath.Join(datasetDir, "state.json"))

	cfg := Config{
		AppEnv:                 getEnv("APP_ENV", "development"),
		ServicePort:            getEnvAny("SERVICE_PORT", "PORT", "8080"),
		DatabaseURL:            getEnv("DATABASE_URL", ""),
		FrontendURL:            strings.TrimSpace(getEnv("FRONTEND_URL", "http://localhost:3000")),
		JWTSecretKey:           getEnvAny("JWT_SECRET_KEY", "JWT_SECRET", "dev-twiggy-jwt-secret-change-in-prod"),
		ConfirmationSecret:     getEnv("CONFIRMATION_SECRET", "dev-twiggy-confirmation-secret-change-in-prod"),
		JWTExpirationSeconds:   getEnvAsInt("JWT_EXPIRATION_TIME", 30*24*3600),
		DatasetDir:             datasetDir,
		StateFile:              stateFile,
		DeliveryFeeBaseInr:     getEnvAsInt("DELIVERY_FEE_BASE", 30),
		HighValueThresholdInr:  getEnvAsInt("HIGH_VALUE_THRESHOLD_INR", 2000),
		ConfirmationTTLSeconds: getEnvAsInt("CONFIRMATION_TTL_SECONDS", 300),
		GeminiAPIKey:           getEnv("GEMINI_API_KEY", ""),
		GroqAPIKey:             getEnv("GROQ_API_KEY", ""),
	}

	return cfg, nil
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func getEnvAny(keys ...string) string {
	if len(keys) == 0 {
		return ""
	}
	fallback := keys[len(keys)-1]
	for _, key := range keys[:len(keys)-1] {
		if value := os.Getenv(key); value != "" {
			return value
		}
	}
	return fallback
}

func getEnvAsInt(key string, fallback int) int {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func loadEnvFile() {
	for _, p := range []string{"../../.env", "../.env", ".env"} {
		if _, err := os.Stat(p); err == nil {
			_ = godotenv.Overload(p)
			return
		}
	}
}
