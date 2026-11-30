import { useEffect, useMemo, useState } from 'react';

import Button from './Button';
import type { Agenda } from '../interfaces/AgendaInter';
import type { FranjaReservable } from '../interfaces/NuevaCitaInter';
import { obtenerServicioDisponibilidad } from '../services/servicioDisponibilidadService';
import { obtenerDisponibilidadRango } from '../services/disponibilidadService';
import { reprogramarAgenda } from '../services/agendaService';
import { obtenerMensajeError } from '../services/apiError';
import { formatoFecha } from '../services/fechas';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './ReprogramarCitaModal.module.css';

const DIAS_VENTANA = 365;

interface ReprogramarCitaModalProps {
  agenda: Agenda;
  // 'Reprogramar cita' (cliente/especialista) o 'Editar cita' (administrador).
  titulo: string;
  // true  = cliente y especialista: solo horarios del mismo especialista.
  // false = administrador: horarios de cualquier especialista del servicio.
  soloMismoEspecialista: boolean;
  // Avisa que la cita volverá a quedar pendiente de confirmación.
  avisarReconfirmacion?: boolean;
  onCerrar: () => void;
  onReprogramada: () => void;
}

const formatearFechaLarga = (fecha: string): string => {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const fechaLocal = new Date(anio, (mes ?? 1) - 1, dia ?? 1);
  return fechaLocal.toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
};

const horaCorta = (hora: string): string => hora.slice(0, 5);

const inicioEnMs = (franja: FranjaReservable): number =>
  new Date(`${franja.fecha_disponibilidad}T${franja.hora_inicio_disponibilidad}`).getTime();

