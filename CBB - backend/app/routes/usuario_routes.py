import logging

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.config.database import get_db
from app.utils.auth import get_usuario_actual, requerir_roles
from app.controllers.verificacion_controller import (
    crear_y_enviar_codigo,
    EnvioCodigoError,
)
from sqlalchemy import or_

from app.schema.usuario_schema import (
    LoginRequest, UsuarioCreate, UsuarioOut, UsuarioPerfilUpdate
)
from app.controllers.usuario_controller import (
    obtener_clientes,
    obtener_usuarios,
    obtener_especialistas,
    obtener_administradores,
    obtener_usuario,
    preparar_datos_registro,
    login_usuario,
    actualizar_perfil,
    desactivar_especialista,
    desactivar_cliente,
    reactivar_usuario,
    promover_a_especialista,
    revertir_a_cliente,
)

from app.models.usuario import Usuario
from app.utils.auth import (
    get_usuario_actual,
    requerir_roles,
    verificar_propietario
)

from app.utils.errores import Conflicto, NoEncontrado
from app.utils.response import (
    response_success,
    response_error
)

logger = logging.getLogger(__name__)

router = APIRouter(
        prefix="/usuarios",
        tags=["Usuarios"]
)


def _serializar_lista(usuarios):
    return [UsuarioOut.model_validate(u).model_dump() for u in usuarios]


# =========================================================
# LISTAR TODOS LOS USUARIOS
# =========================================================

@router.get("", dependencies=[Depends(requerir_roles("admin"))])
def listar_usuarios(db: Session = Depends(get_db)):
    try:
        usuarios = obtener_usuarios(db)

        if not usuarios:
            return response_error(
                mensaje="No existen usuarios registrados",
                error="USUARIOS_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Usuarios encontrados",
            data=_serializar_lista(usuarios),
            code=200
        )

    except Exception as error:
        return response_error(
            mensaje="Error al consultar usuarios",
            error=str(error),
            code=500
        )


# =========================================================
# LISTAR CLIENTES
# =========================================================

@router.get("/clientes", dependencies=[Depends(requerir_roles("admin"))])
def listar_clientes(db: Session = Depends(get_db)):
    try:
        clientes = obtener_clientes(db)

        if not clientes:
            return response_error(
                mensaje="No existen clientes registrados",
                error="CLIENTES_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Clientes encontrados",
            data=_serializar_lista(clientes),
            code=200
        )

    except Exception as error:
        return response_error(
            mensaje="Error al consultar clientes",
            error=str(error),
            code=500
        )


# =========================================================
# LISTAR ESPECIALISTAS
# =========================================================

@router.get("/especialistas", dependencies=[Depends(get_usuario_actual)])
def listar_especialistas(db: Session = Depends(get_db)):
    try:
        especialistas = obtener_especialistas(db)

        if not especialistas:
            return response_error(
                mensaje="No existen especialistas registrados",
                error="ESPECIALISTAS_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Especialistas encontrados",
            data=_serializar_lista(especialistas),
            code=200
        )

    except Exception as error:
        return response_error(
            mensaje="Error al consultar especialistas",
            error=str(error),
            code=500
        )


# =========================================================
# LISTAR ADMINISTRADORES
# =========================================================

@router.get("/administradores", dependencies=[Depends(requerir_roles("admin"))])
def listar_administradores(db: Session = Depends(get_db)):
    try:
        administradores = obtener_administradores(db)

        if not administradores:
            return response_error(
                mensaje="No existen administradores registrados",
                error="ADMINISTRADORES_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Administradores encontrados",
            data=_serializar_lista(administradores),
            code=200
        )

    except Exception as error:
        return response_error(
            mensaje="Error al consultar administradores",
            error=str(error),
            code=500
        )


# =========================================================
# CONSULTAR USUARIO
# =========================================================

@router.get("/{id_usuario}")
def consultar_usuario(
    id_usuario: str,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual)
):
    # Cada usuario solo consulta sus propios datos (el admin consulta cualquiera)
    verificar_propietario(actual, id_usuario)

    try:
        usuario = obtener_usuario(db, id_usuario)

        if not usuario:
            return response_error(
                mensaje="El usuario no existe",
                error="USUARIO_NOT_FOUND",
                code=404
            )

        return response_success(
            mensaje="Usuario encontrado",
            data=UsuarioOut.model_validate(usuario).model_dump(),
            code=200
        )

    except Exception as error:
        return response_error(
            mensaje="Error al consultar usuario",
            error=str(error),
            code=500
        )

# =========================================================
# REGISTRAR USUARIO
# =========================================================



