import type { ButtonProps } from '../interfaces/ButtonInter';

function Button({
  children,
  type = 'button',
  variant = 'success',
  disabled = false,
  onClick,
  className = '',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={`btn btn-${variant} ${className}`.trim()}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default Button;
