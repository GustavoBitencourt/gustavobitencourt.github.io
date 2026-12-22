// Raios em tempo quase real do sensor GLM do satélite GOES-19 (NOAA, dados públicos).
// A NOAA publica um arquivo NetCDF4 a cada 20 s, com ~20 s de atraso, em um bucket com CORS liberado.
// https://registry.opendata.aws/noaa-goes/

const BUCKET_URL = 'https://noaa-goes19.s3.amazonaws.com/';
const PRODUCT = 'GLM-L2-LCFA';
const PARALLEL_DOWNLOADS = 6;

export const MAX_WINDOW_MINUTES = 20;

// jsfive lê NetCDF4/HDF5 no navegador. Carregado sob demanda para não pesar no bundle.
let hdf5Promise = null;
const loadHdf5 = () => {
  if (window.hdf5) return Promise.resolve(window.hdf5);
  if (!hdf5Promise) {
    hdf5Promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/jsfive@0.4.2/dist/browser/hdf5.js';
      script.integrity = 'sha384-M0hmkiQsDO8tkc8Xh7H1lbD7ZXvL/xkRU9NzJ6+ciF76taMct3BjZEE5ub90LxSD';
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve(window.hdf5);
      script.onerror = () => {
        hdf5Promise = null;
        script.remove();
        reject(new Error('Falha ao carregar o leitor de NetCDF'));
      };
      document.body.appendChild(script);
    });
  }
  return hdf5Promise;
};

const pad = (n, size = 2) => String(n).padStart(size, '0');

// Os nomes dos arquivos são ordenáveis por data: .../AAAA/DDD/HH/..._sAAAADDDHHMMSS (DDD = dia do ano, UTC)
const keyForTime = (ms) => {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const dayOfYear = pad((Date.UTC(year, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(year, 0, 0)) / 86400000, 3);
  const hour = pad(d.getUTCHours());
  const time = `${hour}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `${PRODUCT}/${year}/${dayOfYear}/${hour}/OR_${PRODUCT}_G19_s${year}${dayOfYear}${time}`;
};

const timeFromKey = (key) => {
  const match = key.match(/_s(\d{4})(\d{3})(\d{2})(\d{2})(\d{2})/);
  if (!match) return null;
  const [year, dayOfYear, hour, minute, second] = match.slice(1).map(Number);
  return Date.UTC(year, 0, dayOfYear, hour, minute, second);
};

const listKeysSince = async (ms, signal) => {
  const params = new URLSearchParams({
    'list-type': '2',
    prefix: `${PRODUCT}/`,
    'start-after': keyForTime(ms)
  });
  const response = await fetch(`${BUCKET_URL}?${params}`, { signal });
  if (!response.ok) throw new Error(`Erro ao listar raios: ${response.status}`);
  const xml = new DOMParser().parseFromString(await response.text(), 'text/xml');
  return Array.from(xml.getElementsByTagName('Key'), (node) => node.textContent);
};

// key -> { time, lats, lons }. Fica no módulo para não baixar de novo ao trocar de cidade ou de intervalo.
const cache = new Map();

const loadFile = async (hdf5, key, signal) => {
  const response = await fetch(BUCKET_URL + key, { signal });
  if (!response.ok) throw new Error(`Erro ao baixar raios: ${response.status}`);
  const file = new hdf5.File(await response.arrayBuffer(), key);
  cache.set(key, {
    time: timeFromKey(key),
    lats: file.get('flash_lat').value,
    lons: file.get('flash_lon').value
  });
};

const pruneCache = (now) => {
  cache.forEach((batch, key) => {
    if (batch.time < now - MAX_WINDOW_MINUTES * 60000) cache.delete(key);
  });
};

// Lotes já baixados dentro do intervalo, do mais antigo para o mais recente
export const getBatches = (windowMinutes, now = Date.now()) =>
  Array.from(cache.values())
    .filter((batch) => batch.time >= now - windowMinutes * 60000)
    .sort((a, b) => a.time - b.time);

/**
 * Baixa os arquivos que faltam no intervalo, dos mais recentes para os mais antigos.
 * onProgress é chamado a cada arquivo lido, para o mapa ir preenchendo aos poucos.
 */
export const syncLightning = async (windowMinutes, { signal, onProgress }) => {
  const now = Date.now();
  pruneCache(now);

  const [hdf5, keys] = await Promise.all([loadHdf5(), listKeysSince(now - windowMinutes * 60000, signal)]);
  if (keys.length === 0) throw new Error('Nenhum dado recente do satélite');

  const pending = keys.filter((key) => !cache.has(key)).reverse();
  let failures = 0;

  const worker = async () => {
    while (pending.length > 0) {
      const key = pending.shift();
      try {
        await loadFile(hdf5, key, signal);
        onProgress();
      } catch (err) {
        if (signal.aborted) throw err;
        // Um arquivo com problema não derruba os outros; ele é tentado de novo na próxima atualização
        failures += 1;
        console.error('Erro ao ler arquivo de raios:', key, err);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker));

  // Com arquivos faltando a contagem fica incompleta, então quem chamou precisa saber
  if (failures > 0) throw new Error(`${failures} arquivo(s) de raios não puderam ser lidos`);
};

const toRad = (deg) => (deg * Math.PI) / 180;

const distanceKm = (lat1, lon1, lat2, lon2) => {
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
};

export const summarizeNearby = (batches, latitude, longitude, radiusKm) => {
  let count = 0;
  let nearestKm = Infinity;
  batches.forEach(({ lats, lons }) => {
    for (let i = 0; i < lats.length; i++) {
      const km = distanceKm(latitude, longitude, lats[i], lons[i]);
      if (km <= radiusKm) count += 1;
      if (km < nearestKm) nearestKm = km;
    }
  });
  return { count, nearestKm: Number.isFinite(nearestKm) ? nearestKm : null };
};

// O GOES-19 fica parado sobre 0°, 75,2°O e o GLM enxerga até ~58° desse ponto (as Américas)
const GLM_REACH_KM = (58 / 360) * 40030;
export const isCovered = (latitude, longitude) => distanceKm(0, -75.2, latitude, longitude) <= GLM_REACH_KM;
