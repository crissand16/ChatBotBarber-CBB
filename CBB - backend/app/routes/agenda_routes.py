import logging
from datetime import date
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status
)
from sqlalchemy.orm import Session

from app.config.database import get_db

from app.models.agenda import Agenda
from app.models.detalle import Detalle

from app.schema.agenda_schema import (
    AgendaCreate,
    AgendaUpdateEstado,
    AgendaReprogramar
)

from app.controllers.agenda_controller import (
    obtener_agendas,
    crear_agenda,
    obtener_citas_especialista,
    obtener_agendas_por_cliente,
    obtener_agendas_por_fecha,
    cancelar_agenda,
    reprogramar_agenda,
    eliminar_agenda
)
#importacion de usuarios 29/11/2026
from app.models.usuario import Usuario

from app.utils.response import (
    response_success,
    response_error
)

from app.utils.auth import (
    get_usuario_actual,
    requerir_roles,
    verificar_acceso_agenda,
    verificar_propietario,
)

router = APIRouter(
    prefix="/agendas",
    tags=["Agendas"]
)

logger = logging.getLogger(__name__)

# Los mismos estados que permite la restricción chk_agenda_estado y el schema
# AgendaUpdateEstado. Se valida en el servidor para no depender del cliente.
ESTADOS_AGENDA_PERMITIDOS = {
    "pendiente",
    "aceptada",
    "rechazada",
    "completada",
    "cancelada",
}

# =========================================================
# LISTAR TODAS LAS AGENDAS
# =========================================================


@router.get("", dependencies=[Depends(requerir_roles("admin"))])
def listar_agendas(db: Session = Depends(get_db)):
    try:
        agendas = obtener_agendas(db)

        if not agendas:
            return response_error(
                mensaje="No hay registros en la agenda",
                error="AGENDA_EMPTY",
                code=404
            )

        return response_success(
            mensaje="Agendas consultadas correctamente",
            data=agendas,
            code=200
        )

    except Exception:
        logger.exception("Error al consultar la agenda")
        return response_error(
            mensaje="Error al consultar la agenda",
            error="AGENDA_LIST_ERROR",
            code=500
        )


# =========================================================
# CREAR AGENDA
# =========================================================

