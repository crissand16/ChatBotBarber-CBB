import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import Layout from '../components/Layout';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import StatusMessage from '../components/StatusMessage';
import Button from '../components/Button';

import type { PerfilFormState } from '../interfaces/PerfilFormInter';
import {
  obtenerUsuarioPorId,
  editarPerfilCliente,
  editarEspecialista,
  editarPerfilAdmin,
} from '../services/usuarioService';
import type { Usuario, UsuarioPerfilUpdate } from '../interfaces/UsuarioInter';
import { obtenerMensajeError } from '../services/apiError';
import { validarPerfil } from '../services/validaciones';
import {
  FORMULARIO_PERFIL_VACIO,
  aFormularioPerfil,
  aPayloadPerfil,
} from '../services/perfilForm';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import styles from './Perfil.module.css';

import { UserRound, Bot, Calendar, Scissors, Clock, ArrowRight, Search, X, File, RotateCcw, UserCog, Settings, LogOut, CaretsFromAxisHorizontal, CaretsToAxisHorizontal  } from 'lucide-react';

const ROL_ETIQUETA: Record<string, string> = {
  cliente: 'Cliente',
  especialista: 'Especialista',
  admin: 'Administrador',
};

// Cada rol tiene su propio endpoint de edición de perfil en el backend.
// En los tres casos el JWT garantiza que cada usuario solo modifique el suyo.
const EDITAR_PERFIL_POR_ROL: Record<
  string,
  (id: string, datos: UsuarioPerfilUpdate) => Promise<Usuario>
> = {
  cliente: editarPerfilCliente,
  especialista: editarEspecialista,
  admin: editarPerfilAdmin,
};

