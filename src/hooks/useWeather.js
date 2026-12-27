import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchWeatherForecast, findNearestHour } from '../services/weatherApi'

export function useWeather(lat, lon, days = 7) {
  const [forecasts, setForecasts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const requestIdRef = useRef(0)

  const fetchWeather = useCallback(async () => {
    const requestId = ++requestIdRef.current
    if (lat == null || lon == null) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const data = await fetchWeatherForecast(lat, lon, days)
      if (requestId !== requestIdRef.current) return
      setForecasts(data)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      setError(err.message || 'Failed to fetch weather data')
      setForecasts([])
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [lat, lon, days])

  useEffect(() => {
    fetchWeather()
  }, [fetchWeather])

  return { forecasts, loading, error, refetch: fetchWeather }
}

export function useCurrentWeather(lat, lon) {
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Never carry one location's weather or error over to another
    setWeather(null)
    setError(null)
    if (lat == null || lon == null) {
      setLoading(false)
      return
    }
    let ignore = false

    async function fetch() {
      setLoading(true)
      try {
        const data = await fetchWeatherForecast(lat, lon, 1)
        if (!ignore) setWeather(findNearestHour(data))
      } catch (err) {
        if (!ignore) setError(err.message || 'Failed to fetch current weather')
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    fetch()
    return () => { ignore = true }
  }, [lat, lon, attempt])

  const refetch = useCallback(() => setAttempt(n => n + 1), [])

  return { weather, loading, error, refetch }
}
