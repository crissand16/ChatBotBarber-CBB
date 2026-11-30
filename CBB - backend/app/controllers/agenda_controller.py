import logging
import threading
from datetime import datetime
from datetime import date
from sqlalchemy.orm import Session, joinedload

from app.models.agenda import Agenda
from app.models.detalle import Detalle
from app.models.servicio_disponibilidad import ServicioDisponibilidad
from app.models.disponibilidad import Disponibilidad
from app.models.usuario import Usuario
from app.schema.agenda_schema import AgendaCreate


logger = logging.getLogger(__name__)


# =========================================================
# CARGA EAGER USADA EN LOS LISTADOS DE AGENDAS
# =========================================================
# Evita el problema N+1: en una sola tanda de queries trae
# cliente, detalles -> servicio_disponibilidad -> servicio
# y detalles -> servicio_disponibilidad -> disponibilidad -> especialista.

_EAGER_AGENDA = (
    joinedload(Agenda.cliente),
    joinedload(Agenda.detalles)
    .joinedload(Detalle.servicio_disponibilidad)
    .joinedload(ServicioDisponibilidad.servicio),
    joinedload(Agenda.detalles)
    .joinedload(Detalle.servicio_disponibilidad)
    .joinedload(ServicioDisponibilidad.disponibilidad)
    .joinedload(Disponibilidad.especialista),
)


# =========================================================
# HELPER: SERIALIZAR UNA AGENDA (con cliente/especialista/servicios)
# =========================================================

# como son lo datos en ORM y como los va a ver el cliente de la API

def _serializar_agenda(agenda: Agenda) -> dict:
    servicios = []
    disponibilidad = None

    for detalle in agenda.detalles:
        sd = detalle.servicio_disponibilidad
        if not sd:
            continue

        if sd.servicio:
            servicios.append({
                "id_servicio": sd.servicio.id_servicios,
                "nombre": sd.servicio.nombre_servicio,
                "precio": float(sd.servicio.precio_servicio)
            })

        if disponibilidad is None:
            disponibilidad = sd.disponibilidad

    especialista = disponibilidad.especialista if disponibilidad else None
    cliente = agenda.cliente

    return {
        "id_agenda": agenda.id_agenda,
        "estado_agenda": agenda.estado_agenda,
        "precio_total": float(agenda.precio_total) if agenda.precio_total is not None else 0.0,
        "fecha_creacion_agenda": (
            agenda.fecha_creacion_agenda.isoformat()
            if agenda.fecha_creacion_agenda else None
        ),
        "fecha_agenda": (
            str(disponibilidad.fecha_disponibilidad) if disponibilidad else None
        ),
        "hora_agenda": (
            str(disponibilidad.hora_inicio_disponibilidad) if disponibilidad else None
        ),
        "cliente": {
            "id": cliente.id_usuario,
            "nombre": f"{cliente.nombres_usuario} {cliente.apellidos_usuario}".strip()
        } if cliente else None,
        "especialista": {
            "id": especialista.id_usuario,
            "nombre": f"{especialista.nombres_usuario} {especialista.apellidos_usuario}".strip()
        } if especialista else None,
        "servicios": servicios
    }


# =========================================================
# HELPER: LIBERAR LA DISPONIBILIDAD ASOCIADA A UNA AGENDA
# =========================================================
# Se usa al cancelar una agenda: recorre sus detalles y marca
# como "disponible" cada bloque de horario que había quedado
# "ocupado" al agendar.

def _liberar_disponibilidades(agenda: Agenda):
    for detalle in agenda.detalles:
        sd = detalle.servicio_disponibilidad
        if sd and sd.disponibilidad:
            sd.disponibilidad.estado_disponibilidad = "disponible"


# =========================================================
# CORREO DE CONFIRMACIÓN DE CITA (no bloqueante)
# =========================================================
# La cita ya quedó guardada cuando se llama a esta función: si el correo
# falla (SMTP caído o bloqueado) se registra en el log, pero NO se deshace
# la operación ni se retrasa la respuesta al usuario.

