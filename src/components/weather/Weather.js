import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import LocationSearch from './LocationSearch';
import WeatherBackground from './WeatherBackground';
import { getSkyScene, SCENE_TYPES } from './weatherUtils';
import { getLocationPermission, readLastLocation, saveLastLocation } from './savedLocation';
import CurrentWeather from './CurrentWeather';
import WeatherForecast from './WeatherForecast';
import LightningMap from './LightningMap';
import './Weather.css';

const Weather = () => {
  const [weatherData, setWeatherData] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Número do pedido mais recente: uma resposta atrasada não pode trocar a cidade escolhida depois dela
  const requestRef = useRef(0);

  // Buscar dados climáticos da API Open-Meteo. keepContent mantém a cidade atual na tela até a nova chegar
  const fetchWeatherData = useCallback(async (latitude, longitude, locationName = '', { keepContent = false } = {}) => {
    const request = ++requestRef.current;
    if (!keepContent) setLoading(true);
    setError(null);
    
    try {
      const baseUrl = 'https://api.open-meteo.com/v1/forecast';
      const params = new URLSearchParams({
        latitude: latitude,
        longitude: longitude,
        current: [
          'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
          'is_day', 'precipitation', 'rain', 'snowfall', 'weather_code',
          'cloud_cover', 'pressure_msl', 'surface_pressure', 'wind_speed_10m', 
          'wind_direction_10m', 'wind_gusts_10m'
        ].join(','),
        hourly: [
          'temperature_2m', 'relative_humidity_2m', 'precipitation_probability',
          'precipitation', 'weather_code', 'wind_speed_10m', 'wind_direction_10m',
          'visibility', 'uv_index', 'is_day'
        ].join(','),
        daily: [
          'weather_code', 'temperature_2m_max', 'temperature_2m_min',
          'apparent_temperature_max', 'apparent_temperature_min',
          'precipitation_sum', 'rain_sum', 'snowfall_sum', 
          'precipitation_hours', 'precipitation_probability_max',
          'wind_speed_10m_max', 'wind_gusts_10m_max', 'wind_direction_10m_dominant',
          'sunrise', 'sunset', 'daylight_duration', 'sunshine_duration',
          'uv_index_max'
        ].join(','),
        timezone: 'auto',
        forecast_days: 16,
        past_days: 1
      });

      const response = await fetch(`${baseUrl}?${params}`);
      
      if (!response.ok) {
        throw new Error(`Erro na API: ${response.status}`);
      }
      
      const data = await response.json();
      if (request !== requestRef.current) return;
      
      setWeatherData({
        ...data,
        location: { name: locationName, latitude, longitude }
      });
      
      setForecastData(data.daily);
      
    } catch (err) {
      console.error('Erro ao buscar dados climáticos:', err);
      if (request === requestRef.current) setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  // Obter localização atual do usuário.
  // fallback: cidade usada se a localização falhar.
  // background: já há uma cidade na tela, então só troca se der certo e não mostra erro.
  const getCurrentLocation = useCallback(({ fallback = null, background = false } = {}) => {
    const request = background ? requestRef.current : ++requestRef.current;
    const isStale = () => request !== requestRef.current;

    const handleFailure = (message) => {
      if (isStale() || background) return;
      if (fallback) {
        fetchWeatherData(fallback.latitude, fallback.longitude, fallback.name);
        return;
      }
      setError(message);
      setLoading(false);
    };

    if (!navigator.geolocation) {
      handleFailure('Geolocalização não é suportada neste navegador');
      return;
    }

    if (!background) setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (isStale()) return;
        const { latitude, longitude } = position.coords;
        let cityName = 'Localização Atual';

        // Buscar nome da cidade usando reverse geocoding
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&accept-language=pt-BR`
          );
          const data = await response.json();

          // Extrair nome da cidade
          cityName = data.address?.city ||
                     data.address?.town ||
                     data.address?.village ||
                     data.address?.municipality ||
                     data.address?.state ||
                     cityName;
        } catch (err) {
          console.error('Erro ao buscar nome da cidade:', err);
        }

        if (!isStale()) fetchWeatherData(latitude, longitude, cityName, { keepContent: background });
      },
      (err) => {
        console.error('Erro ao obter localização:', err);
        handleFailure('Não foi possível obter sua localização');
      },
      // Sem limite de tempo, um GPS que não responde deixaria a página carregando para sempre
      { timeout: 10000, maximumAge: 300000 }
    );
  }, [fetchWeatherData]);

  // Localização atual quando permitida; sem permissão, a última cidade pesquisada
  const loadInitialLocation = useCallback(async () => {
    const last = readLastLocation();
    if (!last) {
      getCurrentLocation();
      return;
    }

    setLoading(true);
    const request = requestRef.current;
    const permission = await getLocationPermission();
    if (request !== requestRef.current) return;

    if (permission === 'granted') {
      getCurrentLocation({ fallback: last });
      return;
    }

    fetchWeatherData(last.latitude, last.longitude, last.name);
    // Ainda não respondeu ao pedido: mostra a última cidade e troca pela atual se a pessoa permitir
    if (permission === 'prompt') getCurrentLocation({ background: true });
  }, [fetchWeatherData, getCurrentLocation]);

  useEffect(() => {
    loadInitialLocation();
  }, [loadInitialLocation]);

  const handleLocationSelect = (location) => {
    saveLastLocation(location);
    fetchWeatherData(location.latitude, location.longitude, location.name);
  };

  // Cena do fundo animado. Permite forçar via URL para testes: #/weather?sky=storm&night=1
  const [searchParams] = useSearchParams();
  const skyOverride = searchParams.get('sky');
  const nightOverride = searchParams.get('night');
  const current = weatherData?.current;

  const skyScene = useMemo(() => {
    const base = current
      ? getSkyScene(current.weather_code, current.is_day === 1)
      : { type: 'partly', isDay: true, intensity: 0.3 };
    const type = SCENE_TYPES.includes(skyOverride) ? skyOverride : base.type;
    const isDay = nightOverride !== null ? nightOverride !== '1' : base.isDay;
    const intensity = type === base.type ? base.intensity : 1;
    return { type, isDay, intensity };
  }, [current, skyOverride, nightOverride]);

  return (
    <div className={`weather-container sky-${skyScene.type} ${skyScene.isDay ? 'is-day' : 'is-night'}`}>
      <WeatherBackground
        scene={skyScene}
        wind={current?.wind_speed_10m ?? 0}
        windDirection={current?.wind_direction_10m ?? 0}
        temperature={current?.temperature_2m ?? null}
      />

      <div className="weather-inner">
        <div className="weather-header">
          <h1>🌤️ Previsão do Tempo</h1>
          <p>Dados climáticos em tempo real e previsão estendida</p>
        </div>

        <LocationSearch
          onLocationSelect={handleLocationSelect}
          onUseCurrentLocation={() => getCurrentLocation()}
        />

        {loading && (
          <div className="weather-loading">
            <div className="loading-spinner"></div>
            <p>Carregando dados climáticos...</p>
          </div>
        )}

        {error && (
          <div className="weather-error">
            <p>❌ {error}</p>
            <button onClick={loadInitialLocation} className="retry-button">
              Tentar Novamente
            </button>
          </div>
        )}

        {weatherData && !loading && (
          <div className="weather-content">
            <div className="weather-left">
              <CurrentWeather data={weatherData} />
            </div>
            <div className="weather-right">
              <LightningMap
                latitude={weatherData.location.latitude}
                longitude={weatherData.location.longitude}
                locationName={weatherData.location.name}
              />
              <WeatherForecast data={forecastData} hourly={weatherData.hourly} now={weatherData.current.time} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Weather;