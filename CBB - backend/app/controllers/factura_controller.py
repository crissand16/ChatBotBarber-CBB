import logging
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.models.factura import Factura
from app.models.agenda import Agenda

TASA_IVA = Decimal("0.19")

logger = logging.getLogger(__name__)


# =========================================================
# CREAR FACTURA A PARTIR DE UNA AGENDA
# =========================================================

def crear_factura(db: Session, datos: dict):
    agenda = db.query(Agenda).filter(Agenda.id_agenda == datos["id_agenda"]).first()
    if not agenda:
        raise ValueError("La agenda indicada no existe")

    # Los importes ya no se toman del cliente: se derivan del precio real de
    # la agenda con la misma tasa del 19 % que aplica el trigger de la BD.
    subtotal = Decimal(str(agenda.precio_total)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    iva = (subtotal * TASA_IVA).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    nueva = Factura(
        id_agenda=datos["id_agenda"],
        subtotal_factura=subtotal,
        iva_factura=iva,
        total_factura=subtotal + iva,
        metodo_pago_factura=datos.get("metodo_pago_factura") or "efectivo"
    )

    try:
        db.add(nueva)
        db.commit()
        db.refresh(nueva)
        return nueva
    except IntegrityError:
        db.rollback()
        raise ValueError("La agenda indicada ya tiene una factura registrada")


def crear_factura_automatica(db: Session, id_agenda: int):
    """Genera la factura al agendar. Nunca rompe la cita si falla.

    Se llama después de confirmar la agenda. La factura nace en 'pendiente'
    y pasa a 'pagada' cuando la cita se completa.
    """
    try:
        return crear_factura(
            db,
            {"id_agenda": id_agenda, "metodo_pago_factura": "efectivo"},
        )
    except Exception:
        db.rollback()
        logger.exception(
            "No se pudo generar la factura automática de la agenda %s",
            id_agenda,
        )
        return None


def marcar_factura_pagada_por_agenda(db: Session, id_agenda: int):
    """La factura sigue el estado de la cita: completada => pagada."""
    factura = obtener_factura_por_agenda(db, id_agenda)
    if factura and factura.estado_factura != "pagada":
        factura.estado_factura = "pagada"
        db.commit()
        db.refresh(factura)
    return factura


# =========================================================
# LISTAR TODAS LAS FACTURAS
# =========================================================

def obtener_facturas(db: Session):
    return db.query(Factura).order_by(Factura.id_factura.asc()).all()


# =========================================================
# LISTAR FACTURAS DE UN CLIENTE
# =========================================================

def obtener_facturas_cliente(db: Session, id_cliente: str):
    return (
        db.query(Factura)
        .join(Agenda, Factura.id_agenda == Agenda.id_agenda)
        .filter(Agenda.id_cliente == id_cliente)
        .order_by(Factura.fecha_factura.desc(), Factura.id_factura.desc())
        .all()
    )


# =========================================================
# OBTENER UNA FACTURA POR ID
# =========================================================

def obtener_factura_por_id(db: Session, id_factura: int):
    return db.query(Factura).filter(Factura.id_factura == id_factura).first()


# =========================================================
# OBTENER LA FACTURA DE UNA AGENDA
# =========================================================

def obtener_factura_por_agenda(db: Session, id_agenda: int):
    return db.query(Factura).filter(Factura.id_agenda == id_agenda).first()


# =========================================================
# ACTUALIZAR ESTADO DE UNA FACTURA (pendiente -> pagada)
# =========================================================

def actualizar_estado_factura(db: Session, id_factura: int, nuevo_estado: str):
    factura = obtener_factura_por_id(db, id_factura)
    if not factura:
        raise ValueError("La factura indicada no existe")

    nuevo_estado = nuevo_estado.lower().strip()
    if nuevo_estado not in ("pendiente", "pagada"):
        raise ValueError("Estado no permitido. Use 'pendiente' o 'pagada'")

    factura.estado_factura = nuevo_estado
    db.commit()
    db.refresh(factura)
    return factura
