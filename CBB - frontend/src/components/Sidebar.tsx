import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';
import type { SidebarProps } from '../interfaces/SidebarInter';
import styles from './Sidebar.module.css';

import { UserRound, House, Bot, Calendar, Scissors, Clock, MailQuestionMark, LogOut, ReceiptText } from 'lucide-react';

const ROL_ETIQUETA: Record<string, string> = {
  cliente: 'Cliente',
  especialista: 'Especialista',
  admin: 'Administrador',
};

function Sidebar({ abierto, onCerrar }: SidebarProps) {
  const navigate = useNavigate();
  const { usuario, cerrarSesion } = useAuth();

  const manejarCerrarSesion = () => {
    cerrarSesion();
    onCerrar();
    navigate('/login');
  };

  const claseEnlace = ({ isActive }: { isActive: boolean }) =>
    `${styles.sidebarLink}${isActive ? ` ${styles.sidebarLinkActive}` : ''}`;

  return (
    <>
      {/* Fondo oscuro detrás del panel cuando está abierto en móvil.
          Solo es visible gracias al CSS (@media max-width: 640px);
          en escritorio/tablet queda sin efecto. */}
      <div
        className={`${styles.sidebarOverlay}${abierto ? ` ${styles.sidebarOverlayVisible}` : ''}`}
        onClick={onCerrar}
        aria-hidden="true"
      />

      <aside className={`${styles.sidebar}${abierto ? ` ${styles.sidebarAbierta}` : ''}`}>
        <div className={styles.sidebarLogo}>
          <div className={styles.sidebarBrand}>
            <Logo size={36} />
            <h2>ChatBotBarber</h2>
          </div>
          {usuario && (
            <p className={styles.sidebarUsuario}>
              {usuario.nombres} {usuario.apellidos}
              <span className={styles.sidebarRol}>
                {ROL_ETIQUETA[usuario.rol] ?? usuario.rol}
              </span>
            </p>
          )}
        </div>

        <nav className={styles.sidebarMenu} onClick={onCerrar}>
          <NavLink to="/inicio" className={claseEnlace}>
            <House size={30} color="#007AFC" strokeWidth={1.8} />
            <span>Inicio</span>
          </NavLink>

          <NavLink to="/chat" className={claseEnlace}>
            <Bot size={26} color="#007AFC" strokeWidth={1.8} />
            <span>ChatBot</span>
          </NavLink>

          <NavLink to="/citas" className={claseEnlace}>
            <Calendar size={24} color="#007AFC" strokeWidth={1.8} />
            <span>Citas</span>
          </NavLink>

          <NavLink to="/servicios" className={claseEnlace}>
            <Scissors size={24} color="#007AFC" strokeWidth={1.8} />
            <span>Servicios</span>
          </NavLink>

          {usuario?.rol === 'cliente' && (
            <NavLink to="/facturas" className={claseEnlace}>
              <ReceiptText size={24} color="#007AFC" strokeWidth={1.8} />
              <span>Mis facturas</span>
            </NavLink>
          )}

          {usuario?.rol === 'admin' && (
            <NavLink to="/usuarios" className={claseEnlace}>
              <UserRound size={24} color="#007AFC" strokeWidth={1.8} />
              <span>Equipo</span>
            </NavLink>
          )}

          {usuario?.rol === 'admin' && (
            <NavLink to="/reportes" className={claseEnlace}>
              <Clock size={24} color="#007AFC" strokeWidth={1.8} />
              <span>Reportes</span>
            </NavLink>
          )}

          <NavLink to="/perfil" className={claseEnlace}>
            <UserRound size={24} color="#007AFC" strokeWidth={1.8} />
            <span>Perfil</span>
          </NavLink>

          <NavLink to="/contacto" className={claseEnlace}>
            <MailQuestionMark size={24} color="#007AFC" strokeWidth={1.8} />
            <span>Contacto/buzón</span>
          </NavLink>
        </nav>

        <div className={styles.sidebarBottom}>
          <button
            type="button"
            className={styles.sidebarLogout}
            onClick={manejarCerrarSesion}
          >
            <LogOut size={24} color="#fc0000" strokeWidth={1.8} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
