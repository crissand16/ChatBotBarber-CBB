"""
Suite de Pruebas Automatizadas para API ChatBotBarber (FastAPI)
Alineada con el esquema real de PostgreSQL (chatbotbarber) y Matriz_Casos_de_Prueba.xlsx

Tablas y columnas reales consideradas:
- usuario: id_usuario (varchar 10), nombres_usuario, apellidos_usuario, correo_usuario,
           contrasena_usuario, fecha_nacimiento_usuario (date), telefono_usuario, rol_usuario ('cliente'|'especialista'|'admin')
- servicios: id_servicios (int), nombre_servicio, precio_servicio (numeric), duracion_minutos_servicio (int), descripcion_servicio
- disponibilidad: id_disponibilidad (int), id_especialista (varchar 10), fecha_disponibilidad (date),
                  hora_inicio_disponibilidad (time), hora_fin_disponibilidad (time), estado_disponibilidad ('disponible'|'ocupado')
- servicio_disponibilidad: id_servicio_disponibilidad (int), id_servicios (int), id_disponibilidad (int)
- agenda: id_agenda (int), id_cliente (varchar 10), estado_agenda ('pendiente'|'aceptada'|'confirmada'|'cancelada'|'completada'|'rechazada'), precio_total
- detalle: id_detalle (int), id_agenda (int), id_servicio_disponibilidad (int)
- factura: id_factura (int), subtotal_factura, iva_factura (19%), total_factura, estado_factura ('pendiente'|'pagada'),
           metodo_pago_factura ('efectivo'|'transferencia'), id_agenda (int)

Requisitos:
    pip install pytest requests

Ejecución:
    pytest 03_test_api_cbb.py -v
"""
import pytest
import requests

BASE_URL = "http://127.0.0.1:8000/api/v1"  

# ==============================================================================
# MÓDULO 1: REGISTRO Y AUTENTICACIÓN DE CLIENTES (HU-01, HU-02)
# Tabla: public.usuario
# ==============================================================================

def test_cp_reg_01_registro_exitoso():
    payload = {
        "id_usuario": "1253894722",
        "nombres_usuario": "Juan",
        "apellidos_usuario": "Pérez",
        "correo_usuario": "juan.perez@mail.com",
        "contrasena_usuario": "Barber2026*",
        "fecha_nacimiento_usuario": "1998-05-15",
        "telefono_usuario": "3001234567",
        "rol_usuario": "cliente"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=payload)
    assert resp.status_code in [200, 201, 400, 409]  # 409/400 si el correo/id ya existe


def test_cp_reg_02_campos_vacios():
    payload = {
        "id_usuario": "",
        "nombres_usuario": "",
        "apellidos_usuario": "",
        "correo_usuario": "",
        "contrasena_usuario": "",
        "fecha_nacimiento_usuario": "",
        "telefono_usuario": "",
        "rol_usuario": "cliente"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=payload)
    assert resp.status_code in [400, 422]


def test_cp_reg_03_datos_invalidos():
    payload = {
        "id_usuario": "1253894722",
        "nombres_usuario": "Juan",
        "apellidos_usuario": "Pérez",
        "correo_usuario": "juanmail.com",
        "contrasena_usuario": "123",
        "fecha_nacimiento_usuario": "1998-05-15",
        "telefono_usuario": "3001234567",
        "rol_usuario": "cliente"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=payload)
    assert resp.status_code in [400, 422]