@router.post("/registro")
def crear_usuario(datos: UsuarioCreate, db: Session = Depends(get_db)):
    try:
        correo = str(datos.correo_usuario).strip().lower()

        # Comprobar si el documento o correo ya están registrados.
        usuario_existente = (
            db.query(Usuario)
            .filter(
                or_(
                    Usuario.id_usuario == datos.id_usuario,
                    Usuario.correo_usuario == correo
                )
            )
            .first()
        )

        if usuario_existente:
            return response_error(
                mensaje="Ya existe una cuenta con ese documento o correo electrónico",
                error="USUARIO_ALREADY_EXISTS",
                code=409
            )

        # Preparar los datos sin crear todavía el usuario.
        datos_registro = datos.model_dump()
        datos_registro["correo_usuario"] = correo
        datos_registro = preparar_datos_registro(datos_registro)

        # Enviar el OTP y almacenar los datos temporalmente.
        resultado = crear_y_enviar_codigo(
            db=db,
            email=correo,
            tipo="REGISTRO",
            datos_registro=datos_registro
        )

        return response_success(
            mensaje="Registro iniciado. Revisa tu correo para verificar la cuenta.",
            data={
                "correo": correo,
                "email_verificado": False,
                "verificacion_requerida": True,
                "expira_en_segundos": resultado["expira_en_segundos"]
            },
            code=201
        )

    except ValueError as error:
        db.rollback()
        return response_error(
            mensaje=str(error),
            error="USUARIO_CREATE_FAILED",
            code=409
        )

    except EnvioCodigoError:
        # El usuario sí quedó validado; lo que falló fue el envío del correo.
        db.rollback()
        logger.exception("No se pudo enviar el código de verificación")
        return response_error(
            mensaje=(
                "No pudimos enviar el código a tu correo. "
                "Verifica que esté bien escrito e inténtalo de nuevo en unos minutos."
            ),
            error="EMAIL_SEND_FAILED",
            code=502
        )

    except Exception:
        db.rollback()
        logger.exception("Error al iniciar el registro")
        return response_error(
            mensaje="No fue posible iniciar el registro o enviar el código",
            error="USUARIO_CREATE_FAILED",
            code=500
        )



# =========================================================
# LOGIN
# =========================================================


@router.post("/login")
def login(datos: LoginRequest, db: Session = Depends(get_db)):
    try:
        usuario = login_usuario(
            db,
            datos.correo_usuario,
            datos.contrasena_usuario
        )

        if not usuario:
            return response_error(
                mensaje="Correo o contraseña incorrectos",
                error="LOGIN_INVALID",
                code=401,
                data={"logueado": False}
            )

        if not usuario["email_verificado"]:
            return response_error(
                mensaje="Debes verificar tu correo antes de iniciar sesión. Solicita un nuevo código de registro.",
                error="EMAIL_NOT_VERIFIED",
                code=403
            )

        resultado = crear_y_enviar_codigo(
            db,
            usuario["correo"],
            "LOGIN"
        )

        return response_success(
            mensaje="Código de inicio de sesión enviado a tu correo",
            data={
                "correo": usuario["correo"],
                "verificacion_requerida": True,
                "expira_en_segundos": resultado["expira_en_segundos"]
            },
            code=200
        )

    except ValueError as error:
        return response_error(
            mensaje=str(error),
            error="LOGIN_VERIFICATION_FAILED",
            code=429
        )

    except Exception:
        db.rollback()
        return response_error(
            mensaje="Error al iniciar el proceso de autenticación",
            error="LOGIN_ERROR",
            code=500
        )



# =========================================================
# TRADUCTOR DE ERRORES DE NEGOCIO A HTTP
# =========================================================

def _error_negocio(error: ValueError, codigo_error: str):
    if isinstance(error, NoEncontrado):
        code = 404
    elif isinstance(error, Conflicto):
        code = 409
    else:
        code = 400

    return response_error(mensaje=str(error), error=codigo_error, code=code)


# =========================================================
# EDITAR ESPECIALISTA
# =========================================================

@router.put("/especialistas/{id_usuario}")
def editar_especialista(
    id_usuario: str,
    datos: UsuarioPerfilUpdate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual)
):

    # El especialista solo edita su propio perfil (el admin edita cualquiera)
    verificar_propietario(actual, id_usuario)

    try:
        especialista = actualizar_perfil(
            db, id_usuario, datos.model_dump(exclude_unset=True), "especialista"
        )

        return response_success(
            mensaje="Especialista actualizado exitosamente",
            data=UsuarioOut.model_validate(especialista).model_dump(),
            code=200
        )

    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "ESPECIALISTA_UPDATE_FAILED")

    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al actualizar el especialista",
            error=str(error),
            code=500
        )


# =========================================================
# DESACTIVAR ESPECIALISTA (borrado lógico)
# =========================================================

@router.delete("/especialistas/{id_usuario}", dependencies=[Depends(requerir_roles("admin"))])
def desactivar_especialista_ruta(id_usuario: str, db: Session = Depends(get_db)):
    try:
        especialista = desactivar_especialista(db, id_usuario)

        return response_success(
            mensaje="Especialista desactivado exitosamente",
            data=UsuarioOut.model_validate(especialista).model_dump(),
            code=200
        )

    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "ESPECIALISTA_DEACTIVATE_FAILED")

    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al desactivar el especialista",
            error=str(error),
            code=500
        )


