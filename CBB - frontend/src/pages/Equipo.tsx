import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { BiPencil, BiSolidTrash } from 'react-icons/bi';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import type { Usuario } from '../interfaces/UsuarioInter';
import type { FiltroRolUsuario, MensajeAccion } from '../interfaces/EquipoInter';
import type { PerfilFormState } from '../interfaces/PerfilFormInter';

import {
  obtenerUsuarios,
  obtenerClientes,
  obtenerEspecialistas,
  obtenerAdministradores,
  editarEspecialista,
  editarPerfilCliente,
  promoverClienteAEspecialista,
  revertirEspecialistaACliente,
  desactivarEspecialista,
  desactivarCliente,
  reactivarEspecialista,
  reactivarCliente,
} from '../services/usuarioService';
import { obtenerMensajeError } from '../services/apiError';
import { validarPerfil } from '../services/validaciones';
import {
  FORMULARIO_PERFIL_VACIO,
  aFormularioPerfil,
  aPayloadPerfil,
} from '../services/perfilForm';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Equipo.module.css';

const FILTROS: { valor: FiltroRolUsuario; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'cliente', etiqueta: 'Clientes' },
  { valor: 'especialista', etiqueta: 'Especialistas' },
  { valor: 'admin', etiqueta: 'Administradores' },
];

const ROL_A_CLASE: Record<string, string> = {
  cliente: 'badge-pendiente',
  especialista: 'badge-confirmada',
  admin: 'badge-cancelada',
};

type CambioRol = 'promover' | 'revertir' | null;

