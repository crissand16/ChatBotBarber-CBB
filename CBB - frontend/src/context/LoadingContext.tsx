import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import LoadingOverlay from '../components/LoadingOverlay';
import loadingGif from '../assets/chatbotbarber-loading.gif';

interface LoadingContextValue {
  mostrarCarga: () => void;
  ocultarCarga: () => void;
  // Envuelve una tarea asíncrona: muestra el loader y lo oculta SIEMPRE
  // (éxito o error) gracias al finally.
  conCarga: <T>(tarea: () => Promise<T>) => Promise<T>;
}

// Si la petición termina antes de este tiempo el loader ni aparece, así se
// evita el parpadeo en respuestas rápidas.
const RETARDO_MOSTRAR_MS = 150;

const LoadingContext = createContext<LoadingContextValue | undefined>(undefined);

export function LoadingProvider({ children }: { children: ReactNode }) {
  // Contador de tareas en curso: si dos peticiones corren a la vez, el loader
  // solo se oculta cuando terminan las dos.
  const [pendientes, setPendientes] = useState<number>(0);
  const [visible, setVisible] = useState<boolean>(false);

  const mostrarCarga = useCallback(() => {
    setPendientes((n) => n + 1);
  }, []);

  const ocultarCarga = useCallback(() => {
    setPendientes((n) => Math.max(0, n - 1));
  }, []);

  const conCarga = useCallback(
    async <T,>(tarea: () => Promise<T>): Promise<T> => {
      mostrarCarga();
      try {
        return await tarea();
      } finally {
        ocultarCarga();
      }
    },
    [mostrarCarga, ocultarCarga]
  );

  useEffect(() => {
    if (pendientes === 0) {
      setVisible(false);
      return;
    }
    const temporizador = window.setTimeout(() => setVisible(true), RETARDO_MOSTRAR_MS);
    return () => window.clearTimeout(temporizador);
  }, [pendientes]);

  // Precarga el GIF para que aparezca completo desde el primer fotograma.
  useEffect(() => {
    const imagen = new Image();
    imagen.src = loadingGif;
  }, []);

  const valor = useMemo(
    () => ({ mostrarCarga, ocultarCarga, conCarga }),
    [mostrarCarga, ocultarCarga, conCarga]
  );

  return (
    <LoadingContext.Provider value={valor}>
      {children}
      {visible && <LoadingOverlay />}
    </LoadingContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLoading() {
  const contexto = useContext(LoadingContext);
  if (!contexto) {
    throw new Error('useLoading debe usarse dentro de <LoadingProvider>');
  }
  return contexto;
}