def _notificar_cita(id_agenda: int, titulo: str, mensaje_texto: str):
    def enviar():
        #Una sesión propia: la de la petición ya puede estar cerrada.
        from app.config.database import SessionLocal
        from app.services.email_service import enviar_confirmacion_cita

        db_thread = SessionLocal()
        try:
            agenda = (
                db_thread.query(Agenda)
                .options(*_EAGER_AGENDA)
                .filter(Agenda.id_agenda == id_agenda)
                .first()
            )
            if not agenda or not agenda.cliente:
                return

            datos = _serializar_agenda(agenda)
            cliente = agenda.cliente
            nombre = (
                f"{cliente.nombres_usuario} {cliente.apellidos_usuario}".strip()
                or "Cliente"
            )
            especialista = datos.get("especialista") or {}
            enviar_confirmacion_cita(
                email_destino=str(cliente.correo_usuario),
                nombre_usuario=nombre,
                fecha=datos.get("fecha_agenda") or "",
                hora=datos.get("hora_agenda") or "",
                servicios=[s["nombre"] for s in datos.get("servicios", [])],
                total=datos.get("precio_total") or 0.0,
                especialista=especialista.get("nombre") or "Por asignar",
                titulo=titulo,
                mensaje_texto=mensaje_texto,
            )
        except Exception:
            logger.exception(
                "No se pudo enviar el correo de confirmación de la cita %s",
                id_agenda,
            )
        finally:
            db_thread.close()

    threading.Thread(target=enviar, daemon=True).start()


# =========================================================
# CREAR UNA AGENDA
# =========================================================

def crear_agenda(db: Session, datos: AgendaCreate):
    try:
        # =====================================================
        # 1. VERIFICAR CLIENTE
        # =====================================================

        usuario = (
            db.query(Usuario)
            .filter(Usuario.id_usuario == datos.id_cliente)
            .first()
        )

        if not usuario:
            raise ValueError("El usuario no existe")

        # =====================================================
        # 2. VERIFICAR DISPONIBILIDAD (con bloqueo de fila)
        # =====================================================

        # BUG anterior: joinedload() genera un LEFT OUTER JOIN por defecto.
        # PostgreSQL no permite "SELECT ... FOR UPDATE" cuando la consulta
        # tiene un outer join (error FeatureNotSupported: "SELECT FOR
        # UPDATE cannot be applied to the nullable side of an outer
        # join"). Como id_disponibilidad e id_servicios son NOT NULL en
        # servicio_disponibilidad, es seguro forzar INNER JOIN con
        # innerjoin=True: eso resuelve el error y, de paso, hace que el
        # bloqueo FOR UPDATE también cubra la fila de disponibilidad
        # (antes esta consulta fallaba siempre, así que el bloqueo nunca
        # llegaba a aplicarse).
        servicio_disponibilidad = (
            db.query(ServicioDisponibilidad)
            .options(
                joinedload(ServicioDisponibilidad.disponibilidad, innerjoin=True),
                joinedload(ServicioDisponibilidad.servicio, innerjoin=True)
            )
            .filter(
                ServicioDisponibilidad.id_servicio_disponibilidad
                == datos.id_servicio_disponibilidad
            )
            .with_for_update()
            .first()
        )

        if not servicio_disponibilidad:
            raise ValueError(
                "No se encontró el servicio o disponibilidad especificada"
            )

        disponibilidad = servicio_disponibilidad.disponibilidad
        servicio = servicio_disponibilidad.servicio

        if not disponibilidad or not servicio:
            raise ValueError(
                "No se encontró el servicio o disponibilidad especificada"
            )

        if disponibilidad.estado_disponibilidad != "disponible":
            raise ValueError("El horario seleccionado ya no está disponible")

        # =========================================================
        # 3. CREAR AGENDA CON EL PRECIO CALCULADO AUTOMÁTICAMENTE
        # =========================================================

        # El estado siempre se fija en el servidor: las citas nuevas empiezan
        # pendientes. El cliente ya no puede enviar estado_agenda.
        agenda = Agenda(
            id_cliente=datos.id_cliente,
            precio_total=float(servicio.precio_servicio),
            estado_agenda="pendiente",
            fecha_creacion_agenda=datetime.now()
        )

        db.add(agenda)
        db.flush()  # genera agenda.id_agenda sin hacer commit todavía

        # =====================================================
        # 4. REGISTRAR EL DETALLE DE LA AGENDA
        # =====================================================

        detalle = Detalle(
            id_agenda=agenda.id_agenda,
            id_servicio_disponibilidad=datos.id_servicio_disponibilidad
        )
        db.add(detalle)

        # =====================================================
        # 5. ACTUALIZAR DISPONIBILIDAD A 'OCUPADO'
        # =====================================================

        disponibilidad.estado_disponibilidad = "ocupado"

        db.commit()
        db.refresh(agenda)

        # La factura se genera en cuanto se agenda (estado 'pendiente').
        # Se hace después del commit y de forma tolerante a fallos para que
        # un problema de facturación nunca deje la cita a medias.
        from app.controllers.factura_controller import crear_factura_automatica

        crear_factura_automatica(db, agenda.id_agenda)

        _notificar_cita(
            agenda.id_agenda,
            "Confirmación de tu cita",
            "Tu cita ha sido agendada correctamente. Te esperamos en ChatBotBarber.",
        )
        return agenda

    except Exception as e:
        db.rollback()
        raise e


