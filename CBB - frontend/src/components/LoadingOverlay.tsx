import loadingGif from '../assets/chatbotbarber-loading.gif';
import styles from './LoadingOverlay.module.css';

interface LoadingOverlayProps {
  // Texto que leen los lectores de pantalla (no se muestra en pantalla).
  mensaje?: string;
  // true  = pantalla completa con fondo semitransparente que bloquea clics.
  // false = solo el GIF centrado, sin fondo.
  conFondo?: boolean;
}

function LoadingOverlay({
  mensaje = 'Cargando, por favor espera',
  conFondo = true,
}: LoadingOverlayProps) {
  return (
    <div
      className={`${styles.overlay}${conFondo ? ` ${styles.overlayFondo}` : ''}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      {/* width/height reales del GIF para que el navegador reserve el espacio
          y la proporción nunca se deforme (el CSS solo escala el ancho). */}
      <img
        className={styles.gif}
        src={loadingGif}
        width={443}
        height={394}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <span className="visually-hidden">{mensaje}</span>
    </div>
  );
}

export default LoadingOverlay;
