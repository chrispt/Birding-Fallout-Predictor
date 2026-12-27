import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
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

// Larger than the default batch so ranking every site stays quick. The whole
// list is still well inside Open-Meteo's free per-minute limit.
const RANKING_BATCH_SIZE = 10

// Ranks every known site for one date. Each site is fetched once and all of its
// forecast days are kept, so changing the date makes no new requests.
export function useTopPredictions(date, limit = 10) {
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let ignore = false

    async function fetchAll() {
      setLoading(true)
      setError(null)

      try {
        const tasks = FALLOUT_HOTSPOTS.map((hotspot) => async () => {
          const forecasts = await fetchWeatherForecast(hotspot.lat, hotspot.lon, 7)
          return { hotspot, predictions: generatePredictions(forecasts, hotspot.lat, hotspot.lon) }
        })

        const settled = await fetchInBatches(tasks, RANKING_BATCH_SIZE)
        const fulfilled = settled.filter(r => r.status === 'fulfilled').map(r => r.value)

        // Retry failed requests once, unless everything failed
        const failed = tasks.filter((_, i) => settled[i].status === 'rejected')
        if (failed.length > 0 && fulfilled.length > 0) {
          const retried = await fetchInBatches(failed, RANKING_BATCH_SIZE)
          fulfilled.push(...retried.filter(r => r.status === 'fulfilled').map(r => r.value))
        }

        if (fulfilled.length === 0) {
          throw new Error('All weather requests failed')
        }

        if (!ignore) setSites(fulfilled)
      } catch (err) {
        if (ignore) return
        setError(err.message || 'Failed to fetch top predictions')
        setSites([])
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    fetchAll()
    return () => { ignore = true }
  }, [])

  const { predictions, rankedCount } = useMemo(() => {
    const forDate = sites.flatMap(({ hotspot, predictions }) => {
      const pred = predictions.find(p => p.prediction_date === date)
      if (!pred) return [] // no forecast for that date at this site
      return [{
        ...pred,
        hotspot_name: hotspot.name,
        lat: hotspot.lat,
        lon: hotspot.lon,
        state: hotspot.state,
        description: hotspot.description
      }]
    })
    forDate.sort((a, b) => b.overall_score - a.overall_score)
    return { predictions: forDate.slice(0, limit), rankedCount: forDate.length }
  }, [sites, date, limit])

  return { predictions, loading, error, rankedCount, totalCount: FALLOUT_HOTSPOTS.length }
}
