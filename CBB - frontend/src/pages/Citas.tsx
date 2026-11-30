import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';
import ReprogramarCitaModal from '../components/ReprogramarCitaModal';

import type { Agenda, EstadoAgenda } from '../interfaces/AgendaInter';
import {
  obtenerAgendasPorCliente,
  obtenerAgendasPorEspecialista,
  obtenerTodasLasAgendas,
  cambiarEstadoAgenda,
  anularAgenda,
  eliminarAgenda,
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
  const esCliente = !esAdmin && !esEspecialista;

  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  // Error al CARGAR la lista (reemplaza al listado).
  const [error, setError] = useState<string>('');
  // Error de una ACCIÓN sobre una cita (se muestra sin ocultar el listado).
  const [errorAccion, setErrorAccion] = useState<string>('');
  const [aviso, setAviso] = useState<string>('');
  // Vacío = el administrador ve todas las citas; con fecha, solo las de ese día.
  const [fechaFiltro, setFechaFiltro] = useState<string>('');
  const [idEnProceso, setIdEnProceso] = useState<number | null>(null);
  const [tabActual, setTabActual] = useState<TabCitas>('todas');
  const [citaEnEdicion, setCitaEnEdicion] = useState<Agenda | null>(null);

  useCargaGlobal(cargando || idEnProceso !== null);

  const cargarAgendas = async () => {
    if (!usuario) return;

    setCargando(true);
    setError('');

    try {
      let datos: Agenda[] = [];

      if (esAdmin) {
        datos = await obtenerTodasLasAgendas();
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
  }, [usuario, esAdmin, esEspecialista]);

  const agendasFiltradas = useMemo(() => {
    let lista = agendas;

    if (esAdmin && fechaFiltro) {
      lista = lista.filter((a) => a.fecha_agenda === fechaFiltro);
    }

    if (tabActual === 'proximas') {
      const hoy = hoyISO();
      return lista.filter(
        (a) =>
          (a.estado_agenda === 'pendiente' || a.estado_agenda === 'aceptada') &&
          a.fecha_agenda !== null &&
          a.fecha_agenda >= hoy
      );
    }

    if (tabActual === 'historial') {
      return lista.filter(
        (a) =>
          a.estado_agenda === 'completada' ||
          a.estado_agenda === 'cancelada' ||
          a.estado_agenda === 'rechazada'
      );
    }

    return lista;
  }, [agendas, tabActual, esAdmin, fechaFiltro]);

  const iniciarAccion = (idAgenda: number) => {
    setIdEnProceso(idAgenda);
    setErrorAccion('');
    setAviso('');
  };

  const manejarCambioEstado = async (idAgenda: number, nuevoEstado: EstadoAgenda) => {
    iniciarAccion(idAgenda);
    try {
      await cambiarEstadoAgenda(idAgenda, nuevoEstado);
      await cargarAgendas();
    } catch (err) {
      setErrorAccion(obtenerMensajeError(err, 'No se pudo actualizar el estado de la cita.'));
    } finally {
      setIdEnProceso(null);
    }
  };

  const manejarCancelar = async (idAgenda: number) => {
    const confirmado = window.confirm('¿Seguro que quieres cancelar esta cita?');
    if (!confirmado) return;

    iniciarAccion(idAgenda);
    try {
      await anularAgenda(idAgenda);
      await cargarAgendas();
    } catch (err) {
      setErrorAccion(obtenerMensajeError(err, 'No se pudo cancelar la cita.'));
    } finally {
      setIdEnProceso(null);
    }
  };

  // Solo administrador.
  const manejarEliminar = async (idAgenda: number) => {
    const confirmado = window.confirm(
      '¿Eliminar esta cita definitivamente? Esta acción no se puede deshacer.'
    );
    if (!confirmado) return;

    iniciarAccion(idAgenda);
    try {
      await eliminarAgenda(idAgenda);
      setAviso('La cita se eliminó correctamente.');
      await cargarAgendas();
    } catch (err) {
      setErrorAccion(obtenerMensajeError(err, 'No se pudo eliminar la cita.'));
    } finally {
      setIdEnProceso(null);
    }
  };

  const alReprogramar = async () => {
    setCitaEnEdicion(null);
    setErrorAccion('');
    setAviso(
      esAdmin
        ? 'La cita se actualizó correctamente.'
        : 'La cita se reprogramó correctamente.'
    );
    await cargarAgendas();
  };

  const titulo = esAdmin ? 'Todas las citas' : esEspecialista ? 'Mi agenda' : 'Mis citas';
  const descripcion = esAdmin
    ? 'Consulta todas las citas agendadas. Puedes editarlas o eliminarlas.'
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
          esCliente && (
            <Button variant="success" onClick={() => navigate('/citas/nueva')}>
              + Nueva cita
            </Button>
          )
        }
      />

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

      {esAdmin && (
        <div className={styles.filtroFecha}>
          <label htmlFor="fecha-citas">Filtrar por fecha:</label>
          <input
            id="fecha-citas"
            type="date"
            value={fechaFiltro}
            onChange={(e) => setFechaFiltro(e.target.value)}
          />
          {fechaFiltro && (
            <Button variant="outline" onClick={() => setFechaFiltro('')}>
              Ver todas
            </Button>
          )}
        </div>
      )}

      {aviso && <StatusMessage tono="exito" titulo={aviso} />}

      {errorAccion && <StatusMessage tono="error" titulo={errorAccion} />}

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
            const estadoEditable =
              agenda.estado_agenda === 'pendiente' || agenda.estado_agenda === 'aceptada';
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
                      {esAdmin && (
                        <p className={styles.citaPerson}>
                          Cliente: <strong>{agenda.cliente.nombre}</strong>
                        </p>
                      )}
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
                    {/* Cliente y especialista reprograman; el administrador la edita. */}
                    {estadoEditable && (
                      <Button
                        variant="primary"
                        disabled={enProceso}
                        onClick={() => setCitaEnEdicion(agenda)}
                      >
                        {esAdmin ? '✏️ Editar' : '📅 Reprogramar'}
                      </Button>
                    )}

                    {/* Administrador: solo editar (arriba) y eliminar. */}
                    {esAdmin && (
                      <Button
                        variant="danger"
                        disabled={enProceso || agenda.estado_agenda === 'completada'}
                        title={
                          agenda.estado_agenda === 'completada'
                            ? 'Las citas completadas se conservan como historial'
                            : undefined
                        }
                        onClick={() => manejarEliminar(agenda.id_agenda)}
                      >
                        {enProceso ? 'Eliminando...' : '🗑️ Eliminar'}
                      </Button>
                    )}

                    {esCliente && estadoEditable && (
                      <Button
                        variant="danger"
                        disabled={enProceso}
                        onClick={() => manejarCancelar(agenda.id_agenda)}
                      >
                        {enProceso ? 'Cancelando...' : 'Cancelar cita'}
                      </Button>
                    )}

                    {esEspecialista && agenda.estado_agenda === 'pendiente' && (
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

                    {esEspecialista && agenda.estado_agenda === 'aceptada' && (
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

      {citaEnEdicion && (
        <ReprogramarCitaModal
          agenda={citaEnEdicion}
          titulo={esAdmin ? 'Editar cita' : 'Reprogramar cita'}
          soloMismoEspecialista={!esAdmin}
          avisarReconfirmacion={esCliente}
          onCerrar={() => setCitaEnEdicion(null)}
          onReprogramada={alReprogramar}
        />
      )}
    </Layout>
  );
}

export default Citas;
