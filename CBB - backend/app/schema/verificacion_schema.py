from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


class VerificarCodigoRequest(BaseModel):
    email: EmailStr
    codigo: str = Field(..., min_length=6, max_length=6)

    @field_validator("codigo")
    @classmethod
    def validar_codigo(cls, valor: str) -> str:
        if not valor.isdigit():
            raise ValueError("El código debe contener seis números")
        return valor


class ReenviarCodigoRequest(BaseModel):
    email: EmailStr
    tipo: Literal["REGISTRO", "LOGIN"]

