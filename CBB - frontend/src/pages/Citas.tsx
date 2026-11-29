import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import type { Agenda, EstadoAgenda } from '../interfaces/AgendaInter';
import {
  obtenerAgendasPorCliente,
  obtenerAgendasPorEspecialista,
  obtenerAgendasPorFecha,
  cambiarEstadoAgenda,
  anularAgenda,
} from '../services/agendaService';
import { obtenerMensajeError } from '../services/apiError';
import { hoyISO } from '../services/fechas';
import { useAuth } from '../context/AuthContext';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Citas.module.css';

// Antes solo cubría 'pendiente' | 'confirmada' | 'cancelada', pero
// 'confirmada' nunca existe en la base de datos (los estados reales son
// pendiente/aceptada/rechazada/completada/cancelada, ver chk_agenda_estado).
// Como resultado, aceptada/rechazada/completada caían siempre en el
// badge por defecto ("pendiente"), mostrando información incorrecta.
const ESTADO_A_CLASE: Record<string, string> = {
  pendiente: 'badge-pendiente',
  aceptada: 'badge-confirmada',
  completada: 'badge-confirmada',
  rechazada: 'badge-cancelada',
  cancelada: 'badge-cancelada',
};

type TabCitas = 'todas' | 'proximas' | 'historial';

