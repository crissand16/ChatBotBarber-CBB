import { AxiosError } from 'axios';

import api from './api';
import type { ApiResponse } from '../interfaces/ApiResponse';
import type { Disponibilidad } from '../interfaces/DisponibilidadInter';

export const obtenerDisponibilidadEspecialista = async (
  idEspecialista: string
): Promise<Disponibilidad[]> => {
  const { data } = await api.get<ApiResponse<Disponibilidad[]>>(
    `/disponibilidad/especialista/${idEspecialista}`
  );
  return data.data;
};

export const obtenerDisponibilidadRango = async (
  fechaInicio: string,
  fechaFin: string
): Promise<Disponibilidad[]> => {
  try {
    const { data } = await api.get<ApiResponse<Disponibilidad[]>>('/disponibilidad', {
      params: { fecha_inicio: fechaInicio, fecha_fin: fechaFin },
    });
    return data.data;
  } catch (error) {
    // El backend responde 404 cuando no hay franjas en el rango: eso es un
    // estado vacío legítimo, no un error que deba mostrarse al usuario.
    if (error instanceof AxiosError && error.response?.status === 404) {
      return [];
    }
    throw error;
  }
};
