// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor, act, cleanup } from '@testing-library/react'
import { fetchWeatherForecast, parseWeatherResponse } from '../src/services/weatherApi'
import { usePredictions, useTopPredictions } from '../src/hooks/usePredictions'
import { useCurrentWeather } from '../src/hooks/useWeather'
import { useTripPlannerData } from '../src/hooks/useTripPlanner'
import { useHotspots } from '../src/hooks/useHotspots'
import { FALLOUT_HOTSPOTS } from '../src/services/hotspots'
import { openMeteoResponse } from './helpers'

vi.mock('../src/services/weatherApi', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchWeatherForecast: vi.fn()
}))

const forecast = (options) => parseWeatherResponse(openMeteoResponse(options))

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.mocked(fetchWeatherForecast).mockReset() })

describe('usePredictions', () => {
  it('ignores a slow response for an earlier selection', async () => {
    let finishFirst
    vi.mocked(fetchWeatherForecast)
      .mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve }))
      .mockResolvedValueOnce(forecast({ start: '2026-05-01', hours: 24 }))

    const { result, rerender } = renderHook(({ lat }) => usePredictions(lat, -90), { initialProps: { lat: 30 } })
    rerender({ lat: 40 })
    await waitFor(() => expect(result.current.predictions).toHaveLength(1))
    await act(async () => finishFirst(forecast({ start: '2026-01-01', hours: 24 })))
    expect(result.current.predictions[0].prediction_date).toBe('2026-05-01')
  })
})

describe('useCurrentWeather', () => {
  it('drops old weather when the next location fails, then retries', async () => {
    vi.mocked(fetchWeatherForecast)
      .mockResolvedValueOnce(forecast({ hours: 24 }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(forecast({ hours: 24 }))

    const { result, rerender } = renderHook(({ lat }) => useCurrentWeather(lat, -90), { initialProps: { lat: 30 } })
    await waitFor(() => expect(result.current.weather).not.toBeNull())

    rerender({ lat: 40 })
    await waitFor(() => expect(result.current.error).toBe('offline'))
    expect(result.current.weather).toBeNull()

    act(() => result.current.refetch())
    await waitFor(() => expect(result.current.weather).not.toBeNull())
    expect(result.current.error).toBeNull()
  })
})

describe('useTopPredictions', () => {
  it('ranks every site, and changes date without new requests', async () => {
    const last = FALLOUT_HOTSPOTS[FALLOUT_HOTSPOTS.length - 1]
    vi.mocked(fetchWeatherForecast).mockImplementation(async lat =>
      forecast({ start: '2026-05-01', hours: 48, precipitation_probability: () => (lat === last.lat ? 90 : 0) }))

    const { result, rerender } = renderHook(({ date }) => useTopPredictions(date, 5), { initialProps: { date: '2026-05-01' } })
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 10000 })

    expect(result.current.rankedCount).toBe(FALLOUT_HOTSPOTS.length)
    expect(result.current.predictions[0].hotspot_name).toBe(last.name)
    rerender({ date: '2026-05-02' })
    expect(result.current.predictions[0].prediction_date).toBe('2026-05-02')
    expect(fetchWeatherForecast).toHaveBeenCalledTimes(FALLOUT_HOTSPOTS.length)
  }, 20000)
})

describe('useTripPlannerData', () => {
  it('keeps successful sites and has no best when every score is 0', async () => {
    vi.mocked(fetchWeatherForecast).mockImplementation(async lat => {
      if (lat === FALLOUT_HOTSPOTS[0].lat) throw new Error('offline')
      return forecast({ start: '2026-01-10', hours: 24 })
    })

    const { result } = renderHook(() => useTripPlannerData())
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 15000 })

    expect(result.current.error).toBeNull()
    expect(result.current.data.hotspots).toHaveLength(FALLOUT_HOTSPOTS.length - 1)
    expect(result.current.data.bestOverall).toBeNull()
  }, 20000)
})

describe('useHotspots', () => {
  it('counts custom locations correctly after add and delete', () => {
    const { result } = renderHook(() => useHotspots({ includeEbird: true }))
    const base = result.current.hotspots.length
    let added
    act(() => { added = result.current.addLocation({ name: 'Yard', lat: 1, lon: 2 }) })
    expect(result.current.hotspots).toHaveLength(base + 1)
    act(() => result.current.removeLocation(added.id))
    expect(result.current.hotspots).toHaveLength(base)
  })
})
