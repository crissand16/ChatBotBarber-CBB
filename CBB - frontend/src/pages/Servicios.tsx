import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import { BiPlusCircle, BiPencil, BiSolidTrash } from 'react-icons/bi';

import type { Servicio } from '../interfaces/ServicioInter';
import type { ServicioFormState } from '../interfaces/ServicioFormInter';
import type { MensajeAccion } from '../interfaces/EquipoInter';
import {
  obtenerServicios,
  crearServicio,
  actualizarServicio,
  eliminarServicio,
} from '../services/servicioService';
import { obtenerMensajeError } from '../services/apiError';
import { useAuth } from '../context/AuthContext';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Servicios.module.css';

import { UserRound, Bot, Calendar, Scissors, Clock, ArrowRight, Search, X } from 'lucide-react';

const FORMULARIO_VACIO: ServicioFormState = {
  nombre_servicio: '',
  precio_servicio: '',
  duracion_minutos_servicio: '',
  descripcion_servicio: '',
};

function Servicios() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const puedeGestionar = usuario?.rol === 'admin';
  const esCliente = usuario?.rol === 'cliente';

  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [busqueda, setBusqueda] = useState<string>('');
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [mostrarFormulario, setMostrarFormulario] = useState<boolean>(false);
  const [formulario, setFormulario] = useState<ServicioFormState>(FORMULARIO_VACIO);
  const [errorFormulario, setErrorFormulario] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);

  // null = se está creando un servicio nuevo; un id = se está editando ese servicio.
  const [idEditando, setIdEditando] = useState<number | null>(null);

  // Resultado de la última acción (eliminar) y servicio que se está procesando.
  const [mensaje, setMensaje] = useState<MensajeAccion | null>(null);
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);

  useCargaGlobal(cargando || guardando || eliminandoId !== null);

  const cargarServicios = async () => {
    setCargando(true);
    try {
      const datos = await obtenerServicios();
      setServicios(datos);
      setError('');
    } catch (err) {
      // El backend responde 404 cuando no queda ningún servicio (p. ej. tras
      // eliminar el último): se muestra el estado vacío, no un error.
      if (err instanceof AxiosError && err.response?.status === 404) {
        setServicios([]);
        setError('');
      } else {
        setError(obtenerMensajeError(err, 'No se pudieron cargar los servicios.'));
      }
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarServicios();
  }, []);

  const abrirFormularioNuevo = () => {
    setIdEditando(null);
    setFormulario(FORMULARIO_VACIO);
    setErrorFormulario('');
    setMostrarFormulario(true);
  };

  const iniciarEdicion = (servicio: Servicio) => {
    setIdEditando(servicio.id_servicios);
    setFormulario({
      nombre_servicio: servicio.nombre_servicio,
      precio_servicio: String(servicio.precio_servicio),
      duracion_minutos_servicio: String(servicio.duracion_minutos_servicio),
      descripcion_servicio: servicio.descripcion_servicio ?? '',
    });
    setErrorFormulario('');
    setMostrarFormulario(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cerrarFormulario = () => {
    setIdEditando(null);
    setFormulario(FORMULARIO_VACIO);
    setErrorFormulario('');
    setMostrarFormulario(false);
  };

  const manejarEliminar = async (servicio: Servicio) => {
    const confirmado = window.confirm(
      `¿Eliminar el servicio "${servicio.nombre_servicio}"? Esta acción no se puede deshacer.`
    );
    if (!confirmado) return;

    setEliminandoId(servicio.id_servicios);
    setMensaje(null);

    try {
      await eliminarServicio(servicio.id_servicios);
      // Si se estaba editando el servicio que se acaba de borrar, se cierra el formulario.
      if (idEditando === servicio.id_servicios) cerrarFormulario();
      setMensaje({
        tono: 'exito',
        texto: `El servicio "${servicio.nombre_servicio}" fue eliminado.`,
      });
      await cargarServicios();
    } catch (err) {
      setMensaje({
        tono: 'error',
        texto: obtenerMensajeError(err, 'No se pudo eliminar el servicio.'),
      });
    } finally {
      setEliminandoId(null);
    }
  };

  const manejarCambio = (campo: keyof ServicioFormState, valor: string) => {
    setFormulario({ ...formulario, [campo]: valor });
  };

  const manejarEnvio = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setErrorFormulario('');

    const precio = Number(formulario.precio_servicio);
    const duracion = Number(formulario.duracion_minutos_servicio);

    if (formulario.nombre_servicio.trim().length < 3) {
      setErrorFormulario('El nombre debe tener mínimo 3 caracteres.');
      return;
    }
    if (!precio || precio <= 0) {
      setErrorFormulario('Ingresa un precio válido.');
      return;
    }
    if (!duracion || duracion <= 0) {
      setErrorFormulario('Ingresa una duración válida en minutos.');
      return;
    }
    const datos = {
      nombre_servicio: formulario.nombre_servicio.trim(),
      precio_servicio: precio,
      duracion_minutos_servicio: duracion,
      descripcion_servicio: formulario.descripcion_servicio.trim(),
    };
    const editando = idEditando !== null;

    setGuardando(true);
    try {
      if (editando) {
        await actualizarServicio(idEditando, datos);
      } else {
        await crearServicio(datos);
      }
      cerrarFormulario();
      await cargarServicios();
    } catch (err) {
      setErrorFormulario(
        obtenerMensajeError(
          err,
          editando ? 'No se pudo actualizar el servicio.' : 'No se pudo crear el servicio.'
        )
      );
    } finally {
      setGuardando(false);
    }
  };

  const serviciosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return servicios;
    return servicios.filter(
      (s) =>
        s.nombre_servicio.toLowerCase().includes(q) ||
        (s.descripcion_servicio ?? '').toLowerCase().includes(q)
    );
  }, [servicios, busqueda]);

  return (
    <Layout>
      
      <PageHeader
        eyebrow="Catálogo Exclusivo" 
        title="Nuestros Servicios"
        description="Cortes clásicos, perfilados de barba, tratamientos y experiencias de barbería profesional."
        actions={
          puedeGestionar && (
            <Button
              variant="outline"
              onClick={() => (mostrarFormulario ? cerrarFormulario() : abrirFormularioNuevo())}
            >
              <BiPlusCircle size={20} className={styles.headerBtnIcon} />
              {mostrarFormulario ? 'Cancelar' : 'Agregar servicio'}
            </Button>
          )
        }
      />

      <div className={styles.searchBox}>
        <span className={styles.searchIcon} aria-hidden="true">
          <Search size={20} color="#007AFC" strokeWidth={1.8} />
        </span>
        <input
          type="text"
          className={styles.searchInput}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar servicios (ej. Corte Clásico, Barba...)"
        />
        {busqueda && (
          <button
            type="button"
            className={styles.searchClearBtn}
            onClick={() => setBusqueda('')}
            aria-label="Limpiar búsqueda"
          >
            <X size={20} color="#007AFC" strokeWidth={1.8} />
          </button>
        )}
      </div>

      {mostrarFormulario && puedeGestionar && (
        <form className="panel-form" onSubmit={manejarEnvio}>
          <h3 className="panel-form-titulo">
            {idEditando !== null ? 'Editar servicio' : 'Nuevo servicio'}
          </h3>

          <div className="panel-form-grid">
            <div className="form-group">
              <label htmlFor="nombre_servicio">Nombre del servicio</label>
              <input
                id="nombre_servicio"
                value={formulario.nombre_servicio}
                onChange={(e) => manejarCambio('nombre_servicio', e.target.value)}
                placeholder="Corte clásico"
              />
            </div>

            <div className="form-group">
              <label htmlFor="precio_servicio">Precio (COP)</label>
              <input
                id="precio_servicio"
                type="number"
                min="0"
                value={formulario.precio_servicio}
                onChange={(e) => manejarCambio('precio_servicio', e.target.value)}
                placeholder="25000"
              />
            </div>

            <div className="form-group">
              <label htmlFor="duracion_minutos_servicio">Duración (minutos)</label>
              <input
                id="duracion_minutos_servicio"
                type="number"
                min="0"
                value={formulario.duracion_minutos_servicio}
                onChange={(e) => manejarCambio('duracion_minutos_servicio', e.target.value)}
                placeholder="30"
              />
            </div>

            <div className="form-group panel-form-full">
              <label htmlFor="descripcion_servicio">Descripción detallada</label>
              <input
                id="descripcion_servicio"
                value={formulario.descripcion_servicio}
                onChange={(e) => manejarCambio('descripcion_servicio', e.target.value)}
                placeholder="Estilo clásico y profesional con acabado en navaja..."
              />
            </div>
          </div>

          {errorFormulario && <p className="form-error">{errorFormulario}</p>}

          <div className="panel-form-acciones">
            <Button type="submit" variant="success" disabled={guardando}>
              {guardando
                ? 'Guardando...'
                : idEditando !== null
                  ? 'Guardar cambios'
                  : 'Guardar servicio'}
            </Button>
            <Button type="button" variant="outline" onClick={cerrarFormulario}>
              cA
            </Button>
          </div>
        </form>
      )}

      {mensaje && <StatusMessage tono={mensaje.tono} titulo={mensaje.texto} />}

      {cargando && <StatusMessage tono="cargando" titulo="Cargando servicios..." />}

      {!cargando && error && <StatusMessage tono="error" titulo={error} />}

      {!cargando && !error && serviciosFiltrados.length === 0 && (
        <StatusMessage
          tono="vacio"
          titulo="No se encontraron servicios"
          descripcion={
            busqueda
              ? 'Prueba con otra palabra clave en el buscador.'
              : 'Aún no hay servicios publicados en el catálogo.'
          }
        />
      )}

      {!cargando && !error && serviciosFiltrados.length > 0 && (
        <div className="servicios-grid">
          {serviciosFiltrados.map((servicio) => (
            <article key={servicio.id_servicios} className="servicio-card">
              <div>
                <div className={styles.cardHeader}>
                  <div className={styles.cardIcon} aria-hidden="true">
                    <Scissors size={28} color="#007AFC" strokeWidth={1.8} />
                  </div>
                  <div>
                    <h3 className={styles.cardTitle}>{servicio.nombre_servicio}</h3>
                    <span className={styles.cardCategory}>Barbería &amp; Estilo</span>
                  </div>
                </div>

                {servicio.descripcion_servicio && <p>{servicio.descripcion_servicio}</p>}
              </div>

              <div>
                <div className="servicio-meta">
                  <span>${servicio.precio_servicio.toLocaleString('es-CO')}</span>
                  <span> <Clock size={20} color="#ffffff" strokeWidth={1.8} /> {servicio.duracion_minutos_servicio} min</span>
                </div>

                {(esCliente || puedeGestionar) && (
                  <div className={styles.cardActions}>
                    {esCliente && (
                      <Button
                        variant="success"
                        onClick={() => navigate('/citas/nueva')}
                        className={styles.agendarBtn}
                      >
                        Agendar ➔
                      </Button>
                    )}

                    {puedeGestionar && (
                      <div className="acciones-fila">
                        <Button
                          variant="outline"
                          onClick={() => iniciarEdicion(servicio)}
                          disabled={eliminandoId === servicio.id_servicios}
                          title="Editar"
                        >
                          <BiPencil size={20} />
                        </Button>

                        <Button
                          variant="danger"
                          onClick={() => manejarEliminar(servicio)}
                          disabled={eliminandoId === servicio.id_servicios}
                          title="Eliminar"
                        >
                          <BiSolidTrash size={20} />
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </Layout>
  );
}

export default Servicios;
