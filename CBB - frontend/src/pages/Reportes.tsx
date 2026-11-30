import { useEffect, useState } from 'react';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import { BiDownload } from 'react-icons/bi';

import type { Usuario } from '../interfaces/UsuarioInter';
import type { Factura } from '../interfaces/FacturaInter';
import { obtenerEspecialistas } from '../services/usuarioService';
import { obtenerFacturas } from '../services/facturaService';
import { descargarReporte } from '../services/reporteService';
import type { FormatoReporte, TipoReporte } from '../services/reporteService';
import { obtenerMensajeError } from '../services/apiError';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Reportes.module.css';
import tablaStyles from './Facturas.module.css';

const TIPOS: { valor: TipoReporte; etiqueta: string }[] = [
  { valor: 'agendas', etiqueta: 'Citas' },
  { valor: 'facturas', etiqueta: 'Facturación' },
];

// Mismos valores que los CHECK de la base de datos (agenda y factura).
const ESTADOS: Record<TipoReporte, string[]> = {
  agendas: ['pendiente', 'aceptada', 'rechazada', 'completada', 'cancelada'],
  facturas: ['pendiente', 'pagada'],
};

// Fecha local en formato YYYY-MM-DD (toISOString usaría UTC y podría correr el día).
const aISO = (fecha: Date): string => {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
};

const primerDiaDelMes = (): string => {
  const hoy = new Date();
  return aISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
};

