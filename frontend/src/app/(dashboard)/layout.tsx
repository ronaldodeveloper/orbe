import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { FocusBrandProvider } from '@/components/providers/focus-brand-provider';
import { SocketProvider } from '@/components/providers/socket-provider';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SocketProvider>
      <FocusBrandProvider>
        <AppShell>{children}</AppShell>
      </FocusBrandProvider>
    </SocketProvider>
  );
}
