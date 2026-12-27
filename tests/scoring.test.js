import { describe, it, expect } from 'vitest'
import { generatePredictions, classifyLocation } from '../src/services/predictionEngine'
import { parseWeatherResponse } from '../src/services/weatherApi'
import { FALLOUT_HOTSPOTS } from '../src/services/hotspots'
import { FALLOUT_FACTORS, MAX_BASE_SCORE } from '../src/constants/falloutFactors'
import { openMeteoResponse } from './helpers'

const INLAND = [39, -98]
const COAST = [29.5647, -94.3912]

function hour(overrides = {}) {
  return {
    forecast_time: '2026-04-20T12:00',
    time_ms: Date.parse('2026-04-20T16:00Z'),
    utc_offset_seconds: -14400,
    temperature_2m: 20,
    pressure_msl: 1015,
    wind_speed_10m: 5,
    wind_direction_10m: 90,
    wind_gusts_10m: 10,
    precipitation_probability: 0,
    precipitation_mm: 0,
    cloud_cover_low: 0,
    visibility_m: 20000,
    ...overrides
  }
}

const score = (overrides, [lat, lon] = INLAND) => generatePredictions([hour(overrides)], lat, lon)[0]

const EXTREME = {
  is_frontal_passage: true,
  is_post_frontal: true,
  pressure_delta_3h: -6,
  pressure_delta_24h: -10,
  temperature_delta_24h: -10,
  pressure_msl: 990,
  wind_speed_10m: 45,
  wind_direction_10m: 0,
  wind_gusts_10m: 60,
  precipitation_probability: 90,
  precipitation_mm: 12,
  cloud_cover_low: 100,
  visibility_m: 500
}

describe('factor maxima', () => {
  it('match the most the engine awards', () => {
    const { factors } = score(EXTREME, COAST)
    expect(Object.keys(factors)).toEqual(FALLOUT_FACTORS.map(f => f.key))
    for (const { key, maxScore } of FALLOUT_FACTORS) expect(factors[key].score).toBe(maxScore)
    expect(MAX_BASE_SCORE).toBe(83)
  })

  it('caps the final score at 100', () => {
    expect(score(EXTREME, COAST).overall_score).toBe(100)
  })
})

describe('day score', () => {
  it('comes from the highest scoring hour, not the biggest pressure change', () => {
    const strong = hour({ pressure_delta_3h: -5, wind_speed_10m: 45, wind_direction_10m: 0, precipitation_probability: 90 })
    const dryRise = hour({ forecast_time: '2026-04-20T20:00', pressure_delta_3h: 20 })
    const [day] = generatePredictions([strong, dryRise], ...INLAND)
    expect(day.factors.wind.score).toBe(15)
    expect(day.overall_score).toBeGreaterThan(30)
  })
})

describe('zeros are real values', () => {
  it('reports calm wind as calm, not missing', () => {
    expect(score({ wind_speed_10m: 0 }).factors.wind.description).toBe('Calm')
    expect(score({ wind_speed_10m: null }).factors.wind.description).toBe('No wind data')
  })

  it('scores zero visibility', () => {
    expect(score({ visibility_m: 0 }).factors.visibility.score).toBe(4)
    expect(score({ visibility_m: null }).factors.visibility.score).toBe(0)
  })
})

describe('factor descriptions', () => {
  const north = { wind_direction_10m: 0 }

  it.each([
    ['front', { pressure_delta_3h: -3 }, 'Pressure falling'],
    ['wind', { ...north, wind_speed_10m: 30 }, 'Headwind 30km/h'],
    ['wind', { ...north, wind_speed_10m: 18 }, 'Moderate headwind 18km/h'],
    ['wind', { wind_gusts_10m: 55 }, 'Gusts 55km/h'],
    ['precipitation', { precipitation_probability: 70 }, 'Rain likely 70%'],
    ['precipitation', { precipitation_mm: 11 }, 'Heavy precipitation 11mm'],
    ['pressure', { pressure_msl: 1000 }, 'Low pressure 1000hPa'],
    ['visibility', { cloud_cover_low: 90 }, 'Low cloud 90%']
  ])('%s scoring branch is described', (key, overrides, text) => {
    const factor = score(overrides).factors[key]
    expect(factor.score).toBeGreaterThan(0)
    expect(factor.description).toBe(text)
  })

  it('describes a fall cooling that scores', () => {
    const fall = hour({ forecast_time: '2026-09-20T12:00', temperature_delta_24h: -7 })
    const { front } = generatePredictions([fall], ...INLAND)[0].factors
    expect(front).toEqual({ score: 5, description: 'Cooling -7°C' })
  })

  it('describes the coastal rain bonus', () => {
    const { precipitation } = score({ precipitation_probability: 45 }, COAST).factors
    expect(precipitation).toEqual({ score: 4, description: 'Coastal rain chance 45%' })
  })
})

describe('coastal and corridor classification', () => {
  it('sets both flags on every known site', () => {
    for (const site of FALLOUT_HOTSPOTS) {
      expect(typeof site.coastal, site.name).toBe('boolean')
      expect(['gulf_coast', 'atlantic', 'great_lakes', null], site.name).toContain(site.corridor)
    }
  })

  it.each([
    ['Dry Tortugas NP', 'gulf_coast'],
    ['Fort Zachary Taylor SP', 'gulf_coast'],
    ['Florida Keys Hawkwatch', 'gulf_coast'],
    ['Monhegan Island', 'atlantic'],
    ['Monomoy NWR', 'atlantic']
  ])('%s is coastal in the %s corridor', (name, corridor) => {
    const site = FALLOUT_HOTSPOTS.find(h => h.name === name)
    expect(classifyLocation(site.lat, site.lon)).toEqual({ corridor, coastal: true })
  })

  it.each([
    ['Spokane', 47.66, -117.43, false],
    ['Boise', 43.62, -116.2, false],
    ['Reno', 39.53, -119.81, false],
    ['Sacramento', 38.58, -121.49, false],
    ['San Diego', 32.72, -117.16, true],
    ['Los Angeles', 34.05, -118.25, true],
    ['Santa Barbara', 34.42, -119.7, true],
    ['San Francisco', 37.77, -122.42, true],
    ['Astoria', 46.19, -123.83, true],
    ['Key West', 24.56, -81.78, true],
    ['Bar Harbor', 44.39, -68.2, true]
  ])('arbitrary point %s coastal=%s', (_name, lat, lon, coastal) => {
    expect(classifyLocation(lat, lon).coastal).toBe(coastal)
  })

  it('applies the Gulf bonus to a Keys site in spring', () => {
    const rain = { precipitation_probability: 90 }
    const keys = score(rain, [24.6285, -82.8732]).overall_score
    expect(keys).toBeGreaterThan(score(rain, INLAND).overall_score)
  })

  it('reads parsed weather the same way', () => {
    const forecasts = parseWeatherResponse(openMeteoResponse({ hours: 24 }))
    expect(generatePredictions(forecasts, ...INLAND)[0].overall_score).toBe(0)
  })
})
