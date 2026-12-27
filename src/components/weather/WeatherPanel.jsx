import { formatTemp, formatWind, formatPressure, getPressureTrend, getWeatherDescription } from '../../utils/formatting'

function WeatherPanel({ weather, loading, error, onRetry }) {
  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-4 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
        <div className="h-8 bg-gray-200 rounded w-1/2"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 text-red-700 rounded-lg shadow p-4 text-sm" role="alert">
        <p>Weather unavailable: {error}</p>
        <button
          onClick={onRetry}
          className="mt-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg transition-colors font-medium"
        >
          Retry weather
        </button>
      </div>
    )
  }

  if (!weather) {
    return (
      <div className="bg-white rounded-lg shadow p-4 text-gray-500 text-center">
        Select a location to see weather
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-3">Current Conditions</h3>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <span className="text-sm text-gray-500">Temperature</span>
          <p className="text-2xl font-bold text-gray-800">
            {formatTemp(weather.temperature_2m)}
          </p>
          <p className="text-sm text-gray-500">
            Feels like {formatTemp(weather.apparent_temperature)}
          </p>
        </div>

        <div>
          <span className="text-sm text-gray-500">Wind</span>
          <p className="text-lg font-semibold text-gray-800">
            {formatWind(weather.wind_speed_10m, weather.wind_direction_10m)}
          </p>
          {weather.wind_gusts_10m && (
            <p className="text-sm text-gray-500">
              Gusts: {Math.round(weather.wind_gusts_10m * 0.621371)} mph
            </p>
          )}
        </div>

        <div>
          <span className="text-sm text-gray-500">Pressure</span>
          <p className="text-lg font-semibold text-gray-800">
            {formatPressure(weather.pressure_msl)}
          </p>
          <p className="text-sm text-gray-500">
            {getPressureTrend(weather.pressure_delta_3h)}
          </p>
        </div>

        <div>
          <span className="text-sm text-gray-500">Precipitation</span>
          <p className="text-lg font-semibold text-gray-800">
            {weather.precipitation_probability || 0}% chance
          </p>
          <p className="text-sm text-gray-500">
            {getWeatherDescription(weather.weather_code)}
          </p>
        </div>

        <div>
          <span className="text-sm text-gray-500">Cloud Cover</span>
          <p className="text-lg font-semibold text-gray-800">
            {weather.cloud_cover_total || 0}%
          </p>
        </div>

        <div>
          <span className="text-sm text-gray-500">Visibility</span>
          <p className="text-lg font-semibold text-gray-800">
            {weather.visibility_m != null ? `${(weather.visibility_m / 1609.34).toFixed(1)} mi` : '--'}
          </p>
        </div>
      </div>

      {(weather.is_frontal_passage || weather.is_post_frontal) && (
        <div className="mt-4 p-2 bg-orange-100 border border-orange-300 rounded">
          <p className="text-sm text-orange-800 font-medium">
            ⚠️ {weather.is_post_frontal ? 'Cold front passage detected' : 'Rapid pressure fall: a front may be approaching'}
          </p>
        </div>
      )}
    </div>
  )
}

export default WeatherPanel
