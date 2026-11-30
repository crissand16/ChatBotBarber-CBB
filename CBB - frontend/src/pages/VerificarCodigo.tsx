import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ClipboardEvent, KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import type { UsuarioLogin } from '../interfaces/UsuarioInter';
import { useAuth } from '../context/AuthContext';
import { useCargaGlobal } from '../hooks/useCargaGlobal';
import { obtenerMensajeError } from '../services/apiError';
import {
  verificarCodigoLogin,
  verificarCodigoRegistro,
  reenviarCodigo,
} from '../services/usuarioService';

import Logo from '../components/Logo';
import Button from '../components/Button';
import authStyles from './Auth.module.css';
import styles from './VerificarCodigo.module.css';

type ModoVerificacion = 'login' | 'registro';

const LONGITUD_CODIGO = 6;
const SEGUNDOS_REENVIO_DEFECTO = 60;

function VerificarCodigo() {
  const navigate = useNavigate();
  const ubicacion = useLocation();
  const [searchParams] = useSearchParams();
  const { iniciarSesion } = useAuth();

  const correo = searchParams.get('correo') ?? '';
  const modo: ModoVerificacion =
    searchParams.get('modo') === 'registro' ? 'registro' : 'login';

  const estadoRuta = ubicacion.state as { expiraEnSegundos?: number } | null;
  const segundosIniciales =
    estadoRuta?.expiraEnSegundos && estadoRuta.expiraEnSegundos > 0
      ? Math.min(estadoRuta.expiraEnSegundos, 300)
      : SEGUNDOS_REENVIO_DEFECTO;
  
  const [digitos, setDigitos] = useState<string[]>(
    Array(LONGITUD_CODIGO).fill('')
  );
  const [error, setError] = useState<string>('');
  const [mensajeExito, setMensajeExito] = useState<string>('');
  const [cargando, setCargando] = useState<boolean>(false);
  const [reenviando, setReenviando] = useState<boolean>(false);
  //const [segundosRestantes, setSegundosRestantes] =
  // useState<number>(segundosIniciales);
  const [segundosRestantes, setSegundosRestantes] = useState(
  SEGUNDOS_REENVIO_DEFECTO
);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  useCargaGlobal(cargando || reenviando);

  useEffect(() => {
    if (!correo) {
      navigate('/login', { replace: true });
      return;
    }
    inputsRef.current[0]?.focus();
  }, [correo, navigate]);

  useEffect(() => {
    if (segundosRestantes <= 0) return;

    const timer = window.setInterval(() => {
      setSegundosRestantes((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [segundosRestantes]);

  const enfocarInput = (indice: number) => {
    const seguro = Math.max(0, Math.min(LONGITUD_CODIGO - 1, indice));
    inputsRef.current[seguro]?.focus();
  };

  const manejarCambioDigito = (indice: number, valor: string) => {
    setError('');
    setMensajeExito('');

    const soloNumeros = valor.replace(/\D/g, '');
    if (!soloNumeros) {
      const copia = [...digitos];
      copia[indice] = '';
      setDigitos(copia);
      return;
    }

    const copia = [...digitos];
    const caracteres = soloNumeros.slice(0, LONGITUD_CODIGO - indice).split('');

    caracteres.forEach((char, offset) => {
      copia[indice + offset] = char;
    });

    setDigitos(copia);
    enfocarInput(indice + caracteres.length);
  };

  const manejarTecla = (indice: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digitos[indice] && indice > 0) {
      const copia = [...digitos];
      copia[indice - 1] = '';
      setDigitos(copia);
      enfocarInput(indice - 1);
    } else if (e.key === 'ArrowLeft' && indice > 0) {
      enfocarInput(indice - 1);
    } else if (e.key === 'ArrowRight' && indice < LONGITUD_CODIGO - 1) {
      enfocarInput(indice + 1);
    }
  };

  const manejarPegar = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    setError('');
    setMensajeExito('');

    const textoPegado = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, LONGITUD_CODIGO);

    if (!textoPegado) return;

    const copia = Array(LONGITUD_CODIGO).fill('');
    textoPegado.split('').forEach((char, idx) => {
      copia[idx] = char;
    });

    setDigitos(copia);
    enfocarInput(Math.min(textoPegado.length, LONGITUD_CODIGO - 1));
  };

  const manejarReenviar = async () => {
    if (segundosRestantes > 0 || reenviando || !correo) return;

    setError('');
    setMensajeExito('');
    setReenviando(true);

    try {
      await reenviarCodigo(correo, modo);
      setDigitos(Array(LONGITUD_CODIGO).fill(''));
      setSegundosRestantes(SEGUNDOS_REENVIO_DEFECTO);
      setMensajeExito('Te enviamos un nuevo código de verificación.');
      enfocarInput(0);
    } catch (err) {
      setError(
        obtenerMensajeError(err, 'No se pudo reenviar el código. Intenta de nuevo.')
      );
    } finally {
      setReenviando(false);
    }
  };

  const manejarEnvio = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setError('');
    setMensajeExito('');

    const codigoCompleto = digitos.join('');
    if (codigoCompleto.length < LONGITUD_CODIGO) {
      setError(`Ingresa los ${LONGITUD_CODIGO} dígitos del código de verificación.`);
      return;
    }

    setCargando(true);

    try {
      if (modo === 'registro') {
        await verificarCodigoRegistro(correo, codigoCompleto);
        navigate('/login', {
          replace: true,
          state: {
            aviso: 'Correo verificado correctamente. Ya puedes iniciar sesión.',
          },
        });
        return;
      }

      const sesion: UsuarioLogin = await verificarCodigoLogin(
        correo,
        codigoCompleto
      );
      iniciarSesion(sesion);
      navigate('/inicio', { replace: true });
    } catch (err) {
      setError(
        obtenerMensajeError(
          err,
          'Código inválido o expirado. Verifica e inténtalo de nuevo.'
        )
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className={authStyles.authPage}>
      <section className={authStyles.authCard}>
        <div className={authStyles.authHeader}>
          <Logo size={74} />

          <h1 className={authStyles.brandTitle}>
            <span>ChatBot</span>
            <span className={authStyles.brandAccent}>Barber</span>
          </h1>
          <p className={authStyles.tagline}>Tu estilo, nuestra pasión</p>

          <h2 className={authStyles.authTitle}>Verifica tu correo</h2>
          <p className={authStyles.authSubtitle}>
            Enviamos un código de {LONGITUD_CODIGO} dígitos a{' '}
            <strong className={styles.correoDestacado}>{correo}</strong>
          </p>
        </div>

        <form className={authStyles.authForm} onSubmit={manejarEnvio}>
          <div className={styles.otpContainer} role="group" aria-label="Código OTP">
            {digitos.map((digito, indice) => (
              <input
                key={indice}
                ref={(el) => {
                  inputsRef.current[indice] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={1}
                aria-label={`Dígito ${indice + 1}`}
                className={`${styles.otpInput} ${digito ? styles.otpInputLleno : ''}`}
                value={digito}
                onChange={(e) => manejarCambioDigito(indice, e.target.value)}
                onKeyDown={(e) => manejarTecla(indice, e)}
                onPaste={manejarPegar}
                autoComplete={indice === 0 ? 'one-time-code' : 'off'}
                disabled={cargando || reenviando}
              />
            ))}
          </div>

          <p className={styles.ayudaVencimiento}>
            El código vence en <strong>5 minutos</strong>.
          </p>

          {error && <p className="form-error">{error}</p>}
          {mensajeExito && <p className="form-exito">{mensajeExito}</p>}

          <Button
            type="submit"
            variant="primary"
            className={authStyles.authButton}
            disabled={cargando || reenviando}
          >
            {cargando ? 'Verificando...' : 'Verificar código'}
          </Button>
        </form>

        <div className={styles.reenviarBox}>
          <span>¿No recibiste el código?</span>
          {segundosRestantes > 0 ? (
            <span className={styles.contadorTexto}>
              Reenviar en {segundosRestantes}s
            </span>
          ) : (
            <button
              type="button"
              className={styles.botonReenviar}
              onClick={manejarReenviar}
              disabled={reenviando || cargando}
            >
              {reenviando ? 'Reenviando...' : 'Reenviar código'}
            </button>
          )}
        </div>

        <div className={authStyles.authFooter}>
          <Link to="/login">Volver a iniciar sesión</Link>
        </div>
      </section>
    </main>
  );
}

export default VerificarCodigo;