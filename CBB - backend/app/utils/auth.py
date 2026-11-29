# Dependencias de autenticación:

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.agenda import Agenda
from app.models.detalle import Detalle
from app.models.disponibilidad import Disponibilidad
from app.models.servicio_disponibilidad import ServicioDisponibilidad
from app.models.usuario import Usuario
from app.utils.seguridad import decodificar_token

esquema_bearer = HTTPBearer(auto_error=False)

# =========================================================
# AUTENTICACIÓN: ¿QUIÉN LLAMA?
# =========================================================

def _no_autorizado(detalle: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail=detalle,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_usuario_actual(
    credenciales: HTTPAuthorizationCredentials | None = Depends(esquema_bearer),
    db: Session = Depends(get_db),
) -> Usuario:
    if credenciales is None:
        raise _no_autorizado("Falta el token de autenticación")

    try:
        payload = decodificar_token(credenciales.credentials)
    except jwt.ExpiredSignatureError:
        raise _no_autorizado("La sesión expiró, inicia sesión de nuevo")
    except jwt.InvalidTokenError as e:
        # Imprime el error real en la consola de uvicorn
        print(f"--- ERROR DE JWT DETALLADO ---: {e}")
        raise _no_autorizado("Token inválido")

    usuario = (
        db.query(Usuario)
        .filter(Usuario.id_usuario == payload.get("sub"))
        .first()
    )
    if not usuario:
        raise _no_autorizado("El usuario del token ya no existe")

    return usuario


# =========================================================
# AUTORIZACIÓN POR ROL
# =========================================================

def requerir_roles(*roles: str):
    def verificador(usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
        if usuario.rol_usuario not in roles:
            raise HTTPException(status_code=403, detail="No tienes permisos para esta acción")
        return usuario
    return verificador


# =========================================================
# AUTORIZACIÓN POR PROPIEDAD DEL DATO
# =========================================================

def verificar_propietario(usuario_actual: Usuario, id_dueno: str):
    """Permite el paso si es el dueño del dato o si es admin."""
    if usuario_actual.rol_usuario == "admin":
        return
    if usuario_actual.id_usuario != id_dueno:
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para acceder a la información de otro usuario",
        )


# =========================================================
# AUTORIZACIÓN SOBRE UNA AGENDA (CITA)
# =========================================================
# Una agenda pertenece a un cliente (Agenda.id_cliente) y su especialista
# se obtiene por: Agenda -> Detalle -> ServicioDisponibilidad -> Disponibilidad.

def obtener_agenda_o_404(db: Session, id_agenda: int) -> Agenda:
    agenda = db.query(Agenda).filter(Agenda.id_agenda == id_agenda).first()

    if not agenda:
        raise HTTPException(status_code=404, detail="La agenda no existe")

    return agenda


def ids_especialistas_de_agenda(db: Session, id_agenda: int) -> set:
    filas = (
        db.query(Disponibilidad.id_especialista)
        .join(
            ServicioDisponibilidad,
            ServicioDisponibilidad.id_disponibilidad == Disponibilidad.id_disponibilidad,
        )
        .join(
            Detalle,
            Detalle.id_servicio_disponibilidad
            == ServicioDisponibilidad.id_servicio_disponibilidad,
        )
        .filter(Detalle.id_agenda == id_agenda)
        .distinct()
        .all()
    )
    return {fila[0] for fila in filas}


def verificar_acceso_agenda(
    db: Session,
    usuario_actual: Usuario,
    agenda: Agenda,
    incluir_especialista: bool = True,
) -> None:
    """Permite el paso al admin, al cliente dueño de la cita y, si
    incluir_especialista=True, al especialista asignado a esa cita."""
    try:
        # Reutiliza el helper base: admin o dueño (cliente de la cita)
        verificar_propietario(usuario_actual, agenda.id_cliente)
        return
    except HTTPException:
        pass

    if (
        incluir_especialista
        and usuario_actual.rol_usuario == "especialista"
        and usuario_actual.id_usuario in ids_especialistas_de_agenda(db, agenda.id_agenda)
    ):
        return

    raise HTTPException(
        status_code=403,
        detail="No tienes permiso para acceder a esta cita",
    )
