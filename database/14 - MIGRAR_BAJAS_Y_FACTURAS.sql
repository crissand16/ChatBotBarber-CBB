-- =========================================================
-- MIGRACIÓN: baja lógica de usuarios + facturación automática
-- =========================================================
-- Aplicar sobre una base ya creada con 01..13.
-- Es idempotente: se puede ejecutar más de una vez.

-- ---------------------------------------------------------
-- 1. Baja lógica de clientes y especialistas
-- ---------------------------------------------------------

ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;


-- ---------------------------------------------------------
-- 2. La factura se puede crear al agendar, no solo al completar
-- ---------------------------------------------------------

DROP TRIGGER IF EXISTS trg_validar_agenda_factura ON factura;

CREATE OR REPLACE FUNCTION validar_agenda_completada()

RETURNS TRIGGER AS $$

DECLARE

    estado_actual VARCHAR(20);

BEGIN

    SELECT estado_agenda

    INTO estado_actual

    FROM agenda

    WHERE id_agenda = NEW.id_agenda;


    IF estado_actual IS NULL THEN

        RAISE EXCEPTION
        'No se puede generar una factura: la agenda % no existe',
        NEW.id_agenda;

    END IF;


    IF estado_actual IN ('cancelada', 'rechazada') THEN

        RAISE EXCEPTION
        'No se puede generar una factura para una agenda % del estado %',
        NEW.id_agenda, estado_actual;

    END IF;


    RETURN NEW;

END;

$$ LANGUAGE plpgsql;


CREATE TRIGGER trg_validar_agenda_factura

BEFORE INSERT
ON factura

FOR EACH ROW

EXECUTE FUNCTION validar_agenda_completada();


-- ---------------------------------------------------------
-- 3. Al completar una cita, su factura pasa a 'pagada'
-- ---------------------------------------------------------

DROP TRIGGER IF EXISTS trg_pagar_factura_al_completar ON agenda;

CREATE OR REPLACE FUNCTION pagar_factura_al_completar()

RETURNS TRIGGER AS $$

BEGIN

    IF NEW.estado_agenda = 'completada'
       AND (OLD.estado_agenda IS DISTINCT FROM NEW.estado_agenda) THEN

        UPDATE factura

        SET estado_factura = 'pagada'

        WHERE id_agenda = NEW.id_agenda;

    END IF;

    RETURN NEW;

END;

$$ LANGUAGE plpgsql;


CREATE TRIGGER trg_pagar_factura_al_completar

AFTER UPDATE OF estado_agenda
ON agenda

FOR EACH ROW

EXECUTE FUNCTION pagar_factura_al_completar();


-- ---------------------------------------------------------
-- 4. Poner al día las citas que ya existían
-- ---------------------------------------------------------

-- Citas activas sin factura -> factura pendiente.
INSERT INTO factura (
    fecha_factura,
    subtotal_factura,
    iva_factura,
    total_factura,
    estado_factura,
    metodo_pago_factura,
    id_agenda
)

SELECT
    CURRENT_TIMESTAMP,
    a.precio_total,
    ROUND(a.precio_total * 0.19, 2),
    a.precio_total + ROUND(a.precio_total * 0.19, 2),
    'pendiente',
    'efectivo',
    a.id_agenda

FROM agenda a

WHERE a.estado_agenda IN ('pendiente', 'aceptada', 'completada')

  AND NOT EXISTS (
      SELECT 1
      FROM factura f
      WHERE f.id_agenda = a.id_agenda
  );


-- Citas completadas cuya factura seguía pendiente -> pagada.
UPDATE factura f

SET estado_factura = 'pagada'

FROM agenda a

WHERE f.id_agenda = a.id_agenda

  AND a.estado_agenda = 'completada'

  AND f.estado_factura <> 'pagada';


-- =========================================================
-- FIN DE LA MIGRACIÓN
-- =========================================================
