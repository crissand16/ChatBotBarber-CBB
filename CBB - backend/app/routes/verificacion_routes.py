
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.usuario import Usuario
from app.schema.verificacion_schema import (
    VerificarCodigoRequest,
    ReenviarCodigoRequest,
)
from app.controllers.verificacion_controller import (
    crear_y_enviar_codigo,
    validar_codigo,
)
from app.utils.seguridad import crear_token
from app.utils.response import response_success, response_error


router = APIRouter(
    prefix="/verificacion",
    tags=["Verificación de correo"]
)


@router.post("/registro")
def verificar_registro(
    datos: VerificarCodigoRequest,
    db: Session = Depends(get_db)
):
    try:
        validar_codigo(
            db,
            datos.email,
            datos.codigo,
            "REGISTRO"
        )

        return response_success(
            mensaje="Correo verificado correctamente. Ya puedes iniciar sesión.",
            data={"email_verificado": True},
            code=200
        )

    except ValueError as error:
        return response_error(
            mensaje=str(error),
            error="VERIFICACION_REGISTRO_FAILED",
            code=400
        )

    except Exception:
        db.rollback()
        return response_error(
            mensaje="Error al verificar el correo",
            error="VERIFICACION_ERROR",
            code=500
        )


@router.post("/login")
def verificar_login(
    datos: VerificarCodigoRequest,
    db: Session = Depends(get_db)
):
    try:
        validar_codigo(
            db,
            datos.email,
            datos.codigo,
            "LOGIN"
        )

        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == datos.email)
            .first()
        )

        if not usuario or not usuario.email_verificado:
            return response_error(
                mensaje="El usuario no existe o su correo no está verificado",
                error="USUARIO_NO_VERIFICADO",
                code=401
            )

        return response_success(
            mensaje="Inicio de sesión verificado correctamente",
            data={
                "logueado": True,
                "id_usuario": usuario.id_usuario,
                "nombres": usuario.nombres_usuario,
                "apellidos": usuario.apellidos_usuario,
                "correo": usuario.correo_usuario,
                "rol": usuario.rol_usuario,
                "token": crear_token(
                    usuario.id_usuario,
                    usuario.rol_usuario
                ),
                "token_type": "bearer"
            },
            code=200
        )

    except ValueError as error:
        return response_error(
            mensaje=str(error),
            error="VERIFICACION_LOGIN_FAILED",
            code=400
        )

    except Exception:
        db.rollback()
        return response_error(
            mensaje="Error al verificar el inicio de sesión",
            error="VERIFICACION_ERROR",
            code=500
        )


@router.post("/reenviar-registro")
def reenviar_codigo_registro(
    datos: ReenviarCodigoRequest,
    db: Session = Depends(get_db)
):
    try:
        if datos.tipo != "REGISTRO":
            return response_error(
                mensaje="Esta ruta solo permite reenviar códigos de registro",
                error="TIPO_VERIFICACION_INVALIDO",
                code=400
            )

        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == datos.email)
            .first()
        )

        if not usuario:
            return response_error(
                mensaje="No existe un usuario asociado a ese correo",
                error="USUARIO_NOT_FOUND",
                code=404
            )

        if usuario.email_verificado:
            return response_error(
                mensaje="Este correo ya está verificado",
                error="CORREO_YA_VERIFICADO",
                code=409
            )

        resultado = crear_y_enviar_codigo(
            db,
            datos.email,
            "REGISTRO"
        )

        return response_success(
            mensaje="Código reenviado correctamente",
            data=resultado,
            code=200
        )

    except ValueError as error:
        return response_error(
            mensaje=str(error),
            error="REENVIO_FAILED",
            code=429
        )

    except Exception:
        db.rollback()
        return response_error(
            mensaje="No fue posible reenviar el código",
            error="REENVIO_ERROR",
            code=500
        )


@router.post("/reenviar-login")
def reenviar_codigo_login(
    datos: ReenviarCodigoRequest,
    db: Session = Depends(get_db)
):
    """Reenvía el código de inicio de sesión (el frontend lo usa en la pantalla OTP)."""
    try:
        if datos.tipo != "LOGIN":
            return response_error(
                mensaje="Esta ruta solo permite reenviar códigos de inicio de sesión",
                error="TIPO_VERIFICACION_INVALIDO",
                code=400
            )

        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == datos.email)
            .first()
        )

        if not usuario or not usuario.email_verificado:
            # No se revela si el correo existe; se mantiene el mismo mensaje.
            return response_error(
                mensaje="No fue posible reenviar el código a ese correo",
                error="REENVIO_LOGIN_RECHAZADO",
                code=404
            )

        resultado = crear_y_enviar_codigo(db, datos.email, "LOGIN")

        return response_success(
            mensaje="Código reenviado correctamente",
            data=resultado,
            code=200
        )

    except ValueError as error:
        return response_error(
            mensaje=str(error),
            error="REENVIO_LOGIN_FAILED",
            code=429
        )

    except Exception:
        db.rollback()
        return response_error(
            mensaje="No fue posible reenviar el código",
            error="REENVIO_LOGIN_ERROR",
            code=500
        )
