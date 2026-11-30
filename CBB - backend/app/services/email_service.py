from pathlib import Path
import smtplib
from email.message import EmailMessage
from email.utils import make_msgid
import mimetypes

from app.config.settings import (
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_USE_TLS,
)

LOGO_PATH = (
    Path(__file__).resolve().parents[3]
    / "CBB - frontend"
    / "src"
    / "assets"
    / "logo.svg"
)

# Sin timeout, smtplib espera indefinidamente a que el servidor responda.
# En redes que bloquean SMTP saliente eso deja colgados registro, login y
# confirmaciones. 20 s es suficiente y hace que el fallo sea explícito.
SMTP_TIMEOUT_SEGUNDOS = 20


def _smtp_conectado():
    """Servidor SMTP conectado y autenticado, listo para usar en `with`.

    El puerto 465 exige SMTP_SSL (TLS implícito); el 587 usa STARTTLS.
    """
    if not SMTP_USER or not SMTP_PASSWORD:
        raise RuntimeError("Falta configurar SMTP_USER o SMTP_PASSWORD")

    puerto = int(SMTP_PORT)
    if puerto == 465:
        servidor = smtplib.SMTP_SSL(
            SMTP_HOST, puerto, timeout=SMTP_TIMEOUT_SEGUNDOS
        )
    else:
        servidor = smtplib.SMTP(
            SMTP_HOST, puerto, timeout=SMTP_TIMEOUT_SEGUNDOS
        )
        if SMTP_USE_TLS:
            servidor.starttls()

    servidor.login(SMTP_USER, SMTP_PASSWORD)
    return servidor


def _construir_html_otp(
    nombre_usuario: str,
    codigo: str,
    minutos_vencimiento: int = 5,
    logo_src: str | None = None,
) -> str:
    from html import escape

    nombre_usuario = escape(
        nombre_usuario.strip() if nombre_usuario else "Cliente"
    )
    codigo = escape(str(codigo).strip())

    logo_html = ""

    if logo_src:
        logo_html = f"""
        <tr>
            <td align="center" style="padding-bottom:18px;">
                <img src="{escape(logo_src, quote=True)}"
                     alt="Logo ChatBotBarber"
                     width="100"
                     style="
                        display:block;
                        width:100px;
                        max-width:100%;
                        height:auto;
                        border:0;
                     ">
            </td>
        </tr>
        """

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verificación ChatBotBarber</title>
</head>

<body style="
    margin:0;
    padding:0;
    background-color:#070d19;
    font-family:Arial,Helvetica,sans-serif;
    color:#f8fafc;
">

<table width="100%" cellpadding="0" cellspacing="0"
       border="0"
       style="background-color:#070d19;padding:35px 12px;">

    <tr>
        <td align="center">

            <table width="100%" cellpadding="0" cellspacing="0"
                   border="0"
                   style="
                       max-width:480px;
                       background-color:#111827;
                       border:1px solid #1f2937;
                       border-radius:18px;
                   ">

                <tr>
                    <td align="center" style="padding:35px 25px;">

                        {logo_html}

                        <h1 style="
                            margin:0;
                            color:#ffffff;
                            font-size:28px;
                            font-weight:700;
                            letter-spacing:-1px;
                        ">ChatBot<span style="color:#3b82f6;">Barber</span>
                        </h1>

                        <p style="
                            margin:7px 0 30px;
                            color:#3b82f6;
                            font-size:15px;
                        ">
                            Tu estilo, nuestra pasión
                        </p>

                        <h2 style="
                            margin:0 0 14px;
                            color:#ffffff;
                            font-size:23px;
                            font-weight:700;
                        ">
                            ¡Hola, {nombre_usuario}!
                        </h2>

                        <p style="
                            margin:0 0 25px;
                            color:#cbd5e1;
                            font-size:16px;
                            line-height:1.7;
                        ">
                            Recibimos una solicitud para verificar tu cuenta.
                            Ingresa el siguiente código de seguridad:
                        </p>

                        <!-- Código OTP en un único recuadro -->
                        <table align="center" cellpadding="0"
                               cellspacing="0" border="0"
                               style="margin:0 auto 25px;">
                            <tr>
                                <td align="center"
                                    style="
                                        background-color:#0b1324;
                                        border:1px solid #3b82f6;
                                        border-radius:12px;
                                        padding:17px 22px;
                                    ">
                                    <span style="
                                        color:#60a5fa;
                                        font-family:Arial,Helvetica,sans-serif;
                                        font-size:40px;
                                        font-weight:700;
                                        letter-spacing:12px;
                                        white-space:nowrap;
                                    ">{codigo}</span>
                                </td>
                            </tr>
                        </table>

                        <p style="
                            margin:0 0 25px;
                            color:#cbd5e1;
                            font-size:15px;
                            line-height:1.7;
                        ">
                            Este código vence en
                            <strong style="color:#60a5fa;">
                                {minutos_vencimiento} minutos
                            </strong>.
                        </p>

                        <!-- Aviso de seguridad -->
                        <table width="100%" cellpadding="0"
                               cellspacing="0" border="0"
                               style="
                                   background-color:#0b1324;
                                   border:1px solid #1e293b;
                                   border-radius:10px;
                               ">
                            <tr>
                                <td style="padding:16px;text-align:left;">
                                    <p style="
                                        margin:0;
                                        color:#cbd5e1;
                                        font-size:14px;
                                        line-height:1.7;
                                    ">
                                        <strong style="color:#60a5fa;">
                                            Consejo de seguridad
                                        </strong>
                                        <br>
                                        Si no solicitaste este código,
                                        ignora este correo. Nunca compartas
                                        tu código de verificación con nadie.
                                    </p>
                                </td>
                            </tr>
                        </table>

                        <p style="
                            margin:28px 0 0;
                            color:#64748b;
                            font-size:13px;
                        ">
                            © ChatBotBarber · Tu estilo, nuestra pasión
                        </p>

                    </td>
                </tr>
            </table>

        </td>
    </tr>
