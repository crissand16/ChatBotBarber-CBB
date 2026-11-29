// Fecha local en formato YYYY-MM-DD.
// No usar toISOString(): convierte a UTC y en Colombia (UTC-5) devuelve el
// día anterior antes de las 05:00.
export const formatoFecha = (fecha: Date): string => {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
};

export const hoyISO = (): string => formatoFecha(new Date());
