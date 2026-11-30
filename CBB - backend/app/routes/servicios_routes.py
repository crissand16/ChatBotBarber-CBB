from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.config.database import get_db
from app.schema.servicios_schema import ServicioCreate, ServicioUpdate, ServicioOut
from app.controllers.servicios_controller import (
    listar_servicios,
    obtener_servicio_por_id,
    crear_servicio,
    actualizar_servicio,
    eliminar_servicio
)
from app.utils.response import response_success, response_error
from app.utils.auth import get_usuario_actual, requerir_roles

router = APIRouter(
    prefix="/servicios",
    tags=["Servicios"],
    dependencies=[Depends(get_usuario_actual)]
)

# =========================================================
# LISTAR TODOS LOS SERVICIOS
# =========================================================


@router.get("")
def obtener_todos(db: Session = Depends(get_db)):
    try:
        servicios = listar_servicios(db)
        if not servicios:
            return response_error(
                mensaje="No existen servicios registrados",
                error="SERVICIOS_NOT_FOUND",
                code=404
            )

        data = [ServicioOut.model_validate(s).model_dump() for s in servicios]

        return response_success(
            mensaje="Servicios obtenidos exitosamente",
            data=data,
            code=200
        )
    except Exception as error:
        return response_error(
            mensaje="Error al consultar servicios",
            error=str(error),
            code=500
        )

# =========================================================
# OBTENER SERVICIO POR ID
# =========================================================


@router.get("/{id_servicio}")
def obtener_por_id(id_servicio: int, db: Session = Depends(get_db)):
    try:
        servicio = obtener_servicio_por_id(db, id_servicio)
        if not servicio:
            return response_error(
                mensaje=f"No se encontró el servicio con ID {id_servicio}",
                error="SERVICIO_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Servicio encontrado",
            data=ServicioOut.model_validate(servicio).model_dump(),
            code=200
        )
    except Exception as error:
        return response_error(
            mensaje="Error al obtener el servicio",
            error=str(error),
            code=500
        )

# =========================================================
# CREAR UN NUEVO SERVICIO
# =========================================================


@router.post("", dependencies=[Depends(requerir_roles("admin"))])
def registrar_servicio(datos: ServicioCreate, db: Session = Depends(get_db)):
    try:
        nuevo_servicio = crear_servicio(db, datos.model_dump())

        return response_success(
            mensaje="Servicio creado exitosamente",
            data=ServicioOut.model_validate(nuevo_servicio).model_dump(),
            code=201
        )
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al registrar el servicio",
            error=str(error),
            code=500
        )

# =========================================================
# ACTUALIZAR UN SERVICIO (parcial)
# =========================================================


@router.put("/{id_servicio}", dependencies=[Depends(requerir_roles("admin"))])
def editar_servicio(id_servicio: int, datos: ServicioUpdate, db: Session = Depends(get_db)):
    try:
        actualizado = actualizar_servicio(db, id_servicio, datos.model_dump(exclude_unset=True))

        if not actualizado:
            return response_error(
                mensaje="Servicio no encontrado",
                error="SERVICIO_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Servicio actualizado exitosamente",
            data=ServicioOut.model_validate(actualizado).model_dump(),
            code=200
        )
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al actualizar servicio",
            error=str(error),
            code=500
        )

# =========================================================
# ELIMINAR UN SERVICIO
# =========================================================


@router.delete("/{id_servicio}", dependencies=[Depends(requerir_roles("admin"))])
def borrar_servicio(id_servicio: int, db: Session = Depends(get_db)):
    try:
        eliminado = eliminar_servicio(db, id_servicio)

        if eliminado is None:
            return response_error(
                mensaje="Servicio no encontrado",
                error="SERVICIO_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Servicio eliminado exitosamente",
            code=200
        )
    except ValueError as error:
        db.rollback()
        return response_error(
            mensaje=str(error),
            error="SERVICIO_IN_USE",
            code=409
        )
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al eliminar servicio",
            error=str(error),
            code=500
        )
