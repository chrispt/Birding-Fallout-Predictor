import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseWeatherResponse, dropPastDays, fetchWeatherForecast } from '../src/services/weatherApi'
import { openMeteoResponse, jsonResponse } from './helpers'

afterEach(() => { vi.unstubAllGlobals() })

describe('deltas', () => {
  it('treats 0 C as a real temperature', () => {
    const hours = parseWeatherResponse(openMeteoResponse({ temperature_2m: i => (i < 24 ? 0 : 5) }))
    expect(hours[24].temperature_delta_24h).toBe(5)
    const toZero = parseWeatherResponse(openMeteoResponse({ temperature_2m: i => (i < 24 ? 5 : 0) }))
    expect(toZero[24].temperature_delta_24h).toBe(-5)
  })

  it('computes pressure changes over 3 and 24 hours', () => {
    const hours = parseWeatherResponse(openMeteoResponse({ pressure_msl: i => 1020 - i * 0.5 }))
    expect(hours[2].pressure_delta_3h).toBeNull()
    expect(hours[3].pressure_delta_3h).toBe(-1.5)
    expect(hours[24].pressure_delta_24h).toBe(-12)
  })
})

describe('cold front detection', () => {
  const front = {
    pressure_msl: i => (i <= 8 ? 1016 - i * 0.75 : 1010 + (i - 8) * 0.7),
    wind_direction_10m: i => (i <= 8 ? 220 : 340)
  }

  it('flags rising pressure with a new northerly wind', () => {
    const hours = parseWeatherResponse(openMeteoResponse(front))
    expect(hours[11].is_post_frontal).toBe(true)
    expect(hours[6].is_post_frontal).toBe(false)
  })

  it('does not flag the same pressure curve without a wind shift', () => {
    const hours = parseWeatherResponse(openMeteoResponse({ ...front, wind_direction_10m: () => 0 }))
    expect(hours.some(h => h.is_post_frontal)).toBe(false)
  })
})

describe('past day', () => {
  it('is dropped by date after the deltas are computed', () => {
    const all = parseWeatherResponse(openMeteoResponse({ temperature_2m: i => (i < 24 ? 10 : 0) }))
    const kept = dropPastDays(all, 1)
    expect(kept).toHaveLength(24)
    expect(kept[0].forecast_time).toBe('2026-04-21T00:00')
    expect(kept[0].temperature_delta_24h).toBe(-10)
  })

  it('is requested from Open-Meteo and not returned to callers', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(openMeteoResponse({ hours: 192 })))
    vi.stubGlobal('fetch', fetchMock)
    const hours = await fetchWeatherForecast(10.5, -20.5, 7)

    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('past_days')).toBe('1')
    expect(hours).toHaveLength(168)
    expect(hours[0].pressure_delta_24h).toBe(0)
  })
})
