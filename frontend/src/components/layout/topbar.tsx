'use client';

import { usePathname } from 'next/navigation';
import { Menu, Moon, ShieldCheck, Sun, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';
import { useSocket } from '@/hooks/use-socket';
import { useTheme } from '@/hooks/use-theme';
import { brandAccentStyle } from '@/lib/brand';

function resolveSection(pathname: string): string {
  if (pathname.startsWith('/control-tower')) return 'Torre de Controle';
  if (pathname.startsWith('/brands/') && pathname.includes('/chat')) return 'Modo Foco';
  if (pathname.startsWith('/pipelines')) return 'Pipelines';
  if (pathname.startsWith('/contacts')) return 'Contatos';
  if (pathname.startsWith('/channels')) return 'Canais WhatsApp';
  if (pathname.startsWith('/ai-agents')) return 'Agentes de IA';
  if (pathname.startsWith('/reports')) return 'Relatórios';
  if (pathname.startsWith('/brands')) return 'Marcas & Theming';
  if (pathname.startsWith('/portal')) return 'Portal do Parceiro';
  return 'Orbe';
}

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { focusBrand, focusStyle } = useFocusBrand();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useSocket();

  const section = resolveSection(pathname);
  const isPartner = user?.role === 'PARTNER';

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button type="button" className="topbar__menu icon-btn" onClick={onOpenSidebar} aria-label="Abrir menu de navegação">
          <Menu size={19} />
        </button>
        <div className="topbar__breadcrumb">
          <span className="topbar__root">Orbe</span>
          <span className="topbar__slash" aria-hidden="true">/</span>
          <span className="topbar__section">{section}</span>
        </div>
        {focusBrand ? (
          <span className="topbar__focus" style={focusStyle} data-brand={focusBrand.slug}>
            <span className="topbar__focus-dot" aria-hidden="true" />
            <span className="topbar__focus-label">Modo Foco</span>
            <span className="topbar__focus-sep" aria-hidden="true" />
            <span className="topbar__focus-brand" style={brandAccentStyle(focusBrand.theme.primary)}>
              {focusBrand.name}
            </span>
          </span>
        ) : null}
      </div>

      <div className="topbar__right">
        {isPartner ? (
          <span className="topbar__live topbar__live--secure" title="Seu acesso é restrito às suas próprias indicações.">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Acesso seguro</span>
          </span>
        ) : connected ? (
          <span className="topbar__live is-online" title="Atualizações em tempo real conectadas">
            <Wifi size={14} aria-hidden="true" />
            <span>Tempo real</span>
            <span className="live-dot" aria-hidden="true" />
          </span>
        ) : (
          <span className="topbar__live is-offline" title="Conexão em tempo real indisponível — os dados continuam sob demanda">
            <WifiOff size={14} aria-hidden="true" />
            <span>Reconectando</span>
          </span>
        )}
        <button
          type="button"
          className="icon-btn topbar__theme"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  );
}
