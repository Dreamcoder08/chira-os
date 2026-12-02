import { useEffect, useState } from 'react';
import { Icon } from './icons.tsx';

interface PhotoLightboxProps {
  url: string;
  alt: string;
  onClose: () => void;
}

export function PhotoLightbox({ url, alt, onClose }: PhotoLightboxProps) {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="ds-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ds-lightbox-bar">
        <span>{alt}</span>
        <div className="ds-lightbox-actions">
          <button
            type="button"
            className="ds-btn ds-btn--secondary"
            onClick={() => setZoomed((prev) => !prev)}
          >
            {zoomed ? 'Ajustar' : 'Ampliar 2x'}
          </button>
          <button
            type="button"
            className="ds-icon-btn"
            aria-label="Cerrar visor"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>
      <div className="ds-lightbox-stage">
        <img
          src={url}
          alt={alt}
          className={zoomed ? 'ds-lightbox-img is-zoomed' : 'ds-lightbox-img'}
          onClick={() => setZoomed((prev) => !prev)}
        />
      </div>
    </div>
  );
}
