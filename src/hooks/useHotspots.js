import { useState, useCallback, useRef, useMemo } from 'react'
import { FALLOUT_HOTSPOTS, getHotspotsByRegion, getHotspotsByState, getRegions, getStates } from '../services/hotspots'
import { fetchNearbyHotspots, fetchRegionHotspots, isEbirdConfigured, US_STATES } from '../services/ebirdApi'
import { getCustomLocations, addCustomLocation, deleteCustomLocation } from '../services/customLocations'

export function useHotspots(options = {}) {
  const { includeCustom = true, includeEbird = false, region = 'all', state = 'all' } = options

  const [customLocations, setCustomLocations] = useState(() => (includeCustom ? getCustomLocations() : []))
  const [ebirdHotspots, setEbirdHotspots] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  // Identifies the latest eBird search so older responses are ignored
  const searchIdRef = useRef(0)

  // Combine all sources, always from the current custom locations
  const hotspots = useMemo(() => {
    let filtered = FALLOUT_HOTSPOTS
    if (region !== 'all') {
      filtered = getHotspotsByRegion(region)
    } else if (state !== 'all') {
      filtered = getHotspotsByState(state)
    }

    return [
      ...filtered.map(h => ({ ...h, source: 'static' })),
      ...(includeCustom ? customLocations : []),
      ...(includeEbird ? ebirdHotspots : [])
    ]
  }, [region, state, includeCustom, includeEbird, customLocations, ebirdHotspots])

  // Refresh custom locations
  const refreshCustomLocations = useCallback(() => {
    setCustomLocations(getCustomLocations())
  }, [])

  // Add a custom location. Throws if it cannot be saved.
  const addLocation = useCallback((location) => {
    const newLoc = addCustomLocation(location)
    refreshCustomLocations()
    return newLoc
  }, [refreshCustomLocations])

  // Remove a custom location. Throws if the change cannot be saved.
  const removeLocation = useCallback((id) => {
    deleteCustomLocation(id)
    refreshCustomLocations()
  }, [refreshCustomLocations])

  // Search eBird hotspots near a location
  const searchNearby = useCallback(async (lat, lon, distKm = 50) => {
    if (!isEbirdConfigured()) {
      setError('eBird API not configured')
      return []
    }

    const searchId = ++searchIdRef.current
    setLoading(true)
    setError(null)

    try {
      const results = await fetchNearbyHotspots(lat, lon, distKm)
      if (searchId === searchIdRef.current) setEbirdHotspots(results)
      return results
    } catch (err) {
      if (searchId === searchIdRef.current) setError(err.message)
      return []
    } finally {
      if (searchId === searchIdRef.current) setLoading(false)
    }
  }, [])

  // Search eBird hotspots by state/region
  const searchByRegion = useCallback(async (regionCode) => {
    if (!isEbirdConfigured()) {
      setError('eBird API not configured')
      return []
    }

    const searchId = ++searchIdRef.current
    setLoading(true)
    setError(null)

    try {
      const results = await fetchRegionHotspots(regionCode)
      if (searchId === searchIdRef.current) setEbirdHotspots(results)
      return results
    } catch (err) {
      if (searchId === searchIdRef.current) setError(err.message)
      return []
    } finally {
      if (searchId === searchIdRef.current) setLoading(false)
    }
  }, [])

  // Clear eBird results
  const clearEbirdResults = useCallback(() => {
    searchIdRef.current++
    setLoading(false)
    setError(null)
    setEbirdHotspots([])
  }, [])

  return {
    hotspots,
    customLocations,
    ebirdHotspots,
    loading,
    error,
    addLocation,
    removeLocation,
    searchNearby,
    searchByRegion,
    clearEbirdResults,
    refreshCustomLocations,
    isEbirdConfigured: isEbirdConfigured(),
    regions: getRegions(),
    states: getStates(),
    usStates: US_STATES
  }
}
