import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import styles from './ThemeToggle.module.css';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { tema, esModoClaro, alternarTema } = useTheme();

  const etiqueta = esModoClaro ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
  const textoVisible = esModoClaro ? 'Modo oscuro' : 'Modo claro';

  return (
    <button
      type="button"
      data-mode={tema}
      onClick={alternarTema}
      aria-label={etiqueta}
      aria-pressed={esModoClaro}
      title={etiqueta}
      className={`${styles.themeToggle}${compact ? ` ${styles.themeToggleCompact}` : ''}${className ? ` ${className}` : ''}`}
    >
      <span className={styles.themeIcon} aria-hidden="true">
        {esModoClaro ? (
          <Moon size={compact ? 18 : 16} strokeWidth={2} />
        ) : (
          <Sun size={compact ? 18 : 16} strokeWidth={2} />
        )}
      </span>
      {!compact && <span className={styles.themeLabel}>{textoVisible}</span>}
    </button>
  );
}

export default ThemeToggle;
