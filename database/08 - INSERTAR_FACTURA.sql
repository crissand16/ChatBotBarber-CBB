-- =========================================================
-- TABLA: factura
-- Asociados a las citas creadas para CL001 y CL004
-- =========================================================

-- FACTURA PARA LA CITA 1 (Subtotal: $45.000, IVA 19%: $8.550, Total: $53.550)
-- id_agenda es NOT NULL: se toma de la agenda ya insertada para CL001.
INSERT INTO factura (
    id_agenda,
    fecha_factura,
    subtotal_factura,
    iva_factura,
    total_factura,
    estado_factura,
    metodo_pago_factura
)
SELECT
    a.id_agenda,
    NOW(),
    45000.00,
    8550.00,
    53550.00,
    'pagada',
    'efectivo'
FROM agenda a
WHERE a.id_cliente = 'CL001'
ORDER BY a.id_agenda
LIMIT 1;

-- FACTURA PARA LA CITA 2 (Subtotal: $25.000, IVA 19%: $4.750, Total: $29.750)
INSERT INTO factura (
    id_agenda,
    fecha_factura,
    subtotal_factura,
    iva_factura,
    total_factura,
    estado_factura,
    metodo_pago_factura
)
SELECT
    a.id_agenda,
    NOW(),
    25000.00,
    4750.00,
    29750.00,
    'pagada',
    'transferencia'
FROM agenda a
WHERE a.id_cliente = 'CL004'
ORDER BY a.id_agenda
LIMIT 1;
