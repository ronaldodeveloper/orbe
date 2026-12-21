'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Building2,
  ChevronRight,
  Columns3,
  LayoutGrid,
  LogOut,
  Radio,
  Sparkles,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';
import { brandAccentStyle } from '@/lib/brand';
import { ROLE_LABEL } from '@/lib/labels';
import type { Role } from '@/types';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  isActive: (pathname: string) => boolean;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const INTERNAL_NAV: NavSection[] = [
  {
    label: 'Operação',
    items: [
      {
        href: '/control-tower',
        label: 'Torre de Controle',
        icon: LayoutGrid,
        isActive: (pathname) =>
          pathname.startsWith('/control-tower') || (pathname.startsWith('/brands/') && pathname.includes('/chat')),
      },
      { href: '/pipelines', label: 'Pipelines', icon: Columns3, isActive: (pathname) => pathname.startsWith('/pipelines') },
      { href: '/contacts', label: 'Contatos', icon: Users, isActive: (pathname) => pathname.startsWith('/contacts') },
    ],
  },
  {
    label: 'Canais & IA',
    items: [
      { href: '/channels', label: 'Canais WhatsApp', icon: Radio, isActive: (pathname) => pathname.startsWith('/channels') },
      { href: '/ai-agents', label: 'Agentes de IA', icon: Sparkles, isActive: (pathname) => pathname.startsWith('/ai-agents') },
    ],
  },
  {
    label: 'Inteligência',
    items: [{ href: '/reports', label: 'Relatórios', icon: BarChart3, isActive: (pathname) => pathname.startsWith('/reports') }],
  },
];

const ADMIN_NAV: NavSection = {
  label: 'Administração',
  items: [
    {
      href: '/brands',
      label: 'Marcas & Theming',
      icon: Building2,
      roles: ['SUPER_ADMIN'],
      isActive: (pathname) => pathname === '/brands' || (pathname.startsWith('/brands/') && !pathname.includes('/chat')),
    },
    {
      href: '/team',
      label: 'Equipe & Acessos',
      icon: UserCog,
      roles: ['SUPER_ADMIN'],
      isActive: (pathname) => pathname === '/team' || pathname.startsWith('/team/'),
    },
  ],
};

const PARTNER_NAV: NavSection[] = [
  {
    label: 'Parceiro',
    items: [{ href: '/portal', label: 'Portal do Parceiro', icon: LayoutGrid, isActive: (pathname) => pathname.startsWith('/portal') }],
  },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, brands, logout } = useAuth();
  const { focusBrand } = useFocusBrand();
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) return null;

  const isPartner = user.role === 'PARTNER';
  const sections: NavSection[] = isPartner
    ? PARTNER_NAV
    : [
        ...INTERNAL_NAV,
        ...(user.role === 'SUPER_ADMIN' ? [ADMIN_NAV] : []),
      ];

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      router.replace('/login');
    }
  };

  return (
    <aside className={`sidebar ${open ? 'is-open' : ''}`.trim()} aria-label="Navegação principal">
      <div className="sidebar__top">
        <Link href={isPartner ? '/portal' : '/control-tower'} className="sidebar__logo" onClick={onClose} aria-label="Orbe — início">
          <span className="sidebar__logo-mark">
            <OrbitalMark size={32} />
          </span>
          <span className="sidebar__logo-text">
            <span className="sidebar__wordmark">orbe</span>
            <span className="sidebar__tagline">CRM &amp; SDR</span>
          </span>
        </Link>
        <button type="button" className="sidebar__close" onClick={onClose} aria-label="Fechar menu">
          <X size={18} />
        </button>
      </div>

      <div className="sidebar__pulse">
        <span className="live-dot" aria-hidden="true" />
        <div>
          <p className="sidebar__pulse-title">{isPartner ? 'Portal seguro' : 'Operação ao vivo'}</p>
          <p className="sidebar__pulse-sub">
            {isPartner ? 'Acesso somente às suas indicações' : `${brands.length || 4} marcas conectadas`}
          </p>
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="Seções do sistema">
        {sections.map((section) => (
          <div key={section.label} className="sidebar__section">
            <p className="sidebar__section-label">{section.label}</p>
            <ul className="sidebar-nav">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = item.isActive(pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`sidebar-nav__item ${active ? 'is-active' : ''}`.trim()}
                      aria-current={active ? 'page' : undefined}
                      onClick={onClose}
                    >
                      <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                      <span>{item.label}</span>
                      {active ? <span className="sidebar-nav__orbit" aria-hidden="true" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!isPartner && brands.length > 0 ? (
        <div className="sidebar__brands">
          <p className="sidebar__section-label">Painéis por marca</p>
          <ul className="sidebar-brands">
            {brands.map((brand) => (
              <li key={brand.id}>
                <Link
                  href={`/pipelines?brand=${brand.slug}`}
                  className="sidebar-brand"
                  style={brandAccentStyle(brand.theme.primary)}
                  title={`Abrir o funil de ${brand.name}`}
                  onClick={onClose}
                >
                  <span className="sidebar-brand__dot" style={{ background: brand.theme.primary }} aria-hidden="true" />
                  <span className="sidebar-brand__name">{brand.name}</span>
                  <ChevronRight size={13} className="sidebar-brand__chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {isPartner ? (
        <div className="sidebar__partner-note">
          <p className="sidebar__partner-title">Sua marca em foco</p>
          <p className="sidebar__partner-text">
            {focusBrand?.name ?? brands[0]?.name ?? 'Sua marca'} · acompanhe o andamento das indicações sem acesso às conversas
            internas.
          </p>
        </div>
      ) : null}

      <div className="sidebar__footer">
        <div className="sidebar__user">
          <Avatar name={user.name} size="sm" tone="neutral" className="sidebar__user-avatar" />
          <div className="sidebar__user-info">
            <p className="sidebar__user-name">{user.name}</p>
            <p className="sidebar__user-role">{ROLE_LABEL[user.role]}</p>
          </div>
          <button
            type="button"
            className="sidebar__logout"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Sair da conta"
            title="Sair da conta"
          >
            {loggingOut ? <span className="spinner spinner--sm spinner--neutral" aria-hidden="true" /> : <LogOut size={16} />}
          </button>
        </div>
      </div>
    </aside>
  );
}
