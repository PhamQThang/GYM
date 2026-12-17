import { useId, type ComponentProps } from 'react';
import { cn } from '../lib/utils';

type SelectProps = ComponentProps<'select'> & { label: string };

export function Select({ label, id, className, ...props }: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label
        htmlFor={selectId}
        className="text-sm font-semibold text-text-muted"
      >
        {label}
      </label>
      <select
        {...props}
        id={selectId}
        className={cn(
          'min-h-11 min-w-0 max-w-full flex-auto rounded-xl border border-border bg-panel-bg px-3 py-2 text-sm text-text-main focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
      />
    </div>
  );
}
