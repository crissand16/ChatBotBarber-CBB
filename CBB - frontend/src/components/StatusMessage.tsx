import type { StatusMessageProps } from '../interfaces/StatusMessageInter';
import styles from './StatusMessage.module.css';

import { UserRound, Bot, Calendar, Scissors, Clock, ArrowRight, Search, X, File, Check, TriangleExclamationPoint, RotateCcw } from 'lucide-react';

const ICONOS: Record<StatusMessageProps['tono'], React.ReactNode> = {
  cargando: <RotateCcw size={28} color="#007AFC" strokeWidth={1.8} />,
  error: <TriangleExclamationPoint size={28} color="#fc1d00" strokeWidth={1.8} />,
  vacio: <File size={28} color="#007AFC" strokeWidth={1.8} />,
  exito: <Check size={28} color="#04ff19" strokeWidth={1.8} />,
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
