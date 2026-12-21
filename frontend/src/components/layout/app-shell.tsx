'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Sidebar } from '@/components/sidebar/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { FullScreenLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';

/**
 * Casca autenticada do app: barra lateral neutra + área principal com theming
 * dinâmico da marca em foco. Também aplica os guards de sessão e de perfil.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const { focusBrand, focusStyle } = useFocusBrand();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (status === 'unauthenticated') {
      const next = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${next}`);
    }
  }, [status, pathname, router]);

  useEffect(() => {
    if (status !== 'authenticated' || !user) return;
    const partner = user.role === 'PARTNER';
    if (partner && !pathname.startsWith('/portal')) {
      router.replace('/portal');
    } else if (!partner && pathname.startsWith('/portal')) {
      router.replace('/control-tower');
    }
  }, [status, user, pathname, router]);

  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'unauthenticated' || !user) {
    return <FullScreenLoader label="Redirecionando para o acesso seguro…" />;
  }

  const partner = user.role === 'PARTNER';
  if (partner && !pathname.startsWith('/portal')) {
    return <FullScreenLoader label="Abrindo o seu portal…" />;
  }
  if (!partner && pathname.startsWith('/portal')) {
    return <FullScreenLoader label="Redirecionando para a operação…" />;
  }

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      {sidebarOpen ? (
        <button type="button" className="sidebar-scrim" aria-label="Fechar menu" onClick={() => setSidebarOpen(false)} />
      ) : null}
      <div className="app-frame" data-brand={focusBrand?.slug} style={focusStyle}>
        <Topbar onOpenSidebar={() => setSidebarOpen(true)} />
        <main className="app-content" id="conteudo">
          {children}
        </main>
      </div>
    </div>
  );
}
