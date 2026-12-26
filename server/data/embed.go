package data

import _ "embed"

//go:embed restaurants.json
var RestaurantsJSON []byte

//go:embed dishes.json
var DishesJSON []byte
