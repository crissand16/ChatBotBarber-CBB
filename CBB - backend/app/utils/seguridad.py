# Crear y decodificar token

from datetime import datetime, timedelta, timezone

import jwt

from app.config.settings import JWT_SECRET_KEY, JWT_ALGORITHM, JWT_EXPIRE_MINUTES


def crear_token(id_usuario: str, rol: str) -> str:
    ahora = datetime.now(timezone.utc)
    payload = {
        "sub": id_usuario,          # a quién pertenece el token
        "rol": rol,
        "iat": ahora,
        "exp": ahora + timedelta(minutes=JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decodificar_token(token: str) -> dict:
    # Lanza jwt.ExpiredSignatureError / jwt.InvalidTokenError si algo falla
    return jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])