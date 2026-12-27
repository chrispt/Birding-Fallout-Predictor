import { describe, it, expect } from 'vitest'
import { parseLocalDate, formatDate, formatWind } from '../src/utils/formatting'
import { generatePredictions } from '../src/services/predictionEngine'
import { parseWeatherResponse, findNearestHour } from '../src/services/weatherApi'
import { openMeteoResponse } from './helpers'

const predict = (options, now) =>
  generatePredictions(parseWeatherResponse(openMeteoResponse(options)), 39, -98, now)

describe('dates', () => {
  it('runs in a US time zone, where UTC parsing is a day early', () => {
    expect(process.env.TZ).toBe('America/New_York')
    expect(new Date('2026-03-01').getDate()).toBe(28)
  })

  it('parses date strings as that calendar day', () => {
    expect(parseLocalDate('2026-03-01').getDate()).toBe(1)
    expect(formatDate('2026-03-01')).toBe('Sun, Mar 1')
  })

  it.each([
    ['2026-03-01', 'spring', false],
    ['2026-04-14', 'spring', false],
    ['2026-04-15', 'spring', true],
    ['2026-05-15', 'spring', true],
    ['2026-05-16', 'spring', false],
    ['2026-08-01', 'fall', false]
  ])('%s is %s, peak %s', (start, season, peak) => {
    const [day] = predict({ start, hours: 24 })
    expect([day.prediction_date, day.season, day.is_peak_migration]).toEqual([start, season, peak])
  })

  it('marks today by the date at the site, not the viewer or UTC', () => {
    // 03:00 UTC on May 2 is still May 1 at a UTC-4 site
    const days = predict({ start: '2026-05-01', hours: 48 }, new Date('2026-05-02T03:00Z'))
    expect(days.map(d => d.is_today)).toEqual([true, false])
  })

  it('derives confidence from the absolute instant of the forecast hour', () => {
    const days = predict({ start: '2026-05-01', hours: 120 }, new Date('2026-05-01T04:00Z'))
    expect(days.map(d => d.confidence)).toEqual(['high', 'high', 'medium', 'medium', 'low'])
  })

  it('finds the hour nearest to now', () => {
    const hours = parseWeatherResponse(openMeteoResponse({ start: '2026-05-01', hours: 24 }))
    expect(findNearestHour(hours, Date.parse('2026-05-01T16:20Z')).forecast_time).toBe('2026-05-01T12:00')
  })

  it('keeps a due north (0 degree) wind direction', () => {
    expect(formatWind(10, 0)).toBe('N 6 mph')
    expect(formatWind(10, null)).toBe('6 mph')
  })
})