# =========================================================
# LISTAR CITAS POR ESPECIALISTA
# =========================================================

def obtener_citas_especialista(db: Session, id_especialista: str):
    agendas = (
        db.query(Agenda)
        .join(Detalle, Detalle.id_agenda == Agenda.id_agenda)
        .join(
            ServicioDisponibilidad,
            ServicioDisponibilidad.id_servicio_disponibilidad
            == Detalle.id_servicio_disponibilidad
        )
        .join(
            Disponibilidad,
            Disponibilidad.id_disponibilidad == ServicioDisponibilidad.id_disponibilidad
        )
        .filter(Disponibilidad.id_especialista == id_especialista)
        .options(*_EAGER_AGENDA)
        .order_by(
            Disponibilidad.fecha_disponibilidad.desc(),
            Disponibilidad.hora_inicio_disponibilidad.desc()
        )
        .distinct()
        .all()  # valores únicos
    )

    return [_serializar_agenda(a) for a in agendas]


# =========================================================
# LISTAR AGENDAS POR CLIENTE
# =========================================================

def obtener_agendas_por_cliente(db: Session, id_cliente: str):
    agendas = (
        db.query(Agenda)
        .filter(Agenda.id_cliente == id_cliente)
        .options(*_EAGER_AGENDA)
        .order_by(Agenda.fecha_creacion_agenda.desc())
        .all()
    )

    return [_serializar_agenda(a) for a in agendas]


# =========================================================
# LISTAR AGENDAS POR FECHA
# =========================================================

def obtener_agendas_por_fecha(db: Session, fecha: str):
    fecha_obj = date.fromisoformat(fecha)
    agendas = (
        db.query(Agenda)
        .join(Detalle, Detalle.id_agenda == Agenda.id_agenda)
        .join(
            ServicioDisponibilidad,
            ServicioDisponibilidad.id_servicio_disponibilidad
            == Detalle.id_servicio_disponibilidad
        )
        .join(
            Disponibilidad,
            Disponibilidad.id_disponibilidad == ServicioDisponibilidad.id_disponibilidad
        )
        .filter(Disponibilidad.fecha_disponibilidad == fecha_obj)
        .options(*_EAGER_AGENDA)
        .order_by(Disponibilidad.hora_inicio_disponibilidad.asc())
        .distinct()
        .all()
    )

    return [_serializar_agenda(a) for a in agendas]


# =========================================================
# LISTAR TODAS LAS AGENDAS
# =========================================================

def obtener_agendas(db: Session):
    agendas = (
        db.query(Agenda)
        .options(*_EAGER_AGENDA)
        .order_by(Agenda.fecha_creacion_agenda.desc())
        .all()
    )

    return [_serializar_agenda(a) for a in agendas]


# =========================================================
# ACTUALIZAR SOLO EL ESTADO DE UNA AGENDA
# =========================================================
# Usada por PATCH /agendas/{id_agenda}/estado.
# Si el nuevo estado es "cancelada", libera la disponibilidad
# asociada.

