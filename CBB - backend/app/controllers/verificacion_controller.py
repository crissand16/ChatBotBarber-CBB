
import logging
import threading
from datetime import datetime, timedelta, date

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.models.usuario import Usuario
from app.models.verificacion_email import VerificacionEmail
from app.utils.otp import generar_codigo, generar_hash, verificar_codigo
from app.services.email_service import enviar_codigo


EXPIRACION_MINUTOS = 5
TIEMPO_REENVIO_SEGUNDOS = 60
MAX_INTENTOS = 5

logger = logging.getLogger(__name__)


def _enviar_bienvenida(email: str, nombre: str):
    """Correo de bienvenida en segundo plano; un fallo SMTP no anula el alta."""
    def enviar():
        try:
            from app.services.email_service import enviar_correo_bienvenida
            enviar_correo_bienvenida(email, nombre)
        except Exception:
            logger.exception("No se pudo enviar el correo de bienvenida a %s", email)

    threading.Thread(target=enviar, daemon=True).start()


class EnvioCodigoError(RuntimeError):
    """No se pudo entregar el código por correo (SMTP).

    Se distingue de otros fallos (por ejemplo de base de datos) para poder
    mostrarle al usuario un mensaje que explique qué pasó realmente.
    """


def crear_y_enviar_codigo(
    db: Session,
    email: str,
    tipo: str,
    datos_registro: dict | None = None
):
    email = email.strip().lower()

    if tipo not in ("REGISTRO", "LOGIN"):
        raise ValueError("Tipo de verificación inválido")

    if tipo == "REGISTRO" and datos_registro is None:
        # Compatibilidad temporal con la ruta antigua.
        # La nueva ruta deberá enviar los datos del registro.
        pass

    ultimo_codigo = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado.is_(False)
        )
        .order_by(VerificacionEmail.creado_en.desc())
        .first()
    )

    ahora = datetime.now()

    if ultimo_codigo and ultimo_codigo.creado_en:
        segundos = (ahora - ultimo_codigo.creado_en).total_seconds()

        if segundos < TIEMPO_REENVIO_SEGUNDOS:
            raise ValueError(
                "Debes esperar 60 segundos antes de solicitar otro código"
            )

    anteriores = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado.is_(False)
        )
        .all()
    )

    codigo = generar_codigo()

    nuevo = VerificacionEmail(
        email=email,
        codigo_hash=generar_hash(codigo),
        tipo=tipo,
        expiracion=ahora + timedelta(minutes=EXPIRACION_MINUTOS),
        intentos=0,
        verificado=False,
        datos_registro=datos_registro if tipo == "REGISTRO" else None
    )

    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)

    try:
        enviar_codigo(email, codigo)
    except Exception as error:
        db.delete(nuevo)
        db.commit()
        raise EnvioCodigoError(
            "No fue posible enviar el código al correo"
        ) from error

    # Invalidar los códigos anteriores solamente después del envío exitoso.
    for anterior in anteriores:
        anterior.verificado = True
        anterior.datos_registro = None

    db.commit()

    return {
        "correo": email,
        "mensaje": "Código enviado correctamente",
        "expira_en_segundos": EXPIRACION_MINUTOS * 60
    }


def validar_codigo(db: Session, email: str, codigo: str, tipo: str):
    email = email.strip().lower()

    if tipo not in ("REGISTRO", "LOGIN"):
        raise ValueError("Tipo de verificación inválido")

    registro = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado.is_(False)
        )
        .order_by(VerificacionEmail.creado_en.desc())
        .first()
    )

    if not registro:
        raise ValueError("No existe un código pendiente de verificación")

    ahora = datetime.now()

    if ahora > registro.expiracion:
        registro.verificado = True
        registro.datos_registro = None
        db.commit()
        raise ValueError("El código ha expirado. Solicita uno nuevo")

    if registro.intentos >= MAX_INTENTOS:
        registro.verificado = True
        registro.datos_registro = None
        db.commit()
        raise ValueError(
            "Superaste el máximo de intentos. Solicita otro código"
        )

    if not verificar_codigo(codigo, registro.codigo_hash):
        registro.intentos += 1

        if registro.intentos >= MAX_INTENTOS:
            registro.verificado = True
            registro.datos_registro = None

        db.commit()
        raise ValueError("El código ingresado es incorrecto")

    # El código queda consumido y no puede reutilizarse.
    registro.verificado = True

    if tipo == "REGISTRO":
        datos = registro.datos_registro

        # La nueva ruta de registro debe guardar los datos temporalmente.
        if not datos:
            db.rollback()
            raise ValueError(
                "No se encontraron los datos pendientes del registro"
            )

        fecha_nacimiento = datos.get("fecha_nacimiento_usuario")

        if isinstance(fecha_nacimiento, str):
            fecha_nacimiento = date.fromisoformat(fecha_nacimiento)

        nuevo_usuario = Usuario(
            id_usuario=datos["id_usuario"],
            nombres_usuario=datos["nombres_usuario"],
            apellidos_usuario=datos["apellidos_usuario"],
            correo_usuario=email,
            contrasena_usuario=datos["contrasena_usuario"],
            fecha_nacimiento_usuario=fecha_nacimiento,
            telefono_usuario=datos.get("telefono_usuario"),
            rol_usuario="cliente",
            fecha_registro_usuario=ahora,
            email_verificado=True
        )

        db.add(nuevo_usuario)

        # Los datos personales dejan de ser necesarios en la tabla OTP.
        registro.datos_registro = None

        try:
            db.commit()
        except IntegrityError as error:
            db.rollback()
            raise ValueError(
                "Ya existe una cuenta con ese documento o correo electrónico"
            ) from error

        _enviar_bienvenida(
            email,
            f"{nuevo_usuario.nombres_usuario} {nuevo_usuario.apellidos_usuario}".strip(),
        )

        return True

    # Para LOGIN solamente se consume el código.
    db.commit()

    return True
