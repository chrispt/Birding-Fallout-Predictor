// Date formatting utilities
// Parse "YYYY-MM-DD" as local midnight. new Date(string) would use UTC midnight,
// which is the previous day in US time zones.
export function parseLocalDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDate(dateString) {
  const date = parseLocalDate(dateString)
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
}

export function formatDateTime(dateString) {
  const date = new Date(dateString)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

// Temperature formatting
export function formatTemp(celsius, unit = 'F') {
  if (celsius === null || celsius === undefined) return '--'
  if (unit === 'C') {
    return `${Math.round(celsius)}°C`
  }
  const fahrenheit = (celsius * 9/5) + 32
  return `${Math.round(fahrenheit)}°F`
}

// Wind formatting
export function formatWind(speedKmh, direction) {
  if (speedKmh === null || speedKmh === undefined) return '--'
  const speedMph = Math.round(speedKmh * 0.621371)
  const dirLabel = direction != null ? getWindDirectionLabel(direction) : ''
  return `${dirLabel} ${speedMph} mph`.trim()
}

export function getWindDirectionLabel(degrees) {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                      'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  const index = Math.round(degrees / 22.5) % 16
  return directions[index]
}

// Pressure formatting
export function formatPressure(hPa) {
  if (hPa === null || hPa === undefined) return '--'
  const inHg = hPa * 0.02953
  return `${inHg.toFixed(2)} inHg`
}

// Pressure trend from the change over the last 3 hours
export function getPressureTrend(delta3h) {
  if (delta3h === null || delta3h === undefined) return 'Trend unavailable'
  if (delta3h <= -3) return 'Falling rapidly'
  if (delta3h <= -1) return 'Falling'
  if (delta3h >= 3) return 'Rising rapidly'
  if (delta3h >= 1) return 'Rising'
  return 'Steady'
}

// WMO weather interpretation codes, as returned by Open-Meteo
const WEATHER_CODE_DESCRIPTIONS = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  56: 'Light freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  66: 'Light freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light rain showers', 81: 'Rain showers', 82: 'Violent rain showers',
  85: 'Light snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail'
}

export function getWeatherDescription(code) {
  return WEATHER_CODE_DESCRIPTIONS[code] ?? '--'
}

// Distance formatting
export function formatDistance(km) {
  if (km === null || km === undefined) return '--'
  const miles = km * 0.621371
  return `${miles.toFixed(1)} mi`
}

// Coordinates formatting
export function formatCoords(lat, lon) {
  const latDir = lat >= 0 ? 'N' : 'S'
  const lonDir = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(4)}°${latDir}, ${Math.abs(lon).toFixed(4)}°${lonDir}`
}