def actualizar_estado_agenda(db: Session, id_agenda: int, nuevo_estado: str) -> Agenda:
    agenda = (
        db.query(Agenda)
        .options(*_EAGER_AGENDA)
        .filter(Agenda.id_agenda == id_agenda)
        .first()
    )

    if not agenda:
        raise ValueError(f"La agenda con ID {id_agenda} no fue encontrada.")

    nuevo_estado = nuevo_estado.lower().strip()
    agenda.estado_agenda = nuevo_estado

    if nuevo_estado == "cancelada":
        _liberar_disponibilidades(agenda)

    db.commit()
    db.refresh(agenda)

    if nuevo_estado == "completada":
        from app.controllers.factura_controller import (
            marcar_factura_pagada_por_agenda,
        )

        marcar_factura_pagada_por_agenda(db, id_agenda)

    return agenda


# =========================================================
# CANCELAR (anular) UNA AGENDA
# =========================================================
# No se hace un DELETE físico de la fila: se marca la agenda
# como "cancelada" y se libera su disponibilidad asociada,
# para conservar el historial y no romper la FK de Detalle/Factura.

def cancelar_agenda(db: Session, id_agenda: int) -> bool:
    agenda = (
        db.query(Agenda)
        .options(*_EAGER_AGENDA)
        .filter(Agenda.id_agenda == id_agenda)
        .first()
    )

    if not agenda:
        return False

    agenda.estado_agenda = "cancelada"
    _liberar_disponibilidades(agenda)

    db.commit()
    _notificar_cita(
        id_agenda,
        "Tu cita ha sido cancelada",
        "La cita fue cancelada. Si fue un error, agenda una nueva cita desde la app.",
    )
    return True



# =========================================================

# REPROGRAMAR UNA AGENDA (cambiar fecha/hora)

# =========================================================

# Mueve el detalle de la cita a otro servicio_disponibilidad libre del

# MISMO servicio, libera el horario anterior y ocupa el nuevo.

#

# Los triggers de la BD solo actúan en INSERT/DELETE de detalle (no en

# UPDATE), por eso la disponibilidad se actualiza aquí de forma explícita.

#

# Reglas:

#   - Solo citas "pendiente" o "aceptada".

#   - El horario nuevo debe estar libre, ser futuro y ser del mismo servicio.

#   - Cliente y especialista solo pueden elegir horarios del MISMO

#     especialista de la cita; el administrador puede cambiar también de

#     especialista.

#   - Si un cliente reprograma una cita ya aceptada, vuelve a "pendiente"

#     para que el especialista la confirme otra vez.



ESTADOS_REPROGRAMABLES = ("pendiente", "aceptada")





