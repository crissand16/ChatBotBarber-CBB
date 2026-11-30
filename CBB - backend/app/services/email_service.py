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


def _construir_html_otp(
    nombre_usuario: str,
    codigo: str,
    minutos_vencimiento: int = 5,
    logo_src: str | None = None,
) -> str:
    nombre_limpio = nombre_usuario.strip() if nombre_usuario else "Cliente"


    return f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Código de verificación - ChatBotBarber</title>
</head>
<body style="margin: 0; padding: 0; background-color: #070d19; font-family: Arial, Helvetica, sans-serif; color: #f8fafc;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #070d19; padding: 36px 16px;">
    <tr>
      <td align="center">
        <!-- Tarjeta principal -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 480px; background-color: #111827; border-radius: 16px; padding: 36px 28px; border: 1px solid #1f2937;">
          <tr>
            <td style="text-align: center;">
              {logo_html}

              <!-- Título de marca -->
              <div style="font-size: 24px; font-weight: 700; letter-spacing: -0.3px; margin-bottom: 4px;">
                <span style="color: #ffffff;">ChatBot</span>
                <span style="color: #3b82f6;">Barber</span>
              </div>

              <!-- Saludo personalizado -->
              <h2 style="margin: 0 0 10px; color: #ffffff; font-size: 20px; font-weight: 700;">
                ¡Hola querido usuario!
              </h2>
              <p style="margin: 0 0 24px; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                Recibimos una solicitud para verificar tu cuenta. Ingresa el siguiente código de seguridad antes que expire en <strong style="color: #FA0707;">{minutos_vencimiento} minutos</strong>:
              </p>

              <!-- Caja del código OTP -->
              <div style="display: inline-block; background-color: #0b1324; color: #60a5fa; font-size: 32px; font-weight: 700; letter-spacing: 8px; padding: 16px 28px; border-radius: 12px; border: 1px solid #2563eb; margin-bottom: 24px;">
                {codigo}
              </div>

              <!-- Aviso extra -->
              <div style="background-color: #0f172a; border-radius: 10px; padding: 14px 16px; border: 1px solid #1e293b; margin-bottom: 20px; text-align: left;">
                <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">
                  <strong style="color: #cbd5e1;">Consejo de seguridad:</strong> Si tú no iniciaste este proceso, ignora este correo. Nunca compartas este código con nadie.
                </p>
              </div>

              <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5;">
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
    mensaje["Subject"] = "Código de verificación - ChatBot Barber"
    mensaje["From"] = f"ChatBot Barber <{SMTP_USER}>"
    mensaje["To"] = email_destino

    nombre_limpio = nombre_usuario.strip() if nombre_usuario else "Usuario"

    # 1. Texto plano de respaldo
    mensaje.set_content(f"""Hola {nombre_limpio},

Tu código de verificación para ChatBot Barber es:

{codigo}

Este código vence en 5 minutos.
Tu estilo, nuestra pasión.

Si no solicitaste esta verificación, ignora este mensaje.

Equipo ChatBot Barber.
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

    with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as servidor:
        if SMTP_USE_TLS:
            servidor.starttls()

        servidor.login(SMTP_USER, SMTP_PASSWORD)
        servidor.send_message(mensaje)