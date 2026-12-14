import type { ReactNode } from 'react';

/** Small decorative line icons from the Meet Phil mockups. All are aria-hidden. */
interface IconProps {
  size?: number;
  stroke?: string;
  width?: number;
  className?: string;
}

const Icon = ({
  size = 16,
  stroke = 'currentColor',
  width = 2,
  className,
  children,
}: IconProps & { children: ReactNode }) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={stroke}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Icon>
);
export const SpinIcon = (p: IconProps) => (
  <Icon size={14} stroke="var(--mp-gold)" width={2.4} {...p}>
    <path d="M21 12a9 9 0 1 1-6.2-8.6" />
  </Icon>
);
export const ArrowIcon = () => (
  <Icon>
    <path d="M5 12h14M12 5l7 7-7 7" />
  </Icon>
);
export const ChevronIcon = () => (
  <Icon size={15}>
    <path d="m9 18 6-6-6-6" />
  </Icon>
);
export const ShieldIcon = () => (
  <Icon stroke="var(--mp-gold)">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </Icon>
);

export const SparkIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="#fffdf7" aria-hidden="true">
    <path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9z" />
  </svg>
);
