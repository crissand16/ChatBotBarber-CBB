import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { FormEvent } from 'react';

import {
  Eye,
  UserRound,
  Lock,
  EyeOff,
  Mail,
  LockKeyhole,
  Phone,
  IdCard,
  ArrowLeft,
} from "lucide-react";

import type { RegistroForm } from '../interfaces/RegistroForm';
import {
  validarCorreo,
  validarPassword,
  validarTelefono,
} from '../services/validaciones';
import { registrarUsuario } from '../services/usuarioService';
import { obtenerMensajeError } from '../services/apiError';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import Logo from '../components/Logo';
import Button from '../components/Button';
import ThemeToggle from '../components/ThemeToggle';
import styles from './Auth.module.css';

function Registro() {
  const navigate = useNavigate();

  const [formulario, setFormulario] = useState<RegistroForm>({
    documento: '',
    nombres: '',
    apellidos: '',
    correo: '',
    telefono: '',
    fechaNacimiento: '',
    password: '',
    confirmarPassword: '',
  });

  const [error, setError] = useState<string>('');
  const [cargando, setCargando] = useState<boolean>(false);
  const [mostrarPassword, setMostrarPassword] = useState<boolean>(false);

  useCargaGlobal(cargando);

  const manejarCambio = (campo: keyof RegistroForm, valor: string) => {
    setFormulario({
      ...formulario,
      [campo]: valor,
    });
  };

  const manejarEnvio = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setError('');

    if (formulario.documento.trim().length < 3) {
      setError('Ingrese un número de documento válido.');
      return;
    }

    if (formulario.nombres.trim().length < 3) {
      setError('El nombre debe tener mínimo 3 caracteres.');
      return;
    }

    if (formulario.apellidos.trim().length < 3) {
      setError('El apellido debe tener mínimo 3 caracteres.');
      return;
    }

    if (!validarCorreo(formulario.correo)) {
      setError('Ingrese un correo electrónico válido.');
      return;
    }

    if (!validarTelefono(formulario.telefono)) {
      setError('Ingrese un número de teléfono válido.');
      return;
    }

    if (!formulario.fechaNacimiento) {
      setError('Ingrese su fecha de nacimiento.');
      return;
    }

    if (!validarPassword(formulario.password)) {
      setError('La contraseña debe tener mínimo 8 caracteres.');
      return;
    }

    if (formulario.password !== formulario.confirmarPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setCargando(true);

    try {
      const registrado = await registrarUsuario({
        id_usuario: formulario.documento,
        nombres_usuario: formulario.nombres,
        apellidos_usuario: formulario.apellidos,
        correo_usuario: formulario.correo,
        contrasena_usuario: formulario.password,
        fecha_nacimiento_usuario: formulario.fechaNacimiento,
        telefono_usuario: formulario.telefono,
      });

      // El backend envía un código de registro; la cuenta no sirve hasta
      // verificarlo, así que no se puede saltar directo al login.
      navigate(
      `/verificar-codigo?correo=${encodeURIComponent(registrado.correo)}&modo=registro`,
      {
        replace: true,
        state: {
          expiraEnSegundos: registrado.expira_en_segundos,
        },
      }
    );
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo completar el registro.'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <ThemeToggle className={styles.authThemeToggle} />
      <section className={`${styles.authCard} ${styles.registroCard}`}>
        <div className={styles.registroTopBar}>
          <Link to="/login" className={styles.backLink}>
            <ArrowLeft size={21} color="#007AFC" strokeWidth={1.8} />
          </Link>
          <Logo size={42} />
        </div>

        <div className={`${styles.authHeader} ${styles.authHeaderCompact}`}>
          <h1 className={styles.authTitle}>Crear cuenta</h1>
          <p className={styles.authSubtitle}>
            Únete a ChatBotBarber y agenda en segundos
          </p>
        </div>

        <form className={styles.authForm} onSubmit={manejarEnvio}>
          <div className={styles.formGrid}>
            <div className="form-group">
              <label htmlFor="nombres">Nombres</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <UserRound size={21} color="#007AFC" strokeWidth={1.8}/>
                </span>
                <input
                  type="text"
                  id="nombres"
                  className={styles.inputWithIcon}
                  value={formulario.nombres}
                  onChange={(e) => manejarCambio('nombres', e.target.value)}
                  placeholder="Ingrese sus nombres"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="apellidos">Apellidos</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <UserRound size={21} color="#007AFC" strokeWidth={1.8}/>
                </span>
                <input
                  type="text"
                  id="apellidos"
                  className={styles.inputWithIcon}
                  value={formulario.apellidos}
                  onChange={(e) => manejarCambio('apellidos', e.target.value)}
                  placeholder="Ingrese sus apellidos"
                />
              </div>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="documento">Número de documento</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon} aria-hidden="true">
                <IdCard size={23} color="#007AFC" strokeWidth={1.8}/>
              </span>
              <input
                type="text"
                id="documento"
                className={styles.inputWithIcon}
                value={formulario.documento}
                onChange={(e) => manejarCambio('documento', e.target.value)}
                placeholder="C.C. o documento de identidad"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="correo">Correo electrónico</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon} aria-hidden="true">
                <Mail size={21} color="#007AFC" strokeWidth={1.8}/>
              </span>
              <input
                type="email"
                id="correo"
                className={styles.inputWithIcon}
                value={formulario.correo}
                onChange={(e) => manejarCambio('correo', e.target.value)}
                placeholder="correo@ejemplo.com"
              />
            </div>
          </div>

          <div className={styles.formGrid}>
            <div className="form-group">
              <label htmlFor="telefono">Teléfono</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <Phone size={21} color="#007AFC" strokeWidth={1.8}/>
                </span>
                <input
                  type="tel"
                  id="telefono"
                  className={styles.inputWithIcon}
                  value={formulario.telefono}
                  onChange={(e) => manejarCambio('telefono', e.target.value)}
                  placeholder="300 123 4567"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="fechaNacimiento">Fecha de nacimiento</label>
              <input
                type="date"
                id="fechaNacimiento"
                value={formulario.fechaNacimiento}
                onChange={(e) => manejarCambio('fechaNacimiento', e.target.value)}
              />
            </div>
          </div>

          <div className={styles.formGrid}>
            <div className="form-group">
              <label htmlFor="password">Contraseña</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <Lock size={21} color="#007AFC" strokeWidth={1.8}/>
                </span>
                <input
                  type={mostrarPassword ? 'text' : 'password'}
                  id="password"
                  className={styles.inputWithIcon}
                  value={formulario.password}
                  onChange={(e) => manejarCambio('password', e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="confirmarPassword">Confirmar contraseña</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <LockKeyhole size={21} color="#007AFC" strokeWidth={1.8}/>
                </span>
                <input
                  type={mostrarPassword ? 'text' : 'password'}
                  id="confirmarPassword"
                  className={styles.inputWithIcon}
                  value={formulario.confirmarPassword}
                  onChange={(e) => manejarCambio('confirmarPassword', e.target.value)}
                  placeholder="Repita su contraseña"
                />
              </div>
            </div>
          </div>

          <div className={styles.toggleAllRow}>
            <button
              type="button"
              className={styles.toggleAllBtn}
              onClick={() => setMostrarPassword((v) => !v)}
            >
              {mostrarPassword ? (
                  <Eye size={21} color="#007AFC" strokeWidth={1.8} />
                ) : (
                  <EyeOff size={21} color="#007AFC" strokeWidth={1.8} />
                )}
            </button>
          </div>

          {error && <p className="form-error">{error}</p>}

          <Button
            type="submit"
            variant="primary"
            className={styles.authButton}
            disabled={cargando}
          >
            {cargando ? 'Creando cuenta...' : 'Registrarse'}
          </Button>
        </form>

        <div className={styles.authFooter}>
          <span>¿Ya tienes una cuenta?</span>
          <Link to="/login">Inicia sesión</Link>
        </div>
      </section>
    </main>
  );
}

export default Registro;
