// Coincide con la tabla "usuario" del backend (app/models/usuario.py).
export interface Usuario {
  id_usuario: string;
  nombres_usuario: string;
  apellidos_usuario: string;
  correo_usuario: string;
  fecha_nacimiento_usuario?: string;
  telefono_usuario?: string;
  rol_usuario: 'cliente' | 'especialista' | 'admin';
  fecha_registro_usuario?: string;
  activo?: boolean;
}

// Datos que exige POST /usuarios/registro (app/schema/usuario_schema.py -> UsuarioCreate).
export interface UsuarioRegistro {
  id_usuario: string;
  nombres_usuario: string;
  apellidos_usuario: string;
  correo_usuario: string;
  contrasena_usuario: string;
  fecha_nacimiento_usuario: string;
  telefono_usuario: string;
  rol_usuario?: 'cliente' | 'especialista' | 'admin';
}

// Respuesta de POST /usuarios/login cuando el backend envía un código OTP
// en vez del token. NO contiene token: hay que verificar el código primero.
export interface VerificacionRequerida {
  verificacion_requerida: true;
  correo: string;
  expira_en_segundos?: number;
}

// Respuesta de POST /usuarios/login (sin OTP) y de POST /verificacion/login.
export interface UsuarioLogin {
  logueado: boolean;
  id_usuario: string;
  nombres: string;
  apellidos: string;
  correo: string;
  rol: string;
  token: string;
  token_type: string;
}

export type RespuestaLogin = UsuarioLogin | VerificacionRequerida;

// Body de PUT /usuarios/especialistas/{id}, PUT /usuarios/clientes/{id}/perfil
// y PUT /usuarios/admin/{id}/perfil
// (app/schema/usuario_schema.py -> UsuarioPerfilUpdate). Todos los campos son opcionales.
export interface UsuarioPerfilUpdate {
  nombres_usuario?: string;
  apellidos_usuario?: string;
  correo_usuario?: string;
  telefono_usuario?: string;
  fecha_nacimiento_usuario?: string;

}

export type ModoVerificacion = 'login' | 'registro';

export interface SolicitudVerificarOtp {
  correo: string;
  codigo: string;
}

export interface SolicitudReenviarOtp {
  correo: string;
  modo?: ModoVerificacion;
}

export interface RespuestaVerificacionRegistro {
  verificado: boolean;
  mensaje?: string;
}