function ReprogramarCitaModal({
  agenda,
  titulo,
  soloMismoEspecialista,
  avisarReconfirmacion = false,
  onCerrar,
  onReprogramada,
}: ReprogramarCitaModalProps) {
  const idServicio = agenda.servicios[0]?.id_servicio;
  const idEspecialistaActual = agenda.especialista?.id;

  const [franjas, setFranjas] = useState<FranjaReservable[]>([]);
  const [elegida, setElegida] = useState<FranjaReservable | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Loader global (GIF) al buscar horarios y al guardar el cambio.
  useCargaGlobal(cargando || enviando);

  // Horarios libres del MISMO servicio de la cita (mismo cruce que NuevaCita).
  useEffect(() => {
    let activo = true;

    const cargarFranjas = async () => {
      if (idServicio === undefined) {
        setError('No se pudo identificar el servicio de la cita.');
        setCargando(false);
        return;
      }

      try {
        const hoy = new Date();
        const limite = new Date();
        limite.setDate(hoy.getDate() + DIAS_VENTANA);

        const [relaciones, disponibilidad] = await Promise.all([
          obtenerServicioDisponibilidad(),
          obtenerDisponibilidadRango(formatoFecha(hoy), formatoFecha(limite)),
        ]);

        if (!activo) return;

        const habilitados = new Map<number, number>();
        relaciones
          .filter((relacion) => relacion.id_servicios === idServicio)
          .forEach((relacion) => {
            habilitados.set(relacion.id_disponibilidad, relacion.id_servicio_disponibilidad);
          });

        const ahora = Date.now();

        const libres: FranjaReservable[] = disponibilidad
          .filter(
            (item) =>
              item.estado_disponibilidad === 'disponible' &&
              habilitados.has(item.id_disponibilidad) &&
              (!soloMismoEspecialista || item.id_especialista === idEspecialistaActual)
          )
          .map((item) => ({
            ...item,
            id_servicio_disponibilidad: habilitados.get(item.id_disponibilidad)!,
          }))
          // Un horario de hoy que ya pasó no se puede elegir (el servidor también lo valida).
          .filter((franja) => inicioEnMs(franja) > ahora);

        setFranjas(libres);
      } catch (err) {
        if (activo) {
          setError(obtenerMensajeError(err, 'No se pudo consultar la disponibilidad de horarios.'));
        }
      } finally {
        if (activo) setCargando(false);
      }
    };

    cargarFranjas();

    return () => {
      activo = false;
    };
  }, [idServicio, idEspecialistaActual, soloMismoEspecialista]);

  // Escape cierra el modal (salvo mientras se guarda).
  useEffect(() => {
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape' && !enviando) onCerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [enviando, onCerrar]);

  const franjasPorFecha = useMemo(() => {
    const grupos = new Map<string, FranjaReservable[]>();
    franjas
      .slice()
      .sort((a, b) =>
        a.fecha_disponibilidad === b.fecha_disponibilidad
          ? a.hora_inicio_disponibilidad.localeCompare(b.hora_inicio_disponibilidad)
          : a.fecha_disponibilidad.localeCompare(b.fecha_disponibilidad)
      )
      .forEach((franja) => {
        const lista = grupos.get(franja.fecha_disponibilidad) ?? [];
        lista.push(franja);
        grupos.set(franja.fecha_disponibilidad, lista);
      });
    return Array.from(grupos.entries());
  }, [franjas]);

  const confirmar = async () => {
    if (!elegida) return;

    setEnviando(true);
    setError('');

    try {
      await reprogramarAgenda(agenda.id_agenda, elegida.id_servicio_disponibilidad);
      onReprogramada();
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo reprogramar la cita. Intenta nuevamente.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className={styles.fondo}
      onClick={() => {
        if (!enviando) onCerrar();
      }}
    >
      <div
        className={styles.dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reprogramar-titulo"
        onClick={(evento) => evento.stopPropagation()}
      >
        <header className={styles.encabezado}>
          <h2 id="reprogramar-titulo" className={styles.titulo}>
            {titulo}
          </h2>
          <button
            type="button"
            className={styles.cerrar}
            aria-label="Cerrar"
            disabled={enviando}
            onClick={onCerrar}
          >
            ✕
          </button>
        </header>

        <div className={styles.resumen}>
          <p>
            <span>Servicio</span>
            <strong>{agenda.servicios[0]?.nombre ?? 'Servicio de barbería'}</strong>
          </p>
          <p>
            <span>Especialista</span>
            <strong>{agenda.especialista?.nombre ?? 'Sin asignar'}</strong>
          </p>
          <p>
            <span>Horario actual</span>
            <strong>
              {agenda.fecha_agenda ?? 'Sin fecha'} · {agenda.hora_agenda ? horaCorta(agenda.hora_agenda) : 'Sin hora'}
            </strong>
          </p>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className={styles.cuerpo}>
          {!cargando && !error && franjasPorFecha.length === 0 && (
            <p className={styles.vacio}>
              No hay otros horarios disponibles para este servicio
              {soloMismoEspecialista ? ' con tu especialista' : ''}. Intenta de nuevo más tarde.
            </p>
          )}

          {franjasPorFecha.map(([fecha, lista]) => (
            <section key={fecha} className={styles.grupoFecha}>
              <h3 className={styles.fecha}>{formatearFechaLarga(fecha)}</h3>
              <div className={styles.franjas}>
                {lista.map((franja) => {
                  const seleccionada =
                    elegida?.id_servicio_disponibilidad === franja.id_servicio_disponibilidad;

                  return (
                    <button
                      type="button"
                      key={franja.id_servicio_disponibilidad}
                      className={styles.franja + (seleccionada ? ` ${styles.franjaElegida}` : '')}
                      aria-pressed={seleccionada}
                      disabled={enviando}
                      onClick={() => setElegida(franja)}
                    >
                      <strong>{horaCorta(franja.hora_inicio_disponibilidad)}</strong>
                      {!soloMismoEspecialista && (
                        <span>
                          {franja.nombres_usuario} {franja.apellidos_usuario}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {avisarReconfirmacion && agenda.estado_agenda === 'aceptada' && (
          <p className={styles.aviso}>
            Como tu cita ya estaba aceptada, al cambiar el horario volverá a quedar
            pendiente de confirmación del especialista.
          </p>
        )}

        <footer className={styles.pie}>
          <Button variant="outline" disabled={enviando} onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="success" disabled={!elegida || enviando} onClick={confirmar}>
            {enviando ? 'Guardando...' : 'Confirmar nuevo horario'}
          </Button>
        </footer>
      </div>
    </div>
  );
}

export default ReprogramarCitaModal;
