
import smtplib
from email.message import EmailMessage

from app.config.settings import (
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_USE_TLS,
)


def enviar_codigo(email_destino: str, codigo: str):
    if not SMTP_USER or not SMTP_PASSWORD:
        raise RuntimeError("Falta configurar SMTP_USER o SMTP_PASSWORD")

    mensaje = EmailMessage()
    mensaje["Subject"] = "Código de verificación - ChatBotBarber"
    mensaje["From"] = SMTP_USER
    mensaje["To"] = email_destino

    mensaje.set_content(f"""
Hola,

Tu código de verificación para ChatBotBarber es:

{codigo}

Este código vence en 5 minutos.

Si no solicitaste esta verificación, ignora este mensaje.

Equipo ChatBotBarber.
""")

    with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as servidor:
        if SMTP_USE_TLS:
            servidor.starttls()

        servidor.login(SMTP_USER, SMTP_PASSWORD)
        servidor.send_message(mensaje)
