import { useEffect } from 'react';
import { useLoading } from '../context/LoadingContext';

// Enlaza un estado booleano local (cargando, guardando, enviando...) con el
// loader global. Mientras `activo` sea true se muestra el GIF.
export function useCargaGlobal(activo: boolean): void {
  const { mostrarCarga, ocultarCarga } = useLoading();

  useEffect(() => {
    if (!activo) return;
    mostrarCarga();
    return () => ocultarCarga();
  }, [activo, mostrarCarga, ocultarCarga]);
}
