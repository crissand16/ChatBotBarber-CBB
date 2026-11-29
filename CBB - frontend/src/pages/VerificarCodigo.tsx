import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { FormEvent } from 'react';

import Logo from '../components/Logo';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import { obtenerMensajeError } from '../services/apiError';
import {
  reenviarCodigo,
  verificarCodigoLogin,
  verificarCodigoRegistro,
} from '../services/usuarioService';
import styles from './Auth.module.css';

const REENVIO_SEGUNDOS = 60;

function VerificarCodigo() {
  const navigate = useNavigate();
  const [parametros] = useSearchParams();
  const { iniciarSesion } = useAuth();

  const correo = parametros.get('correo') ?? '';
  const modo = parametros.get('modo') === 'registro' ? 'registro' : 'login';

  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [cargando, setCargando] = useState(false);
  const [segundos, setSegundos] = useState(0);

  useCargaGlobal(cargando);

  useEffect(() => {
    if (segundos <= 0) return;
    const temporizador = window.setInterval(() => {
      setSegundos((valor) => Math.max(0, valor - 1));
    }, 1000);
    return () => window.clearInterval(temporizador);
  }, [segundos]);

  const manejarEnvio = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setError('');
    setAviso('');

    if (!/^\d{6}$/.test(codigo)) {
      setError('El código debe tener 6 números.');
      return;
    }

    setCargando(true);
    try {
      if (modo === 'login') {
        const usuario = await verificarCodigoLogin(correo, codigo);
        iniciarSesion(usuario);
        navigate('/inicio', { replace: true });
      } else {
        await verificarCodigoRegistro(correo, codigo);
        navigate('/login', {
          replace: true,
          state: { aviso: 'Correo verificado. Ya puedes iniciar sesión.' },
        });
      }
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo verificar el código.'));
    } finally {
      setCargando(false);
    }
  };

  const manejarReenvio = async () => {
    if (segundos > 0 || !correo) return;
    setError('');
    setAviso('');
    setCargando(true);
    try {
      await reenviarCodigo(correo, modo);
      setAviso('Te enviamos un código nuevo a tu correo.');
      setSegundos(REENVIO_SEGUNDOS);
    } catch (err) {
      setError(obtenerMensajeError(err, 'No se pudo reenviar el código.'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className={styles.authPage}>
      <section className={styles.authCard}>
        <div className={`${styles.authHeader} ${styles.authHeaderCompact}`}>
          <Logo size={64} />
          <h2 className={styles.authTitle}>Verifica tu correo</h2>
          <p className={styles.authSubtitle}>
            Enviamos un código de 6 dígitos a <strong>{correo || 'tu correo'}</strong>
          </p>
        </div>

        <form className={styles.authForm} onSubmit={manejarEnvio}>
          <div className="form-group">
            <label htmlFor="codigo">Código de verificación</label>
            <input
              type="text"
              id="codigo"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              placeholder="000000"
              value={codigo}
              onChange={(evento) =>
                setCodigo(evento.target.value.replace(/\D/g, '').slice(0, 6))
              }
              required
            />
          </div>

          {error && <p className="form-error">{error}</p>}
          {aviso && <p className="form-exito">{aviso}</p>}

          <Button
            type="submit"
            variant="primary"
            className={styles.authButton}
            disabled={cargando}
          >
            {cargando ? 'Verificando...' : 'Verificar código'}
          </Button>

          <div className={styles.dividerRow}>
            <div className={styles.dividerLine} />
            <span className={styles.dividerText}>o</span>
            <div className={styles.dividerLine} />
          </div>

          <button
            type="button"
            className={styles.reenviarBoton}
            onClick={manejarReenvio}
            disabled={cargando || segundos > 0}
          >
            {segundos > 0
              ? `Reenviar código en ${segundos}s`
              : 'Reenviar código'}
          </button>

          <Link to="/login" className={styles.textLink}>
            Volver al inicio de sesión
          </Link>
        </form>
      </section>
    </main>
  );
}

export default VerificarCodigo;