@router.post("")
def registrar_agenda(
    datos: AgendaCreate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
    # Un cliente solo puede agendar para sí mismo; el admin puede hacerlo
    # en nombre de cualquier cliente.
    verificar_propietario(actual, datos.id_cliente)

    try:

        agenda = crear_agenda(
            db,
            datos
        )

        return response_success(
            mensaje="Agenda creada correctamente",
            data={
                "id_agenda": agenda.id_agenda,
                "id_cliente": agenda.id_cliente,
                "estado_agenda": agenda.estado_agenda,
                "precio_total": float(agenda.precio_total),
                "fecha_creacion_agenda": (
                    agenda.fecha_creacion_agenda.isoformat()
                    if agenda.fecha_creacion_agenda
                    else None
                )
            },
            code=201
        )

    except ValueError as error:

        db.rollback()

        return response_error(
            mensaje=str(error),
            error="AGENDA_VALIDATION_ERROR",
            code=400
        )

    except Exception as error:

        db.rollback()

        # El detalle se registra en el servidor; al cliente solo le llega un
        # mensaje estable para no exponer SQL ni configuración interna.
        logger.exception("Error al crear la agenda")

        return response_error(
            mensaje="Error al crear la agenda",
            error="AGENDA_CREATE_ERROR",
            code=500
        )


# =========================================================
# AGENDAS POR ESPECIALISTA
# =========================================================

@router.get(
    "/especialista/{id_especialista}",
    dependencies=[Depends(requerir_roles("admin", "especialista"))],
)
def agendas_por_especialista(
    id_especialista: str,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
    # Un especialista solo consulta su propia agenda; el admin consulta la de
    # cualquiera. Antes se buscaba un id_agenda inexistente y se validaba al
    # especialista como si fuera el cliente de la cita (NameError/403).
    verificar_propietario(actual, id_especialista)

    try:
        datos = obtener_citas_especialista(
            db,
            id_especialista
        )

        if not datos:

            return response_error(
                mensaje="El especialista no tiene agendas registradas",
                error="AGENDAS_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Agendas del especialista encontradas",
            data=datos,
            code=200
        )

    except Exception:
        logger.exception("Error al consultar las agendas del especialista")
        return response_error(
            mensaje="Error al consultar las agendas del especialista",
            error="AGENDAS_ESPECIALISTA_ERROR",
            code=500
        )


# =========================================================
# AGENDAS POR CLIENTE
# =========================================================

@router.get(
    "/cliente/{id_cliente}"
)
def agendas_por_cliente(

    id_cliente: str,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),  # 1. quién llama (viene del token)

):
    verificar_propietario(actual, id_cliente)  # 2. ¿es suyo? (ANTES del try)

    try:
        datos = obtener_agendas_por_cliente(
            db,
            id_cliente
        )

        if not datos:

            return response_error(
                mensaje="El cliente no tiene agendas registradas",
                error="AGENDAS_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Agendas del cliente encontradas",
            data=datos,
            code=200
        )

    except Exception:
        logger.exception("Error al consultar las agendas del cliente")
        return response_error(
            mensaje="Error al consultar las agendas del cliente",
            error="AGENDAS_CLIENTE_ERROR",
            code=500
        )


# =========================================================
# AGENDAS POR FECHA
# =========================================================

@router.get(
    "/fecha/{fecha}", dependencies=[Depends(requerir_roles("admin"))]
)
def agendas_por_fecha(

    fecha: date,

    db: Session = Depends(get_db)

):

    try:

        datos = obtener_agendas_por_fecha(
            db,
            str(fecha)
        )

        if not datos:

            return response_error(
                mensaje="No existen agendas para la fecha indicada",
                error="AGENDAS_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Agendas encontradas para la fecha",
            data=datos,
            code=200
        )

    except Exception:
        logger.exception("Error al consultar las agendas por fecha")
        return response_error(
            mensaje="Error al consultar las agendas por fecha",
            error="AGENDAS_FECHA_ERROR",
            code=500
        )


# =========================================================
# CAMBIAR ESTADO DE UNA AGENDA
# =========================================================

@router.patch(
    "/{id_agenda}/estado",
    dependencies=[Depends(requerir_roles("admin", "cliente", "especialista"))],
)
def cambiar_estado_agenda(
    id_agenda: int,
    payload: AgendaUpdateEstado,  # datos reales que se envían entre el cliente y el servidor
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
    try:
        # 1. Buscar la agenda existente (ORM)
        agenda = db.query(Agenda).filter(Agenda.id_agenda == id_agenda).first()

        if not agenda:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="La agenda no fue encontrada."
            )

        # Solo el cliente dueño, el especialista asignado o un admin pueden
        # cambiar el estado. Antes cualquier cliente podía modificar cualquier
        # cita (incluso marcarla como aceptada o completada).
        verificar_acceso_agenda(db, actual, agenda)

        nuevo_estado = payload.nuevo_estado.lower().strip()
        if nuevo_estado not in ESTADOS_AGENDA_PERMITIDOS:
            return response_error(
                mensaje="Estado de agenda no válido",
                error="ESTADO_AGENDA_INVALIDO",
                code=400,
            )
        agenda.estado_agenda = nuevo_estado

        # 2. Si la agenda se cancela, liberar la disponibilidad asociada
        #    Se navega por las relaciones del ORM en vez de SQL crudo:
        #    Agenda -> Detalle -> ServicioDisponibilidad -> Disponibilidad
        if nuevo_estado == "cancelada":
            detalles = (
                db.query(Detalle)
                .filter(Detalle.id_agenda == id_agenda)
                .all()
            )

            for detalle in detalles:
                servicio_disponibilidad = detalle.servicio_disponibilidad
                if servicio_disponibilidad and servicio_disponibilidad.disponibilidad:
                    servicio_disponibilidad.disponibilidad.estado_disponibilidad = "disponible"

        # 3. Guardar cambios en la base de datos
        db.commit()
        db.refresh(agenda)

        return response_success(
            mensaje=f"Estado de la agenda actualizado a '{nuevo_estado}' exitosamente.",
            data={
                "id_agenda": agenda.id_agenda,
                "estado_agenda": agenda.estado_agenda
            },
            code=200
        )

    except HTTPException as http_exc:
        db.rollback()
        raise http_exc
    except Exception:
        db.rollback()
        logger.exception("Error al actualizar el estado de la agenda")
        return response_error(
            mensaje="Error al actualizar el estado de la agenda",
            error="AGENDA_ESTADO_ERROR",
            code=500,
        )


# =========================================================
# ANULAR (CANCELAR) UNA AGENDA
# =========================================================

@router.delete("/{id_agenda}")
def anular_agenda(
    id_agenda: int,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
    agenda = db.query(Agenda).filter(Agenda.id_agenda == id_agenda).first()

    if agenda is None:
        return response_error(mensaje="La cita no existe", error="AGENDA_NOT_FOUND", code=404)

    verificar_propietario(actual, agenda.id_cliente)   # solo el cliente de esa cita (o un admin)

    try:
        cancelada = cancelar_agenda(db, id_agenda)

        if not cancelada:
            return response_error(
                mensaje="Agenda no encontrada",
                error="AGENDA_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Cita/Agenda cancelada exitosamente",
            code=200
        )

    except Exception:
        db.rollback()
        logger.exception("Error al cancelar la agenda")
        return response_error(
            mensaje="Error al cancelar la agenda",
            error="AGENDA_CANCEL_ERROR",
            code=500
        )



# =========================================================

# REPROGRAMAR UNA AGENDA (cambiar fecha y hora)

# =========================================================



@router.patch(

    "/{id_agenda}/reprogramar",

    dependencies=[Depends(requerir_roles("admin", "cliente", "especialista"))],

)

def reprogramar(

    id_agenda: int,

    payload: AgendaReprogramar,

    db: Session = Depends(get_db),

    actual: Usuario = Depends(get_usuario_actual),

):

    agenda = db.query(Agenda).filter(Agenda.id_agenda == id_agenda).first()



    if agenda is None:

        return response_error(

            mensaje="La cita no existe",

            error="AGENDA_NOT_FOUND",

            code=404

        )



    # Solo el cliente dueño, el especialista asignado o un admin.

    verificar_acceso_agenda(db, actual, agenda)



    try:

        datos = reprogramar_agenda(

            db,

            id_agenda,

            payload.id_servicio_disponibilidad,

            actual

        )



        return response_success(

            mensaje="Cita reprogramada correctamente",

            data=datos,

            code=200

        )



    except ValueError as error:

        return response_error(

            mensaje=str(error),

            error="AGENDA_REPROGRAMAR_ERROR",

            code=400

        )



    except Exception:

        logger.exception("Error al reprogramar la agenda")

        return response_error(

            mensaje="Error al reprogramar la cita",

            error="AGENDA_REPROGRAMAR_ERROR",

            code=500

        )





# =========================================================

# ELIMINAR UNA AGENDA (solo administrador)

# =========================================================



@router.delete(

    "/{id_agenda}/definitivo",

    dependencies=[Depends(requerir_roles("admin"))],

)

def eliminar_definitivamente(

    id_agenda: int,

    db: Session = Depends(get_db),

):

    try:

        eliminada = eliminar_agenda(db, id_agenda)



        if not eliminada:

            return response_error(

                mensaje="La cita no existe",

                error="AGENDA_NOT_FOUND",

                code=404

            )



        return response_success(

            mensaje="Cita eliminada correctamente",

            code=200

        )



    except ValueError as error:

        return response_error(

            mensaje=str(error),

            error="AGENDA_ELIMINAR_ERROR",

            code=409

        )



    except Exception:

        logger.exception("Error al eliminar la agenda")

        return response_error(

            mensaje="Error al eliminar la cita",

            error="AGENDA_ELIMINAR_ERROR",

            code=500

        )
