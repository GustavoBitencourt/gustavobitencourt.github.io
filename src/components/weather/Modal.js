import React, { useEffect, useId, useRef } from 'react';
import './Modal.css';

// Usa o <dialog> nativo, que já prende o foco, fecha com Esc e com o "voltar" do Android.
// Deve ser montado só enquanto estiver aberto.
const Modal = ({ title, className = '', onClose, children }) => {
  const dialogRef = useRef(null);
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    document.documentElement.classList.add('wx-modal-open');
    return () => {
      document.documentElement.classList.remove('wx-modal-open');
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`wx-modal ${className}`}
      aria-labelledby={titleId}
      onClose={() => {
        // No StrictMode o efeito roda duas vezes: o "close" atrasado chega com o modal já reaberto
        if (!dialogRef.current?.open) onClose();
      }}
      // Só fecha se o clique começou e terminou no fundo (arrastar o mapa para fora não conta)
      onPointerDown={(e) => { pressedBackdrop.current = e.target === dialogRef.current; }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === dialogRef.current) dialogRef.current.close();
      }}
    >
      <div className="wx-modal-panel">
        <header className="wx-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="wx-modal-close" aria-label="Fechar" onClick={() => dialogRef.current.close()}>
            ✕
          </button>
        </header>
        <div className="wx-modal-body">{children}</div>
      </div>
    </dialog>
  );
};

export default Modal;
