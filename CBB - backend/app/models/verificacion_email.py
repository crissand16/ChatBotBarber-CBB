from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.sql import func

from app.config.database import Base


class VerificacionEmail(Base):
    __tablename__ = "verificaciones_email"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), nullable=False, index=True)
    codigo_hash = Column(String(255), nullable=False)
    tipo = Column(String(20), nullable=False)
    expiracion = Column(DateTime, nullable=False)
    intentos = Column(Integer, default=0, nullable=False)
    verificado = Column(Boolean, default=False, nullable=False)
    creado_en = Column(DateTime, server_default=func.now())

    # Datos temporales del registro hasta verificar el correo
    datos_registro = Column(JSONB, nullable=True)
