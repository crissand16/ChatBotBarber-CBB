import api from './api';
import type { ApiResponse } from '../interfaces/ApiResponse';
import type { Servicio, ServicioCreate, ServicioUpdate } from '../interfaces/ServicioInter';

export const obtenerServicios = async (): Promise<Servicio[]> => {
  const { data } = await api.get<ApiResponse<Servicio[]>>('/servicios');
  return data.data;
};

export const obtenerServicioPorId = async (id: number): Promise<Servicio> => {
  const { data } = await api.get<ApiResponse<Servicio>>(`/servicios/${id}`);
  return data.data;
};

export const crearServicio = async (
  datos: ServicioCreate
): Promise<Servicio> => {
  const { data } = await api.post<ApiResponse<Servicio>>('/servicios', datos);
  return data.data;
};


export const actualizarServicio = async (
  id: number,
  datos: ServicioUpdate
): Promise<Servicio> => {
  const { data } = await api.put<ApiResponse<Servicio>>(`/servicios/${id}`, datos);
  return data.data;

};

// Solo el administrador puede eliminar (el backend responde 403 al resto).
// Responde 409 si el servicio ya tiene disponibilidad u órdenes asociadas.
export const eliminarServicio = async (id: number): Promise<void> => {
  await api.delete<ApiResponse<null>>(`/servicios/${id}`);
};

