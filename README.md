# Birding Fallout Predictor

Predict prime conditions for birding fallouts anywhere in the Lower 48 US States.

**Live Demo**: [Deployed on Vercel](https://birding-fallout-predictor.vercel.app)

## What is a Fallout?

A "fallout" occurs when migrating birds are forced to land due to adverse weather conditions. These events concentrate large numbers of birds in small areas, creating exceptional birding opportunities. Key factors include:

- **Cold fronts**: the primary driver, bringing wind shifts and precipitation
- **Headwinds**: north winds in spring, south winds in fall
- **Precipitation**: rain forces birds to land
- **Low visibility**: disorients nocturnal migrants

## Features

- **7-day predictions** for any point on the map
- **Rule-based scoring** (0-100) based on 5 weather factors
- **Interactive map** with click-to-predict
- **Top Fallout Sites** ranking across all known sites
- **Trip Planner** comparing every site day by day
- **eBird hotspot search** with your own free API key
- **Custom locations** saved in your browser

## Quick Start

```bash
npm install
npm run dev      # development server on http://localhost:5173
```

Other scripts:

```bash
npm test         # Vitest, run in the America/New_York time zone
npm run lint     # ESLint
npm run build    # production build in dist/
npm run preview  # serve the production build
```

## How It Works

The app runs entirely in the browser. There is no backend.

- **Weather** comes from the [Open-Meteo](https://open-meteo.com) forecast API (free, no key). One past day is requested so that today's 24 hour changes and cold front detection have history. Responses are cached in memory for 15 minutes.
- **Scoring** happens in `src/services/predictionEngine.js`. Every hour is scored, and a day takes the score of its highest scoring hour.
- **eBird search** calls the [eBird API](https://ebird.org/api/keygen) with a key you add on the Hotspots page. The key is stored in your browser only and is not part of the build.
- **Custom locations** and the selected location are kept in `localStorage`.

## Scoring Algorithm

| Factor | Max Points | Description |
|--------|------------|-------------|
| Front Passage | 30 | Cold front detection from pressure, temperature and wind changes |
| Wind | 20 | Headwinds opposing migration direction, and strong gusts |
| Precipitation | 19 | Rain probability and amount (4 of these points are coastal only) |
| Pressure | 7 | Low or falling barometric pressure |
| Visibility | 7 | Low visibility and low cloud |

The base score is at most 83. It is then multiplied by:

- **Season**: spring 1.0, fall 0.85, winter and summer 0.15
- **Corridor**: Gulf Coast in spring 1.2, Atlantic in fall 1.15
- **Peak migration** (April 15 to May 15, September 15 to October 31): 1.1

The result is capped at 100.

**Score Interpretation:**
- 0-20: Low, normal conditions
- 21-40: Moderate, some potential
- 41-60: Elevated, good birding conditions
- 61-80: High, strong fallout likely
- 81-100: Exceptional, major event

The weights are a rule of thumb. They have not been calibrated against observed fallouts.

### Coastal and corridor sites

Known sites carry their own `corridor` and `coastal` values in `src/services/hotspots.js`. Other map points use approximate latitude and longitude boxes, plus a simplified Pacific shoreline: a point is coastal in the west if it lies within 0.75 degrees of longitude of that line, or seaward of it.

## Project Structure

```
birding-fallout-predictor/
├── src/
│   ├── pages/          # Home, Map, Hotspots, Trip Planner, Learn
│   ├── components/
│   ├── hooks/
│   ├── services/       # Weather, eBird, scoring, browser storage
│   ├── constants/
│   └── utils/
├── tests/
├── index.html
├── package.json
├── vite.config.js
└── vercel.json
```

## Tech Stack

- React, React Router, Vite, Leaflet, Tailwind CSS
- Vitest and ESLint
- Open-Meteo and eBird APIs
- Hosted on Vercel as a static site

## Deployment

Push to GitHub and connect to Vercel for automatic deployments. No environment variables are needed.

## License

MIT
