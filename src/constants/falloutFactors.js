// Centralized configuration for fallout prediction factors
// Used by factor breakdown displays, detail popups and the Learn page.
// maxScore is the most the prediction engine can actually award for each factor.

export const FALLOUT_FACTORS = [
  { key: 'front', label: 'Front Passage', maxScore: 30 },
  { key: 'wind', label: 'Wind', maxScore: 20 },
  { key: 'precipitation', label: 'Precipitation', maxScore: 19 },
  { key: 'pressure', label: 'Pressure', maxScore: 7 },
  { key: 'visibility', label: 'Visibility', maxScore: 7 }
]

// Helper to get max score for a specific factor
export function getFactorMaxScore(factorKey) {
  const factor = FALLOUT_FACTORS.find(f => f.key === factorKey)
  return factor?.maxScore ?? 30
}

// Highest possible base score, before corridor, season and peak multipliers
export const MAX_BASE_SCORE = FALLOUT_FACTORS.reduce((sum, f) => sum + f.maxScore, 0)
