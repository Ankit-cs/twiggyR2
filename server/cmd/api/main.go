package main

import (
	"backend/internal/config"
	"backend/internal/repositories"
	"backend/internal/server"
	"log"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Load config: %v", err)
	}

	store, err := repositories.NewStore(cfg.DatasetDir, cfg.StateFile)
	if err != nil {
		log.Fatalf("Failed to load Twiggy dataset from %s: %v", cfg.DatasetDir, err)
	}

	app := server.New(cfg, store)
	log.Printf(
		"Twiggy Genie Go server running on http://localhost:%s (%d restaurants, %d dishes)",
		cfg.ServicePort,
		len(store.Restaurants),
		len(store.Dishes),
	)

	if err := app.Listen(":" + cfg.ServicePort); err != nil {
		log.Fatalf("Listen: %v", err)
	}
}
