import React, { useEffect, useRef, useState } from 'react';
import { loadLeaflet } from './WeatherMap';
import { MAX_WINDOW_MINUTES, getBatches, isCovered, summarizeNearby, syncLightning } from './lightningData';
import './LightningMap.css';

const WINDOW_OPTIONS = [5, 10, MAX_WINDOW_MINUTES];
const REFRESH_MS = 20000;
const PROGRESS_RENDER_MS = 300;
const NEARBY_KM = 100;

// Do mais recente para o mais antigo
const AGE_COLORS = ['#ffe600', '#ff9500', '#d6301f'];

const BOLT_SIZE = 16;
const BOLT_PATH = [[9.5, 1], [3.5, 9], [7.2, 9], [5.5, 15], [12.5, 6.5], [8.6, 6.5], [11, 1]];

const createBoltSprite = (color, scale) => {
  const sprite = document.createElement('canvas');
  sprite.width = BOLT_SIZE * scale;
  sprite.height = BOLT_SIZE * scale;
  const ctx = sprite.getContext('2d');
  ctx.scale(scale, scale);
  ctx.beginPath();
  BOLT_PATH.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#2d3436';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  return sprite;
};

// Uma tempestade passa de 10 mil raios em 10 min: tudo vai em um único canvas, em vez de um marcador por raio
const createBoltLayer = (L) => {
  const BoltLayer = L.Layer.extend({
    onAdd(map) {
      this._scale = Math.min(window.devicePixelRatio || 1, 2);
      this._sprites = AGE_COLORS.map((color) => createBoltSprite(color, this._scale));
      this._canvas = L.DomUtil.create('canvas', 'lightning-canvas leaflet-zoom-hide', map.getPanes().overlayPane);
      map.on('moveend zoomend resize', this.redraw, this);
      this.redraw();
    },

    onRemove(map) {
      map.off('moveend zoomend resize', this.redraw, this);
      this._canvas.remove();
    },

    setData(batches, windowMinutes) {
      this._batches = batches;
      this._windowMs = windowMinutes * 60000;
      this.redraw();
    },

    redraw() {
      if (!this._map) return;
      const map = this._map;
      const canvas = this._canvas;

      // Margem em volta da área visível para o mapa não ficar sem raios enquanto é arrastado
      const size = map.getSize();
      const margin = size.multiplyBy(0.25).round();
      const full = size.add(margin.multiplyBy(2));
      canvas.width = full.x * this._scale;
      canvas.height = full.y * this._scale;
      canvas.style.width = `${full.x}px`;
      canvas.style.height = `${full.y}px`;
      L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint(margin.multiplyBy(-1)));

      if (!this._batches) return;
      const ctx = canvas.getContext('2d');
      ctx.scale(this._scale, this._scale);
      const now = Date.now();

      this._batches.forEach(({ time, lats, lons }) => {
        const age = Math.max(0, (now - time) / this._windowMs);
        const sprite = this._sprites[Math.min(AGE_COLORS.length - 1, Math.floor(age * AGE_COLORS.length))];
        for (let i = 0; i < lats.length; i++) {
          const point = map.latLngToContainerPoint([lats[i], lons[i]]);
          const x = point.x + margin.x;
          const y = point.y + margin.y;
          if (x > -BOLT_SIZE && y > -BOLT_SIZE && x < full.x + BOLT_SIZE && y < full.y + BOLT_SIZE) {
            ctx.drawImage(sprite, x - BOLT_SIZE / 2, y - BOLT_SIZE / 2, BOLT_SIZE, BOLT_SIZE);
          }
        }
      });
    }
  });
  return new BoltLayer();
};

const formatNumber = (n) => Math.round(n).toLocaleString('pt-BR');

