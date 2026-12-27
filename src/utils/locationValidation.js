// Validation for the Add Custom Location form. Returns every field error at once,
// so the result never depends on previously rendered state.

// Optional negative, digits, optional decimal with up to 6 places
const COORD_PATTERN = /^-?\d+(\.\d{1,6})?$/

function coordinateError(value, label, limit, example) {
  if (!value) return `${label} is required`
  if (!COORD_PATTERN.test(value)) return `Invalid format (e.g., ${example})`
  if (Math.abs(Number(value)) > limit) return `Must be between -${limit} and ${limit}`
  return null
}

export function validateLocation({ name = '', lat = '', lon = '', state = '', description = '' }) {
  const errors = {}

  if (name.trim() === '') errors.name = 'Name is required'
  else if (name.length > 100) errors.name = 'Name must be 100 characters or less'

  const latError = coordinateError(lat.trim(), 'Latitude', 90, '29.5647')
  if (latError) errors.lat = latError

  const lonError = coordinateError(lon.trim(), 'Longitude', 180, '-94.3912')
  if (lonError) errors.lon = lonError

  if (state.length > 50) errors.state = 'State must be 50 characters or less'
  if (description.length > 200) errors.description = 'Description must be 200 characters or less'

  return errors
}
