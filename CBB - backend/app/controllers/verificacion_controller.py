
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.models.usuario import Usuario
from app.models.verificacion_email import VerificacionEmail
from app.utils.otp import generar_codigo, generar_hash, verificar_codigo
from app.services.email_service import enviar_codigo


EXPIRACION_MINUTOS = 5
TIEMPO_REENVIO_SEGUNDOS = 60
MAX_INTENTOS = 5


def crear_y_enviar_codigo(db: Session, email: str, tipo: str):
    email = email.strip().lower()

    if tipo not in ("REGISTRO", "LOGIN"):
        raise ValueError("Tipo de verificación inválido")

    ultimo_codigo = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado == False
        )
        .order_by(VerificacionEmail.creado_en.desc())
        .first()
    )

    ahora = datetime.now()

    if ultimo_codigo and ultimo_codigo.creado_en:
        segundos = (ahora - ultimo_codigo.creado_en).total_seconds()

        if segundos < TIEMPO_REENVIO_SEGUNDOS:
            raise ValueError("Debes esperar 60 segundos antes de solicitar otro código")

    # Se consultan los códigos anteriores, pero solo se invalidan después de
    # enviar el nuevo con éxito. Si el SMTP falla, el usuario conserva su
    # código vigente en vez de quedarse sin ninguno.
    anteriores = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado == False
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
        verificado=False
    )

    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)

    try:
        enviar_codigo(email, codigo)
    except Exception as error:
        db.delete(nuevo)
        db.commit()
        raise RuntimeError("No fue posible enviar el código al correo") from error

    for anterior in anteriores:
        anterior.verificado = True
    db.commit()

    return {
        "correo": email,
        "mensaje": "Código enviado correctamente",
        "expira_en_segundos": EXPIRACION_MINUTOS * 60
    }


def validar_codigo(db: Session, email: str, codigo: str, tipo: str):
    email = email.strip().lower()

    registro = (
        db.query(VerificacionEmail)
        .filter(
            VerificacionEmail.email == email,
            VerificacionEmail.tipo == tipo,
            VerificacionEmail.verificado == False
        )
        .order_by(VerificacionEmail.creado_en.desc())
        .first()
    )

    if not registro:
        raise ValueError("No existe un código pendiente de verificación")

    ahora = datetime.now()

    if ahora > registro.expiracion:
        registro.verificado = True
        db.commit()
        raise ValueError("El código ha expirado. Solicita uno nuevo")

    if registro.intentos >= MAX_INTENTOS:
        registro.verificado = True
        db.commit()
        raise ValueError("Superaste el máximo de intentos. Solicita otro código")

    if not verificar_codigo(codigo, registro.codigo_hash):
        registro.intentos += 1

        if registro.intentos >= MAX_INTENTOS:
            registro.verificado = True

        db.commit()
        raise ValueError("El código ingresado es incorrecto")

    # El código queda consumido y no puede reutilizarse
    registro.verificado = True

    if tipo == "REGISTRO":
        usuario = (
            db.query(Usuario)
            .filter(Usuario.correo_usuario == email)
            .first()
        )

        if not usuario:
            db.rollback()
            raise ValueError("No existe un usuario asociado a ese correo")

        usuario.email_verificado = True

    db.commit()

    return True
