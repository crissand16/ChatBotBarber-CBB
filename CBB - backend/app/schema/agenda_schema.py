from pydantic import BaseModel, Field
from datetime import date
from typing import Literal, Optional


class AgendaCreate(BaseModel):
    # El estado lo fija el servidor al crear; no se acepta del cliente para
    # impedir que una cita nazca como "aceptada" o "completada".
    id_cliente: str
    id_servicio_disponibilidad: int
    fecha_registro_agenda: Optional[date] = None


class AgendaUpdateEstado(BaseModel):
    nuevo_estado: Literal[
        "pendiente", "aceptada", "rechazada", "completada", "cancelada"
    ] = Field(..., example="cancelada", description="Estados permitidos")

class AgendaReprogramar(BaseModel):
    # Nuevo horario: un servicio_disponibilidad libre del MISMO servicio que
    # ya tiene la cita. El servidor valida servicio, estado y fecha.
    id_servicio_disponibilidad: int
