import { useCallback, useEffect, useState } from 'react';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import type { Factura } from '../interfaces/FacturaInter';
import { obtenerMisFacturas } from '../services/facturaService';
import { obtenerMensajeError } from '../services/apiError';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Facturas.module.css';

const ESTADO_A_CLASE: Record<string, string> = {
  pendiente: 'badge-pendiente',
  pagada: 'badge-confirmada',
};

import { UserRound, Bot, Calendar, Scissors, Clock, ArrowRight, Search, X, File, RotateCcw } from 'lucide-react';

function Facturas() {
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useCargaGlobal(cargando);

  // Carga inicial: el estado "cargando" ya empieza en true, así que el efecto
  // solo sincroniza la respuesta (sin setState síncrono dentro del efecto).
  useEffect(() => {
    let activo = true;

    (async () => {
      try {
        const datos = await obtenerMisFacturas();
        if (activo) setFacturas(datos);
      } catch (err) {
        if (activo) {
          setFacturas([]);
          setError(obtenerMensajeError(err, 'No se pudieron cargar tus facturas.'));
        }
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, []);

  const actualizar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setFacturas(await obtenerMisFacturas());
    } catch (err) {
      setFacturas([]);
      setError(obtenerMensajeError(err, 'No se pudieron cargar tus facturas.'));
    } finally {
      setCargando(false);
    }
  }, []);

  const peso = (valor: number) => `$${valor.toLocaleString('es-CO')}`;

  return (
    <Layout>
      <PageHeader
        eyebrow="Mis citas"
        title="Mis facturas"
        description="Cada cita que agendas genera una factura en estado pendiente. Se marca como pagada al completar el servicio."
      />

      <div className={styles.tablaWrapper}>
        {cargando && <StatusMessage tono="cargando" titulo="Cargando facturas..." />}
        {!cargando && error && <StatusMessage tono="error" titulo={error} />}
        {!cargando && !error && facturas.length === 0 && (
          <StatusMessage
            tono="vacio"
            titulo="Todavía no tienes facturas"
            descripcion="Cuando agendes una cita, su factura aparecerá aquí."
          />
        )}
        {!cargando && !error && facturas.length > 0 && (
          <table className={styles.tablaFacturas}>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Cita</th>
                <th>Fecha</th>
                <th>Subtotal</th>
                <th>IVA</th>
                <th>Total</th>
                <th>Estado</th>
                <th>Pago</th>
              </tr>
            </thead>
            <tbody>
              {facturas.map((factura) => (
                <tr key={factura.id_factura}>
                  <td>#{factura.id_factura}</td>
                  <td>#{factura.id_agenda}</td>
                  <td>
                    {factura.fecha_factura
                      ? new Date(factura.fecha_factura).toLocaleDateString('es-CO')
                      : '—'}
                  </td>
                  <td>{peso(factura.subtotal_factura)}</td>
                  <td>{peso(factura.iva_factura)}</td>
                  <td className={styles.total}>{peso(factura.total_factura)}</td>
                  <td>
                    <span className={'badge ' + (ESTADO_A_CLASE[factura.estado_factura] ?? '')}>
                      {factura.estado_factura}
                    </span>
                  </td>
                  <td>{factura.metodo_pago_factura}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!cargando && !error && (
        <div style={{ marginTop: 18 }}>
          <Button variant="outline" onClick={actualizar}>
           <RotateCcw size={28} color="#007AFC" strokeWidth={1.8} /> Actualizar
          </Button>
          
        </div>
      )}
    </Layout>
  );
}

export default Facturas;
