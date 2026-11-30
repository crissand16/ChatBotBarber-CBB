
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import date, datetime


class LoginRequest(BaseModel):
    correo_usuario: EmailStr
    contrasena_usuario: str


class UsuarioCreate(BaseModel):
    id_usuario: str = Field(..., min_length=1, max_length=10)
    nombres_usuario: str = Field(..., min_length=1, max_length=40)
    apellidos_usuario: str = Field(..., min_length=1, max_length=40)
    correo_usuario: EmailStr
    contrasena_usuario: str = Field(..., min_length=8)
    fecha_nacimiento_usuario: date
    telefono_usuario: str = Field(..., max_length=20)
    rol_usuario: Optional[str] = "cliente"

    @field_validator("contrasena_usuario")
    @classmethod
    def validar_contrasena(cls, v: str) -> str:
        if len(v.encode("utf-8")) > 72:
            raise ValueError("La contraseña no puede superar 72 bytes")
        return v


class UsuarioUpdate(BaseModel):
    nombres_usuario: Optional[str] = None
    apellidos_usuario: Optional[str] = None
    correo_usuario: Optional[EmailStr] = None
    contrasena_usuario: Optional[str] = None
    fecha_nacimiento_usuario: Optional[date] = None
    telefono_usuario: Optional[str] = None
    rol_usuario: Optional[str] = None


class UsuarioPerfilUpdate(BaseModel):
    nombres_usuario: Optional[str] = None
    apellidos_usuario: Optional[str] = None
    correo_usuario: Optional[EmailStr] = None
    telefono_usuario: Optional[str] = None
    fecha_nacimiento_usuario: Optional[date] = None


class UsuarioOut(BaseModel):
    id_usuario: str
    nombres_usuario: str
    apellidos_usuario: str
    correo_usuario: EmailStr
    fecha_nacimiento_usuario: date
    telefono_usuario: str
    rol_usuario: str
    fecha_registro_usuario: datetime
    email_verificado: bool
    activo: bool = True

    class Config:
        from_attributes = True
