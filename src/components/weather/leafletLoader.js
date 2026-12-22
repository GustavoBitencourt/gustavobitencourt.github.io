// Carrega o Leaflet uma única vez (evita scripts duplicados no StrictMode / remontagens)
let leafletPromise = null;

export const loadLeaflet = () => {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletPromise) {
    leafletPromise = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);

      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      // Com CORS, erros do Leaflet mostram a mensagem real em vez de "Script error."
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve(window.L);
      script.onerror = () => {
        leafletPromise = null;
        reject(new Error('Falha ao carregar o Leaflet'));
      };
      document.body.appendChild(script);
    });
  }
  return leafletPromise;
};
