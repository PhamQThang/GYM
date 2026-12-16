import React, { ReactNode } from 'react';
import { cn } from '../lib/utils';

interface CardProps {
  children: ReactNode;
  className?: string;
  key?: React.Key;
}

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[1.125rem] border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-5',
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }: CardProps) {
  return (
    <div
      className={cn('mb-5 flex items-start justify-between gap-3', className)}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, className }: CardProps) {
  return (
    <h3
      className={cn(
        'text-xs font-semibold tracking-wide text-[var(--color-text-muted)]',
        className
      )}
    >
      {children}
    </h3>
  );
}

export function CardContent({ children, className }: CardProps) {
  return <div className={cn('', className)}>{children}</div>;
}
