import React from 'react';
import HourlyChart from './HourlyChart';
import Modal from './Modal';
import { Meter, Tile, clock, formatDuration, round } from './CurrentWeather';
import { getUvLevel, getWeatherDescription, getWeatherIcon, getWindDirection, toHourlyPoint } from './weatherUtils';
import './DayDetails.css';

const hasValue = (v) => v !== null && v !== undefined;
const degrees = (v) => (hasValue(v) ? `${Math.round(v)}°` : '--');

const DayDetails = ({ daily, hourly, index, now, title, onClose }) => {
  const day = daily.time[index];
  const value = (key) => daily[key]?.[index] ?? null;

  // Horas do dia escolhido. Os últimos dias da previsão podem vir com horas vazias
  const hourIndexes = (hourly?.time ?? [])
    .map((time, i) => (time.startsWith(day) && hasValue(hourly.temperature_2m[i]) ? i : -1))
    .filter((i) => i >= 0);
  const hourlyValues = (key) => hourIndexes.map((i) => hourly[key]?.[i]).filter(hasValue);

  const points = hourIndexes.map((i) => toHourlyPoint(hourly, i));
  const nowIndex = points.findIndex((p) => p.time === `${now.slice(0, 13)}:00`);

  const code = value('weather_code');
  const chance = value('precipitation_probability_max') ?? 0;
  const rainMm = value('precipitation_sum') ?? 0;
  const snowCm = value('snowfall_sum') ?? 0;
  const rainHours = value('precipitation_hours') ?? 0;
  const rainiest = points.reduce((best, p) => ((p.precipitation ?? 0) > (best?.precipitation ?? 0) ? p : best), null);

  const uvMax = value('uv_index_max');
  const uv = getUvLevel(uvMax);
  const windDirection = value('wind_direction_10m_dominant');

  const humidity = hourlyValues('relative_humidity_2m');
  const averageHumidity = humidity.length ? Math.round(humidity.reduce((sum, v) => sum + v, 0) / humidity.length) : null;
  const visibility = hourlyValues('visibility');
  const minVisibilityKm = visibility.length ? Math.min(...visibility) / 1000 : null;

  // Perto dos polos há dias sem nascer ou sem pôr do sol, e a API devolve 00:00 nos dois
  const daylight = value('daylight_duration');
  const hasSunrise = daylight > 0 && daylight < 86400;
  const sunshine = value('sunshine_duration');

  return (
    <Modal title={title} onClose={onClose}>
      <div className="dd-hero">
        <span className="dd-icon">{getWeatherIcon(code)}</span>
        <div className="dd-summary">
          <strong>{getWeatherDescription(code)}</strong>
          <span>
            Sensação de {degrees(value('apparent_temperature_min'))} a {degrees(value('apparent_temperature_max'))}
          </span>
        </div>
        <div className="dd-temps">
          <span className="cw-hi">↑ {degrees(value('temperature_2m_max'))}</span>
          <span className="cw-lo">↓ {degrees(value('temperature_2m_min'))}</span>
        </div>
      </div>

      {points.length > 1 && (
        <div className="hourly-chart-container dd-chart">
          <div className="hourly-chart-header">
            <h4>Hora a hora</h4>
            <span className="hourly-chart-hint">Passe o mouse ou toque no gráfico</span>
          </div>
          <HourlyChart data={points} nowIndex={nowIndex} />
        </div>
      )}

      <div className="cw-tiles">
        <Tile
          icon={snowCm > 0 ? '❄️' : '🌧️'}
          label={snowCm > 0 ? 'Neve' : 'Chuva'}
          value={chance}
          unit="%"
          sub={
            snowCm > 0
              ? `${round(snowCm, 1)} cm previstos`
              : rainMm > 0
                ? `${round(rainMm, 1)} mm em ${Math.round(rainHours)}h`
                : 'Sem volume previsto'
          }
        >
          <Meter value={chance} color="#2563eb" />
          {rainiest && <div className="cw-tile-note">Maior chance às {clock(rainiest.time)}</div>}
        </Tile>

        <Tile
          icon="🌬️"
          label="Vento"
          value={round(value('wind_speed_10m_max')) ?? '--'}
          unit="km/h"
          sub={`Rajadas de ${round(value('wind_gusts_10m_max')) ?? '--'} km/h`}
        >
          {hasValue(windDirection) && (
            <div className="cw-compass">
              <span className="cw-compass-arrow" style={{ transform: `rotate(${windDirection + 180}deg)` }}>↑</span>
              Vindo de {getWindDirection(windDirection)}
            </div>
          )}
        </Tile>

        <Tile icon="☀️" label="Índice UV" value={round(uvMax, 1) ?? '--'} sub={`Máximo do dia · ${uv.label}`}>
          <Meter
            value={uvMax ?? 0}
            max={11}
            gradient="linear-gradient(90deg, #16a34a, #ca8a04, #ea580c, #dc2626, #7c3aed)"
          />
        </Tile>

        <Tile
          icon="💧"
          label="Umidade"
          value={averageHumidity ?? '--'}
          unit="%"
          sub={humidity.length ? `Varia de ${Math.min(...humidity)}% a ${Math.max(...humidity)}%` : null}
        >
          <Meter value={averageHumidity ?? 0} color="#3b82f6" />
        </Tile>

        <Tile
          icon="🌅"
          label="Nascer do sol"
          value={hasSunrise ? clock(value('sunrise')) : '--'}
          sub={hasSunrise ? `Pôr do sol às ${clock(value('sunset'))}` : daylight > 0 ? 'O sol não se põe' : 'O sol não nasce'}
        >
          {hasSunrise && <div className="cw-tile-note">{formatDuration(daylight)} de luz do dia</div>}
        </Tile>

        <Tile icon="🌤️" label="Tempo de sol" value={formatDuration(sunshine) ?? '0h00'} sub="Céu aberto previsto">
          <Meter value={sunshine ?? 0} max={daylight || 1} color="#f59e0b" />
        </Tile>

        {minVisibilityKm !== null && (
          <Tile
            icon="👁️"
            label="Visibilidade"
            value={round(minVisibilityKm, minVisibilityKm < 10 ? 1 : 0)}
            unit="km"
            sub="Mínima do dia"
          />
        )}
      </div>
    </Modal>
  );
};

export default DayDetails;
