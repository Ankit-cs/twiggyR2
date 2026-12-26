package weather

import (
	"backend/pkg/resilience"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

type CityWeather struct {
	City      string  `json:"city"`
	TempC     float64 `json:"temp_c"`
	Code      int     `json:"weather_code"`
	Condition string  `json:"condition"` // "rainy" | "cool" | "warm" | "hot"
	Hint      string  `json:"hint"`
	FetchedAt time.Time
}

var (
	mu      sync.RWMutex
	cache   = make(map[string]CityWeather)
	breaker = resilience.NewCircuitBreaker(3, 60*time.Second)
)

func GetCityWeather(city string, lat, lng float64) CityWeather {
	mu.RLock()
	if w, ok := cache[city]; ok && time.Since(w.FetchedAt) < 15*time.Minute {
		mu.RUnlock()
		return w
	}
	mu.RUnlock()

	fallback := CityWeather{
		City:      city,
		TempC:     26.0,
		Code:      0,
		Condition: "warm",
		Hint:      "Pleasant weather — balanced picks",
		FetchedAt: time.Now(),
	}

	if !breaker.Allow() {
		return fallback
	}

	client := &http.Client{Timeout: 1500 * time.Millisecond}
	url := fmt.Sprintf(
		"https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current_weather=true",
		lat, lng,
	)

	resp, err := client.Get(url)
	if err != nil {
		breaker.RecordFailure()
		return fallback
	}
	defer resp.Body.Close()

	var parsed struct {
		CurrentWeather struct {
			Temperature float64 `json:"temperature"`
			WeatherCode int     `json:"weathercode"`
		} `json:"current_weather"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		breaker.RecordFailure()
		return fallback
	}
	breaker.RecordSuccess()

	temp := parsed.CurrentWeather.Temperature
	code := parsed.CurrentWeather.WeatherCode
	cond := "warm"
	hint := "Pleasant weather — balanced picks"
	if code >= 51 && code <= 99 {
		cond = "rainy"
		hint = "Rainy weather — boosting hot biryanis, chaat & comfort bowls"
	} else if temp < 22 {
		cond = "cool"
		hint = "Cool weather — boosting warm curries & hot meals"
	} else if temp >= 31 {
		cond = "hot"
		hint = "Hot weather — boosting light, cooling & quick-ETA dishes"
	}

	w := CityWeather{
		City:      city,
		TempC:     temp,
		Code:      code,
		Condition: cond,
		Hint:      hint,
		FetchedAt: time.Now(),
	}

	mu.Lock()
	cache[city] = w
	mu.Unlock()
	return w
}