function Citas() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === 'admin';
  const esEspecialista = usuario?.rol === 'especialista';

  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [fechaFiltro, setFechaFiltro] = useState<string>(hoyISO());
  const [idEnProceso, setIdEnProceso] = useState<number | null>(null);
  const [tabActual, setTabActual] = useState<TabCitas>('todas');

  useCargaGlobal(cargando || idEnProceso !== null);

  const cargarAgendas = async () => {
    if (!usuario) return;

    setCargando(true);
    setError('');

    try {
      let datos: Agenda[] = [];

      if (esAdmin) {
        datos = await obtenerAgendasPorFecha(fechaFiltro);
      } else if (esEspecialista) {
        datos = await obtenerAgendasPorEspecialista(usuario.id_usuario);
      } else {
        datos = await obtenerAgendasPorCliente(usuario.id_usuario);
      }

      setAgendas(datos);
    } catch (err) {
      setAgendas([]);
      setError(obtenerMensajeError(err, 'No se pudieron cargar las citas.'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarAgendas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario, esAdmin, esEspecialista, fechaFiltro]);

  const agendasFiltradas = useMemo(() => {
    if (esAdmin || tabActual === 'todas') return agendas;
    if (tabActual === 'proximas') {
      const hoy = hoyISO();
      return agendas.filter(
        (a) =>
          (a.estado_agenda === 'pendiente' || a.estado_agenda === 'aceptada') &&
          a.fecha_agenda !== null &&
          a.fecha_agenda >= hoy
      );
    }
    return agendas.filter(
      (a) =>
        a.estado_agenda === 'completada' ||
        a.estado_agenda === 'cancelada' ||
        a.estado_agenda === 'rechazada'
    );
  }, [agendas, tabActual, esAdmin]);

  const manejarCambioEstado = async (idAgenda: number, nuevoEstado: EstadoAgenda) => {
    setIdEnProceso(idAgenda);
    setError('');
    try {
      await cambiarEstadoAgenda(idAgenda, nuevoEstado);
      await cargarAgendas();
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo actualizar el estado de la cita.'));
    } finally {
      setIdEnProceso(null);
    }
  };

  const manejarCancelar = async (idAgenda: number) => {
    const confirmado = window.confirm('¿Seguro que quieres cancelar esta cita?');
    if (!confirmado) return;

    setIdEnProceso(idAgenda);
    setError('');
    try {
      await anularAgenda(idAgenda);
      await cargarAgendas();
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo cancelar la cita.'));
    } finally {
      setIdEnProceso(null);
    }
  };

  const titulo = esAdmin ? 'Citas del día' : esEspecialista ? 'Mi agenda' : 'Mis citas';
  const descripcion = esAdmin
    ? 'Consulta todas las citas agendadas para una fecha específica.'
    : esEspecialista
      ? 'Estas son las citas que tienes programadas con tus clientes.'
      : 'Consulta el estado de tus citas y agenda una nueva cuando quieras.';

  return (
    <Layout>
      <PageHeader
        eyebrow="Agenda"
        title={titulo}
        description={descripcion}
        actions={
          !esAdmin &&
          !esEspecialista && (
            <Button variant="success" onClick={() => navigate('/citas/nueva')}>
              + Nueva cita
            </Button>
          )
        }
      />

      {esAdmin ? (
        <div className={styles.filtroFecha}>
          <label htmlFor="fecha-citas">Filtrar por Fecha:</label>
          <input
            id="fecha-citas"
            type="date"
            value={fechaFiltro}
            onChange={(e) => setFechaFiltro(e.target.value)}
          />
        </div>
      ) : (
        <div className="tabs-filtro">
          <button
            type="button"
            className={'tab-btn' + (tabActual === 'todas' ? ' activo' : '')}
            onClick={() => setTabActual('todas')}
          >
            Todas ({agendas.length})
          </button>
          <button
            type="button"
            className={'tab-btn' + (tabActual === 'proximas' ? ' activo' : '')}
            onClick={() => setTabActual('proximas')}
          >
            Próximas
          </button>
          <button
            type="button"
            className={'tab-btn' + (tabActual === 'historial' ? ' activo' : '')}
            onClick={() => setTabActual('historial')}
          >
            Historial
          </button>
        </div>
      )}

      {cargando && <StatusMessage tono="cargando" titulo="Cargando citas..." />}

      {!cargando && error && <StatusMessage tono="error" titulo={error} />}

      {!cargando && !error && agendasFiltradas.length === 0 && (
        <StatusMessage
          tono="vacio"
          titulo="No hay citas para mostrar"
          descripcion={
            esAdmin || esEspecialista
              ? 'Prueba con otra fecha o filtro.'
              : 'Agenda tu primera cita cuando quieras con nuestros profesionales.'
          }
        />
      )}

      {!cargando && !error && agendasFiltradas.length > 0 && (
        <div className={styles.citasLista}>
          {agendasFiltradas.map((agenda) => {
            const enProceso = idEnProceso === agenda.id_agenda;
            const puedeGestionar = esAdmin || esEspecialista;
            const puedeCancelarCliente =
              !puedeGestionar &&
              (agenda.estado_agenda === 'pendiente' || agenda.estado_agenda === 'aceptada');
            const nombrePrincipal = agenda.servicios[0]?.nombre ?? 'Servicio de barbería';

            return (
              <article key={agenda.id_agenda} className={styles.citaCard}>
                <div className={styles.citaTop}>
                  <div className={styles.citaServiceGroup}>
                    <div className={styles.citaIcon} aria-hidden="true">
                      ✂️
                    </div>
                    <div>
                      <h3 className={styles.citaTitle}>{nombrePrincipal}</h3>
                      <p className={styles.citaPerson}>
                        {esEspecialista ? 'Cliente: ' : 'Especialista: '}
                        <strong>
                          {esEspecialista ? agenda.cliente.nombre : agenda.especialista.nombre}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <span
                    className={
                      'badge ' + (ESTADO_A_CLASE[agenda.estado_agenda] ?? 'badge-pendiente')
                    }
                  >
                    {agenda.estado_agenda}
                  </span>
                </div>

                <div className={styles.citaMetaBar}>
                  <span className={styles.citaFecha}>
                    📅 <strong>{agenda.fecha_agenda ?? 'Sin fecha'}</strong>
                  </span>
                  <span className={styles.citaHora}>
                    🕒 <strong>{agenda.hora_agenda ?? 'Sin hora'}</strong>
                  </span>
                </div>

                {agenda.servicios.length > 1 && (
                  <ul className={styles.citaServiciosExtra}>
                    {agenda.servicios.slice(1).map((servicio) => (
                      <li key={servicio.id_servicio}>
                        + {servicio.nombre} — ${servicio.precio.toLocaleString('es-CO')}
                      </li>
                    ))}
                  </ul>
                )}

                <div className={styles.citaCardFooter}>
                  <div className={styles.citaTotal}>
                    <span className={styles.citaTotalLabel}>Total: </span>
                    <strong className={styles.citaTotalValor}>
                      ${agenda.precio_total.toLocaleString('es-CO')}
                    </strong>
                  </div>

                  <div className={styles.citaCardAcciones}>
                    {puedeCancelarCliente && (
                      <Button
                        variant="danger"
                        disabled={enProceso}
                        onClick={() => manejarCancelar(agenda.id_agenda)}
                      >
                        {enProceso ? 'Cancelando...' : 'Cancelar cita'}
                      </Button>
                    )}

                    {puedeGestionar && agenda.estado_agenda === 'pendiente' && (
                      <>
                        <Button
                          variant="success"
                          disabled={enProceso}
                          onClick={() => manejarCambioEstado(agenda.id_agenda, 'aceptada')}
                        >
                          Confirmar
                        </Button>
                        <Button
                          variant="danger"
                          disabled={enProceso}
                          onClick={() => manejarCambioEstado(agenda.id_agenda, 'rechazada')}
                        >
                          Rechazar
                        </Button>
                      </>
                    )}

                    {puedeGestionar && agenda.estado_agenda === 'aceptada' && (
                      <>
                        <Button
                          variant="success"
                          disabled={enProceso}
                          onClick={() => manejarCambioEstado(agenda.id_agenda, 'completada')}
                        >
                          Marcar completada
                        </Button>
                        <Button
                          variant="danger"
                          disabled={enProceso}
                          onClick={() => manejarCambioEstado(agenda.id_agenda, 'cancelada')}
                        >
                          Cancelar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Layout>
  );
}

export default Citas;
