package handler

import (
	"backend/internal/config"
	"backend/internal/repositories"
	"backend/internal/server"
	"net/http"
	"os"
	"sync"

	"github.com/gofiber/fiber/v3/middleware/adaptor"
)

var (
	once        sync.Once
	httpHandler http.HandlerFunc
)

func initHandler() {
	if os.Getenv("STATE_FILE") == "" {
		_ = os.Setenv("STATE_FILE", "/tmp/twiggy_state.json")
	}
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	store, err := repositories.NewStore(cfg.DatasetDir, cfg.StateFile)
	if err != nil {
		panic(err)
	}
	app := server.New(cfg, store)
	httpHandler = adaptor.FiberApp(app)
}

// Handler is the Vercel Go Serverless Function entrypoint.
func Handler(w http.ResponseWriter, r *http.Request) {
	once.Do(initHandler)
	httpHandler(w, r)
}
