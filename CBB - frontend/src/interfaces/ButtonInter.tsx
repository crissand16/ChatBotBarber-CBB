import type { ButtonHTMLAttributes, ReactNode } from 'react';

// 'success' (verde) = acciones normales/positivas.
// 'danger'  (rojo)  = acciones peligrosas (cancelar, eliminar, etc.).
// 'outline' = acción secundaria neutra (azul rey).
export type ButtonVariant = 'success' | 'danger' | 'outline';

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onClick'> {
  children: ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  // Texto que se muestra al pasar el cursor (útil en botones de solo ícono).
  title?: string;
  onClick?: () => void;
}
