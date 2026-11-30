import api from './api';
import type { ApiResponse } from '../interfaces/ApiResponse';
import type {
  Usuario,
  UsuarioRegistro,
  UsuarioLogin,
  RespuestaLogin,
  UsuarioPerfilUpdate,
} from '../interfaces/UsuarioInter';
import type {RespuestaRegistro} from '../interfaces/RespuestaRegistro';

export const obtenerUsuarios = async (): Promise<Usuario[]> => {
  const { data } = await api.get<ApiResponse<Usuario[]>>('/usuarios');
  return data.data;
};

export const obtenerClientes = async (): Promise<Usuario[]> => {
  const { data } = await api.get<ApiResponse<Usuario[]>>('/usuarios/clientes');
  return data.data;
};

export const obtenerEspecialistas = async (): Promise<Usuario[]> => {
  const { data } = await api.get<ApiResponse<Usuario[]>>('/usuarios/especialistas');
  return data.data;
};

export const obtenerAdministradores = async (): Promise<Usuario[]> => {
  const { data } = await api.get<ApiResponse<Usuario[]>>('/usuarios/administradores');
  return data.data;
};

export const obtenerUsuarioPorId = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.get<ApiResponse<Usuario>>(`/usuarios/${idUsuario}`);
  return data.data;
};

export const registrarUsuario = async (
  datos: UsuarioRegistro
): Promise<RespuestaRegistro> => {
  const { data } = await api.post<ApiResponse<RespuestaRegistro>>(
    '/usuarios/registro',
    datos
  );

  return data.data;
};

export const loginUsuario = async (
  correo_usuario: string,
  contrasena_usuario: string
): Promise<RespuestaLogin> => {
  const { data } = await api.post<ApiResponse<RespuestaLogin>>('/usuarios/login', {
    correo_usuario,
    contrasena_usuario,
  });
  return data.data;
};

// El backend emite el JWT solo después de validar el código de 6 dígitos.
export const verificarCodigoLogin = async (
  correo: string,
  codigo: string
): Promise<UsuarioLogin> => {
  const { data } = await api.post<ApiResponse<UsuarioLogin>>('/verificacion/login', {
    email: correo,
    codigo,
  });
  return data.data;
};

export const verificarCodigoRegistro = async (
  correo: string,
  codigo: string
): Promise<void> => {
  await api.post<ApiResponse<unknown>>('/verificacion/registro', {
    email: correo,
    codigo,
  });
};

export const reenviarCodigo = async (
  correo: string,
  modo: 'login' | 'registro'
): Promise<void> => {
  const ruta = modo === 'login' ? '/verificacion/reenviar-login' : '/verificacion/reenviar-registro';
  await api.post<ApiResponse<unknown>>(ruta, { email: correo, tipo: modo === 'login' ? 'LOGIN' : 'REGISTRO' });
};

export const editarEspecialista = async (
  idUsuario: string,
  datos: UsuarioPerfilUpdate
): Promise<Usuario> => {

  const { data } = await api.put<ApiResponse<Usuario>>(
    
    `/usuarios/especialistas/${idUsuario}`,
    datos
  );
  return data.data;
};

// Borrado lógico: el especialista queda inactivo, no se elimina.
export const desactivarEspecialista = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.delete<ApiResponse<Usuario>>(

    `/usuarios/especialistas/${idUsuario}`,
  );
  return data.data;
};

// El admin edita clientes y especialistas desde /usuarios.
export const desactivarCliente = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.delete<ApiResponse<Usuario>>(
    `/usuarios/clientes/${idUsuario}`
  );
  return data.data;
};

export const reactivarCliente = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.patch<ApiResponse<Usuario>>(
    `/usuarios/clientes/${idUsuario}/reactivar`
  );
  return data.data;
};

export const reactivarEspecialista = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.patch<ApiResponse<Usuario>>(
    `/usuarios/especialistas/${idUsuario}/reactivar`
  );
  return data.data;
};

// El especialista edita su propio perfil con este mismo endpoint (PUT);
// el backend valida con el JWT que solo pueda modificar el suyo.
export const editarPerfilCliente = async (
  idUsuario: string,
  datos: UsuarioPerfilUpdate
): Promise<Usuario> => {
  const { data } = await api.put<ApiResponse<Usuario>>(
    `/usuarios/clientes/${idUsuario}/perfil`,
    datos
  );
  return data.data;
};

// El administrador concede el rol de especialista desde Equipo.
// El backend valida que el objetivo sea cliente y que quien llame sea admin.
export const promoverClienteAEspecialista = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.patch<ApiResponse<Usuario>>(
    `/usuarios/clientes/${idUsuario}/promover-especialista`
  );
  return data.data;
};

// El administrador revierte un especialista a cliente desde Equipo.
// El backend bloquea la operación si tiene citas futuras pendientes/aceptadas.
export const revertirEspecialistaACliente = async (
  idUsuario: string
): Promise<Usuario> => {
  const { data } = await api.patch<ApiResponse<Usuario>>(
    `/usuarios/especialistas/${idUsuario}/revertir-cliente`
  );
  return data.data;
};

// El administrador edita su propio perfil (el backend rechaza con 403 si el
// id no corresponde al del token).
export const editarPerfilAdmin = async (
  idUsuario: string,
  datos: UsuarioPerfilUpdate
): Promise<Usuario> => {
  const { data } = await api.put<ApiResponse<Usuario>>(
    `/usuarios/admin/${idUsuario}/perfil`,
    datos
  );
  return data.data;
};
