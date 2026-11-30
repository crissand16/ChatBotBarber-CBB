-- =========================================================
-- MIGRACION PARA BASES YA CREADAS (OTP)
-- Ejecutar una vez en la BD existente despues de hacer git pull.
-- Es idempotente: se puede ejecutar varias veces sin duplicar nada.
-- Equivale a lo que ya trae "01 - CREAR_TABLAS.sql" para BD nuevas.
-- =========================================================

-- El modelo Usuario (app/models/usuario.py) consulta esta columna en
-- TODAS las consultas de usuario. Si falta, cualquier endpoint de
-- usuarios/registro/login devuelve 500 (UndefinedColumn).
ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS email_verificado BOOLEAN NOT NULL DEFAULT FALSE;

-- El modelo tambien usa tipo_documento_usuario; bases creadas con el
-- script antiguo no lo tenian.
ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS tipo_documento_usuario VARCHAR(10);

-- Tabla de codigos OTP de registro y login (app/models/verificacion_email.py).
CREATE TABLE IF NOT EXISTS verificaciones_email (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    codigo_hash VARCHAR(255) NOT NULL,
    tipo VARCHAR(20) NOT NULL,
    expiracion TIMESTAMP NOT NULL,
    intentos INTEGER NOT NULL DEFAULT 0,
    verificado BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    datos_registro JSONB
);

-- Bases donde la tabla ya existia sin esta columna: el registro fallaba con
-- "No fue posible iniciar el registro o enviar el codigo" porque el backend
-- guarda ahi los datos del usuario hasta verificar el correo.
ALTER TABLE verificaciones_email
    ADD COLUMN IF NOT EXISTS datos_registro JSONB;

CREATE INDEX IF NOT EXISTS idx_verificaciones_email_email
    ON verificaciones_email (email);

-- =========================================================
-- FIN DE LA MIGRACION
-- =========================================================
