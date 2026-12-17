import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';

interface ButtonProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  iconPosition?: 'left' | 'right';
  href?: string;
  to?: string;
  external?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}

const variants = {
  primary:
    'bg-accent text-canvas hover:bg-ink hover:shadow-[0_0_20px_color-mix(in_oklab,var(--color-accent)_30%,transparent)]',
  secondary: 'bg-ink/10 text-ink hover:bg-ink/20',
  outline: 'border border-ink/20 text-ink hover:border-accent hover:text-accent',
  ghost: 'text-muted hover:text-ink',
};

const sizes = {
  sm: 'px-4 py-2 text-sm',
  md: 'px-6 py-3 text-base',
  lg: 'px-8 py-4 text-lg',
};

export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'right',
  href,
  to,
  external = false,
  onClick,
  disabled = false,
  className = '',
  type = 'button',
}: ButtonProps) => {
  const baseClasses =
    'inline-flex items-center justify-center font-medium transition-all duration-200 active:scale-[0.98] focus:outline-hidden focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-canvas disabled:opacity-50 disabled:cursor-not-allowed';
  const variantClasses = variants[variant];
  const sizeClasses = sizes[size];
  const combinedClasses = `${baseClasses} ${variantClasses} ${sizeClasses} ${className}`;

  const iconElement = icon && (
    <Icon name={icon} className={`text-sm ${iconPosition === 'left' ? 'mr-2' : 'ml-2'}`} aria-hidden="true" />
  );

  const content = (
    <>
      {iconPosition === 'left' && iconElement}
      {children}
      {iconPosition === 'right' && iconElement}
    </>
  );

  // Internal link using React Router
  if (to) {
    return (
      <ViewTransitionLink to={to} className={combinedClasses}>
        {content}
      </ViewTransitionLink>
    );
  }

  // External link
  if (href) {
    return (
      <a
        href={href}
        className={combinedClasses}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
      >
        {content}
      </a>
    );
  }

  // Button
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={combinedClasses}>
      {content}
    </button>
  );
};
