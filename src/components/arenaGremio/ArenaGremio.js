import React, { useEffect, useRef } from 'react';
import './ArenaGremio.css';

// Página própria (Three.js puro) em public/arenadogremio, adaptada de
// https://github.com/RonaldoAP/arena-gremio; aqui a rota apenas a exibe em tela cheia.
const ARENA_URL = `${process.env.PUBLIC_URL || ''}/arenadogremio/index.html`;

const ArenaGremio = () => {
  const frameRef = useRef(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Arena do Grêmio em 3D';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <iframe
      ref={frameRef}
      className="arena-gremio-frame"
      src={ARENA_URL}
      title="Arena do Grêmio em 3D"
      allow="fullscreen; autoplay; clipboard-write; web-share"
      allowFullScreen
      // Sem isso o teclado só funciona depois do primeiro clique na cena
      onLoad={() => frameRef.current.contentWindow.focus()}
    />
  );
};

export default ArenaGremio;
