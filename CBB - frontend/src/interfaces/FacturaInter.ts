// Coincide con app/schema/factura_schema.py -> FacturaOut.
export interface Factura {
  id_factura: number;
  id_agenda: number;
  fecha_factura: string;
  subtotal_factura: number;
  iva_factura: number;
  total_factura: number;
  estado_factura: 'pendiente' | 'pagada';
  metodo_pago_factura: string;
}
