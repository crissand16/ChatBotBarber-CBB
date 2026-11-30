import api from './api';
import type { ApiResponse } from '../interfaces/ApiResponse';
import type { Factura } from '../interfaces/FacturaInter';

// GET /facturas/mias -> solo las facturas de las citas del cliente autenticado.
export const obtenerMisFacturas = async (): Promise<Factura[]> => {
  const { data } = await api.get<ApiResponse<Factura[]>>('/facturas/mias');
  return data.data;
};

// GET /facturas -> todas (solo admin).
export const obtenerFacturas = async (): Promise<Factura[]> => {
  const { data } = await api.get<ApiResponse<Factura[]>>('/facturas');
  return data.data;
};
