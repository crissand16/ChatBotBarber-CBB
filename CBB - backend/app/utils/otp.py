import secrets
import hashlib
import hmac
import os


def generar_codigo():
    return f"{secrets.randbelow(1000000):06d}"


def generar_hash(codigo: str):
    secreto = os.getenv("OTP_SECRET")

    if not secreto:
        raise RuntimeError("OTP_SECRET no está configurado")

    return hmac.new(
        secreto.encode(),
        codigo.encode(),
        hashlib.sha256
    ).hexdigest()


def verificar_codigo(codigo: str, codigo_hash: str):
    return hmac.compare_digest(
        generar_hash(codigo),
        codigo_hash
    )
#obsoleto