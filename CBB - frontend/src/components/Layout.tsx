import { useEffect, useState } from 'react';
import { useLocation, NavLink } from 'react-router-dom';

import Navbar from './Navbar';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import type { LayoutProps } from '../interfaces/LayoutInter';
import styles from './Layout.module.css';

import { UserRound, House, Calendar, Scissors } from 'lucide-react';

function Layout({ children }: LayoutProps) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

  // Si el usuario navega a otra página (por ejemplo tocando un link del
  // propio menú) el panel móvil se cierra solo, en vez de quedar abierto
  // tapando la pantalla.
  useEffect(() => {
    setMenuAbierto(false);
  }, [pathname]);

  const claseNavInferior = ({ isActive }: { isActive: boolean }) =>
    `${styles.bottomNavItem}${isActive ? ` ${styles.bottomNavItemActive}` : ''}`;

  return (
    <div className={styles.appLayout}>
      <Navbar
        menuAbierto={menuAbierto}
        alAlternarMenu={() => setMenuAbierto((abierto) => !abierto)}
      />

      <Sidebar abierto={menuAbierto} onCerrar={() => setMenuAbierto(false)} />

      <main className={styles.mainContent}>
        <div className={styles.topUtilityBar}>
          <ThemeToggle />
        </div>
        {children}
      </main>

      <nav className={styles.bottomNavMobile} aria-label="Navegación móvil inferior">
        <NavLink to="/inicio" className={claseNavInferior}>
          <span className={styles.bottomNavIcon}><House size={28} color="#007AFC" strokeWidth={1.8} /></span>
          <span>Inicio</span>
        </NavLink>
        <NavLink to="/citas" className={claseNavInferior}>
          <span className={styles.bottomNavIcon}><Calendar size={28} color="#007AFC" strokeWidth={1.8} /></span>
          <span>Mis Citas</span>
        </NavLink>
        <NavLink to="/servicios" className={claseNavInferior}>
          <span className={styles.bottomNavIcon}><Scissors size={28} color="#007AFC" strokeWidth={1.8} /></span>
          <span>Servicios</span>
        </NavLink>
        <NavLink to="/perfil" className={claseNavInferior}>
          <span className={styles.bottomNavIcon}><UserRound size={28} color="#007AFC" strokeWidth={1.8} /></span>
          <span>Perfil</span>
        </NavLink>
      </nav>
    </div>
  );
}

export default Layout;
