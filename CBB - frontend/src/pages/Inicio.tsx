import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Layout from '../components/Layout';
import Logo from '../components/Logo';
import Button from '../components/Button';
import type { Servicio } from '../interfaces/ServicioInter';
import { obtenerServicios } from '../services/servicioService';
import { useAuth } from '../context/AuthContext';
import styles from './Inicio.module.css';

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
  House,
  Bot,
  Calendar,
  Scissors,
  Clock
} from "lucide-react";

const PASOS_BIENVENIDA = [
  {
    emoji: <Scissors size={28} color="#007AFC" strokeWidth={1.8} />,
    titulo: 'Explora nuestros servicios',
    texto: 'Revisa precios y duración de cada corte o tratamiento antes de reservar.',
  },
  {
    emoji: <Calendar size={28} color="#007AFC" strokeWidth={1.8} />,
    titulo: 'Agenda tu cita',
    texto: 'Elige el especialista y el horario que mejor se ajuste a tu día.',
  },
  {
    emoji: <Bot size={28} color="#007AFC" strokeWidth={1.8} />,
    titulo: 'Resuelve dudas con el ChatBot',
    texto: '¿Tienes preguntas rápidas? Nuestro asistente virtual te ayuda al instante.',
  },
  {
    emoji: <UserRound size={28} color="#007AFC" strokeWidth={1.8} />,
    titulo: 'Administra tu perfil',
    texto: 'Mantén actualizados tus datos de contacto en cualquier momento.',
  },
];

function Inicio() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const esCliente = usuario?.rol === 'cliente';
  const [servicioDestacado, setServicioDestacado] = useState<Servicio | null>(null);

  useEffect(() => {
    let activo = true;
    // El destacado usa el primer servicio real para no mostrar precios
    // desactualizados. Si falla la consulta se conserva el valor por defecto.
    obtenerServicios()
      .then((servicios) => {
        if (activo && servicios.length > 0) setServicioDestacado(servicios[0]);
      })
      .catch(() => {
        // Sin backend el objetivo es que la portada siga siendo funcional.
      });
    return () => {
      activo = false;
    };
  }, []);

  return (
    <Layout>
      <section className={styles.bienvenidaHero}>
        <Logo size={80} className={styles.heroLogo} />

        <h2 className={styles.brandHeading}>
          <span>ChatBot</span>
          <span className={styles.brandAccent}>Barber</span>
        </h2>
        <p className={styles.tagline}>Tu estilo, nuestra pasión</p>

        <h1>
          ¡Bienvenido{usuario ? `, ${usuario.nombres}` : ''}!
        </h1>

        <p className={styles.heroDesc}>
          Agenda tu cita y mantén tu estilo siempre en tendencia con nuestros especialistas.
        </p>

        <div className={styles.bienvenidaAcciones}>
          {esCliente && (
            <Button
              variant="success"
              onClick={() => navigate('/citas/nueva')}
              className={styles.heroPrimaryCta}
            >
              <Calendar size={23} strokeWidth={1.8} /> Agendar Cita ➔
            </Button>
          )}
          <Button
            variant={esCliente ? 'outline' : 'success'}
            onClick={() => navigate('/citas')}
          >
            Ver citas
          </Button>
          <Button variant="outline" onClick={() => navigate('/servicios')}>
            Ver servicios
          </Button>
        </div>
      </section>

      <section className={styles.destacadosSection}>
        <div className={styles.destacadosHeader}>
          <h3>Servicios destacados</h3>
          <Link to="/servicios" className={styles.verTodosLink}>
            Ver todos ➔
          </Link>
        </div>

        <button
          type="button"
          onClick={() => navigate('/servicios')}
          className={styles.destacadoCard}
        >
          <div className={styles.destacadoLeft}>
            <div className={styles.destacadoIcon} aria-hidden="true">
              <Scissors size={28} color="#007AFC" strokeWidth={1.8} />
            </div>
            <div>
              <h4 className={styles.destacadoTitle}>
                {servicioDestacado?.nombre_servicio ?? 'Corte Clásico'}
              </h4>
              <div className={styles.destacadoMeta}>
                <span className={styles.destacadoPrice}>
                  ${(servicioDestacado?.precio_servicio ?? 25000).toLocaleString('es-CO')}
                </span>
                <span className={styles.destacadoDuration}>
                  <Clock size={15} color="#f00606" strokeWidth={1.8} /> {servicioDestacado?.duracion_minutos_servicio ?? 30} min
                </span>
              </div>
            </div>
          </div>

          <div className={styles.destacadoArrow} aria-hidden="true">
            ➔
          </div>
        </button>
      </section>

      <section className={styles.bienvenidaPasos}>
        {PASOS_BIENVENIDA.map((paso) => (
          <article key={paso.titulo} className={styles.pasoCard}>
            <span className={styles.pasoEmoji}>{paso.emoji}</span>
            <h3>{paso.titulo}</h3>
            <p>{paso.texto}</p>
          </article>
        ))}
      </section>
    </Layout>
  );
}

export default Inicio;
