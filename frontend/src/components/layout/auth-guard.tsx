'use client';

import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { ROLE_LABEL } from '@/lib/labels';
import type { Role } from '@/types';

interface RoleGateProps {
  allowed: Role[];
  children: ReactNode;
  title?: string;
  description?: string;
}

/** Bloqueia o conteúdo de uma página quando o perfil não tem permissão. */
export function RoleGate({ allowed, children, title = 'Acesso restrito', description }: RoleGateProps) {
  const { user } = useAuth();
  if (!user) return null;
  if (allowed.includes(user.role)) return <>{children}</>;

  return (
    <div className="page page--centered">
      <div className="forbidden card">
        <span className="forbidden__icon" aria-hidden="true">
          <LockKeyhole size={26} />
        </span>
        <p className="kicker">Permissão insuficiente</p>
        <h1 className="forbidden__title">{title}</h1>
        <p className="forbidden__text">
          {description ??
            `O perfil ${ROLE_LABEL[user.role]} não tem permissão para acessar esta área. Fale com um Super Admin se precisar deste acesso.`}
        </p>
        <Link href={user.role === 'PARTNER' ? '/portal' : '/control-tower'} className="btn btn--primary">
          Voltar para o início
        </Link>
      </div>
    </div>
  );
}