function Perfil() {
  const navigate = useNavigate();
  const { usuario, iniciarSesion, cerrarSesion } = useAuth();

  const idUsuario = usuario?.id_usuario;
  // Cliente, especialista y administrador editan su propio perfil.
  // (El administrador además puede editar a los especialistas desde Equipo.)
  const puedeEditarPerfil = !!usuario && usuario.rol in EDITAR_PERFIL_POR_ROL;

  const [formulario, setFormulario] = useState<PerfilFormState>(FORMULARIO_PERFIL_VACIO);
  const [cargandoPerfil, setCargandoPerfil] = useState<boolean>(false);
  const [guardandoPerfil, setGuardandoPerfil] = useState<boolean>(false);
  const [errorPerfil, setErrorPerfil] = useState<string>('');
  const [exitoPerfil, setExitoPerfil] = useState<string>('');
  const [mostrarFormularioEdicion, setMostrarFormularioEdicion] = useState<boolean>(false);

  useCargaGlobal(cargandoPerfil || guardandoPerfil);

  useEffect(() => {
    if (!idUsuario || !puedeEditarPerfil) return;

    const cargarPerfil = async () => {
      setCargandoPerfil(true);
      setErrorPerfil('');

      try {
        const datos = await obtenerUsuarioPorId(idUsuario);
        setFormulario(aFormularioPerfil(datos));
      } catch (err) {
        setErrorPerfil(obtenerMensajeError(err, 'No se pudieron cargar tus datos.'));
      } finally {
        setCargandoPerfil(false);
      }
    };

    cargarPerfil();
  }, [idUsuario, puedeEditarPerfil]);

  const manejarCambioPerfil = (campo: keyof PerfilFormState, valor: string) => {
    setFormulario({ ...formulario, [campo]: valor });
  };

  const manejarGuardarPerfil = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!usuario) return;

    setErrorPerfil('');
    setExitoPerfil('');

    const mensajeValidacion = validarPerfil(formulario);
    if (mensajeValidacion) {
      setErrorPerfil(mensajeValidacion);
      return;
    }

    const editarPerfil = EDITAR_PERFIL_POR_ROL[usuario.rol];
    if (!editarPerfil) return;

    setGuardandoPerfil(true);
    try {
      const actualizado = await editarPerfil(
        usuario.id_usuario,
        aPayloadPerfil(formulario)
      );

      // Se actualiza la sesión para que el menú lateral muestre el nombre nuevo.
      iniciarSesion({
        ...usuario,
        nombres: actualizado.nombres_usuario,
        apellidos: actualizado.apellidos_usuario,
        correo: actualizado.correo_usuario,
      });
      setFormulario(aFormularioPerfil(actualizado));
      setExitoPerfil('Tus datos se actualizaron correctamente.');
    } catch (err) {
      setErrorPerfil(obtenerMensajeError(err, 'No se pudo actualizar tu perfil.'));
    } finally {
      setGuardandoPerfil(false);
    }
  };

  const manejarCerrarSesion = () => {
    cerrarSesion();
    navigate('/login');
  };

  const iniciales = usuario
    ? `${usuario.nombres.charAt(0)}${usuario.apellidos.charAt(0)}`.toUpperCase()
    : 'U';

  return (
    <Layout>
      <PageHeader
        eyebrow="Cuenta"
        title="Mi perfil"
        description="Consulta y actualiza la información asociada a tu cuenta de ChatBotBarber."
      />

      {usuario && (
        <div className={styles.perfilContainer}>
          <div className={styles.perfilCard}>
            <div className={styles.perfilAvatar}>{iniciales}</div>

            <div className={styles.perfilDatos}>
              <div className={styles.perfilHeaderRow}>
                <h2>
                  {usuario.nombres} {usuario.apellidos}
                </h2>
                <span className="badge badge-confirmada">
                  {ROL_ETIQUETA[usuario.rol] ?? usuario.rol}
                </span>
              </div>

              <p className={styles.perfilEmail}>{usuario.correo}</p>

              <dl className={styles.perfilLista}>
                <div>
                  <td>ID</td>
                  <dd>{usuario.id_usuario}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className={styles.menuCard}>
            {puedeEditarPerfil && (
              <button
                type="button"
                onClick={() => setMostrarFormularioEdicion((v) => !v)}
                className={styles.menuItem}
              >
                <span className={styles.menuItemLeft}>
                  <span aria-hidden="true"><UserCog size={28} color="#007AFC" strokeWidth={1.8} /></span>
                  <span>Editar Perfil</span>
                </span>
                <span className={styles.menuArrow}>
                  {mostrarFormularioEdicion ? <CaretsToAxisHorizontal size={24} color="#007AFC" strokeWidth={1.8} /> : <CaretsFromAxisHorizontal size={24} color="#007AFC" strokeWidth={1.8} />}
                </span>
              </button>
            )}

            <Link to="/citas" className={styles.menuItem}>
              <span className={styles.menuItemLeft}>
                <span aria-hidden="true"><Calendar size={28} color="#007AFC" strokeWidth={1.8} /></span>
                <span>Mis Citas</span>
              </span>
              <span className={styles.menuArrow}></span>
            </Link>

            <Link to="/contacto" className={styles.menuItem}>
              <span className={styles.menuItemLeft}>
                <span aria-hidden="true"><Settings size={28} color="#007AFC" strokeWidth={1.8} /></span>
                <span>Soporte y Buzón PQR</span>
              </span>
              <span className={styles.menuArrow}></span>
            </Link>

            <button
              type="button"
              onClick={manejarCerrarSesion}
              className={styles.menuLogout}
            >
              <span className={styles.menuItemLeft}>
                <span aria-hidden="true"><LogOut size={28} color="#f5120b" strokeWidth={1.8} /></span>
                <span>Cerrar Sesión</span>
              </span>
              <span></span>
            </button>
          </div>

          {puedeEditarPerfil && mostrarFormularioEdicion && (
            <div className={styles.perfilSecciones}>
              <form className="panel-form" onSubmit={manejarGuardarPerfil}>
                <h3 className="panel-form-titulo">Editar información personal</h3>

                {cargandoPerfil && (
                  <StatusMessage tono="cargando" titulo="Cargando tus datos..." />
                )}

                {!cargandoPerfil && (
                  <>
                    <div className="panel-form-grid">
                      <div className="form-group">
                        <label htmlFor="perfil_nombres">Nombres</label>
                        <input
                          id="perfil_nombres"
                          value={formulario.nombres_usuario}
                          onChange={(e) => manejarCambioPerfil('nombres_usuario', e.target.value)}
                          autoComplete="given-name"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="perfil_apellidos">Apellidos</label>
                        <input
                          id="perfil_apellidos"
                          value={formulario.apellidos_usuario}
                          onChange={(e) => manejarCambioPerfil('apellidos_usuario', e.target.value)}
                          autoComplete="family-name"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="perfil_correo">Correo electrónico</label>
                        <input
                          id="perfil_correo"
                          type="email"
                          value={formulario.correo_usuario}
                          onChange={(e) => manejarCambioPerfil('correo_usuario', e.target.value)}
                          autoComplete="email"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="perfil_telefono">Teléfono</label>
                        <input
                          id="perfil_telefono"
                          value={formulario.telefono_usuario}
                          onChange={(e) => manejarCambioPerfil('telefono_usuario', e.target.value)}
                          autoComplete="tel"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="perfil_nacimiento">Fecha de nacimiento</label>
                        <input
                          id="perfil_nacimiento"
                          type="date"
                          value={formulario.fecha_nacimiento_usuario}
                          onChange={(e) =>
                            manejarCambioPerfil('fecha_nacimiento_usuario', e.target.value)
                          }
                        />
                      </div>
                    </div>

                    {errorPerfil && <p className="form-error">{errorPerfil}</p>}
                    {exitoPerfil && (
                      <div className={styles.exitoSpacing}>
                        <StatusMessage tono="exito" titulo={exitoPerfil} />
                      </div>
                    )}

                    <div className="panel-form-acciones">
                      <Button type="submit" variant="success" disabled={guardandoPerfil}>
                        {guardandoPerfil ? 'Guardando...' : 'Guardar cambios'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setMostrarFormularioEdicion(false);
                          setErrorPerfil('');
                          setExitoPerfil('');
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}

export default Perfil;