def reprogramar_agenda(

    db: Session,

    id_agenda: int,

    id_servicio_disponibilidad_nuevo: int,

    usuario: Usuario,

) -> dict:

    try:

        agenda = db.query(Agenda).filter(Agenda.id_agenda == id_agenda).first()



        if not agenda:

            raise ValueError("La cita no existe")



        if agenda.estado_agenda not in ESTADOS_REPROGRAMABLES:

            raise ValueError(

                "Solo se pueden reprogramar citas pendientes o aceptadas"

            )



        detalles = (

            db.query(Detalle)

            .filter(Detalle.id_agenda == id_agenda)

            .all()

        )



        if len(detalles) != 1:

            raise ValueError(

                "Esta cita no se puede reprogramar porque no tiene un único servicio"

            )



        detalle = detalles[0]

        sd_actual = detalle.servicio_disponibilidad

        disp_actual = sd_actual.disponibilidad if sd_actual else None



        if not sd_actual or not disp_actual:

            raise ValueError("No se encontró el horario actual de la cita")



        if id_servicio_disponibilidad_nuevo == detalle.id_servicio_disponibilidad:

            raise ValueError("Elige un horario diferente al actual")



        # Bloqueo de fila (mismo patrón que crear_agenda) para que dos

        # personas no reserven el mismo horario a la vez.

        sd_nuevo = (

            db.query(ServicioDisponibilidad)

            .options(

                joinedload(ServicioDisponibilidad.disponibilidad, innerjoin=True),

                joinedload(ServicioDisponibilidad.servicio, innerjoin=True),

            )

            .filter(

                ServicioDisponibilidad.id_servicio_disponibilidad

                == id_servicio_disponibilidad_nuevo

            )

            .with_for_update()

            .first()

        )



        if not sd_nuevo:

            raise ValueError("No se encontró el horario seleccionado")



        disp_nueva = sd_nuevo.disponibilidad



        if sd_nuevo.id_servicios != sd_actual.id_servicios:

            raise ValueError(

                "El horario elegido no corresponde al servicio de la cita"

            )



        if disp_nueva.estado_disponibilidad != "disponible":

            raise ValueError("El horario seleccionado ya no está disponible")



        inicio_nuevo = datetime.combine(

            disp_nueva.fecha_disponibilidad,

            disp_nueva.hora_inicio_disponibilidad,

        )

        if inicio_nuevo <= datetime.now():

            raise ValueError("El nuevo horario debe ser posterior al momento actual")



        if (

            usuario.rol_usuario != "admin"

            and disp_nueva.id_especialista != disp_actual.id_especialista

        ):

            raise ValueError(

                "Solo puedes elegir otro horario del mismo especialista de la cita"

            )



        # Mover la cita: libera el horario viejo y ocupa el nuevo.

        disp_actual.estado_disponibilidad = "disponible"

        disp_nueva.estado_disponibilidad = "ocupado"

        detalle.id_servicio_disponibilidad = id_servicio_disponibilidad_nuevo



        if usuario.rol_usuario == "cliente" and agenda.estado_agenda == "aceptada":

            agenda.estado_agenda = "pendiente"



        db.commit()
        _notificar_cita(
            id_agenda,
            "Tu cita fue reprogramada",
            "La fecha y hora de tu cita han cambiado. Revisa los nuevos datos.",
        )

        recargada = (
            db.query(Agenda)
            .options(*_EAGER_AGENDA)
            .populate_existing()
            .filter(Agenda.id_agenda == id_agenda)
            .first()
        )
        return _serializar_agenda(recargada)



    except Exception:

        db.rollback()

        raise





# =========================================================

# ELIMINAR UNA AGENDA (solo administrador)

# =========================================================

# Borrado físico: a diferencia de cancelar_agenda (que conserva la fila como

# historial), esto quita la cita y su detalle. No se permite eliminar citas

# completadas ni con factura, porque alimentan los reportes y la facturación

# (factura.id_agenda es ON DELETE RESTRICT).



ESTADOS_QUE_OCUPAN_HORARIO = ("pendiente", "aceptada", "completada")





def eliminar_agenda(db: Session, id_agenda: int) -> bool:

    try:

        agenda = (

            db.query(Agenda)

            .options(

                joinedload(Agenda.detalles)

                .joinedload(Detalle.servicio_disponibilidad)

            )

            .filter(Agenda.id_agenda == id_agenda)

            .first()

        )



        if not agenda:

            return False



        if agenda.estado_agenda == "completada" or agenda.factura is not None:

            raise ValueError(

                "No se puede eliminar una cita completada o con factura: "

                "se conserva como historial"

            )



        ids_disponibilidad = {

            d.servicio_disponibilidad.id_disponibilidad

            for d in agenda.detalles

            if d.servicio_disponibilidad

        }



        db.delete(agenda)

        db.flush()



        # El trigger de la BD marca el horario como "disponible" al borrar el

        # detalle. Si la cita eliminada ya estaba cancelada, otra cita activa

        # pudo haber tomado ese horario: se vuelve a marcar como ocupado.

        for id_disponibilidad in ids_disponibilidad:

            otra_cita_activa = (

                db.query(Detalle.id_detalle)

                .join(Agenda, Agenda.id_agenda == Detalle.id_agenda)

                .join(

                    ServicioDisponibilidad,

                    ServicioDisponibilidad.id_servicio_disponibilidad

                    == Detalle.id_servicio_disponibilidad,

                )

                .filter(

                    ServicioDisponibilidad.id_disponibilidad == id_disponibilidad,

                    Agenda.estado_agenda.in_(ESTADOS_QUE_OCUPAN_HORARIO),

                )

                .first()

            )



            if otra_cita_activa:

                db.query(Disponibilidad).filter(

                    Disponibilidad.id_disponibilidad == id_disponibilidad

                ).update(

                    {"estado_disponibilidad": "ocupado"},

                    synchronize_session=False,

                )



        db.commit()

        return True



    except Exception:

        db.rollback()

        raise
