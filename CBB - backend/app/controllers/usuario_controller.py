import secrets
from datetime import date, datetime
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from passlib.context import CryptContext

from app.models.agenda import Agenda
from app.models.detalle import Detalle
from app.models.disponibilidad import Disponibilidad
from app.models.servicio_disponibilidad import ServicioDisponibilidad
from app.models.usuario import Usuario
from app.utils.errores import Conflicto, NoEncontrado
from app.utils.seguridad import crear_token


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def preparar_datos_registro(datos: dict) -> dict:
    """
    Prepara los datos de un usuario antes de verificar su correo.
    No crea el usuario en la base de datos.
    """

    datos_preparados = datos.copy()

    # Normalizar correo
    datos_preparados["correo_usuario"] = (
        datos_preparados["correo_usuario"].strip().lower()
    )

    # Proteger la contraseña antes de almacenarla temporalmente
    contrasena_plana = datos_preparados["contrasena_usuario"]
    datos_preparados["contrasena_usuario"] = pwd_context.hash(
        contrasena_plana
    )

    # Convertir la fecha a texto para almacenarla en JSONB
    fecha_nacimiento = datos_preparados["fecha_nacimiento_usuario"]

    if isinstance(fecha_nacimiento, date):
        datos_preparados["fecha_nacimiento_usuario"] = (
            fecha_nacimiento.isoformat()
        )

    # El rol de registro público siempre será cliente
    datos_preparados["rol_usuario"] = "cliente"

    return datos_preparados


# =========================================================
# LISTAR USUARIOS CON ROL CLIENTE
# =========================================================

def obtener_clientes(db: Session):
    return (
        db.query(Usuario)
        .filter(Usuario.rol_usuario == "cliente")
        .order_by(Usuario.nombres_usuario, Usuario.apellidos_usuario)
        .all()
    )


# =========================================================
# LISTAR TODOS LOS USUARIOS
# =========================================================

def obtener_usuarios(db: Session):
    return (
        db.query(Usuario)
        .order_by(Usuario.nombres_usuario, Usuario.apellidos_usuario)
        .all()
    )


# =========================================================
# LISTAR ESPECIALISTAS
# =========================================================

def obtener_especialistas(db: Session):
    return (
        db.query(Usuario)
        .filter(Usuario.rol_usuario == "especialista")
        .order_by(Usuario.nombres_usuario, Usuario.apellidos_usuario)
        .all()
    )


# =========================================================
# LISTAR ADMINISTRADORES
# =========================================================

def obtener_administradores(db: Session):
    return (
        db.query(Usuario)
        .filter(Usuario.rol_usuario == "admin")
        .order_by(Usuario.nombres_usuario, Usuario.apellidos_usuario)
        .all()
    )


# =========================================================
# OBTENER USUARIO POR ID
# =========================================================

def obtener_usuario(db: Session, id_usuario: str):
    return (
        db.query(Usuario)
        .filter(Usuario.id_usuario == id_usuario)
        .first()
    )


# =========================================================
# REGISTRO
# =========================================================

def registrar_usuario(db: Session, datos: dict):

    # 1. Obtener la contraseña en texto plano y generar su hash
    contrasena_plana = datos["contrasena_usuario"]
    contrasena_hash = pwd_context.hash(contrasena_plana)
    nuevo = Usuario(
        id_usuario=datos["id_usuario"],
        nombres_usuario=datos["nombres_usuario"],
        apellidos_usuario=datos["apellidos_usuario"],
        correo_usuario=datos["correo_usuario"],
        contrasena_usuario=contrasena_hash,  # Se almacena el hash y no la contraseña plana
        fecha_nacimiento_usuario=datos["fecha_nacimiento_usuario"],
        telefono_usuario=datos["telefono_usuario"],
        rol_usuario=datos.get("rol_usuario") or "cliente",
        fecha_registro_usuario=datetime.now()
    )

    try:
        db.add(nuevo)
        db.commit()
        db.refresh(nuevo)
        return nuevo
    except IntegrityError:
        db.rollback()
        raise ValueError(
            "Ya existe un usuario con ese id_usuario, "
            "documento_usuario o correo_usuario"
        )


