// Builders for synthetic Open-Meteo responses

export function localTimes(startDate, hours) {
  const start = Date.parse(`${startDate}T00:00Z`)
  return Array.from({ length: hours }, (_, i) => new Date(start + i * 3600000).toISOString().substring(0, 16))
}

// value(i) lets a test shape any variable by hour index
export function openMeteoResponse({ start = '2026-04-20', hours = 48, offset = -14400, ...variables } = {}) {
  const defaults = {
    temperature_2m: () => 20,
    apparent_temperature: () => 20,
    precipitation_probability: () => 0,
    precipitation: () => 0,
    weather_code: () => 0,
    pressure_msl: () => 1015,
    cloud_cover: () => 0,
    cloud_cover_low: () => 0,
    visibility: () => 20000,
    wind_speed_10m: () => 5,
    wind_direction_10m: () => 90,
    wind_gusts_10m: () => 10
  }
  const hourly = { time: localTimes(start, hours) }
  for (const [name, fallback] of Object.entries(defaults)) {
    hourly[name] = hourly.time.map((_, i) => (variables[name] ?? fallback)(i))
  }
  return { utc_offset_seconds: offset, hourly }
}

export function jsonResponse(body) {
  return { ok: true, status: 200, json: async () => body }
}
