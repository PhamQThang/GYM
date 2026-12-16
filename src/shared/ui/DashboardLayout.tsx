import type { ReactNode } from 'react';

export function DashboardLayout({
  sidebar,
  header,
  mobileNav,
  children
}: {
  sidebar: ReactNode;
  header: ReactNode;
  mobileNav: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--color-app-bg)] text-[var(--color-text-main)]">
      {sidebar}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {header}
        <main className="relative z-0 w-full flex-1 overflow-y-auto md:[scrollbar-gutter:stable]">
          <div className="mx-auto min-h-full w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 xl:px-10">
            {children}
          </div>
        </main>
        {mobileNav}
      </div>
    </div>
  );
}