function Reportes() {
  const [tipo, setTipo] = useState<TipoReporte>('agendas');
  const [fechaInicio, setFechaInicio] = useState<string>(primerDiaDelMes());
  const [fechaFin, setFechaFin] = useState<string>(aISO(new Date()));
  const [estado, setEstado] = useState<string>('');
  const [idEspecialista, setIdEspecialista] = useState<string>('');

  const [especialistas, setEspecialistas] = useState<Usuario[]>([]);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [cargandoFacturas, setCargandoFacturas] = useState(true);
  const [errorFacturas, setErrorFacturas] = useState('');
  const [descargando, setDescargando] = useState<FormatoReporte | null>(null);
  const [error, setError] = useState<string>('');
  const [exito, setExito] = useState<string>('');

  useCargaGlobal(descargando !== null || cargandoFacturas);

  useEffect(() => {
    const cargarEspecialistas = async () => {
      try {
        setEspecialistas(await obtenerEspecialistas());
      } catch (err) {
        setError(obtenerMensajeError(err, 'No se pudo cargar la lista de especialistas.'));
      }
    };

    const cargarFacturas = async () => {
      try {
        setFacturas(await obtenerFacturas());
      } catch (err) {
        setErrorFacturas(obtenerMensajeError(err, 'No se pudieron cargar las facturas.'));
      } finally {
        setCargandoFacturas(false);
      }
    };

    cargarEspecialistas();
    cargarFacturas();
  }, []);

  const cambiarTipo = (nuevoTipo: TipoReporte) => {
    setTipo(nuevoTipo);
    // Los estados válidos dependen del tipo de reporte.
    setEstado('');
    setError('');
    setExito('');
  };

  const manejarDescarga = async (formato: FormatoReporte) => {
    setError('');
    setExito('');

    if (!fechaInicio || !fechaFin) {
      setError('Selecciona la fecha inicial y la fecha final.');
      return;
    }
    if (fechaInicio > fechaFin) {
      setError('La fecha inicial no puede ser mayor que la fecha final.');
      return;
    }

    setDescargando(formato);
    try {
      await descargarReporte(tipo, formato, {
        fechaInicio,
        fechaFin,
        estado,
        idEspecialista,
      });
      setExito(`Reporte ${formato === 'excel' ? 'Excel' : 'PDF'} descargado correctamente.`);
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo generar el reporte.'));
    } finally {
      setDescargando(null);
    }
  };

  return (
    <Layout>
      <PageHeader
        eyebrow="Panel administrativo"
        title="Reportes"
        description="Genera reportes de citas o facturación y descárgalos en Excel o PDF."
      />

      <div className="tabs-filtro">
        {TIPOS.map((opcion) => (
          <button
            type="button"
            key={opcion.valor}
            className={'tab-btn' + (tipo === opcion.valor ? ' activo' : '')}
            onClick={() => cambiarTipo(opcion.valor)}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      <div className={`panel-form ${styles.reportesForm}`}>
        <h3 className="panel-form-titulo">
          {tipo === 'agendas' ? 'Reporte de citas' : 'Reporte de facturación'}
        </h3>

        <div className="panel-form-grid">
          <div className="form-group">
            <label htmlFor="reporte_desde">Desde</label>
            <input
              id="reporte_desde"
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="reporte_hasta">Hasta</label>
            <input
              id="reporte_hasta"
              type="date"
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="reporte_estado">Estado</label>
            <select
              id="reporte_estado"
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="">Todos</option>
              {ESTADOS[tipo].map((valor) => (
                <option key={valor} value={valor}>
                  {valor}
                </option>
              ))}
            </select>
          </div>

          {tipo === 'agendas' && (
            <div className="form-group">
              <label htmlFor="reporte_especialista">Especialista</label>
              <select
                id="reporte_especialista"
                value={idEspecialista}
                onChange={(e) => setIdEspecialista(e.target.value)}
              >
                <option value="">Todos</option>
                {especialistas.map((especialista) => (
                  <option key={especialista.id_usuario} value={especialista.id_usuario}>
                    {especialista.nombres_usuario} {especialista.apellidos_usuario}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {error && <p className="form-error">{error}</p>}
        {exito && (
          <div className={styles.statusSpacing}>
            <StatusMessage tono="exito" titulo={exito} />
          </div>
        )}

        <div className={styles.downloadActions}>
          <Button
            variant="success"
            onClick={() => manejarDescarga('excel')}
            disabled={descargando !== null}
            className={styles.downloadBtn}
          >
            <BiDownload size={20} className={styles.downloadIcon} />
            {descargando === 'excel' ? 'Generando...' : 'Excel'}
          </Button>

          <Button
            variant="outline"
            onClick={() => manejarDescarga('pdf')}
            disabled={descargando !== null}
            className={styles.downloadBtn}
          >
            <BiDownload size={20} className={styles.downloadIcon} />
            {descargando === 'pdf' ? 'Generando...' : 'PDF'}
          </Button>
        </div>
      </div>

      <h3 className={tablaStyles.seccionTitulo}>Facturas registradas</h3>

      <div className={tablaStyles.tablaWrapper}>
        {cargandoFacturas && (
          <StatusMessage tono="cargando" titulo="Cargando facturas..." />
        )}
        {!cargandoFacturas && errorFacturas && (
          <StatusMessage tono="error" titulo={errorFacturas} />
        )}
        {!cargandoFacturas && !errorFacturas && facturas.length === 0 && (
          <StatusMessage
            tono="vacio"
            titulo="Aún no hay facturas"
            descripcion="Las facturas se generan automáticamente al agendar una cita."
          />
        )}
        {!cargandoFacturas && !errorFacturas && facturas.length > 0 && (
          <table className={tablaStyles.tablaFacturas}>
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
                  <td>${factura.subtotal_factura.toLocaleString('es-CO')}</td>
                  <td>${factura.iva_factura.toLocaleString('es-CO')}</td>
                  <td className={tablaStyles.total}>
                    ${factura.total_factura.toLocaleString('es-CO')}
                  </td>
                  <td>
                    <span
                      className={
                        'badge ' +
                        (factura.estado_factura === 'pagada'
                          ? 'badge-confirmada'
                          : 'badge-pendiente')
                      }
                    >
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
    </Layout>
  );
}

export default Reportes;
