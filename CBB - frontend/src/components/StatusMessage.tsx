import type { StatusMessageProps } from '../interfaces/StatusMessageInter';
import styles from './StatusMessage.module.css';

const ICONOS: Record<StatusMessageProps['tono'], string> = {
  cargando: '',
  error: '⚠️',
  vacio: '🗂️',
  exito: '✅',
};

const TONO_CLASE: Record<StatusMessageProps['tono'], string> = {
  cargando: styles.statusCargando,
  error: styles.statusError,
  vacio: styles.statusVacio,
  exito: styles.statusExito,
};

function StatusMessage({ tono, titulo, descripcion }: StatusMessageProps) {
  return (
    <div className={`${styles.statusMessage} ${TONO_CLASE[tono]}`}>
      {tono === 'cargando' ? (
        <span className={styles.statusSpinner} aria-hidden="true" />
      ) : (
        <span className={styles.statusIcon} aria-hidden="true">
          {ICONOS[tono]}
        </span>
      )}
      <div>
        <strong>{titulo}</strong>
        {descripcion && <p>{descripcion}</p>}
      </div>
    </div>
  );
}

export default StatusMessage;
