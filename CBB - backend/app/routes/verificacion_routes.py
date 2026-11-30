import logging
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.usuario import Usuario
from app.models.verificacion_email import VerificacionEmail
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

from app.services.email_service import (
    enviar_correo_bienvenida,
    enviar_notificacion_inicio_sesion,
)

logger = logging.getLogger(__name__)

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

        email = datos.email.strip().lower()


        return response_success(
            mensaje="Correo verificado correctamente. Tu cuenta ya está creada.",
            data={"email_verificado": True},
            code=200
        )

    except ValueError as error:
        db.rollback()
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

        email = datos.email.strip().lower()

        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == email)
            .first()
        )

        if not usuario or not usuario.email_verificado:
            return response_error(
                mensaje="El usuario no existe o su correo no está verificado",
                error="USUARIO_NO_VERIFICADO",
                code=401
            )

        try:
            enviar_notificacion_inicio_sesion(
                email_destino=usuario.correo_usuario,
                nombre_usuario=usuario.nombres_usuario
            )
        except Exception:
            logger.exception(
                "El usuario inició sesión, pero falló la notificación por correo"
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
        db.rollback()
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

        email = datos.email.strip().lower()

        # Comprobar si el correo ya tiene una cuenta definitiva.
        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == email)
            .first()
        )

        if usuario:
            if usuario.email_verificado:
                return response_error(
                    mensaje="Este correo ya está verificado",
                    error="CORREO_YA_VERIFICADO",
                    code=409
                )

            return response_error(
                mensaje="No existe un registro pendiente válido para este correo",
                error="REGISTRO_PENDIENTE_NO_ENCONTRADO",
                code=404
            )

        # Recuperar los datos temporales del último registro pendiente.
        pendiente = (
            db.query(VerificacionEmail)
            .filter(
                VerificacionEmail.email == email,
                VerificacionEmail.tipo == "REGISTRO",
                VerificacionEmail.verificado.is_(False),
                VerificacionEmail.datos_registro.isnot(None)
            )
            .order_by(VerificacionEmail.creado_en.desc())
            .first()
        )

        if not pendiente:
            return response_error(
                mensaje="No existe un registro pendiente para ese correo",
                error="REGISTRO_PENDIENTE_NO_ENCONTRADO",
                code=404
            )

        resultado = crear_y_enviar_codigo(
            db=db,
            email=email,
            tipo="REGISTRO",
            datos_registro=pendiente.datos_registro
        )

        return response_success(
            mensaje="Código de registro reenviado correctamente",
            data=resultado,
            code=200
        )

    except ValueError as error:
        db.rollback()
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
    try:
        if datos.tipo != "LOGIN":
            return response_error(
                mensaje="Esta ruta solo permite reenviar códigos de inicio de sesión",
                error="TIPO_VERIFICACION_INVALIDO",
                code=400
            )

        email = datos.email.strip().lower()

        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == email)
            .first()
        )

        if not usuario or not usuario.email_verificado:
            return response_error(
                mensaje="No fue posible reenviar el código a ese correo",
                error="REENVIO_LOGIN_RECHAZADO",
                code=404
            )

        resultado = crear_y_enviar_codigo(
            db,
            email,
            "LOGIN"
        )

        return response_success(
            mensaje="Código reenviado correctamente",
            data=resultado,
            code=200
        )

    except ValueError as error:
        db.rollback()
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