# =========================================================
# DAR DE BAJA / REACTIVAR USUARIOS (solo admin)
# =========================================================

@router.delete("/clientes/{id_usuario}", dependencies=[Depends(requerir_roles("admin"))])
def desactivar_cliente_ruta(id_usuario: str, db: Session = Depends(get_db)):
    try:
        cliente = desactivar_cliente(db, id_usuario)
        return response_success(
            mensaje="Cliente desactivado exitosamente",
            data=UsuarioOut.model_validate(cliente).model_dump(),
            code=200
        )
    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "CLIENTE_DEACTIVATE_FAILED")
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al desactivar el cliente",
            error=str(error),
            code=500
        )


@router.patch(
    "/especialistas/{id_usuario}/reactivar",
    dependencies=[Depends(requerir_roles("admin"))],
)
def reactivar_especialista_ruta(id_usuario: str, db: Session = Depends(get_db)):
    try:
        especialista = reactivar_usuario(db, id_usuario, "especialista")
        return response_success(
            mensaje="Especialista reactivado exitosamente",
            data=UsuarioOut.model_validate(especialista).model_dump(),
            code=200
        )
    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "ESPECIALISTA_REACTIVATE_FAILED")
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al reactivar el especialista",
            error=str(error),
            code=500
        )


@router.patch(
    "/clientes/{id_usuario}/reactivar",
    dependencies=[Depends(requerir_roles("admin"))],
)
def reactivar_cliente_ruta(id_usuario: str, db: Session = Depends(get_db)):
    try:
        cliente = reactivar_usuario(db, id_usuario, "cliente")
        return response_success(
            mensaje="Cliente reactivado exitosamente",
            data=UsuarioOut.model_validate(cliente).model_dump(),
            code=200
        )
    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "CLIENTE_REACTIVATE_FAILED")
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al reactivar el cliente",
            error=str(error),
            code=500
        )


# =========================================================
# EDITAR PERFIL DEL CLIENTE
# =========================================================

@router.put("/clientes/{id_usuario}/perfil")
def editar_perfil_cliente(
    id_usuario: str,
    datos: UsuarioPerfilUpdate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
     # Cada cliente solo edita su propio perfil (el admin edita cualquiera)
    verificar_propietario(actual, id_usuario)

    try:
        cliente = actualizar_perfil(
            db, id_usuario, datos.model_dump(exclude_unset=True), "cliente"
        )

        return response_success(
            mensaje="Perfil actualizado exitosamente",
            data=UsuarioOut.model_validate(cliente).model_dump(),
            code=200
        )

    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "PERFIL_UPDATE_FAILED")

    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al actualizar el perfil",
            error=str(error),
            code=500
        )


# =========================================================
# PROMOVER CLIENTE A ESPECIALISTA (solo admin)
# =========================================================

@router.patch(
    "/clientes/{id_usuario}/promover-especialista",
    dependencies=[Depends(requerir_roles("admin"))],
)
def promover_cliente_a_especialista(
    id_usuario: str,
    db: Session = Depends(get_db),
):
    try:
        cliente = promover_a_especialista(db, id_usuario)
        return response_success(
            mensaje="El cliente ahora es especialista",
            data=UsuarioOut.model_validate(cliente).model_dump(),
            code=200
        )
    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "PROMOCION_ESPECIALISTA_FAILED")
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="No se pudo promover al cliente",
            error=str(error),
            code=500
        )


# =========================================================
# REVERTIR ESPECIALISTA A CLIENTE (solo admin)
# =========================================================

@router.patch(
    "/especialistas/{id_usuario}/revertir-cliente",
    dependencies=[Depends(requerir_roles("admin"))],
)
def revertir_especialista_a_cliente(
    id_usuario: str,
    db: Session = Depends(get_db),
):
    try:
        cliente = revertir_a_cliente(db, id_usuario)
        return response_success(
            mensaje="El especialista ahora es cliente",
            data=UsuarioOut.model_validate(cliente).model_dump(),
            code=200
        )
    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "REVERSION_ESPECIALISTA_FAILED")
    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="No se pudo revertir al especialista",
            error=str(error),
            code=500
        )


# =========================================================
# EDITAR PERFIL DEL ADMINISTRADOR
# =========================================================

@router.put("/admin/{id_usuario}/perfil")
def editar_perfil_admin(
    id_usuario: str,
    datos: UsuarioPerfilUpdate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(get_usuario_actual),
):
     # Cada admin solo edita su propio perfil
    verificar_propietario(actual, id_usuario)

    try:
        admin = actualizar_perfil(
            db, id_usuario, datos.model_dump(exclude_unset=True), "admin"
        )

        return response_success(
            mensaje="Perfil actualizado exitosamente",
            data=UsuarioOut.model_validate(admin).model_dump(),
            code=200
        )

    except ValueError as error:
        db.rollback()
        return _error_negocio(error, "PERFIL_UPDATE_FAILED")

    except Exception as error:
        db.rollback()
        return response_error(
            mensaje="Error al actualizar el perfil",
            error=str(error),
            code=500
        )

