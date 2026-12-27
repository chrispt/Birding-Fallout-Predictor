// Client-side prediction engine
import { getMigrationSeason, isInPeakMigration, SEASONAL_MULTIPLIERS } from '../constants/migrationSeasons'
import { parseLocalDate } from '../utils/formatting'
import { FALLOUT_HOTSPOTS } from './hotspots'

const CORRIDORS = {
  gulf_coast: { lat_min: 24.4, lat_max: 31, lon_min: -98, lon_max: -80 },
  atlantic: { lat_min: 35, lat_max: 45, lon_min: -77, lon_max: -66.9 },
  great_lakes: { lat_min: 41, lat_max: 47, lon_min: -92, lon_max: -76 }
}

function getSeason(date) {
  const m = date.getMonth() + 1
  if ([3, 4, 5].includes(m)) return { season: 'spring', type: 'neotropical' }
  if ([8, 9, 10, 11].includes(m)) return { season: 'fall', type: 'neotropical' }
  if ([12, 1, 2].includes(m)) return { season: 'winter', type: 'irruption' }
  return { season: 'summer', type: 'dispersal' }
}

// Approximate [lat, lon] points along the US Pacific shore, south to north
const PACIFIC_SHORE = [
  [32.5, -117.1], [34.0, -118.5], [34.45, -120.45], [36.6, -121.9], [37.8, -122.5],
  [40.4, -124.4], [43.0, -124.4], [46.2, -124.0], [48.4, -124.7]
]
const PACIFIC_INLAND_DEGREES = 0.75 // roughly 60 to 70 km of longitude

function pacificShoreLon(lat) {
  const next = PACIFIC_SHORE.findIndex(([shoreLat]) => shoreLat >= lat)
  if (next === 0) return PACIFIC_SHORE[0][1]
  if (next === -1) return PACIFIC_SHORE[PACIFIC_SHORE.length - 1][1]
  const [lat0, lon0] = PACIFIC_SHORE[next - 1]
  const [lat1, lon1] = PACIFIC_SHORE[next]
  return lon0 + ((lat - lat0) / (lat1 - lat0)) * (lon1 - lon0)
}

function inBox(lat, lon, b) {
  return lat >= b.lat_min && lat <= b.lat_max && lon >= b.lon_min && lon <= b.lon_max
}

function getCorridor(lat, lon) {
  const match = Object.entries(CORRIDORS).find(([, box]) => inBox(lat, lon, box))
  return match ? match[0] : null
}

function isCoastal(lat, lon) {
  return inBox(lat, lon, CORRIDORS.gulf_coast) ||
    lon <= pacificShoreLon(lat) + PACIFIC_INLAND_DEGREES ||
    (lat <= 45 && lon >= -77)
}

// Known sites carry their own flags; other points fall back to the boxes above
export function classifyLocation(lat, lon) {
  const site = FALLOUT_HOTSPOTS.find(h => Math.abs(h.lat - lat) < 0.001 && Math.abs(h.lon - lon) < 0.001)
  if (site) return { corridor: site.corridor, coastal: site.coastal }
  return { corridor: getCorridor(lat, lon), coastal: isCoastal(lat, lon) }
}

function calcFrontScore(w, season) {
  let score = 0
  const desc = []

  if (w.is_frontal_passage) {
    score += 10
    desc.push('Frontal passage')
  }

  // Behind a cold front: pressure recovering with northerly wind
  if (w.is_post_frontal) {
    score += 18
    desc.push('Cold front passed')
  }

  const pd3 = w.pressure_delta_3h
  if (pd3 && pd3 < -4) {
    score += 12
    desc.push('Rapid pressure drop')
  } else if (pd3 && pd3 < -2) {
    score += 8
    desc.push('Pressure falling')
  }

  const td = w.temperature_delta_24h
  if (td && season === 'spring' && td < -8) {
    score += 5
    desc.push(`Cooling ${td.toFixed(0)}°C`)
  }
  if (td && season === 'fall' && td < -6) {
    score += 5
    desc.push(`Cooling ${td.toFixed(0)}°C`)
  }

  return { score: Math.min(score, 30), description: desc.join('; ') || 'No frontal activity' }
}

function calcWindScore(w, season) {
  let score = 0
  const desc = []
  const ws = w.wind_speed_10m
  const wd = w.wind_direction_10m

  if (ws == null || wd == null) return { score: 0, description: 'No wind data' }

  const isHeadwind = (season === 'spring' && (wd >= 315 || wd <= 45)) ||
                     (season === 'fall' && wd >= 135 && wd <= 225)

  if (isHeadwind) {
    if (ws >= 40) {
      score += 15
      desc.push(`Strong headwind ${ws.toFixed(0)}km/h`)
    } else if (ws >= 25) {
      score += 10
      desc.push(`Headwind ${ws.toFixed(0)}km/h`)
    } else if (ws >= 15) {
      score += 5
      desc.push(`Moderate headwind ${ws.toFixed(0)}km/h`)
    }
  }

  if (w.wind_gusts_10m != null && w.wind_gusts_10m >= 50) {
    score += 5
    desc.push(`Gusts ${w.wind_gusts_10m.toFixed(0)}km/h`)
  }

  let calm = 'No opposing headwind'
  if (ws === 0) calm = 'Calm'
  else if (isHeadwind) calm = 'Light headwind'

  return { score: Math.min(score, 25), description: desc.join('; ') || calm }
}

