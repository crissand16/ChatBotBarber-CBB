import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';

interface Props {
  children: ReactNode;
  // Si se indica, solo esos roles pueden entrar (ej. roles={['admin']}).
  roles?: string[];
}

// Esto es solo experiencia de usuario: la seguridad real la aplica el
// backend (JWT + roles en cada endpoint).
function RutaProtegida({ children, roles }: Props) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (roles?.length && !roles.includes(usuario.rol)) {
    return <Navigate to="/inicio" replace />;
  }

  return <>{children}</>;
}

export default RutaProtegida;
