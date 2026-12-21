'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  CircleDollarSign,
  Contact as ContactIcon,
  RefreshCw,
  Search,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import { ContactDrawer } from '@/components/contacts/contact-drawer';
import { BrandTabs } from '@/components/ui/brand-tabs';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { formatCompactCurrency, formatCurrency, formatDateTime, formatPhone, formatRelative } from '@/lib/format';
import { LEAD_STATUS_META } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { crmService } from '@/services/crm.service';
import type { Brand, Contact } from '@/types';

function brandTint(primary: string | null | undefined): CSSProperties {
  const color = primary ?? '#6366F1';
  return {
    ['--contact-brand' as string]: color,
    ['--contact-brand-soft' as string]: `color-mix(in srgb, ${color} 15%, transparent)`,
    ['--contact-brand-border' as string]: `color-mix(in srgb, ${color} 38%, transparent)`,
  } as CSSProperties;
}

export default function ContactsPage() {
  const { brands } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [slugParam, setSlugParam] = useState<string | null>(null);
  const [initialSearch, setInitialSearch] = useState<string | null>(null);
  const [paramsLoaded, setParamsLoaded] = useState(false);

  const [brandFilter, setBrandFilter] = useState<string | 'all'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const loadedOnce = useRef(false);

  // Lê ?brand= e ?search= apenas no cliente (evita CSR bailout e hydration mismatch).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSlugParam(params.get('brand'));
    setInitialSearch(params.get('search'));
    setParamsLoaded(true);
  }, []);

  // Resolve o slug da URL para o id da marca assim que as marcas chegam.
  useEffect(() => {
    if (!paramsLoaded || brands.length === 0) return;
    if (!slugParam) return;
    const found = brands.find((brand) => brand.slug === slugParam);
    setBrandFilter(found ? found.id : 'all');
  }, [paramsLoaded, brands, slugParam]);

  // Aplica a busca inicial da URL uma única vez.
  useEffect(() => {
    if (!paramsLoaded || initialSearch === null) return;
    if (initialSearch) {
      setSearch(initialSearch);
      setDebouncedSearch(initialSearch.trim());
    }
    setInitialSearch(null);
  }, [paramsLoaded, initialSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 360);
    return () => clearTimeout(timer);
  }, [search]);

  const selectedBrand = useMemo<Brand | null>(() => {
    if (brandFilter === 'all') return null;
    return brands.find((brand) => brand.id === brandFilter) ?? null;
  }, [brands, brandFilter]);

  const brandIdForQuery = selectedBrand?.id;

  const loadContacts = useCallback(
    async (mode: 'initial' | 'silent' | 'manual') => {
      if (!paramsLoaded) return;
      if (brands.length === 0) {
        setContacts([]);
        setLoading(false);
        return;
      }
      const seq = ++requestSeq.current;
      if (mode === 'initial' && !loadedOnce.current) setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const list = await crmService.listContacts({
          brandId: brandIdForQuery,
          search: debouncedSearch || undefined,
        });
        if (seq !== requestSeq.current) return;
        setContacts(list);
        setError(null);
        loadedOnce.current = true;
      } catch (loadError) {
        if (seq !== requestSeq.current) return;
        const message = getErrorMessage(loadError, 'Não foi possível carregar os contatos agora.');
        if (mode === 'initial' && !loadedOnce.current) setError(message);
        else toast.error('Não foi possível atualizar os contatos', message);
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [paramsLoaded, brands.length, brandIdForQuery, debouncedSearch, toast],
  );

  useEffect(() => {
    void loadContacts(loadedOnce.current ? 'silent' : 'initial');
  }, [loadContacts]);

  const changeBrand = (value: string | 'all', brand: Brand | null) => {
    setBrandFilter(value);
    setSelectedId(null);
    const slug = brand?.slug ?? null;
    setSlugParam(slug);
    if (slug) router.replace(`/contacts?brand=${slug}`, { scroll: false });
    else router.replace('/contacts', { scroll: false });
  };

  const selectedContact = useMemo(
    () => (selectedId ? contacts.find((contact) => contact.id === selectedId) ?? null : null),
    [contacts, selectedId],
  );

  const metrics = useMemo(() => {
    const open = contacts.filter((contact) => contact.leadStatus === 'OPEN');
    const won = contacts.filter((contact) => contact.leadStatus === 'WON');
    const openValue = open.reduce((sum, contact) => sum + (contact.estimatedValue ?? 0), 0);
    return { total: contacts.length, open: open.length, won: won.length, openValue };
  }, [contacts]);

  const hasFilters = brandFilter !== 'all' || search.trim() !== '';

  const clearFilters = () => {
    setSearch('');
    changeBrand('all', null);
  };

  const handleSaved = (updated: Contact) => {
    setContacts((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
  };

  return (
    <div className="page contacts-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <ContactIcon size={13} aria-hidden="true" />
            Base de contatos
          </p>
          <h1 className="page-header__title">
            Cada conversa vira um <em>relacionamento</em>.
          </h1>
          <p className="page-header__description">
            Busque por nome, WhatsApp, e-mail ou tag, abra a ficha e complete os campos de cada marca — incluindo endereço
            preenchido automaticamente via ViaCEP.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void loadContacts('manual')}
            disabled={refreshing || loading}
          >
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </header>

      <div className="contacts-toolbar">
        <BrandTabs
          brands={brands}
          value={brandFilter}
          onChange={changeBrand}
          includeAll
          allLabel="Todas as marcas"
          ariaLabel="Filtrar contatos por marca"
        />
        <div className="search-box contacts-toolbar__search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="input"
            placeholder="Buscar por nome, telefone, e-mail ou tag"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar contatos"
          />
          {search ? (
            <button type="button" className="contacts-toolbar__clear" onClick={() => setSearch('')} aria-label="Limpar busca">
              <X size={14} />
            </button>
          ) : null}
        </div>
      </div>

      <section className="kpi-strip kpi-strip--compact" aria-label="Resumo dos contatos listados">
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Users size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Contatos listados</p>
            <p className="kpi-card__value">{metrics.total}</p>
            <p className="kpi-card__hint">{selectedBrand ? `Marca ${selectedBrand.name}` : 'Todas as marcas que você acessa'}</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <UserRoundCheck size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Leads em aberto</p>
            <p className="kpi-card__value">{metrics.open}</p>
            <p className="kpi-card__hint">Em atendimento ou negociação</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <CircleDollarSign size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Valor em aberto</p>
            <p className="kpi-card__value">{formatCompactCurrency(metrics.openValue)}</p>
            <p className="kpi-card__hint" title={formatCurrency(metrics.openValue, true)}>
              {metrics.won} {metrics.won === 1 ? 'lead ganho' : 'leads ganhos'} no total
            </p>
          </div>
        </div>
      </section>

      {loading && contacts.length === 0 ? (
        <div className="card contacts-state">
          <PageLoader label="Carregando contatos…" />
        </div>
      ) : error && contacts.length === 0 ? (
        <div className="card contacts-state">
          <ErrorState
            title="Não foi possível carregar os contatos"
            description={error}
            onRetry={() => void loadContacts('initial')}
          />
        </div>
      ) : contacts.length === 0 ? (
        <div className="card contacts-state">
          <EmptyState
            icon={Users}
            title={hasFilters ? 'Nenhum contato encontrado' : 'Sua base ainda está vazia'}
            description={
              hasFilters
                ? 'Tente outro termo de busca ou selecione outra marca para ampliar os resultados.'
                : 'Quando um cliente iniciar uma conversa no WhatsApp ou um lead for cadastrado no funil, ele aparece aqui.'
            }
            action={
              hasFilters ? (
                <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
                  Limpar filtros
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className={`card contacts-table-card ${loading || refreshing ? 'is-refreshing' : ''}`.trim()}>
          <div className="contacts-table-scroll">
            <table className="contacts-table">
              <thead>
                <tr>
                  <th scope="col">Contato</th>
                  <th scope="col">Marca</th>
                  <th scope="col">Etapa / status</th>
                  <th scope="col" className="contacts-table__num">
                    Valor
                  </th>
                  <th scope="col" className="contacts-table__hide-md">
                    Responsável
                  </th>
                  <th scope="col" className="contacts-table__hide-sm">
                    Atualizado
                  </th>
                  <th scope="col">
                    <span className="sr-only">Abrir ficha</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => {
                  const statusMeta = contact.leadStatus ? LEAD_STATUS_META[contact.leadStatus] : null;
                  const active = selectedContact?.id === contact.id;
                  return (
                    <tr
                      key={contact.id}
                      className={active ? 'is-active' : undefined}
                      onClick={() => setSelectedId(contact.id)}
                    >
                      <td>
                        <div className="contacts-table__contact">
                          <Avatar name={contact.name} size="sm" tone="accent" accent={contact.brandPrimary} />
                          <div className="contacts-table__contact-text">
                            <span className="contacts-table__name">{contact.name}</span>
                            <span className="contacts-table__sub">
                              {formatPhone(contact.phone)}
                              {contact.email ? ` · ${contact.email}` : ''}
                            </span>
                            {contact.tags.length > 0 ? (
                              <span className="contacts-table__tags">
                                {contact.tags.slice(0, 2).map((tag) => (
                                  <span key={tag} className="contacts-table__tag">
                                    {tag}
                                  </span>
                                ))}
                                {contact.tags.length > 2 ? <span className="contacts-table__tag contacts-table__tag--more">+{contact.tags.length - 2}</span> : null}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td>
                        {contact.brandName ? (
                          <span className="brand-pill" style={brandTint(contact.brandPrimary)}>
                            <span className="brand-pill__dot" aria-hidden="true" />
                            {contact.brandName}
                          </span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td>
                        <div className="contacts-table__funnel">
                          {contact.stageName ? (
                            <span className="contacts-table__stage">
                              <span style={{ background: contact.stageColor ?? contact.brandPrimary ?? '#64748b' }} aria-hidden="true" />
                              {contact.stageName}
                            </span>
                          ) : (
                            <span className="faint">Sem etapa</span>
                          )}
                          {statusMeta ? <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span> : null}
                        </div>
                      </td>
                      <td className="contacts-table__num">
                        {contact.estimatedValue ? (
                          <span className="contacts-table__value">{formatCurrency(contact.estimatedValue)}</span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td className="contacts-table__hide-md">
                        {contact.assignedUserName ? (
                          <span className="contacts-table__assignee">
                            <Avatar name={contact.assignedUserName} size="xs" tone="neutral" />
                            {contact.assignedUserName}
                          </span>
                        ) : (
                          <span className="contacts-table__queue">Fila geral</span>
                        )}
                      </td>
                      <td className="contacts-table__hide-sm">
                        <span className="contacts-table__time" title={formatDateTime(contact.updatedAt)}>
                          {formatRelative(contact.updatedAt)}
                        </span>
                      </td>
                      <td className="contacts-table__open-cell">
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm contacts-table__open"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedId(contact.id);
                          }}
                          aria-label={`Abrir ficha de ${contact.name}`}
                        >
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className="contacts-table-foot">
            <span>
              {contacts.length} {contacts.length === 1 ? 'contato' : 'contatos'}
              {debouncedSearch ? ` para “${debouncedSearch}”` : ''}
              {selectedBrand ? ` em ${selectedBrand.name}` : ''}
            </span>
            <span className="contacts-table-foot__hint">Clique em uma linha para editar a ficha completa.</span>
          </footer>
        </div>
      )}

      <ContactDrawer
        open={Boolean(selectedContact)}
        contact={selectedContact}
        brand={selectedBrand ?? (selectedContact ? brands.find((brand) => brand.id === selectedContact.brandId) ?? null : null)}
        onClose={() => setSelectedId(null)}
        onSaved={handleSaved}
      />
    </div>
  );
}
