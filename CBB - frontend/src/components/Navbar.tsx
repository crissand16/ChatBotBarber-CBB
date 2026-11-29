import { Link } from 'react-router-dom';
import type { NavbarProps } from '../interfaces/NavbarInter';
import Logo from './Logo';
import styles from './Navbar.module.css';

// Barra superior que SOLO se muestra en pantallas angostas (ver
// @media max-width: 640px en Navbar.module.css). Contiene el botón hamburguesa
// que abre/cierra el Sidebar como un panel deslizante y acceso directo a perfil.
function Navbar({ menuAbierto, alAlternarMenu }: NavbarProps) {
  return (
    <header className={styles.navbarMobile}>
      <div className={styles.navbarMobileLeft}>
        <button
          type="button"
          className={`${styles.hamburguesa}${menuAbierto ? ` ${styles.hamburguesaAbierta}` : ''}`}
          aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuAbierto}
          onClick={alAlternarMenu}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <div className={styles.brandGroup}>
          <Logo size={28} />
          <h2 className={styles.navbarMobileTitulo}>ChatBotBarber</h2>
        </div>
      </div>

      <Link to="/perfil" className={styles.profileLink} aria-label="Ir a Mi Perfil">
        👤
      </Link>
    </header>
  );
}

export default Navbar;