# =========================================================
# VERIFICAR CONTRASEÑA (hash bcrypt o texto plano heredado)
# =========================================================
# BUG anterior: login_usuario llamaba directo a pwd_context.verify().
# Los usuarios de prueba (database/09 - INSERTS_TODO_EN_UNO.sql) tienen la
# contraseña en TEXTO PLANO, y passlib lanza UnknownHashError ("hash could
# not be identified") cuando lo guardado no es un hash bcrypt. Eso hacía
# fallar el login con un error 500 en vez de dejar entrar.
#
# Ahora: si lo guardado es un hash bcrypt se verifica normal; si es texto
# plano (cuenta que aún no se migró) se compara y, si coincide, se
# convierte a hash en ese mismo momento (migración automática).

def verificar_contrasena(db: Session, usuario: Usuario, contrasena_plana: str) -> bool:
    guardada = usuario.contrasena_usuario or ""

    # identify() devuelve None (no lanza error) si no es un hash conocido
    if pwd_context.identify(guardada) is not None:
        return pwd_context.verify(contrasena_plana, guardada)

    if secrets.compare_digest(guardada.encode("utf-8"), contrasena_plana.encode("utf-8")):
        usuario.contrasena_usuario = pwd_context.hash(contrasena_plana)
        db.commit()
        return True

    return False


# =========================================================
# LOGIN SIMPLE
# =========================================================


def login_usuario(db: Session, correo_usuario: str, contrasena_usuario: str):
    usuario = (
        db.query(Usuario)
        .filter(Usuario.correo_usuario == correo_usuario)
        .first()
    )

    if not usuario:
        return None

    if not verificar_contrasena(db, usuario, contrasena_usuario):
        return None

    # Un usuario dado de baja (borrado lógico) conserva su historial, pero
    # no puede seguir entrando a la aplicación.
    if getattr(usuario, "activo", True) is False:
        return None

    return {
        "id_usuario": usuario.id_usuario,
        "nombres": usuario.nombres_usuario,
        "apellidos": usuario.apellidos_usuario,
        "correo": usuario.correo_usuario,
        "rol": usuario.rol_usuario,
        "email_verificado": usuario.email_verificado
    }


# =========================================================
# HELPER: BUSCAR UN USUARIO POR ID Y ROL
# =========================================================

def _obtener_con_rol(db: Session, id_usuario: str, rol: str) -> Usuario:
    usuario = (
        db.query(Usuario)
        .filter(Usuario.id_usuario == id_usuario, Usuario.rol_usuario == rol)
        .first()
    )

    if not usuario:
        raise NoEncontrado(f"No existe un {rol} con ID {id_usuario}")

    return usuario


# =========================================================
# EDITAR PERFIL
# =========================================================
# Solo se modifican los campos que llegan con valor. El rol, el id y la
# contraseña no se pueden cambiar desde aquí.

campos_perfil = (
    "nombres_usuario",
    "apellidos_usuario",
    "correo_usuario",
    "telefono_usuario",
    "fecha_nacimiento_usuario",
)


def actualizar_perfil(db: Session, id_usuario: str, datos: dict, rol: str) -> Usuario:
    usuario = _obtener_con_rol(db, id_usuario, rol)

    cambios = {c: datos[c] for c in campos_perfil if datos.get(c) is not None}
    if not cambios:
        raise ValueError("No se enviaron campos para actualizar")
    for campo, valor in cambios.items():
        setattr(usuario, campo, valor)

    try:
        db.commit()
        db.refresh(usuario)
        return usuario
    except IntegrityError:
        db.rollback()
        raise Conflicto("Ya existe otro usuario con este correo electrónico")


# =========================================================
# DAR DE BAJA / REACTIVAR USUARIOS (borrado lógico)
# =========================================================
# No se borra la fila: se conserva el historial de agendas y facturas.
# Se bloquea si tiene citas futuras pendientes o aceptadas, para no dejar
# citas activas sin cliente o sin especialista.

def desactivar_especialista(db: Session, id_usuario: str) -> Usuario:
    return _desactivar_usuario(db, id_usuario, "especialista")