function calcPrecipScore(w, coastal) {
  let score = 0
  const desc = []
  const prob = w.precipitation_probability
  const amount = w.precipitation_mm

  if (prob != null && prob >= 80) {
    score += 10
    desc.push(`High rain prob ${prob}%`)
  } else if (prob != null && prob >= 50) {
    score += 6
    desc.push(`Rain likely ${prob}%`)
  }

  if (amount != null && amount >= 10) {
    score += 5
    desc.push(`Heavy precipitation ${amount.toFixed(0)}mm`)
  }

  if (coastal && prob != null && prob >= 40) {
    score += 4
    desc.push(prob >= 50 ? 'Coastal bonus' : `Coastal rain chance ${prob}%`)
  }

  let quiet = 'Dry'
  if (prob == null && amount == null) quiet = 'No precipitation data'
  else if (prob >= 20) quiet = `Some rain chance ${prob}%`
  else if (amount > 0) quiet = 'Light precipitation'

  return { score: Math.min(score, 20), description: desc.join('; ') || quiet }
}

function calcPressureScore(w) {
  let score = 0
  const desc = []
  if (w.pressure_delta_24h != null && w.pressure_delta_24h < -5) {
    score += 4
    desc.push('Falling over 24h')
  }
  if (w.pressure_msl != null && w.pressure_msl < 1005) {
    score += 3
    desc.push(`Low pressure ${w.pressure_msl.toFixed(0)}hPa`)
  }
  return { score: Math.min(score, 10), description: desc.join('; ') || 'No low pressure signal' }
}

function calcVisibilityScore(w) {
  let score = 0
  const desc = []
  if (w.visibility_m != null && w.visibility_m < 3000) {
    score += 4
    desc.push(`Low visibility ${(w.visibility_m / 1000).toFixed(1)}km`)
  }
  if (w.cloud_cover_low != null && w.cloud_cover_low >= 80) {
    score += 3
    desc.push(`Low cloud ${w.cloud_cover_low}%`)
  }
  return { score: Math.min(score, 10), description: desc.join('; ') || 'No visibility concern' }
}

// Weather factors for a single hour
function scoreHour(w, season, coastal) {
  const factors = {
    front: calcFrontScore(w, season),
    wind: calcWindScore(w, season),
    precipitation: calcPrecipScore(w, coastal),
    pressure: calcPressureScore(w),
    visibility: calcVisibilityScore(w)
  }
  const rawScore = Object.values(factors).reduce((sum, f) => sum + f.score, 0)
  return { hour: w, factors, rawScore }
}

function getLabel(score) {
  if (score <= 20) return 'Low'
  if (score <= 40) return 'Moderate'
  if (score <= 60) return 'Elevated'
  if (score <= 80) return 'High'
  return 'Exceptional'
}

export function generatePredictions(forecasts, lat, lon, now = new Date()) {
  const { corridor, coastal } = classifyLocation(lat, lon)
  // Today's date at the site, which may differ from the viewer's
  const utcOffsetSeconds = forecasts[0]?.utc_offset_seconds || 0
  const siteToday = new Date(now.getTime() + utcOffsetSeconds * 1000).toISOString().substring(0, 10)

  // Group by date
  const daily = {}
  forecasts.forEach(f => {
    const dateStr = f.forecast_time.substring(0, 10)
    if (!daily[dateStr]) daily[dateStr] = []
    daily[dateStr].push(f)
  })

  const results = []
  for (const [dateStr, dayForecasts] of Object.entries(daily).sort()) {
    const forecastDate = parseLocalDate(dateStr)
    const { season, type: migrationType } = getSeason(forecastDate)
    const migrationInfo = getMigrationSeason(forecastDate)
    const isPeakMigration = isInPeakMigration(forecastDate)

    // The day takes the score of its highest scoring hour
    const { hour: best, factors, rawScore } = dayForecasts
      .map(w => scoreHour(w, season, coastal))
      .reduce((a, b) => (b.rawScore > a.rawScore ? b : a))

    // Apply corridor multiplier
    let corridorMultiplier = 1.0
    if (corridor === 'gulf_coast' && season === 'spring') corridorMultiplier = 1.2
    else if (corridor === 'atlantic' && season === 'fall') corridorMultiplier = 1.15

    // Apply seasonal multiplier - suppresses scores outside migration
    const seasonalMultiplier = SEASONAL_MULTIPLIERS[season] || 1.0

    // Peak migration bonus
    const peakBonus = isPeakMigration ? 1.1 : 1.0

    const finalScore = Math.min(Math.round(rawScore * corridorMultiplier * seasonalMultiplier * peakBonus), 100)

    const hoursAhead = (best.time_ms - now) / (1000 * 60 * 60)
    const confidence = hoursAhead <= 24 ? 'high' : hoursAhead <= 72 ? 'medium' : 'low'

    const label = getLabel(finalScore)

    // Generate contextual summary based on season
    let summary
    if (!migrationInfo.isActiveMigration) {
      summary = `Off-season - ${label.toLowerCase()} weather but fallouts unlikely.`
    } else if (finalScore >= 60) {
      summary = isPeakMigration
        ? `Peak migration! ${label} fallout potential.`
        : `${label} fallout potential.`
    } else {
      summary = `${label} conditions.`
    }

    results.push({
      prediction_date: dateStr,
      is_today: dateStr === siteToday,
      overall_score: finalScore,
      score_label: label,
      confidence,
      season,
      migration_type: migrationType,
      is_active_migration: migrationInfo.isActiveMigration,
      is_peak_migration: isPeakMigration,
      migration_label: migrationInfo.label,
      factors,
      summary
    })
  }

  return results
}
