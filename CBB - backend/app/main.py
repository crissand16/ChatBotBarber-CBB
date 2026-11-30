import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config.database import engine
from app.models import Pqr, VerificacionEmail
from app.routes.agenda_routes import router as agenda_routes
from app.routes.detalle_routes import router as detalle_routes
from app.routes.disponibilidad_routes import router as disponibilidad_routes
from app.routes.factura_routes import router as factura_routes
from app.routes.pqr_routes import router as pqr_routes
from app.routes.reporte_routes import router as reporte_routes
from app.routes.servi_dispo_routes import router as servi_dispo_routes
from app.routes.servicios_routes import router as servicios_routes
from app.routes.usuario_routes import router as usuario_routes
from app.utils.scheduler import iniciar_scheduler
from app.utils.response import response_error
from app.utils.auth import get_usuario_actual, requerir_roles
from app.routes.verificacion_routes import router as verificacion_routes

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Código que se ejecuta al iniciar la aplicación
    iniciar_scheduler()
    yield
    # Código que se ejecuta al apagar la aplicación (si aplica)


try:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    print("Conexión exitosa a la base de datos")
except Exception as error:
    print(f"Error de conexión a la base de datos: {error}")

# La tabla del buzón PQR se crea sola si todavía no existe (no toca las
# demás tablas). También está en database/12 - CREAR_PQR.sql.
try:
    Pqr.__table__.create(bind=engine, checkfirst=True)
except Exception as error:
    print(f"No se pudo verificar/crear la tabla pqr: {error}")

# Igual que el buzón PQR: la tabla de códigos OTP se crea sola si falta.
# La columna usuario.email_verificado NO se crea aquí: requiere la
# migración database/13 - MIGRAR_OTP.sql en bases ya existentes.
try:
    VerificacionEmail.__table__.create(bind=engine, checkfirst=True)
except Exception as error:
    print(f"No se pudo verificar/crear la tabla verificaciones_email: {error}")

# CAUSA DEL ERROR "No fue posible iniciar el registro o enviar el código":
# el modelo VerificacionEmail guarda los datos del registro en la columna
# datos_registro (JSONB), pero las bases creadas antes de que existiera esa
# columna ya tienen la tabla, y create(checkfirst=True) NO la modifica. El
# INSERT del código fallaba con UndefinedColumn. Esta sentencia es idempotente:
# agrega la columna solo si falta.
try:
    with engine.begin() as connection:
        connection.execute(
            text(
                "ALTER TABLE verificaciones_email "
                "ADD COLUMN IF NOT EXISTS datos_registro JSONB"
            )
        )
except Exception as error:
    print(f"No se pudo verificar la columna datos_registro: {error}")

# 2. CREACIÓN DE LA APLICACIÓN
app = FastAPI(lifespan=lifespan)

app.title = "API ChatBotBarber"
app.description = "API de gestión"
app.version = "1.0.0"

# 3. CORS
# En local se mantienen los orígenes de Vite; en Vercel se configuran
# mediante la variable de entorno CORS_ORIGINS (separada por comas).
_allowed_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
] or [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 5. VERSIÓN API
API_PREFIX = "/api/v1"

# 8. ROUTES

protegido = [Depends(get_usuario_actual)]

app.include_router(disponibilidad_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(servicios_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(servi_dispo_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(detalle_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(agenda_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(factura_routes, prefix=API_PREFIX,
                   dependencies=protegido)
app.include_router(pqr_routes, prefix=API_PREFIX)

app.include_router(reporte_routes, prefix=API_PREFIX,
                   dependencies=[Depends(requerir_roles("admin"))])
app.include_router(verificacion_routes, prefix=API_PREFIX)
# usuario_routes mezcla rutas públicas (login, registro) con privadas:
# se protege ruta por ruta.
app.include_router(usuario_routes, prefix=API_PREFIX)


# 7. INICIO
@app.get("/")
def inicio():
    return {
        "status": True,
        "mensaje": "API chatbotbarber funcionano",
        "data": {
            "version": "v1",
            "api": "/api/v1"
        },
        "error": None,
        "code": 200
    }

@app.exception_handler(StarletteHTTPException)
async def manejar_http_exception(request, exc: StarletteHTTPException):
    respuesta = response_error(
        mensaje=str(exc.detail),
        error=f"HTTP_{exc.status_code}",
        code=exc.status_code,
    )
    respuesta.headers.update(exc.headers or {})
    return respuesta