const LightningMap = ({ latitude, longitude, locationName }) => {
  const sectionRef = useRef(null);
  const mapRef = useRef(null);
  const [boltLayer, setBoltLayer] = useState(null);
  const [windowMinutes, setWindowMinutes] = useState(WINDOW_OPTIONS[0]);
  const [isActive, setIsActive] = useState(false);
  // false até o intervalo escolhido estar completo: antes disso não dá para afirmar que não há raios
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const covered = isCovered(latitude, longitude);

  // Só baixa dados com a seção na tela e a aba em primeiro plano
  useEffect(() => {
    let onScreen = false;
    const update = () => setIsActive(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    }, { rootMargin: '200px' });
    observer.observe(sectionRef.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    let map = null;
    let resizeTimer = null;
    let cancelled = false;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapRef.current) return;

        map = L.map(mapRef.current).setView([latitude, longitude], 6);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors | Raios: NOAA GOES-19 (GLM)',
          maxZoom: 19
        }).addTo(map);

        const layer = createBoltLayer(L).addTo(map);

        L.marker([latitude, longitude], {
          icon: L.divIcon({
            className: 'custom-marker',
            html: '<div class="marker-pin">📍</div>',
            iconSize: [40, 40],
            iconAnchor: [20, 40]
          }),
          title: locationName,
          interactive: false
        }).addTo(map);

        setBoltLayer(layer);

        // Ajustar tamanho do mapa depois da animação de entrada do card
        resizeTimer = setTimeout(() => {
          if (map) map.invalidateSize();
        }, 800);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError('Não foi possível carregar o mapa');
      });

    return () => {
      cancelled = true;
      clearTimeout(resizeTimer);
      setBoltLayer(null);
      if (map) {
        map.stop();
        map.remove();
        map = null;
      }
    };
  }, [latitude, longitude, locationName]);

  useEffect(() => {
    if (!boltLayer || !isActive || !covered) return undefined;

    const controller = new AbortController();
    let timer = null;
    let lastRender = 0;

    const render = () => {
      if (controller.signal.aborted) return;
      lastRender = Date.now();
      const batches = getBatches(windowMinutes);
      boltLayer.setData(batches, windowMinutes);
      if (batches.length === 0) {
        setSummary(null);
        return;
      }
      setSummary({
        ...summarizeNearby(batches, latitude, longitude, NEARBY_KM),
        updatedAt: batches[batches.length - 1].time
      });
    };

    const renderProgress = () => {
      if (Date.now() - lastRender >= PROGRESS_RENDER_MS) render();
    };

    const refresh = async () => {
      try {
        await syncLightning(windowMinutes, { signal: controller.signal, onProgress: renderProgress });
        if (controller.signal.aborted) return;
        setError(null);
        setIsComplete(true);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Erro ao buscar raios:', err);
        setError('Não foi possível atualizar os raios agora');
      }
      render();
      timer = setTimeout(refresh, REFRESH_MS);
    };

    setIsComplete(false);
    render();
    refresh();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [boltLayer, isActive, covered, windowMinutes, latitude, longitude]);

  const renderSummary = () => {
    if (!covered) return <p>🛰️ O satélite só detecta raios nas Américas. {locationName} está fora da cobertura.</p>;
    if (!summary || (summary.count === 0 && !isComplete)) {
      return <p>{error ? `❌ ${error}` : 'Buscando raios...'}</p>;
    }

    const { count, nearestKm, updatedAt } = summary;
    const time = new Date(updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return (
      <>
        <p>
          {count > 0
            ? `⚡ ${formatNumber(count)} ${count === 1 ? 'raio' : 'raios'} a até ${NEARBY_KM} km de ${locationName}`
            : `Nenhum raio detectado a até ${NEARBY_KM} km de ${locationName}`}
        </p>
        <p className="coordinates">
          {nearestKm !== null && `Mais próximo: ${formatNumber(nearestKm)} km · `}
          {isComplete ? `Dados até ${time}` : 'Carregando...'} · Posição aproximada (~10 km)
        </p>
        {error && <p className="coordinates">❌ {error}</p>}
      </>
    );
  };

  return (
    <section ref={sectionRef} className="weather-map lightning-map">
      <h3>⚡ Mapa de Raios</h3>

      <div className="lightning-toolbar">
        <div className="lightning-windows" role="group" aria-label="Intervalo de tempo">
          {WINDOW_OPTIONS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-pressed={minutes === windowMinutes}
              onClick={() => setWindowMinutes(minutes)}
            >
              {minutes} min
            </button>
          ))}
        </div>
        <div className="lightning-legend">
          <span>Agora</span>
          {AGE_COLORS.map((color) => (
            <i key={color} style={{ background: color }} />
          ))}
          <span>Há {windowMinutes} min</span>
        </div>
      </div>

      <div ref={mapRef} className="map-container"></div>
      <div className="map-info">{renderSummary()}</div>
    </section>
  );
};

export default LightningMap;
