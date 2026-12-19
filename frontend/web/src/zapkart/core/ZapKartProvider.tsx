import type { ReactNode } from 'react';
import { ThemeProvider, type ThemeSetting } from './ThemeProvider';
import { ToastProvider } from './ToastProvider';

/** Wrap the app once. Supplies theme (light / dark / system) and the toast queue. */
export function ZapKartProvider({ children, defaultTheme }: { children: ReactNode; defaultTheme?: ThemeSetting }) {
  return (
    <ThemeProvider defaultTheme={defaultTheme}>
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  );
}
