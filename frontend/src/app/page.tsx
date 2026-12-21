'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullScreenLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { homePathForRole } from '@/lib/permissions';


/** Entrada do app: encaminha para a Torre de Controle ou para o Portal do Parceiro. */
export default function HomePage() {
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'authenticated' && user) {
      router.replace(homePathForRole(user.role));
    } else {
      router.replace('/login');
    }
  }, [status, user, router]);

  return <FullScreenLoader />;
}
