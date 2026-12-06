import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { FormEvent } from 'react';

import {
  Eye,
  UserRound,
  Lock,
  EyeOff,
} from "lucide-react";


import type { LoginForm } from '../interfaces/LoginForm';
import type {
  RespuestaLogin,
  VerificacionRequerida,
} from '../interfaces/UsuarioInter';
import { validarCorreo, validarPassword } from '../services/validaciones';
import { loginUsuario } from '../services/usuarioService';
import { obtenerMensajeError } from '../services/apiError';
import { useAuth } from '../context/AuthContext';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import Logo from '../components/Logo';
import Button from '../components/Button';
import ThemeToggle from '../components/ThemeToggle';
import styles from './Auth.module.css';

const requiereVerificacion = (
  respuesta: RespuestaLogin
): respuesta is VerificacionRequerida =>
  'verificacion_requerida' in respuesta && respuesta.verificacion_requerida;

function Login() {
  const navigate = useNavigate();
  const ubicacion = useLocation();
  const { iniciarSesion } = useAuth();
  const avisoRegistro = (ubicacion.state as { aviso?: string } | null)?.aviso;

  const [formulario, setFormulario] = useState<LoginForm>({
    correo: '',
    password: '',
  });

  const [error, setError] = useState<string>('');
  const [cargando, setCargando] = useState<boolean>(false);
  const [mostrarPassword, setMostrarPassword] = useState<boolean>(false);

  useCargaGlobal(cargando);

  const manejarCambio = (campo: keyof LoginForm, valor: string) => {
    setFormulario({
      ...formulario,
      [campo]: valor,
    });
  };

  const manejarEnvio = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setError('');

    if (!validarCorreo(formulario.correo)) {
      setError('Ingrese un correo electrónico válido.');
      return;
    }

    if (!validarPassword(formulario.password)) {
      setError('La contraseña debe tener mínimo 8 caracteres.');
      return;
    }

    setCargando(true);

    try {
      const respuesta = await loginUsuario(formulario.correo, formulario.password);

      if (requiereVerificacion(respuesta)) {
        // El backend envió un código OTP: aún no hay token de sesión.
        navigate(
          `/verificar-codigo?correo=${encodeURIComponent(respuesta.correo)}&modo=login`,
          { replace: true }
        );
        return;
      }

      iniciarSesion(respuesta);
      navigate('/inicio');
    } catch (err) {
      setError(obtenerMensajeError(err, 'Correo o contraseña incorrectos.'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <ThemeToggle className={styles.authThemeToggle} />
      <section className={styles.authCard}>
        <div className={styles.authHeader}>
          <Logo size={74} />

          <h1 className={styles.brandTitle}>
            <span>ChatBot</span>
            <span className={styles.brandAccent}>Barber</span>
          </h1>
          <p className={styles.tagline}>Tu estilo, nuestra pasión</p>

          <h2 className={styles.authTitle}>Iniciar sesión</h2>
          <p className={styles.authSubtitle}>Accede a tu cuenta</p>
        </div>

        <form className={styles.authForm} onSubmit={manejarEnvio}>
          <div className="form-group">
            <label htmlFor="correo">Correo electrónico</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon} aria-hidden="true">
                <UserRound size={21} color="#007AFC" strokeWidth={1.8}/>
              </span>
              <input
                type="email"
                id="correo"
                className={styles.inputWithIcon}
                value={formulario.correo}
                onChange={(e) => manejarCambio('correo', e.target.value)}
                placeholder="correo@ejemplo.com"
                autoComplete="email"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Contraseña</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon} aria-hidden="true">
                <Lock size={20} color="#007AFC" strokeWidth={1.8}/>
              </span>
              <input
                type={mostrarPassword ? 'text' : 'password'}
                id="password"
                className={styles.inputWithToggle}
                value={formulario.password}
                onChange={(e) => manejarCambio('password', e.target.value)}
                placeholder="Ingrese su contraseña"
                autoComplete="current-password"
              />
              <button
                type="button"
                className={styles.passwordToggle}
                onClick={() => setMostrarPassword((v) => !v)}
                aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {mostrarPassword ? (
                  <Eye size={21} color="#007AFC" strokeWidth={1.8} />
                ) : (
                  <EyeOff size={21} color="#007AFC" strokeWidth={1.8} />
                )}
              </button>
            </div>
          </div>

          {error && <p className="form-error">{error}</p>}
          {avisoRegistro && <p className="form-exito">{avisoRegistro}</p>}

          <Button
            type="submit"
            variant="primary"
            className={styles.authButton}
            disabled={cargando}
          >
            {cargando ? 'Ingresando...' : 'Ingresar'}
          </Button>
        </form>

        <div className={styles.authFooter}>
          <span>¿No tienes una cuenta?</span>
          <Link to="/registro">Regístrate aquí</Link>
        </div>
      </section>
    </main>
  );
}

export default Login;