</table>

</body>
</html>"""


def enviar_codigo(
    email_destino: str,
    codigo: str,
    nombre_usuario: str = "Usuario",
    logo_path: str | None = None,
    logo_url: str | None = None,
):
    if not SMTP_USER or not SMTP_PASSWORD:
        raise RuntimeError("Falta configurar SMTP_USER o SMTP_PASSWORD")

    mensaje = EmailMessage()
    mensaje["Subject"] = "Código de verificación - ChatBotBarber"
    mensaje["From"] = f"ChatBotBarber <{SMTP_USER}>"
    mensaje["To"] = email_destino

    nombre_limpio = nombre_usuario.strip() if nombre_usuario else "Usuario"

    # 1. Texto plano de respaldo
    mensaje.set_content(f"""Hola {nombre_limpio},

Tu código de verificación para ChatBotBarber es:

{codigo}

Este código vence en 5 minutos.
Tu estilo, nuestra pasión.

Si no solicitaste esta verificación, ignora este mensaje.

Equipo ChatBotBarber.
""")

    # 2. Resolver logo (URL pública o CID embebido desde archivo local)
    cid_libre = None
    logo_src = logo_url

    if not logo_src and logo_path:
        ruta = Path(logo_path)
        if ruta.exists():
            cid_libre = make_msgid(domain="chatbotbarber.local")[1:-1]
            logo_src = f"cid:{cid_libre}"

    # 3. HTML con estilos
    html_contenido = _construir_html_otp(
        nombre_usuario=nombre_limpio,
        codigo=codigo,
        minutos_vencimiento=5,
        logo_src=logo_src,
    )
    mensaje.add_alternative(html_contenido, subtype="html")

    # 4. Adjuntar imagen embebida si se usó ruta local
    if cid_libre and logo_path:
        ruta = Path(logo_path)
        mime_type, _ = mimetypes.guess_type(ruta.name)
        maintype, subtype = (mime_type or "image/png").split("/", 1)
        mensaje.get_payload()[-1].add_related(
            ruta.read_bytes(),
            maintype=maintype,
            subtype=subtype,
            cid=f"<{cid_libre}>",
            filename=ruta.name,
        )

    with _smtp_conectado() as servidor:
        servidor.send_message(mensaje)


def _enviar_notificacion(
    email_destino: str,
    asunto: str,
    nombre_usuario: str,
    titulo: str,
    mensaje_texto: str,
    detalle: str,
):
    """
    Envía notificaciones informativas sin intervenir en el proceso
    de autenticación.
    """
    if not SMTP_USER or not SMTP_PASSWORD:
        raise RuntimeError("Falta configurar SMTP_USER o SMTP_PASSWORD")

    from html import escape

    nombre = escape(nombre_usuario or "Usuario")
    titulo_seguro = escape(titulo)
    mensaje_seguro = escape(mensaje_texto)
    detalle_seguro = escape(detalle)

    mensaje = EmailMessage()
    mensaje["Subject"] = asunto
    mensaje["From"] = f"ChatBotBarber <{SMTP_USER}>"
    mensaje["To"] = email_destino

    mensaje.set_content(
        f"""Hola {nombre},

