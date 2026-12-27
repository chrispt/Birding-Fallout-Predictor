import { useState, useEffect } from 'react'
import { fetchWeatherForecast } from '../services/weatherApi'
import { generatePredictions } from '../services/predictionEngine'
import { FALLOUT_HOTSPOTS } from '../services/hotspots'
import { fetchInBatches } from '../utils/fetchInBatches'

export function useTripPlannerData() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function fetchAllPredictions() {
      setLoading(true)
      setError(null)

      try {
        // Fetch predictions for all hotspots in batches, keeping those that succeed
        const settled = await fetchInBatches(
          FALLOUT_HOTSPOTS.map((hotspot) => async () => {
            const forecasts = await fetchWeatherForecast(hotspot.lat, hotspot.lon, 7)
            const predictions = generatePredictions(forecasts, hotspot.lat, hotspot.lon)

            return {
              name: hotspot.name,
              state: hotspot.state,
              lat: hotspot.lat,
              lon: hotspot.lon,
              description: hotspot.description,
              predictions: predictions.map(p => ({
                date: p.prediction_date,
                score: p.overall_score,
                label: p.score_label,
                confidence: p.confidence,
                factors: p.factors,
                summary: p.summary,
                season: p.season
              }))
            }
          })
        )

        const hotspotsData = settled
          .filter(r => r.status === 'fulfilled')
          .map(r => r.value)

        if (hotspotsData.length === 0) {
          throw new Error('All weather requests failed')
        }

        // Columns are the site-local dates the forecasts actually cover
        const dates = [...new Set(hotspotsData.flatMap(h => h.predictions.map(p => p.date)))].sort()

        // Find best overall score. Stays null when no site scores above 0.
        let bestOverall = null
        hotspotsData.forEach(hotspot => {
          hotspot.predictions.forEach(pred => {
            if (pred.score > (bestOverall?.score ?? 0)) {
              bestOverall = {
                hotspot: hotspot.name,
                date: pred.date,
                score: pred.score
              }
            }
          })
        })

        // Find best score for each date (column max)
        const bestByDate = {}
        dates.forEach(date => {
          let best = { hotspot: '', score: 0 }
          hotspotsData.forEach(hotspot => {
            const pred = hotspot.predictions.find(p => p.date === date)
            if (pred && pred.score > best.score) {
              best = { hotspot: hotspot.name, score: pred.score }
            }
          })
          bestByDate[date] = best
        })

        // Find best score for each hotspot (row max)
        const bestByHotspot = {}
        hotspotsData.forEach(hotspot => {
          let best = { date: '', score: 0 }
          hotspot.predictions.forEach(pred => {
            if (pred.score > best.score) {
              best = { date: pred.date, score: pred.score }
            }
          })
          bestByHotspot[hotspot.name] = best
        })

        setData({
          dates,
          hotspots: hotspotsData,
          bestOverall,
          bestByDate,
          bestByHotspot
        })
      } catch (err) {
        setError(err.message || 'Failed to fetch trip planner data')
      } finally {
        setLoading(false)
      }
    }

    fetchAllPredictions()
  }, [])

  return { data, loading, error }
}
