package geo

import (
	"math"
	"strings"
)

type Coords struct {
	Lat float64
	Lng float64
}

var CityDefaultCoords = map[string]Coords{
	"bengaluru": {Lat: 12.9716, Lng: 77.5946},
	"mumbai":    {Lat: 19.0760, Lng: 72.8777},
	"delhi":     {Lat: 28.6139, Lng: 77.2090},
	"hyderabad": {Lat: 17.3850, Lng: 78.4867},
	"chennai":   {Lat: 13.0827, Lng: 80.2707},
	"pune":      {Lat: 18.5204, Lng: 73.8567},
}

const (
	RoadTortuosityFactor = 1.35 // rho: urban road-network multiplier over great-circle distance
	UrbanSpeedKmh        = 22.0 // v_city: average urban delivery speed in km/h
	HandoverBufferMin    = 3    // t_handover: rider pickup & dropoff buffer
)

func GetCityCoords(city string) Coords {
	key := strings.ToLower(strings.TrimSpace(city))
	if c, ok := CityDefaultCoords[key]; ok {
		return c
	}
	return CityDefaultCoords["bengaluru"]
}

func HaversineDistanceKm(lat1, lng1, lat2, lng2 float64) float64 {
	const earthRadiusKm = 6371.0
	toRad := func(deg float64) float64 { return deg * math.Pi / 180.0 }

	dLat := toRad(lat2 - lat1)
	dLng := toRad(lng2 - lng1)
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(toRad(lat1))*math.Cos(toRad(lat2))*
			math.Sin(dLng/2)*math.Sin(dLng/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	return math.Round(earthRadiusKm*c*100) / 100
}

func EstimateTravelMinutes(distanceKm float64) int {
	// ETA travel = ceil((d_hav * rho / v_city) * 60) + t_handover
	roadKm := distanceKm * RoadTortuosityFactor
	travel := int(math.Ceil((roadKm/UrbanSpeedKmh)*60.0)) + HandoverBufferMin
	if travel < 5 {
		return 5
	}
	if travel > 65 {
		return 65
	}
	return travel
}

func CalculateDeliveryEtaMinutes(prepMinutes int, distanceKm float64) int {
	return prepMinutes + EstimateTravelMinutes(distanceKm)
}