def desactivar_cliente(db: Session, id_usuario: str) -> Usuario:
    return _desactivar_usuario(db, id_usuario, "cliente")


def _citas_futuras_activas(db: Session, id_usuario: str, rol: str) -> int:
    filtro_citas = (
        (Agenda.id_cliente == id_usuario)
        if rol == "cliente"
        else (Disponibilidad.id_especialista == id_usuario)
    )

    return (
        db.query(func.count(func.distinct(Agenda.id_agenda)))
        .select_from(Agenda)
        .join(Detalle, Detalle.id_agenda == Agenda.id_agenda)
        .join(
            ServicioDisponibilidad,
            ServicioDisponibilidad.id_servicio_disponibilidad
            == Detalle.id_servicio_disponibilidad,
        )
        .join(
            Disponibilidad,
            Disponibilidad.id_disponibilidad == ServicioDisponibilidad.id_disponibilidad,
        )
        .filter(
            filtro_citas,
            Disponibilidad.fecha_disponibilidad >= date.today(),
            Agenda.estado_agenda.in_(("pendiente", "aceptada")),
        )
        .scalar()
    )


def _desactivar_usuario(db: Session, id_usuario: str, rol: str) -> Usuario:
    usuario = _obtener_con_rol(db, id_usuario, rol)

    if getattr(usuario, "activo", True) is False:
        raise Conflicto(f"El {rol} ya está desactivado")

    citas_futuras = _citas_futuras_activas(db, id_usuario, rol)

    if citas_futuras:
        raise Conflicto(
            f"El {rol} tiene {citas_futuras} cita(s) futura(s) pendientes o aceptadas. "
            "Cancélalas antes de darlo de baja"
        )

    usuario.activo = False
    db.commit()
    db.refresh(usuario)
    return usuario


def reactivar_usuario(db: Session, id_usuario: str, rol: str) -> Usuario:
    usuario = _obtener_con_rol(db, id_usuario, rol)
    usuario.activo = True
    db.commit()
    db.refresh(usuario)
    return usuario


# =========================================================
# PROMOVER CLIENTE A ESPECIALISTA (solo admin)
# =========================================================
# El cambio es uno solo: rol_usuario. No se tocan las citas ya registradas
# como cliente ni se crea disponibilidad automáticamente.

def promover_a_especialista(db: Session, id_usuario: str) -> Usuario:
    cliente = _obtener_con_rol(db, id_usuario, "cliente")
    cliente.rol_usuario = "especialista"
    db.commit()
    db.refresh(cliente)
    return cliente


# =========================================================
# REVERTIR ESPECIALISTA A CLIENTE (solo admin)
# =========================================================
# Es el camino inverso de la promoción. Se bloquea si el especialista tiene
# citas futuras activas para no dejar citas sin profesional. Los horarios
# futuros que nunca se usaron se liberan; los que tienen citas pasadas se
# conservan para no romper el historial de detalles y facturas.

def revertir_a_cliente(db: Session, id_usuario: str) -> Usuario:
    especialista = _obtener_con_rol(db, id_usuario, "especialista")

    citas_futuras = _citas_futuras_activas(db, id_usuario, "especialista")
    if citas_futuras:
        raise Conflicto(
            f"El especialista tiene {citas_futuras} cita(s) futura(s) pendientes o "
            "aceptadas. Cancélalas antes de revertir el rol a cliente"
        )

    con_detalle = (
        db.query(Detalle.id_detalle)
        .join(
            ServicioDisponibilidad,
            ServicioDisponibilidad.id_servicio_disponibilidad
            == Detalle.id_servicio_disponibilidad,
        )
        .filter(
            ServicioDisponibilidad.id_disponibilidad
            == Disponibilidad.id_disponibilidad
        )
        .exists()
    )

    bloques = (
        db.query(Disponibilidad)
        .filter(
            Disponibilidad.id_especialista == id_usuario,
            Disponibilidad.fecha_disponibilidad >= date.today(),
            ~con_detalle,
        )
        .all()
    )

    for bloque in bloques:
        db.delete(bloque)

    especialista.rol_usuario = "cliente"
    db.commit()
    db.refresh(especialista)
    return especialista