def test_cp_aut_01_login_cliente_exitoso():
    payload = {
        "correo_usuario": "juan.perez@mail.com",
        "contrasena_usuario": "Barber2026*"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/login", json=payload)
    assert resp.status_code == 200


def test_cp_aut_02_login_cliente_incorrecto():
    payload = {
        "correo_usuario": "juan.perez@mail.com",
        "contrasena_usuario": "Incorrecta99"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/login", json=payload)
    assert resp.status_code in [401, 403]


# def test_cp_aut_03_recuperacion_clave():
#     payload = {"correo_usuario": "juan.perez@mail.com"}
#     resp = requests.post(f"{BASE_URL}/auth/recuperar-contrasena", json=payload)
#     assert resp.status_code == 200


# ==============================================================================
# MÓDULO 2: DISPONIBILIDAD, AGENDA Y DETALLE DE CITAS (HU-03, HU-04, HU-05)
# Tablas: public.disponibilidad, public.servicio_disponibilidad, public.agenda, public.detalle
# ==============================================================================

def test_cp_cit_01_y_02_agendar_y_validar_disponibilidad_ocupada():
    """
    Flujo real en BD:
    1. Crear agenda para id_cliente='1253894722' con estado_agenda='pendiente' y precio_total=30000
       (el trigger trg_actualizar_precio_agenda calcula el precio_total al insertar en detalle).
    2. Asociar id_servicio_disponibilidad en public.detalle.
       (el trigger trg_ocupar_disponibilidad cambia estado_disponibilidad a 'ocupado').
    3. Al intentar agendar el mismo id_servicio_disponibilidad, el trigger validar_disponibilidad()
       lanza excepción: 'Esta disponibilidad ya se encuentra ocupada'.
    """
    payload_agenda = {
        "id_cliente": "1253894722",
        "id_servicio_disponibilidad": 354,
        "estado_agenda": "pendiente",
        "fecha_registro_agenda": "2026-11-19"
    }
    r_agenda = requests.post(f"{BASE_URL}/agendas", json=payload_agenda)
    assert r_agenda.status_code in [200, 201]
    
# 2. CP-CIT-02: Intentar registrar la misma disponibilidad ya ocupada (debe fallar)
    r2 = requests.post(f"{BASE_URL}/agendas", json=payload_agenda)
    assert r2.status_code in [400, 409, 500]

def test_cp_cit_03_dia_no_laboral():
    disp_domingo = {
        "id_especialista": "1268900034",
        "fecha_disponibilidad": "2026-11-22",  # Domingo
        "hora_inicio_disponibilidad": "10:00:00",
        "hora_fin_disponibilidad": "10:45:00",
        "estado_disponibilidad": "disponible"
    }
    resp = requests.post(f"{BASE_URL}/disponibilidad", json=disp_domingo)
    assert resp.status_code in [400, 422]


def test_cp_cit_06_cancelar_agenda():
    # Cambia estado_agenda a 'cancelada' (constraint chk_agenda_estado)
    resp = requests.delete(f"{BASE_URL}/agendas/1", json={"estado_agenda": "cancelada"})
    assert resp.status_code in [200, 204]


# ==============================================================================
# MÓDULO 3: FACTURACIÓN CON TRIGGERS DE BD (HU-06)
# Tabla: public.factura
# Triggers reales:
# - trg_validar_agenda_factura: exige estado_agenda = 'completada'
# - trg_calcular_total_factura: calcula subtotal_factura, iva_factura (19%) y total_factura
# ==============================================================================

def test_cp_fac_01_bloqueo_factura_agenda_no_completada():
    """
    Valida que el trigger validar_agenda_completada() impida facturar una agenda
    que no esté en estado_agenda = 'completada'.
    """
    factura_payload = {
        "id_agenda": 2,  # Agenda en estado 'pendiente' o 'aceptada'
        "subtotal_factura": 35000,
        "iva_factura": 6650,
        "total_factura": 41650,
        "estado_factura": "pendiente",
        "metodo_pago_factura": "efectivo"
    }
    resp = requests.post(f"{BASE_URL}/facturas", json=factura_payload)
    assert resp.status_code in [400, 409, 422, 500]


def test_cp_fac_02_generar_factura_agenda_completada():
    """
    Para una agenda con estado_agenda = 'completada' (ej. id_agenda=1, precio_total=25000),
    el trigger calcular_total_factura() asignará:
    subtotal_factura = 25000.00, iva_factura = 4750.00, total_factura = 29750.00.
    """
    factura_payload = {
        "id_agenda": 1,
        "subtotal_factura": 25000,
        "iva_factura": 47500,
        "total_factura": 29750,
        "estado_factura": "pagada",
        "metodo_pago_factura": "transferencia"
    }
    resp = requests.get(f"{BASE_URL}/facturas/agenda/1", json=factura_payload)
    assert resp.status_code in [200, 201, 409]


# ==============================================================================
# MÓDULO 4: ESPECIALISTA, SERVICIOS, ADMINISTRADOR Y REPORTES (HU-07 a HU-14)
# ==============================================================================

# def test_cp_esp_01_login_especialista():
#     resp = requests.post(f"{BASE_URL}/usuarios/login", json={
#         "correo_usuario": "andres.barbero@cbb.com",
#         "contrasena_usuario": "Esp2026*"
#     })
#     assert resp.status_code == 200


def test_cp_adm_01_registro_admin():
    # Nota: el constraint chk_usuario_rol exige 'admin' (no 'administrador')
    payload = {
        "id_usuario": "1109728635",
        "nombres_usuario": "Admin",
        "apellidos_usuario": "CBB",
        "correo_usuario": "admin@cbb.com",
        "contrasena_usuario": "AdminCBB2026#",
        "fecha_nacimiento_usuario": "1990-01-01",
        "telefono_usuario": "3100000000",
        "rol_usuario": "admin"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=payload)
    assert resp.status_code in [200, 201, 400, 409]


def test_cp_adm_03_login_admin():
    resp = requests.post(f"{BASE_URL}/usuarios/login", json={
        "correo_usuario": "admin@cbb.com",
        "contrasena_usuario": "AdminCBB2026#"
    })
    assert resp.status_code == 200


def test_cp_ser_01_crear_servicio():
    servicio = {
        "nombre_servicio": "Ritual de Barba Premium",
        "precio_servicio": 30000.00,
        "duracion_minutos_servicio": 40,
        "descripcion_servicio": "Corte y perfilado de barba con toalla caliente"
    }
    resp = requests.post(f"{BASE_URL}/servicios", json=servicio)
    assert resp.status_code in [200, 201]


def test_cp_ser_02_validar_servicio_incompleto():
    servicio_invalido = {
        "nombre_servicio": "Corte Clásico",
        "precio_servicio": -100,  # Viola servicios_precio_servicio_check (>= 0)
        "duracion_minutos_servicio": 0  # Viola servicios_duracion_minutos_servicio_check (> 0)
    }
    resp = requests.post(f"{BASE_URL}/servicios", json=servicio_invalido)
    assert resp.status_code in [400, 422]


def test_cp_ges_01_registro_especialista():
    especialista = {
        "id_usuario": "1234567890",
        "nombres_usuario": "Camilo",
        "apellidos_usuario": "Rojas",
        "correo_usuario": "camilo@cbb.com",
        "contrasena_usuario": "Esp2026*",
        "fecha_nacimiento_usuario": "1995-08-20",
        "telefono_usuario": "3126547890",
        "rol_usuario": "especialista"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=especialista)
    assert resp.status_code in [200, 201, 409]

def test_cp_esp_01_login_especialista():
    resp = requests.post(f"{BASE_URL}/usuarios/login", json={
        "correo_usuario": "camilo@cbb.com",
        "contrasena_usuario": "Esp2026*"
    })
    assert resp.status_code == 200




def test_cp_ges_02_correo_duplicado_especialista():
    # Viola constraint usuario_correo_usuario_key UNIQUE (correo_usuario)
    esp_duplicado = {
        "id_usuario": "1453671910",
        "nombres_usuario": "Duplicado",
        "apellidos_usuario": "Test",
        "correo_usuario": "camilo@cbb.com",
        "contrasena_usuario": "Esp2026*",
        "fecha_nacimiento_usuario": "1995-08-20",
        "telefono_usuario": "3000000000",
        "rol_usuario": "especialista"
    }
    resp = requests.post(f"{BASE_URL}/usuarios/registro", json=esp_duplicado)
    assert resp.status_code in [400, 409, 422]


def test_cp_rep_01_consulta_reporte_valido():
    params = {
        "fecha_inicio": "2026-11-01",
        "fecha_fin": "2026-11-18",
        "estado_agenda": "completada"
    }
    resp = requests.get(f"{BASE_URL}/reportes/agendas/excel", params=params)
    assert resp.status_code == 200


def test_cp_rep_02_rango_fechas_invalido():
    params = {
        "fecha_inicio": "2026-11-18",
        "fecha_fin": "2026-11-01"
    }
    resp = requests.get(f"{BASE_URL}/reportes/agendas/pdf", params=params)
    assert resp.status_code in [400, 422]
