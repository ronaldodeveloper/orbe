'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { FullScreenLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/services/api';
import { conversationsService } from '@/services/conversations.service';

/** Entrada amigável do Modo Foco: abre a conversa mais recente da marca (ou volta para a Torre). */
export default function BrandChatEntryPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const router = useRouter();
  const toast = useToast();
  const { brands, status } = useAuth();
  const brand = useMemo(() => brands.find((item) => item.slug === slug) ?? null, [brands, slug]);
  const [message, setMessage] = useState('Abrindo a marca em foco…');

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!brand) {
      if (brands.length === 0) return;
      router.replace('/control-tower');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const conversations = await conversationsService.list(brand.id);
        if (cancelled) return;
        const first = conversations[0];
        if (first) {
          router.replace(`/brands/${brand.slug}/chat/${first.id}`);
        } else {
          toast.info(`Nenhuma conversa em ${brand.name}`, 'Quando um cliente enviar mensagem, a conversa aparece na Torre de Controle.');
          router.replace('/control-tower');
        }
      } catch (error) {
        if (cancelled) return;
        setMessage(getErrorMessage(error, 'Não foi possível abrir as conversas da marca.'));
        const timer = setTimeout(() => router.replace('/control-tower'), 1400);
        return () => clearTimeout(timer);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brand, brands.length, router, status, toast]);

  return <FullScreenLoader label={message} />;
}
