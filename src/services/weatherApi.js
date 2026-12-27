// Direct Open-Meteo API calls (no backend needed)

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast'
const REQUEST_TIMEOUT_MS = 10000
const CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes
// Fetched so today's 24h changes and front detection have history, then dropped
const PAST_DAYS = 1
const MAX_CACHE_ENTRIES = 300 // Limit cache size to prevent memory issues

const HOURLY_VARIABLES = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'pressure_msl',
  'cloud_cover',
  'cloud_cover_low',
  'visibility',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m'
]

// In-memory cache for weather data
const weatherCache = new Map()

function getCacheKey(lat, lon, days) {
  // Round coordinates to 2 decimal places for cache key
  return `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)},${days}`
}

function getCachedData(key) {
  const cached = weatherCache.get(key)
  if (!cached) return null
  if (Date.now() - cached.timestamp > CACHE_TTL_MS) {
    weatherCache.delete(key)
    return null
  }
  return cached.data
}

function setCachedData(key, data) {
  // Enforce cache size limit with LRU eviction
  if (weatherCache.size >= MAX_CACHE_ENTRIES) {
    // Find oldest entry (first entry in Map iteration order)
    const oldestKey = weatherCache.keys().next().value
    weatherCache.delete(oldestKey)
  }
  weatherCache.set(key, { data, timestamp: Date.now() })
}

export async function fetchWeatherForecast(lat, lon, days = 7) {
  if (lat == null || lon == null || isNaN(lat) || isNaN(lon)) {
    throw new Error('Invalid coordinates provided')
  }

  const cacheKey = getCacheKey(lat, lon, days)
  const cached = getCachedData(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    hourly: HOURLY_VARIABLES.join(','),
    forecast_days: Math.min(days, 16),
    past_days: PAST_DAYS,
    timezone: 'auto' // hourly times are local to the site
  })

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(`${OPEN_METEO_URL}?${params}`, {
      signal: controller.signal
    })
    clearTimeout(timeoutId)

    if (!response.ok) throw new Error('Failed to fetch weather data')

    const data = await response.json()
    const result = dropPastDays(parseWeatherResponse(data), PAST_DAYS)
    setCachedData(cacheKey, result)
    return result
  } catch (error) {
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new Error('Weather request timed out')
    }
    throw error
  }
}

const FRONT_WINDOW_HOURS = 6
const FRONT_PRESSURE_CHANGE_HPA = 2

function isNortherly(direction) {
  return direction >= 315 || direction <= 45
}

// Cold front passage: within the last 6 hours pressure bottomed out, having fallen
// at least 2 hPa into that minimum and risen at least 2 hPa since, while the wind
// swung from some other direction to northerly. Thresholds sit above the normal
// daily pressure tide. Cooling is only used as a veto (warmer than the same hour
// yesterday), because hour-to-hour temperature mostly follows the time of day.
function isPostFrontal(results, i) {
  const w = results[i]
  if (w.pressure_msl == null || w.wind_direction_10m === null || !isNortherly(w.wind_direction_10m)) return false
  if (w.temperature_delta_24h > 0) return false

  let low = i
  for (let j = Math.max(0, i - FRONT_WINDOW_HOURS); j < i; j++) {
    if (results[j].pressure_msl != null && results[j].pressure_msl < results[low].pressure_msl) low = j
  }
  const lowPressure = results[low].pressure_msl
  if (w.pressure_msl - lowPressure < FRONT_PRESSURE_CHANGE_HPA) return false

  const before = results.slice(Math.max(0, low - FRONT_WINDOW_HOURS), low + 1)
  return before.some(b => b.pressure_msl - lowPressure >= FRONT_PRESSURE_CHANGE_HPA) &&
    before.some(b => b.wind_direction_10m !== null && !isNortherly(b.wind_direction_10m))
}

// Remove the leading history days. Sliced by local date, not by hour count, so
// daylight saving changes cannot shift the boundary.
export function dropPastDays(results, pastDays) {
  const dates = [...new Set(results.map(w => w.forecast_time.substring(0, 10)))]
  const firstDate = dates[pastDays]
  return results.filter(w => w.forecast_time.substring(0, 10) >= firstDate)
}

// The hourly entry closest to the given instant
export function findNearestHour(forecasts, now = Date.now()) {
  return forecasts.reduce(
    (nearest, f) => (!nearest || Math.abs(f.time_ms - now) < Math.abs(nearest.time_ms - now) ? f : nearest),
    null
  )
}

export function parseWeatherResponse(data) {
  const hourly = data.hourly || {}
  const times = hourly.time || []
  const utcOffsetSeconds = data.utc_offset_seconds || 0

  const results = times.map((time, i) => ({
    forecast_time: time, // site-local, no zone suffix
    time_ms: Date.parse(`${time}Z`) - utcOffsetSeconds * 1000, // absolute instant
    utc_offset_seconds: utcOffsetSeconds,
    temperature_2m: hourly.temperature_2m?.[i] ?? null,
    apparent_temperature: hourly.apparent_temperature?.[i] ?? null,
    wind_speed_10m: hourly.wind_speed_10m?.[i] ?? null,
    wind_direction_10m: hourly.wind_direction_10m?.[i] ?? null,
    wind_gusts_10m: hourly.wind_gusts_10m?.[i] ?? null,
    pressure_msl: hourly.pressure_msl?.[i] ?? null,
    precipitation_probability: hourly.precipitation_probability?.[i] ?? null,
    precipitation_mm: hourly.precipitation?.[i] ?? null,
    cloud_cover_total: hourly.cloud_cover?.[i] ?? null,
    cloud_cover_low: hourly.cloud_cover_low?.[i] ?? null,
    visibility_m: hourly.visibility?.[i] ?? null,
    weather_code: hourly.weather_code?.[i] ?? null
  }))

  // Add deltas
  results.forEach((w, i) => {
    w.pressure_delta_3h = (i >= 3 && w.pressure_msl != null && results[i-3].pressure_msl != null)
      ? Math.round((w.pressure_msl - results[i-3].pressure_msl) * 100) / 100
      : null
    w.pressure_delta_24h = (i >= 24 && w.pressure_msl != null && results[i-24].pressure_msl != null)
      ? Math.round((w.pressure_msl - results[i-24].pressure_msl) * 100) / 100
      : null
    w.temperature_delta_24h = (i >= 24 && w.temperature_2m != null && results[i-24].temperature_2m != null)
      ? Math.round((w.temperature_2m - results[i-24].temperature_2m) * 100) / 100
      : null
    w.is_frontal_passage = (w.pressure_delta_3h || 0) < -3
    w.is_post_frontal = isPostFrontal(results, i)
  })

  return results
}
