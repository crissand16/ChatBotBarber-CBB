import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';

export type TemaAplicacion = 'dark' | 'light';

interface ThemeContextValue {
  tema: TemaAplicacion;
  esModoClaro: boolean;
  alternarTema: () => void;
  establecerTema: (tema: TemaAplicacion) => void;
}

const STORAGE_KEY = 'cbb_tema';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const leerTemaGuardado = (): TemaAplicacion => {
  try {
    const guardado = localStorage.getItem(STORAGE_KEY);
    return guardado === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

const aplicarTemaDocumento = (tema: TemaAplicacion) => {
  const raiz = document.documentElement;
  raiz.setAttribute('data-theme', tema);
  raiz.style.colorScheme = tema;
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<TemaAplicacion>(() => {
    const inicial = leerTemaGuardado();
    aplicarTemaDocumento(inicial);
    return inicial;
  });

  useEffect(() => {
    aplicarTemaDocumento(tema);
    try {
      localStorage.setItem(STORAGE_KEY, tema);
    } catch {
      // Ignora restricciones de almacenamiento privado si ocurren.
    }
  }, [tema]);

  useEffect(() => {
    const sincronizar = (evento: StorageEvent) => {
      if (evento.key === STORAGE_KEY) {
        setTema(evento.newValue === 'light' ? 'light' : 'dark');
      }
    };
    window.addEventListener('storage', sincronizar);
    return () => window.removeEventListener('storage', sincronizar);
  }, []);

  const establecerTema = useCallback((nuevoTema: TemaAplicacion) => {
    setTema(nuevoTema);
  }, []);

  const alternarTema = useCallback(() => {
    setTema((actual) => (actual === 'dark' ? 'light' : 'dark'));
  }, []);

  const valor = useMemo(
    () => ({
      tema,
      esModoClaro: tema === 'light',
      alternarTema,
      establecerTema,
    }),
    [tema, alternarTema, establecerTema]
  );

  return (
    <ThemeContext.Provider value={valor}>{children}</ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const contexto = useContext(ThemeContext);
  if (!contexto) {
    throw new Error('useTheme debe usarse dentro de <ThemeProvider>');
  }
  return contexto;
}
