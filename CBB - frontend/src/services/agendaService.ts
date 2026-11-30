import { AxiosError } from 'axios';

import api from './api';
import type { ApiResponse } from '../interfaces/ApiResponse';
import type { Agenda, AgendaCreate, EstadoAgenda } from '../interfaces/AgendaInter';

export const crearAgenda = async (datos: AgendaCreate): Promise<Agenda> => {
  const { data } = await api.post<ApiResponse<Agenda>>('/agendas', datos);
  return data.data;
};

export const obtenerAgendasPorCliente = async (
  idCliente: string
): Promise<Agenda[]> => {
  const { data } = await api.get<ApiResponse<Agenda[]>>(
    `/agendas/cliente/${idCliente}`
  );
  return data.data;
};

export const obtenerAgendasPorEspecialista = async (
  idEspecialista: string
): Promise<Agenda[]> => {
  const { data } = await api.get<ApiResponse<Agenda[]>>(
    `/agendas/especialista/${idEspecialista}`
  );
  return data.data;
};

export const obtenerAgendasPorFecha = async (
  fecha: string
): Promise<Agenda[]> => {
  const { data } = await api.get<ApiResponse<Agenda[]>>(`/agendas/fecha/${fecha}`);
  return data.data;
};

// Usado por especialista/administrador para aceptar, rechazar, completar
// o cancelar una cita (PATCH /agendas/{id_agenda}/estado).
export const cambiarEstadoAgenda = async (
  idAgenda: number,
  nuevoEstado: EstadoAgenda
): Promise<{ id_agenda: number; estado_agenda: string }> => {
  const { data } = await api.patch<ApiResponse<{ id_agenda: number; estado_agenda: string }>>(
    `/agendas/${idAgenda}/estado`,
    { nuevo_estado: nuevoEstado }
  );
  return data.data;
};

// Cancela una cita (el cliente cancela su propia cita). El backend libera
// la disponibilidad asociada automáticamente.
export const anularAgenda = async (idAgenda: number): Promise<void> => {
  await api.delete<ApiResponse<null>>(`/agendas/${idAgenda}`);
};

// Administrador: todas las citas, sin filtrar por fecha (GET /agendas).
// El backend responde 404 cuando todavía no hay ninguna: es un estado vacío
// legítimo, no un error que deba mostrarse.
export const obtenerTodasLasAgendas = async (): Promise<Agenda[]> => {
  try {
    const { data } = await api.get<ApiResponse<Agenda[]>>('/agendas');
    return data.data;
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      return [];
    }
    throw error;
  }
};

// Cambia la fecha/hora de una cita moviéndola a otro horario libre del mismo
// servicio (PATCH /agendas/{id}/reprogramar). El backend libera el horario
// anterior, ocupa el nuevo y valida permisos por rol.
export const reprogramarAgenda = async (
  idAgenda: number,
  idServicioDisponibilidad: number
): Promise<Agenda> => {
  const { data } = await api.patch<ApiResponse<Agenda>>(
    `/agendas/${idAgenda}/reprogramar`,
    { id_servicio_disponibilidad: idServicioDisponibilidad }
  );
  return data.data;
};

// Solo administrador: elimina la cita (DELETE /agendas/{id}/definitivo).
// A diferencia de anularAgenda (que solo cancela), esta la borra del listado.
export const eliminarAgenda = async (idAgenda: number): Promise<void> => {
  await api.delete<ApiResponse<null>>(`/agendas/${idAgenda}/definitivo`);
};