{mensaje_texto}

{detalle}

Gracias por utilizar ChatBotBarber.
Tu estilo, nuestra pasión.

Equipo ChatBotBarber.
"""
    )

    html_contenido = f"""<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
</head>
<body style="margin:0;padding:30px;background:#070d19;
font-family:Arial,Helvetica,sans-serif;color:#f8fafc;">
    <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="30" cellspacing="0"
                style="max-width:480px;background:#111827;
                border-radius:16px;border:1px solid #1f2937;">
                    <tr>
                        <td align="center">
                            <h1 style="
                                                        margin:0;
                                                        color:#ffffff;
                                                        font-size:28px;
                                                        font-weight:700;
                                                        letter-spacing:-1px;
                                                    ">ChatBot<span style="color:#3b82f6;">Barber</span>
                                                    </h1>

                            <h2 style="color:#ffffff;">
                                {titulo_seguro}
                            </h2>

                            <p style="color:#cbd5e1;font-size:15px;
                            line-height:1.7;">
                                Hola <strong>{nombre}</strong>,
                            </p>

                            <p style="color:#94a3b8;font-size:14px;
                            line-height:1.7;">
                                {mensaje_seguro}
                            </p>

                            <div style="background:#0b1324;
                            border:1px solid #2563eb;border-radius:10px;
                            padding:16px;margin:20px 0;">
                                <p style="color:#60a5fa;margin:0;
                                font-size:14px;">
                                    {detalle_seguro}
                                </p>
                            </div>

                            <p style="color:#64748b;font-size:12px;">
                                Tu estilo, nuestra pasión.
                            </p>

                            <p style="color:#64748b;font-size:12px;">
                                Equipo ChatBotBarber
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>"""

    mensaje.add_alternative(html_contenido, subtype="html")

    with _smtp_conectado() as servidor:
        servidor.send_message(mensaje)


def enviar_correo_bienvenida(
    email_destino: str,
    nombre_usuario: str,
):
    _enviar_notificacion(
        email_destino=email_destino,
        asunto="¡Bienvenido a ChatBotBarber!",
        nombre_usuario=nombre_usuario,
        titulo="¡Tu cuenta ha sido creada!",
        mensaje_texto=(
            "Tu correo ha sido verificado y tu cuenta "
            "se ha creado exitosamente. Ya puedes disfrutar "
            "de los servicios de ChatBotBarber."
        ),
        detalle="¡Gracias por formar parte de nuestra comunidad!",
    )


def enviar_notificacion_inicio_sesion(
    email_destino: str,
    nombre_usuario: str,
):
    from datetime import datetime

    fecha_hora = datetime.now().strftime("%d/%m/%Y a las %H:%M")

    _enviar_notificacion(
        email_destino=email_destino,
        asunto="Nuevo inicio de sesión - ChatBotBarber",
        nombre_usuario=nombre_usuario,
        titulo="Inicio de sesión exitoso",
        mensaje_texto=(
            "Te informamos que se ha iniciado sesión "
            "correctamente en tu cuenta de ChatBotBarber."
        ),
        detalle=f"Fecha y hora del acceso: {fecha_hora}",
    )


def enviar_confirmacion_cita(
    email_destino: str,
    nombre_usuario: str,
    fecha: str,
    hora: str,
    servicios: list[str],
    total: float,
    especialista: str = "Por asignar",
    titulo: str = "Confirmación de tu cita",
    mensaje_texto: str = "Tu cita ha sido agendada correctamente.",
):
    """Correo de confirmación de una cita (alta, reprogramación o cancelación)."""
    servicios_txt = ", ".join(servicios) if servicios else "Servicio por confirmar"

    detalle = (
        f"Fecha: {fecha or 'Por confirmar'}\n"
        f"Hora: {hora or 'Por confirmar'}\n"
        f"Servicios: {servicios_txt}\n"
        f"Especialista: {especialista}\n"
        f"Total: ${total:,.0f}"
    )

    _enviar_notificacion(
        email_destino=email_destino,
        asunto=f"{titulo} - ChatBotBarber",
        nombre_usuario=nombre_usuario,
        titulo=titulo,
        mensaje_texto=mensaje_texto,
        detalle=detalle,
    )
