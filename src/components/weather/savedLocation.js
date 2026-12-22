// Última cidade pesquisada, guardada só no navegador do usuário
const STORAGE_KEY = 'weather-last-location';

export const readLastLocation = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(saved?.latitude) && Number.isFinite(saved?.longitude) ? saved : null;
  } catch {
    // localStorage indisponível ou corrompido
    return null;
  }
};

export const saveLastLocation = ({ name, latitude, longitude }) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, latitude, longitude }));
  } catch {
    // Sem armazenamento (aba anônima, cota): a busca funciona igual, só não é lembrada
  }
};

// 'granted' | 'denied' | 'prompt'. Navegadores sem a Permissions API contam como "ainda não respondeu"
export const getLocationPermission = async () => {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'prompt';
  }
};