function Equipo() {
  const [filtro, setFiltro] = useState<FiltroRolUsuario>('todos');
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [editando, setEditando] = useState<Usuario | null>(null);
  const [formulario, setFormulario] = useState<PerfilFormState>(FORMULARIO_PERFIL_VACIO);
  const [errorFormulario, setErrorFormulario] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [cambioRol, setCambioRol] = useState<CambioRol>(null);

  const [mensaje, setMensaje] = useState<MensajeAccion | null>(null);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  useCargaGlobal(cargando || guardando || procesandoId !== null);

  const cargarUsuarios = useCallback(async () => {
    setCargando(true);
    setError('');

    try {
      let datos: Usuario[] = [];

      if (filtro === 'todos') {
        datos = await obtenerUsuarios();
      } else if (filtro === 'cliente') {
        datos = await obtenerClientes();
      } else if (filtro === 'especialista') {
        datos = await obtenerEspecialistas();
      } else {
        datos = await obtenerAdministradores();
      }

      setUsuarios(datos);
    } catch (err) {
      setUsuarios([]);
      setError(obtenerMensajeError(err, 'No se pudo cargar la lista de personas.'));
    } finally {
      setCargando(false);
    }
  }, [filtro]);

  useEffect(() => {
    cargarUsuarios();
  }, [cargarUsuarios]);

  const iniciarEdicion = (usuario: Usuario) => {
    setEditando(usuario);
    setFormulario(aFormularioPerfil(usuario));
    setCambioRol(null);
    setErrorFormulario('');
    setMensaje(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelarEdicion = () => {
    setEditando(null);
    setFormulario(FORMULARIO_PERFIL_VACIO);
    setCambioRol(null);
    setErrorFormulario('');
  };

  const manejarCambio = (campo: keyof PerfilFormState, valor: string) => {
    setFormulario({ ...formulario, [campo]: valor });
  };

  const manejarGuardar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!editando) return;

    setErrorFormulario('');

    const mensajeValidacion = validarPerfil(formulario);
    if (mensajeValidacion) {
      setErrorFormulario(mensajeValidacion);
      return;
    }

    const rol = editando.rol_usuario;
    const nombre = `${editando.nombres_usuario} ${editando.apellidos_usuario}`.trim();
    const cambio = cambioRol;
    setGuardando(true);
    try {
      if (rol === 'cliente') {
        await editarPerfilCliente(editando.id_usuario, aPayloadPerfil(formulario));
        if (cambio === 'promover') {
          await promoverClienteAEspecialista(editando.id_usuario);
        }
      } else {
        await editarEspecialista(editando.id_usuario, aPayloadPerfil(formulario));
        if (cambio === 'revertir') {
          await revertirEspecialistaACliente(editando.id_usuario);
        }
      }
      cancelarEdicion();

      let texto = `${rol === 'cliente' ? 'Cliente' : 'Especialista'} actualizado correctamente.`;
      if (cambio === 'promover') {
        texto = `${nombre} ahora es especialista. Sus permisos ya están actualizados; deberá volver a iniciar sesión para ver el menú de especialista.`;
      } else if (cambio === 'revertir') {
        texto = `${nombre} ahora es cliente. Sus permisos ya están actualizados; deberá volver a iniciar sesión para ver el menú de cliente.`;
      }

      setMensaje({ tono: 'exito', texto });
      await cargarUsuarios();
    } catch (err) {
      setErrorFormulario(obtenerMensajeError(err, 'No se pudo actualizar la persona.'));
    } finally {
      setGuardando(false);
    }
  };

  const manejarDesactivar = async (usuario: Usuario) => {
    const nombre = `${usuario.nombres_usuario} ${usuario.apellidos_usuario}`;
    const confirmado = window.confirm(
      `¿Desactivar a ${nombre}? No podrá iniciar sesión ni recibir nuevas citas.`
    );
    if (!confirmado) return;

    setProcesandoId(usuario.id_usuario);
    setMensaje(null);

    try {
      if (usuario.rol_usuario === 'cliente') {
        await desactivarCliente(usuario.id_usuario);
      } else {
        await desactivarEspecialista(usuario.id_usuario);
      }
      setMensaje({ tono: 'exito', texto: `${nombre} fue desactivado.` });
      await cargarUsuarios();
    } catch (err) {
      setMensaje({
        tono: 'error',
        texto: obtenerMensajeError(err, 'No se pudo desactivar a la persona.'),
      });
    } finally {
      setProcesandoId(null);
    }
  };

  const manejarReactivar = async (usuario: Usuario) => {
    setProcesandoId(usuario.id_usuario);
    setMensaje(null);

    try {
      if (usuario.rol_usuario === 'cliente') {
        await reactivarCliente(usuario.id_usuario);
      } else {
        await reactivarEspecialista(usuario.id_usuario);
      }
      setMensaje({
        tono: 'exito',
        texto: `${usuario.nombres_usuario} ${usuario.apellidos_usuario} fue reactivado.`,
      });
      await cargarUsuarios();
    } catch (err) {
      setMensaje({
        tono: 'error',
        texto: obtenerMensajeError(err, 'No se pudo reactivar a la persona.'),
      });
    } finally {
      setProcesandoId(null);
    }
  };

  const esCliente = editando?.rol_usuario === 'cliente';
  const esEspecialista = editando?.rol_usuario === 'especialista';
  const cambioSeleccionado =
    (esCliente && cambioRol === 'promover') ||
    (esEspecialista && cambioRol === 'revertir');

  return (
    <Layout>
      <PageHeader
        eyebrow="Panel administrativo"
        title="Equipo y usuarios"
        description="Consulta clientes, especialistas y administradores registrados en el sistema."
      />

      {editando && (
        <form className="panel-form" onSubmit={manejarGuardar}>
          <h3 className="panel-form-titulo">
            Editar {editando.rol_usuario}: {editando.nombres_usuario} {editando.apellidos_usuario}
          </h3>

          <div className="panel-form-grid">
            <div className="form-group">
              <label htmlFor="esp_nombres">Nombres</label>
              <input
                id="esp_nombres"
                value={formulario.nombres_usuario}
                onChange={(e) => manejarCambio('nombres_usuario', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="esp_apellidos">Apellidos</label>
              <input
                id="esp_apellidos"
                value={formulario.apellidos_usuario}
                onChange={(e) => manejarCambio('apellidos_usuario', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="esp_correo">Correo</label>
              <input
                id="esp_correo"
                type="email"
                value={formulario.correo_usuario}
                onChange={(e) => manejarCambio('correo_usuario', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="esp_telefono">Teléfono</label>
              <input
                id="esp_telefono"
                value={formulario.telefono_usuario}
                onChange={(e) => manejarCambio('telefono_usuario', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="esp_nacimiento">Fecha de nacimiento</label>
              <input
                id="esp_nacimiento"
                type="date"
                value={formulario.fecha_nacimiento_usuario}
                onChange={(e) => manejarCambio('fecha_nacimiento_usuario', e.target.value)}
              />
            </div>
          </div>

          {(esCliente || esEspecialista) && (
            <div
              className={
                styles.cambioRol +
                (esEspecialista ? ' ' + styles.cambioRolRevertir : '')
              }
            >
              <div className={styles.cambioRolEncabezado}>
                <span className={styles.cambioRolIcono} aria-hidden="true">
                  {esCliente ? '★' : '↩'}
                </span>
                <div>
                  <h4 className={styles.cambioRolTitulo}>
                    {esCliente ? 'Promover a especialista' : 'Volver a cliente'}
                  </h4>
                  <p className={styles.cambioRolTexto}>
                    {esCliente
                      ? 'Concede el rol de especialista para que pueda atender citas y cargar su disponibilidad.'
                      : 'Quita el rol de especialista. La persona deja de aparecer en la agenda como profesional.'}
                  </p>
                </div>
              </div>

              <label
                className={
                  styles.cambioRolOpcion +
                  (cambioSeleccionado ? ' ' + styles.cambioRolOpcionActiva : '')
                }
              >
                <input
                  type="checkbox"
                  className={styles.cambioRolInput}
                  aria-describedby="cambio-rol-nota"
                  checked={cambioSeleccionado}
                  onChange={(e) =>
                    setCambioRol(
                      e.target.checked
                        ? esCliente
                          ? 'promover'
                          : 'revertir'
                        : null
                    )
                  }
                  disabled={guardando}
                />
                <span className={styles.cambioRolSwitch} aria-hidden="true" />
                <span className={styles.cambioRolEtiqueta}>
                  {esCliente
                    ? 'Sí, conceder rol de especialista'
                    : 'Sí, revertir a cliente'}
                </span>
              </label>

              <p id="cambio-rol-nota" className={styles.cambioRolNota}>
                {esCliente
                  ? 'El cambio se aplica al guardar. La persona debe volver a iniciar sesión para ver el menú de especialista.'
                  : 'Si tiene citas futuras pendientes o aceptadas, el cambio se bloqueará. Se liberarán sus horarios futuros sin citas; el historial y las facturas se conservan.'}
              </p>
            </div>
          )}

          {errorFormulario && <p className="form-error">{errorFormulario}</p>}

          <div className="panel-form-acciones">
            <Button type="submit" variant="success" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar cambios'}
            </Button>
            <Button variant="outline" onClick={cancelarEdicion} disabled={guardando}>
              Cancelar
            </Button>
          </div>
        </form>
      )}

      {mensaje && (
        <div className={styles.mensajeSpacing}>
          <StatusMessage tono={mensaje.tono} titulo={mensaje.texto} />
        </div>
      )}

      <div className="tabs-filtro">
        {FILTROS.map((opcion) => (
          <button
            type="button"
            key={opcion.valor}
            className={'tab-btn' + (filtro === opcion.valor ? ' activo' : '')}
            onClick={() => setFiltro(opcion.valor)}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      {cargando && <StatusMessage tono="cargando" titulo="Cargando personas..." />}

      {!cargando && error && <StatusMessage tono="error" titulo={error} />}

      {!cargando && !error && usuarios.length === 0 && (
        <StatusMessage
          tono="vacio"
          titulo="No hay registros para este filtro"
          descripcion="Cuando se registren nuevas personas con este rol, aparecerán aquí."
        />
      )}

      {!cargando && !error && usuarios.length > 0 && (
        <div className={styles.tablaWrapper}>
          <table className={styles.tablaUsuarios}>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Teléfono</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Registrado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((usuario) => (
                <tr key={usuario.id_usuario}>
                  <td>
                    {usuario.nombres_usuario} {usuario.apellidos_usuario}
                  </td>
                  <td>{usuario.correo_usuario}</td>
                  <td>{usuario.telefono_usuario ?? '—'}</td>
                  <td>
                    <span className={'badge ' + (ROL_A_CLASE[usuario.rol_usuario] ?? '')}>
                      {usuario.rol_usuario}
                    </span>
                  </td>
                  <td>
                    <span className={'badge ' + (usuario.activo === false ? 'badge-cancelada' : 'badge-confirmada')}>
                      {usuario.activo === false ? 'Inactivo' : 'Activo'}
                    </span>
                  </td>
                  <td>
                    {usuario.fecha_registro_usuario
                      ? new Date(usuario.fecha_registro_usuario).toLocaleDateString('es-CO')
                      : '—'}
                  </td>
                  <td>
                    {usuario.rol_usuario === 'cliente' || usuario.rol_usuario === 'especialista' ? (
                      <div className="acciones-fila">
                        <Button
                          variant="outline"
                          onClick={() => iniciarEdicion(usuario)}
                          disabled={procesandoId === usuario.id_usuario}
                          title="Editar"
                        >
                          <BiPencil size={20} />
                        </Button>

                        {usuario.activo === false ? (
                          <Button
                            variant="success"
                            onClick={() => manejarReactivar(usuario)}
                            disabled={procesandoId === usuario.id_usuario}
                            title="Reactivar"
                          >
                            Reactivar
                          </Button>
                        ) : (
                          <Button
                            variant="danger"
                            onClick={() => manejarDesactivar(usuario)}
                            disabled={procesandoId === usuario.id_usuario}
                            title="Desactivar"
                          >
                            <BiSolidTrash size={20} />
                          </Button>
                        )}
                      </div>
                    ) : (
                      <span className={styles.sinAcciones}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}

export default Equipo;
