import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchWeatherForecast } from '../services/weatherApi'
import { generatePredictions } from '../services/predictionEngine'
import { FALLOUT_HOTSPOTS } from '../services/hotspots'
import { fetchInBatches } from '../utils/fetchInBatches'

const SLOW_LOADING_THRESHOLD_MS = 10000 // 10 seconds

export function usePredictions(lat, lon, days = 7) {
  const [predictions, setPredictions] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingSlow, setLoadingSlow] = useState(false)
  const [error, setError] = useState(null)
  const slowTimerRef = useRef(null)
  const requestIdRef = useRef(0)

  const fetchPredictions = useCallback(async () => {
    const requestId = ++requestIdRef.current
    if (slowTimerRef.current) clearTimeout(slowTimerRef.current)

    // Clear state when no location selected
    if (lat == null || lon == null) {
      setPredictions([])
      setError(null)
      setLoading(false)
      setLoadingSlow(false)
      return
    }

    setLoading(true)
    setLoadingSlow(false)
    setError(null)

    // Start slow loading timer
    slowTimerRef.current = setTimeout(() => {
      setLoadingSlow(true)
    }, SLOW_LOADING_THRESHOLD_MS)

    try {
      const forecasts = await fetchWeatherForecast(lat, lon, days)
      const predictions = generatePredictions(forecasts, lat, lon)
      if (requestId !== requestIdRef.current) return
      setPredictions(predictions)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      setError(err.message || 'Failed to fetch predictions')
      setPredictions([])
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false)
        setLoadingSlow(false)
        if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
      }
    }
  }, [lat, lon, days])

  useEffect(() => {
    fetchPredictions()
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    }
  }, [fetchPredictions])

  return { predictions, loading, loadingSlow, error, refetch: fetchPredictions }
}

// Maximum number of hotspots to fetch to reduce API calls
// Prioritizes Gulf Coast locations during migration season
const MAX_HOTSPOTS_TO_FETCH = 15

export function useTopPredictions(date, limit = 10) {
  const [predictions, setPredictions] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let ignore = false

    async function fetchAll() {
      setLoading(true)
      setError(null)

      try {
        const hotspotsToFetch = FALLOUT_HOTSPOTS.slice(0, MAX_HOTSPOTS_TO_FETCH)

        const tasks = hotspotsToFetch.map((hotspot) => async () => {
          const forecasts = await fetchWeatherForecast(hotspot.lat, hotspot.lon, 7)
          const preds = generatePredictions(forecasts, hotspot.lat, hotspot.lon)
          const pred = preds.find(p => p.prediction_date === date)
          if (!pred) return null // no forecast for that date at this site
          return {
            ...pred,
            hotspot_name: hotspot.name,
            lat: hotspot.lat,
            lon: hotspot.lon,
            state: hotspot.state,
            description: hotspot.description
          }
        })

        const settled = await fetchInBatches(tasks)

        let fulfilled = settled
          .filter(r => r.status === 'fulfilled')
          .map(r => r.value)

        // Retry failed requests once
        const failedIndices = settled
          .map((r, i) => r.status === 'rejected' ? i : null)
          .filter(i => i !== null)

        if (failedIndices.length > 0 && fulfilled.length > 0) {
          const retrySettled = await Promise.allSettled(
            failedIndices.map(i => tasks[i]())
          )
          fulfilled.push(
            ...retrySettled.filter(r => r.status === 'fulfilled').map(r => r.value)
          )
        }

        if (fulfilled.length === 0) {
          throw new Error('All weather requests failed')
        }

        const sorted = fulfilled
          .filter(Boolean)
          .sort((a, b) => b.overall_score - a.overall_score)
          .slice(0, limit)

        if (!ignore) setPredictions(sorted)
      } catch (err) {
        if (ignore) return
        setError(err.message || 'Failed to fetch top predictions')
        setPredictions([])
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    fetchAll()
    return () => { ignore = true }
  }, [date, limit])

  return { predictions, loading, error }
}
