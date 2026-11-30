export interface RespuestaRegistro {
  correo: string;
  email_verificado: boolean;
  verificacion_requerida: boolean;
  expira_en_segundos: number;
}
