import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, closePool } from './postgres.pool';
import { logger } from '../logging/logger';
import type { AiConfig, BrandTheme, CustomFieldSchema } from '../../domain/entities/brand';
import type { MessageSenderType, MessageStatus, MessageType } from '../../domain/entities/crm';

// ── Utilitários determinísticos ──────────────────────────────────────────────
function id(key: string): string {
  const hash = createHash('sha1').update(`orbe-crm:${key}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const NOW = Date.now();
const minutesAgo = (minutes: number): Date => new Date(NOW - minutes * 60_000);
const hoursFromNow = (hours: number): Date => new Date(NOW + hours * 3_600_000);
const futureDate = (days: number): string => new Date(NOW + days * 86_400_000).toISOString().slice(0, 10);

const DEMO_PASSWORD = 'Orbe@2026';

const STAGES = [
  { name: 'Novo Lead', color: '#64748B', isWon: false, isLost: false },
  { name: 'Triagem IA', color: '#8B5CF6', isWon: false, isLost: false },
  { name: 'Qualificando', color: '#0EA5E9', isWon: false, isLost: false },
  { name: 'Proposta Enviada', color: '#F59E0B', isWon: false, isLost: false },
  { name: 'Negociação', color: '#F97316', isWon: false, isLost: false },
  { name: 'Ganho', color: '#10B981', isWon: true, isLost: false },
  { name: 'Perdido', color: '#EF4444', isWon: false, isLost: true },
];

// ── Tipos do seed ────────────────────────────────────────────────────────────
interface BrandSeed {
  slug: string;
  name: string;
  theme: BrandTheme;
  pipelineName: string;
  customFields: CustomFieldSchema[];
  aiConfig: AiConfig;
}

interface MessageSeed {
  from: 'contact' | 'user' | 'ai' | 'note';
  text: string;
  ago: number; // minutos atrás
  user?: 'sdr' | 'agent' | 'gestor';
  type?: MessageType;
  mediaUrl?: string | null;
}

interface ConversationSeed {
  key: string;
  brand: string;
  channel: string;
  name: string;
  phone: string;
  email?: string;
  document?: string;
  tags: string[];
  custom: Record<string, unknown>;
  stage: number;
  assigned: 'sdr' | 'agent' | 'gestor' | null;
  aiMode: 'AUTO' | 'COPILOT' | 'OFF';
  status: 'OPEN' | 'WAITING';
  unread: number;
  partner?: boolean;
  messages: MessageSeed[];
}

interface ExtraLeadSeed {
  key: string;
  brand: string;
  name: string;
  phone: string;
  email?: string;
  document?: string;
  tags: string[];
  custom: Record<string, unknown>;
  stage: number;
  assigned: 'sdr' | 'agent' | 'gestor' | null;
  estimatedValue: number;
  lossReason?: string;
  partner?: boolean;
  createdDaysAgo: number;
}

// ── Marcas ───────────────────────────────────────────────────────────────────
const BRANDS: BrandSeed[] = [
  {
    slug: 'cefas',
    name: 'Cefas',
    theme: { primary: '#10B981', secondary: '#34D399' },
    pipelineName: 'Funil Comercial Cefas',
    customFields: [
      { key: 'plano', label: 'Plano de interesse', type: 'select', options: ['Essencial', 'Performance', 'Enterprise'] },
      { key: 'proposta', label: 'Proposta', type: 'text', placeholder: 'Ex.: R$ 2.480/mês' },
      {
        key: 'status_comercial',
        label: 'Status comercial',
        type: 'select',
        options: ['Diagnóstico', 'Proposta enviada', 'Negociação', 'Fechado'],
      },
      { key: 'observacoes', label: 'Observações da qualificação', type: 'textarea', placeholder: 'Contexto da operação, dores e próximos passos' },
    ],
    aiConfig: {
      mode: 'COPILOT',
      tone: 'Consultivo e direto',
      systemPrompt:
        'Você é o copiloto comercial da Cefas, plataforma de gestão financeira para pequenas e médias empresas. Ajude o time a qualificar o porte da operação, entender as dores financeiras e conduzir para uma demonstração.',
      knowledgeBase:
        'Planos: Essencial (até 5 usuários, R$ 890/mês), Performance (até 20 usuários, R$ 2.480/mês, inclui conciliação bancária e relatórios por centro de custo) e Enterprise (sob consulta, com integrações ERP e gerente dedicado). Implantação em até 14 dias. Emissão de NF-e disponível como módulo adicional. Desconto de até 15% no pagamento anual.',
      handoffRules:
        'Transferir para humano quando o cliente pedir proposta formal, negociar desconto acima de 15% ou relatar insatisfação com o atendimento.',
    },
  },
  {
    slug: 'imobiliaria',
    name: 'Imobiliária',
    theme: { primary: '#6366F1', secondary: '#818CF8' },
    pipelineName: 'Jornada do Imóvel',
    customFields: [
      {
        key: 'tipo_imovel',
        label: 'Tipo de imóvel',
        type: 'select',
        options: ['Apartamento', 'Casa', 'Cobertura', 'Terreno', 'Studio'],
      },
      { key: 'bairro_interesse', label: 'Bairro de interesse', type: 'text', placeholder: 'Ex.: Moema, Pinheiros' },
      { key: 'faixa_valor', label: 'Faixa de valor', type: 'text', placeholder: 'Ex.: R$ 800 mil a R$ 1,2 mi' },
      { key: 'finalidade', label: 'Finalidade', type: 'select', options: ['Compra', 'Aluguel'] },
      { key: 'data_visita', label: 'Data da visita', type: 'date' },
    ],
    aiConfig: {
      mode: 'AUTO',
      tone: 'Acolhedor e objetivo',
      systemPrompt:
        'Você é o SDR virtual da Imobiliária. Qualifique o interesse do lead por tipo de imóvel, bairro, faixa de valor, finalidade e disponibilidade para visita. Agende visitas apenas com corretor disponível.',
      knowledgeBase:
        `Bairros de atuação: Moema, Vila Madalena, Pinheiros, Itaim Bibi e Morumbi. Entrada mínima de 20% para compra e financiamento em até 360 meses. Aceitamos pets de pequeno porte na maioria dos condomínios. Visitas de segunda a sábado, das 9h às 19h, e domingo pela manhã.`,
      handoffRules:
        'Transferir para um corretor humano assim que o lead demonstrar intenção clara de visita, pedir proposta formal ou negociar valores.',
    },
  },
  {
    slug: 'zen-seguros',
    name: 'Zen Seguros',
    theme: { primary: '#0EA5E9', secondary: '#1D4ED8' },
    pipelineName: 'Funil de Seguros Zen',
    customFields: [
      { key: 'cpf', label: 'CPF', type: 'text', placeholder: '000.000.000-00' },
      { key: 'placa', label: 'Placa do veículo', type: 'text', placeholder: 'ABC-1D23' },
      { key: 'modelo_veiculo', label: 'Modelo do veículo', type: 'text', placeholder: 'Ex.: Jeep Compass 2024' },
      {
        key: 'tipo_seguro',
        label: 'Tipo de seguro',
        type: 'select',
        options: ['Auto', 'Residencial', 'Vida', 'Empresarial'],
      },
      { key: 'vigencia', label: 'Início da vigência', type: 'date' },
      {
        key: 'status_cotacao',
        label: 'Status da cotação',
        type: 'select',
        options: ['Em análise', 'Cotação enviada', 'Aprovada', 'Recusada'],
      },
    ],
    aiConfig: {
      mode: 'COPILOT',
      tone: 'Empático, claro e cuidadoso',
      systemPrompt:
        'Você é o copiloto da Zen Seguros. Ajude o time a coletar dados para cotação e a explicar coberturas com clareza. Nunca prometa cobertura, desconto ou indenização antes da análise técnica.',
      knowledgeBase:
        'Seguro Auto compreensivo: assistência 24h, carro reserva de 15 dias, cobertura para terceiros e vidros. Residencial: incêndio, roubo e danos elétricos, com opção de cobertura para aluguel. Vida: capital segurado a partir de R$ 100 mil. Vistoria por app em até 24h. Vigência inicia no dia seguinte ao pagamento e à vistoria aprovada. Sinistros são acompanhados por especialistas humanos.',
      handoffRules:
        'Sinistros, reclamações, cancelamentos e menções a Procon ou advogado devem ser transferidos imediatamente para um atendente humano com protocolo.',
    },
  },
  {
    slug: '21-go',
    name: '21 Go',
    theme: { primary: '#F97316', secondary: '#EA580C' },
    pipelineName: 'Funil 21 Go',
    customFields: [
      { key: 'plano', label: 'Plano', type: 'select', options: ['Go Start', 'Go Pro', 'Go Scale'] },
      { key: 'proposta', label: 'Proposta', type: 'text', placeholder: 'Ex.: R$ 1.890/mês' },
      {
        key: 'status_comercial',
        label: 'Status comercial',
        type: 'select',
        options: ['Lead', 'Diagnóstico', 'Proposta', 'Negociação', 'Fechado'],
      },
      { key: 'unidades', label: 'Número de unidades', type: 'number', placeholder: 'Ex.: 4' },
    ],
    aiConfig: {
      mode: 'AUTO',
      tone: 'Energético e consultivo',
      systemPrompt:
        'Você é o SDR virtual da 21 Go, plataforma de atendimento e vendas pelo WhatsApp. Faça o diagnóstico do volume de atendimentos, número de unidades e canais usados antes de sugerir um plano.',
      knowledgeBase:
        'Planos: Go Start (1 número de WhatsApp, R$ 497/mês), Go Pro (até 4 números, automação de triagem e relatórios por unidade, R$ 1.890/mês) e Go Scale (números ilimitados, SLA dedicado e gerente de sucesso, sob consulta). Ativação em até 24h após pagamento no Go Start e 48h no Go Pro. Teste de 7 dias disponível para Go Start e Go Pro.',
      handoffRules:
        'Transferir para humano quando o cliente pedir contrato, negociar desconto ou relatar problema técnico durante a implantação.',
    },
  },
];

// ── Usuários ─────────────────────────────────────────────────────────────────
const USERS = [
  { key: 'admin', name: 'Marina Costa', email: 'admin@orbe.crm', role: 'SUPER_ADMIN', brands: [] as string[] },
  { key: 'gestor', name: 'Rafael Lima', email: 'gestor@orbe.crm', role: 'MANAGER', brands: ['cefas', 'imobiliaria', 'zen-seguros', '21-go'] },
  { key: 'sdr', name: 'Júlia Nunes', email: 'sdr@orbe.crm', role: 'SDR', brands: ['cefas', 'imobiliaria', 'zen-seguros', '21-go'] },
  { key: 'agent', name: 'Lucas Prado', email: 'atendente@orbe.crm', role: 'AGENT', brands: ['cefas', 'imobiliaria', 'zen-seguros', '21-go'] },
  { key: 'partner', name: 'Carlos Mendes', email: 'parceiro@orbe.crm', role: 'PARTNER', brands: ['imobiliaria'] },
];

// ── Canais ───────────────────────────────────────────────────────────────────
const CHANNELS = [
  { key: 'cefas-principal', brand: 'cefas', provider: 'META_CLOUD', name: 'Cefas · Comercial', phone: '551140028922', phoneNumberId: '100001000000001', status: 'CONNECTED' },
  { key: 'cefas-suporte', brand: 'cefas', provider: 'GATEWAY', name: 'Cefas · Suporte', phone: '551140028933', phoneNumberId: null, status: 'DISCONNECTED' },
  { key: 'imobiliaria-plantao', brand: 'imobiliaria', provider: 'META_CLOUD', name: 'Imobiliária · Plantão', phone: '551130034455', phoneNumberId: '200002000000002', status: 'CONNECTED' },
  { key: 'zen-auto', brand: 'zen-seguros', provider: 'META_CLOUD', name: 'Zen Seguros · Auto', phone: '551121045566', phoneNumberId: '300003000000003', status: 'CONNECTED' },
  { key: 'zen-residencial', brand: 'zen-seguros', provider: 'META_CLOUD', name: 'Zen Seguros · Residencial', phone: '551121045577', phoneNumberId: '300003000000004', status: 'CONNECTED' },
  { key: 'go-comercial', brand: '21-go', provider: 'META_CLOUD', name: '21 Go · Comercial', phone: '551131056677', phoneNumberId: '400004000000005', status: 'CONNECTED' },
  { key: 'go-expansao', brand: '21-go', provider: 'EVOLUTION', name: '21 Go · Expansão', phone: '551131056688', phoneNumberId: '400004000000006', status: 'CONNECTING' },
];

// ── Respostas rápidas ────────────────────────────────────────────────────────
const QUICK_REPLIES: Record<string, Array<{ shortcut: string; content: string }>> = {
  cefas: [
    { shortcut: '/planos', content: 'Temos três planos: Essencial, Performance e Enterprise. Qual é o tamanho da sua equipe hoje?' },
    { shortcut: '/demo', content: 'Consigo reservar uma demonstração guiada de 20 minutos. Qual é o melhor horário para você?' },
    { shortcut: '/implantacao', content: 'Nossa implantação leva em média 14 dias, com acompanhamento dedicado em todos os planos.' },
    { shortcut: '/desconto', content: 'Posso avaliar uma condição especial para pagamento anual. Vou confirmar com o time comercial e já te retorno.' },
    { shortcut: '/handoff', content: 'Vou chamar um especialista da Cefas para seguir com você. Pode aguardar um instante?' },
  ],
  imobiliaria: [
    { shortcut: '/opcoes', content: 'Separei algumas opções que combinam com o que você procura. Posso te enviar os detalhes e agendar uma visita?' },
    { shortcut: '/visita', content: 'Tenho horários disponíveis para visita nesta semana. Prefere manhã ou tarde?' },
    { shortcut: '/entrada', content: 'Trabalhamos com entrada a partir de 20% e simulação de financiamento em até 360 meses.' },
    { shortcut: '/docs', content: 'Para a proposta, vou precisar de RG, CPF e comprovante de residência. Pode me enviar por aqui?' },
  ],
  'zen-seguros': [
    { shortcut: '/cotacao', content: 'Para iniciar sua cotação, preciso do modelo e ano do veículo, placa e CEP de circulação.' },
    { shortcut: '/coberturas', content: 'Nosso plano compreensivo inclui assistência 24h, carro reserva por 15 dias e cobertura para terceiros. Quer que eu detalhe algum item?' },
    { shortcut: '/vistoria', content: 'A vistoria pode ser feita por app em até 24h após a contratação, sem custo adicional.' },
    { shortcut: '/sinistro', content: 'Sinto muito pelo ocorrido. Vou acionar um especialista humano para acompanhar seu sinistro agora mesmo.' },
    { shortcut: '/vigencia', content: 'A vigência começa no dia seguinte ao pagamento da primeira parcela, após a vistoria aprovada.' },
  ],
  '21-go': [
    { shortcut: '/planos', content: 'A 21 Go tem três planos: Go Start, Go Pro e Go Scale. Quantos atendimentos vocês realizam por mês?' },
    { shortcut: '/diagnostico', content: 'Consigo fazer um diagnóstico gratuito da sua operação em 15 minutos. Quer agendar?' },
    { shortcut: '/implantacao', content: 'A ativação do Go Pro leva até 48h e inclui treinamento do time.' },
    { shortcut: '/proposta', content: 'Vou preparar uma proposta sob medida. Pode me confirmar o CNPJ e o número de atendentes?' },
  ],
};

// ── Conversas ativas ─────────────────────────────────────────────────────────
const CONVERSATIONS: ConversationSeed[] = [
  // ═══ CEFAS ═══
  {
    key: 'cefas-ana', brand: 'cefas', channel: 'cefas-principal',
    name: 'Ana Beatriz Rocha', phone: '5511987651001', email: 'ana.rocha@email.com', document: '123.456.789-10',
    tags: ['Lead quente', 'Plano Performance'],
    custom: { plano: 'Performance', proposta: 'R$ 2.480/mês', status_comercial: 'Negociação', observacoes: 'Clínica com 12 usuários. Quer NF-e e desconto anual.' },
    stage: 4, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 2880, text: 'Oi! Vi a Cefas no Instagram de vocês. Hoje uso planilhas para controlar o fluxo de caixa da minha clínica.' },
      { from: 'ai', ago: 2878, text: 'Olá, Ana! Que bom ter você aqui. Para eu te orientar melhor, quantas pessoas precisam acessar o sistema na sua clínica?' },
      { from: 'contact', ago: 2860, text: 'Somos 12 pessoas entre financeiro e administrativo.' },
      { from: 'user', user: 'sdr', ago: 2800, text: 'Ana, com 12 usuários o plano Performance é o mais indicado. Ele inclui conciliação bancária e relatórios por centro de custo.' },
      { from: 'contact', ago: 1600, text: 'Faz sentido. Consegue me enviar uma proposta com desconto para pagamento anual?' },
      { from: 'user', user: 'sdr', ago: 1500, text: 'Claro! Preparei duas opções: mensal em R$ 2.480 ou anual com 15% de desconto, saindo R$ 2.108/mês. Posso te ligar amanhã às 10h para detalhar?' },
      { from: 'contact', ago: 45, text: 'Pode sim, às 10h fica ótimo. Só me confirma se a implantação está inclusa.' },
      { from: 'contact', ago: 12, text: 'Ah, e precisamos emitir NF-e também, vocês têm?' },
      { from: 'note', user: 'sdr', ago: 4, text: 'Ela também precisa emitir NF-e. Confirmar se o plano Performance cobre ou se é add-on antes da ligação.' },
    ],
  },
  {
    key: 'cefas-bruno', brand: 'cefas', channel: 'cefas-principal',
    name: 'Bruno Carvalho', phone: '5511987651002', email: 'bruno.carvalho@email.com', document: '234.567.890-11',
    tags: ['PME', 'Plano Essencial'],
    custom: { plano: 'Essencial', proposta: 'R$ 890/mês', status_comercial: 'Proposta enviada', observacoes: 'Distribuidora com 4 funcionários. Decide com a sócia até sexta.' },
    stage: 3, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 0,
    messages: [
      { from: 'contact', ago: 3000, text: 'Bom dia, tenho uma pequena distribuidora com 4 funcionários. A Cefas atende o meu tamanho?' },
      { from: 'ai', ago: 2998, text: 'Bom dia, Bruno! Atendemos sim. O plano Essencial foi feito para equipes de até 5 usuários e custa R$ 890/mês.' },
      { from: 'contact', ago: 2500, text: 'Gostei. Dá para integrar com o banco?' },
      { from: 'user', user: 'sdr', ago: 2200, text: 'Dá sim! Integramos com os principais bancos e conciliamos os lançamentos automaticamente. Te enviei a proposta do Essencial por e-mail.' },
      { from: 'contact', ago: 1600, text: 'Recebi, obrigado. Vou avaliar com minha sócia e te retorno até sexta.' },
    ],
  },
  {
    key: 'cefas-camila', brand: 'cefas', channel: 'cefas-principal',
    name: 'Camila Ferraz', phone: '5511987651003', email: 'camila.ferraz@email.com', document: '345.678.901-22',
    tags: ['Enterprise', 'Multiusuário'],
    custom: { plano: 'Enterprise', proposta: 'Sob consulta', status_comercial: 'Diagnóstico', observacoes: 'Rede com 6 lojas, ~40 usuários e integração com SAP.' },
    stage: 2, assigned: 'sdr', aiMode: 'AUTO', status: 'WAITING', unread: 1,
    messages: [
      { from: 'contact', ago: 4300, text: 'Olá, somos uma rede com 6 lojas e precisamos consolidar o financeiro de todas.' },
      { from: 'ai', ago: 4298, text: 'Olá, Camila! Para uma operação com 6 lojas, o plano Enterprise é o mais adequado. Quantos usuários precisariam de acesso?' },
      { from: 'contact', ago: 3600, text: 'Cerca de 40 pessoas, entre gerentes e financeiro.' },
      { from: 'ai', ago: 3598, text: 'Perfeito. Vou te fazer mais duas perguntas para adiantar o diagnóstico: vocês precisam de aprovação de pagamentos por alçada?' },
      { from: 'contact', ago: 3000, text: 'Sim, pagamentos acima de R$ 5 mil precisam de duas aprovações. E temos integração com o SAP.' },
      { from: 'note', user: 'sdr', ago: 2800, text: 'Rede com 6 lojas e integração SAP. Encaminhar para o time Enterprise ainda hoje.' },
    ],
  },
  {
    key: 'cefas-diego', brand: 'cefas', channel: 'cefas-principal',
    name: 'Diego Martins', phone: '5511987651004', email: 'diego.martins@email.com',
    tags: ['Novo lead', 'IA'],
    custom: { plano: 'Essencial', proposta: '', status_comercial: 'Diagnóstico', observacoes: '' },
    stage: 1, assigned: null, aiMode: 'AUTO', status: 'OPEN', unread: 3,
    messages: [
      { from: 'contact', ago: 180, text: 'Boa tarde, queria entender melhor como funciona o sistema de vocês.' },
      { from: 'ai', ago: 178, text: 'Boa tarde! Sou o assistente virtual da Cefas. Você já utiliza algum sistema de gestão financeira hoje?' },
      { from: 'contact', ago: 60, text: 'Uso Excel e o internet banking.' },
      { from: 'contact', ago: 25, text: 'Meu maior problema é saber quanto realmente sobra no fim do mês.' },
    ],
  },
  {
    key: 'cefas-elisa', brand: 'cefas', channel: 'cefas-principal',
    name: 'Elisa Torres', phone: '5511987651005', email: 'elisa.torres@email.com', document: '456.789.012-33',
    tags: ['Onboarding', 'Plano Performance'],
    custom: { plano: 'Performance', proposta: 'R$ 2.108/mês (anual)', status_comercial: 'Fechado', observacoes: 'Contrato assinado. Agendar treinamento da equipe.' },
    stage: 4, assigned: 'agent', aiMode: 'OFF', status: 'WAITING', unread: 0,
    messages: [
      { from: 'contact', ago: 1900, text: 'Oi, recebi o contrato. A cobrança vem todo dia 10?' },
      { from: 'user', user: 'agent', ago: 1800, text: 'Oi, Elisa! Isso mesmo, todo dia 10 no cartão ou boleto. O primeiro ciclo já inclui a implantação.' },
      { from: 'contact', ago: 1700, text: 'Perfeito. E o treinamento da equipe, como funciona?' },
      { from: 'user', user: 'agent', ago: 1650, text: 'Fazemos duas sessões ao vivo de 1h com seu time e deixamos os vídeos gravados. Vou agendar conforme sua preferência de horário.' },
      { from: 'contact', ago: 25, text: 'Pode agendar para quinta às 14h, por favor.' },
    ],
  },

  // ═══ IMOBILIÁRIA ═══
  {
    key: 'imo-fernanda', brand: 'imobiliaria', channel: 'imobiliaria-plantao',
    name: 'Fernanda Alves', phone: '5511976542001', email: 'fernanda.alves@email.com', document: '567.890.123-44',
    tags: ['Compra', 'Alto padrão', 'Visita agendada'],
    custom: {
      tipo_imovel: 'Apartamento', bairro_interesse: 'Moema', faixa_valor: 'R$ 1,2 mi a R$ 1,8 mi',
      finalidade: 'Compra', data_visita: futureDate(3),
    },
    stage: 4, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 1,
    messages: [
      { from: 'contact', ago: 4320, text: 'Oi! Estou procurando um apartamento de 3 dormitórios em Moema, até R$ 1,7 milhão.' },
      { from: 'ai', ago: 4318, text: 'Olá, Fernanda! Temos opções excelentes em Moema nessa faixa. Para compra, você já tem uma entrada definida?' },
      { from: 'contact', ago: 4000, text: 'Tenho cerca de R$ 500 mil de entrada e o restante financiaria.' },
      { from: 'user', user: 'sdr', ago: 3600, text: 'Perfeito! Separei dois apartamentos com 3 dormitórios, suíte e 2 vagas, entre R$ 1,45 mi e R$ 1,62 mi. Um deles fica a 300m do Parque Ibirapuera.' },
      { from: 'contact', ago: 1700, text: 'O de R$ 1,62 mi parece ótimo. Consigo visitar esta semana?' },
      { from: 'user', user: 'sdr', ago: 1600, text: 'Consigo agendar quarta às 10h ou quinta às 17h. Qual fica melhor?' },
      { from: 'contact', ago: 18, text: 'Quarta às 10h fica perfeito. Pode confirmar com o corretor?' },
      { from: 'note', user: 'sdr', ago: 12, text: 'Cliente tem R$ 500 mil de entrada. Confirmar corretor para quarta às 10h e separar a pasta do imóvel de Moema.' },
    ],
  },
  {
    key: 'imo-gabriel', brand: 'imobiliaria', channel: 'imobiliaria-plantao',
    name: 'Gabriel Souza', phone: '5511976542002', email: 'gabriel.souza@email.com',
    tags: ['Aluguel', 'Pinheiros', 'Pet friendly'],
    custom: { tipo_imovel: 'Apartamento', bairro_interesse: 'Pinheiros', faixa_valor: 'Até R$ 4.500/mês', finalidade: 'Aluguel', data_visita: '' },
    stage: 2, assigned: 'sdr', aiMode: 'AUTO', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 1500, text: 'Boa tarde! Procuro apartamento para alugar em Pinheiros, até R$ 4.500 por mês.' },
      { from: 'ai', ago: 1498, text: 'Boa tarde, Gabriel! Temos studios e apartamentos de 1 dormitório em Pinheiros nessa faixa. Você mora sozinho ou com mais alguém?' },
      { from: 'contact', ago: 1350, text: 'Moro com minha namorada e nosso cachorro de pequeno porte.' },
      { from: 'ai', ago: 1348, text: 'Ótimo! A maioria dos condomínios que trabalhamos aceita pets de pequeno porte. Prefere mobiliado ou sem mobília?' },
      { from: 'contact', ago: 40, text: 'Sem mobília, mas com armários planejados. E preciso de vaga.' },
      { from: 'contact', ago: 15, text: 'Também preciso que aceite pet sem taxa extra, isso é possível?' },
    ],
  },
  {
    key: 'imo-helena', brand: 'imobiliaria', channel: 'imobiliaria-plantao',
    name: 'Helena Prado', phone: '5511976542003', email: 'helena.prado@email.com', document: '678.901.234-55',
    tags: ['Cobertura', 'Vila Madalena'],
    custom: {
      tipo_imovel: 'Cobertura', bairro_interesse: 'Vila Madalena', faixa_valor: 'R$ 2,4 mi a R$ 2,9 mi',
      finalidade: 'Compra', data_visita: futureDate(7),
    },
    stage: 3, assigned: 'sdr', aiMode: 'COPILOT', status: 'WAITING', unread: 0,
    messages: [
      { from: 'contact', ago: 6000, text: 'Estou buscando uma cobertura em Vila Madalena com terraço e pelo menos 3 vagas.' },
      { from: 'ai', ago: 5998, text: 'Olá, Helena! Temos uma cobertura duplex em Vila Madalena com terraço gourmet e 3 vagas, dentro da sua faixa.' },
      { from: 'user', user: 'sdr', ago: 5200, text: 'Helena, enviei a proposta completa da cobertura da Rua Fradique Coutinho. São 210m², 3 suítes, terraço com churrasqueira e 3 vagas. Valor: R$ 2,75 mi.' },
      { from: 'contact', ago: 4200, text: 'Amei a planta! A orientação solar é boa para a tarde?' },
      { from: 'user', user: 'sdr', ago: 3900, text: 'A sala e o terraço ficam voltados para o poente, então você pega o pôr do sol todos os dias. O condomínio é super tranquilo.' },
      { from: 'contact', ago: 120, text: 'Quero muito visitar. Tenho disponibilidade no domingo pela manhã.' },
    ],
  },
  {
    key: 'imo-igor', brand: 'imobiliaria', channel: 'imobiliaria-plantao',
    name: 'Igor Mendes', phone: '5511976542004', email: 'igor.mendes@email.com',
    tags: ['Investidor', 'Terreno'],
    custom: { tipo_imovel: 'Terreno', bairro_interesse: 'Morumbi', faixa_valor: 'Até R$ 2 mi', finalidade: 'Compra', data_visita: '' },
    stage: 1, assigned: null, aiMode: 'AUTO', status: 'OPEN', unread: 1,
    messages: [
      { from: 'contact', ago: 150, text: 'Olá, procuro terreno no Morumbi para construir uma casa. Orçamento até R$ 2 milhões.' },
      { from: 'ai', ago: 148, text: 'Olá, Igor! Temos terrenos em condomínios fechados no Morumbi nessa faixa. Você já tem projeto aprovado ou prefere indicação de arquiteto?' },
      { from: 'contact', ago: 22, text: 'Ainda não tenho projeto. Gostaria de indicação.' },
    ],
  },
  {
    key: 'imo-juliana', brand: 'imobiliaria', channel: 'imobiliaria-plantao',
    name: 'Juliana Castro', phone: '5511976542005', email: 'juliana.castro@email.com',
    tags: ['Parceiro Carlos', 'Apartamento'],
    custom: { tipo_imovel: 'Apartamento', bairro_interesse: 'Itaim Bibi', faixa_valor: 'R$ 800 mil a R$ 1 mi', finalidade: 'Compra', data_visita: '' },
    stage: 1, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 0, partner: true,
    messages: [
      { from: 'contact', ago: 1400, text: 'Oi, vim pelo link do Carlos, parceiro da Imobiliária. Procuro apartamento de 2 dormitórios no Itaim Bibi até R$ 1 milhão.' },
      { from: 'ai', ago: 1398, text: 'Olá, Juliana! Que ótimo ter você aqui pelo link do Carlos. No Itaim Bibi temos opções de 2 dormitórios próximas ao metrô. Você precisa de vaga?' },
      { from: 'contact', ago: 1200, text: 'Sim, uma vaga já resolve. E prefiro prédio com lazer.' },
    ],
  },

  // ═══ ZEN SEGUROS ═══
  {
    key: 'zen-kleber', brand: 'zen-seguros', channel: 'zen-auto',
    name: 'Kléber Nunes', phone: '5511965433001', email: 'kleber.nunes@email.com', document: '789.012.345-66',
    tags: ['Auto', 'Renovação'],
    custom: {
      cpf: '789.012.345-66', placa: 'FGH-4J21', modelo_veiculo: 'Jeep Compass Longitude 2024',
      tipo_seguro: 'Auto', vigencia: futureDate(26), status_cotacao: 'Cotação enviada',
    },
    stage: 3, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 2000, text: 'Bom dia! Quero renovar o seguro do meu Compass. A cotação atual vence dia 15.' },
      { from: 'ai', ago: 1998, text: 'Bom dia, Kléber! Vou te ajudar com a renovação. Pode confirmar a placa e o CEP onde o veículo fica durante a noite?' },
      { from: 'contact', ago: 1900, text: 'Placa FGH-4J21, CEP 04547-000.' },
      { from: 'user', user: 'sdr', ago: 1700, text: 'Obrigado! Enviei três opções de cotação para o seu e-mail. A compreensiva com franquia reduzida ficou em 12x de R$ 389,90.' },
      { from: 'contact', ago: 75, text: 'Gostei da cobertura, mas queria incluir carro reserva por 30 dias. Consegue?' },
      { from: 'contact', ago: 20, text: 'E tem desconto para pagamento à vista?' },
      { from: 'note', user: 'sdr', ago: 8, text: 'Solicitar à seguradora cotação com carro reserva 30 dias e desconto à vista. Retornar hoje.' },
    ],
  },
  {
    key: 'zen-larissa', brand: 'zen-seguros', channel: 'zen-residencial',
    name: 'Larissa Mota', phone: '5511965433002', email: 'larissa.mota@email.com',
    tags: ['Residencial', 'Urgente'],
    custom: {
      cpf: '', placa: '', modelo_veiculo: '', tipo_seguro: 'Residencial',
      vigencia: futureDate(16), status_cotacao: 'Em análise',
    },
    stage: 2, assigned: 'agent', aiMode: 'COPILOT', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 240, text: 'Oi, preciso de um seguro residencial urgente. O apartamento fica no Butantã, valor de R$ 520 mil.' },
      { from: 'ai', ago: 238, text: 'Olá, Larissa! Consigo adiantar sua cotação residencial. O imóvel é próprio ou alugado?' },
      { from: 'contact', ago: 180, text: 'É alugado. O contrato exige seguro contra incêndio.' },
      { from: 'contact', ago: 35, text: 'E moro em apartamento na cobertura, isso muda algo?' },
      { from: 'contact', ago: 12, text: 'Consegue me responder hoje? A imobiliária cobra até amanhã.' },
      { from: 'note', user: 'agent', ago: 5, text: 'URGENTE: imobiliária exige apólice até amanhã. Priorizar retorno com a seguradora.' },
    ],
  },
  {
    key: 'zen-marcio', brand: 'zen-seguros', channel: 'zen-auto',
    name: 'Márcio Teixeira', phone: '5511965433003', email: 'marcio.teixeira@email.com', document: '890.123.456-77',
    tags: ['Auto', 'Sinistro'],
    custom: {
      cpf: '890.123.456-77', placa: 'KLM-7B88', modelo_veiculo: 'Toyota Corolla XEi 2023',
      tipo_seguro: 'Auto', vigencia: futureDate(345), status_cotacao: 'Aprovada',
    },
    stage: 4, assigned: 'agent', aiMode: 'AUTO', status: 'WAITING', unread: 1,
    messages: [
      { from: 'contact', ago: 1900, text: 'Boa tarde, sofri uma colisão leve hoje e preciso acionar o seguro.' },
      { from: 'ai', ago: 1898, text: 'Sinto muito pelo ocorrido, Márcio. Vou chamar um especialista humano da Zen Seguros para acompanhar seu sinistro agora.' },
      { from: 'user', user: 'agent', ago: 1860, text: 'Márcio, aqui é o Lucas da Zen Seguros. Você e o outro motorista estão bem? Já registrou o boletim de ocorrência?' },
      { from: 'contact', ago: 1820, text: 'Estamos bem, só o para-choque amassou. Ainda não registrei o B.O.' },
      { from: 'user', user: 'agent', ago: 1800, text: 'Certo. Vou abrir o protocolo #ZN-48213 e te orientar com a oficina credenciada. Pode enviar fotos do veículo por aqui?' },
      { from: 'contact', ago: 28, text: 'Enviei as fotos agora. O que faço em seguida?' },
      { from: 'note', user: 'agent', ago: 24, text: 'Protocolo #ZN-48213 aberto. Oficina credenciada: Vila Olímpia. Aguardando fotos do para-choque.' },
    ],
  },
  {
    key: 'zen-natalia', brand: 'zen-seguros', channel: 'zen-residencial',
    name: 'Natália Freitas', phone: '5511965433004', email: 'natalia.freitas@email.com',
    tags: ['Vida', 'Nova cotação'],
    custom: { cpf: '', placa: '', modelo_veiculo: '', tipo_seguro: 'Vida', vigencia: '', status_cotacao: 'Em análise' },
    stage: 1, assigned: null, aiMode: 'AUTO', status: 'OPEN', unread: 3,
    messages: [
      { from: 'contact', ago: 95, text: 'Olá! Queria uma cotação de seguro de vida para minha família.' },
      { from: 'ai', ago: 93, text: 'Olá, Natália! Que bom cuidar da proteção da família. Qual é a sua idade e quantas pessoas você gostaria de incluir na apólice?' },
      { from: 'contact', ago: 50, text: 'Tenho 34 anos e seria para mim, meu marido e nossos dois filhos.' },
      { from: 'contact', ago: 14, text: 'O capital segurado ideal seria em torno de R$ 500 mil.' },
    ],
  },
  {
    key: 'zen-otavio', brand: 'zen-seguros', channel: 'zen-auto',
    name: 'Otávio Lins', phone: '5511965433005', email: 'otavio.lins@email.com',
    tags: ['Auto', 'Frota'],
    custom: {
      cpf: '', placa: 'MNP-2C10', modelo_veiculo: 'Fiat Toro Ranch 2022',
      tipo_seguro: 'Empresarial', vigencia: futureDate(43), status_cotacao: 'Em análise',
    },
    stage: 2, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 0,
    messages: [
      { from: 'contact', ago: 5200, text: 'Bom dia, tenho uma pequena frota com 5 caminhonetes e quero unificar os seguros.' },
      { from: 'ai', ago: 5198, text: 'Bom dia, Otávio! Podemos fazer uma cotação empresarial unificada. Quantos veículos são próprios e quantos são financiados?' },
      { from: 'contact', ago: 4800, text: 'Três são próprios e dois ainda estão financiados.' },
      { from: 'user', user: 'sdr', ago: 4500, text: 'Perfeito. A Zen Seguros tem uma condição especial para frotas a partir de 4 veículos, com desconto progressivo e gestão centralizada.' },
      { from: 'contact', ago: 4300, text: 'Isso me interessa. Consegue incluir cobertura para motoristas de 25 a 65 anos?' },
    ],
  },

  // ═══ 21 GO ═══
  {
    key: 'go-tiago', brand: '21-go', channel: 'go-comercial',
    name: 'Tiago Moreira', phone: '5511954324001', email: 'tiago.moreira@email.com', document: '123.321.456-77',
    tags: ['Go Pro', 'Multi-atendimento'],
    custom: { plano: 'Go Pro', proposta: 'R$ 1.890/mês', status_comercial: 'Proposta', unidades: 4 },
    stage: 3, assigned: 'sdr', aiMode: 'COPILOT', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 2600, text: 'Fala! Conheci a 21 Go e quero entender se serve para uma clínica de estética com 4 atendentes.' },
      { from: 'ai', ago: 2598, text: 'Olá, Tiago! A 21 Go centraliza WhatsApp, agenda e histórico de clientes em um só lugar. Hoje vocês recebem quantos atendimentos por mês?' },
      { from: 'contact', ago: 2400, text: 'Cerca de 600 conversas por mês entre as quatro unidades.' },
      { from: 'user', user: 'sdr', ago: 2100, text: 'Com esse volume, o Go Pro é ideal: 4 números de WhatsApp, automação de triagem e relatórios por unidade, por R$ 1.890/mês.' },
      { from: 'contact', ago: 80, text: 'Gostei. Dá para integrar com nosso sistema de agendamento?' },
      { from: 'contact', ago: 24, text: 'E o contrato tem fidelidade?' },
      { from: 'note', user: 'sdr', ago: 15, text: 'Demonstrou interesse em integração com agendamento. Validar com produto antes de responder.' },
    ],
  },
  {
    key: 'go-vanessa', brand: '21-go', channel: 'go-comercial',
    name: 'Vanessa Ribeiro', phone: '5511954324002', email: 'vanessa.ribeiro@email.com',
    tags: ['Go Scale', 'Expansão'],
    custom: { plano: 'Go Scale', proposta: 'Sob consulta', status_comercial: 'Diagnóstico', unidades: 9 },
    stage: 2, assigned: 'sdr', aiMode: 'AUTO', status: 'OPEN', unread: 2,
    messages: [
      { from: 'contact', ago: 4100, text: 'Olá, tenho uma rede de pet shops com 9 lojas e quero padronizar o atendimento.' },
      { from: 'ai', ago: 4098, text: 'Olá, Vanessa! A 21 Go foi desenhada para operações multiunidade. Hoje cada loja usa um número de WhatsApp diferente?' },
      { from: 'contact', ago: 3800, text: 'Sim, cada loja tem o seu, e perdemos muitos leads fora do horário.' },
      { from: 'ai', ago: 3798, text: 'Entendo. Com o Go Scale você conecta todos os números em uma única torre de controle e ativa atendimento automático 24h. Quantos atendentes usariam o sistema?' },
      { from: 'contact', ago: 45, text: 'Cerca de 35 pessoas. E precisamos de relatórios separados por loja.' },
      { from: 'contact', ago: 16, text: 'Também queremos migrar os históricos dos números atuais.' },
    ],
  },
  {
    key: 'go-wesley', brand: '21-go', channel: 'go-comercial',
    name: 'Wesley Araujo', phone: '5511954324003', email: 'wesley.araujo@email.com',
    tags: ['Go Start', 'Primeiro contato'],
    custom: { plano: 'Go Start', proposta: 'R$ 497/mês', status_comercial: 'Diagnóstico', unidades: 1 },
    stage: 1, assigned: null, aiMode: 'AUTO', status: 'OPEN', unread: 3,
    messages: [
      { from: 'contact', ago: 130, text: 'Oi, sou autônomo e perco muitos orçamentos no WhatsApp. A 21 Go ajuda nisso?' },
      { from: 'ai', ago: 128, text: 'Oi, Wesley! Ajuda sim. Com a 21 Go você organiza os orçamentos em um funil e recebe lembretes de follow-up para não perder vendas.' },
      { from: 'contact', ago: 70, text: 'Hoje recebo uns 80 contatos por mês. O plano mais barato serve?' },
      { from: 'contact', ago: 19, text: 'Quanto custa e tem taxa de instalação?' },
    ],
  },
  {
    key: 'go-xenia', brand: '21-go', channel: 'go-comercial',
    name: 'Xênia Duarte', phone: '5511954324004', email: 'xenia.duarte@email.com', document: '321.654.987-00',
    tags: ['Go Pro', 'Negociação'],
    custom: { plano: 'Go Pro', proposta: 'R$ 1.590/mês', status_comercial: 'Negociação', unidades: 4 },
    stage: 4, assigned: 'sdr', aiMode: 'COPILOT', status: 'WAITING', unread: 0,
    messages: [
      { from: 'contact', ago: 3400, text: 'Oi! Recebi a proposta do Go Pro e achei o valor um pouco acima do que planejamos.' },
      { from: 'user', user: 'sdr', ago: 3200, text: 'Xênia, entendo perfeitamente. O Go Pro inclui 4 canais de WhatsApp e automação 24h. Consigo avaliar uma condição especial no plano anual.' },
      { from: 'contact', ago: 2600, text: 'Se ficar em até R$ 1.500 por mês, consigo fechar esta semana.' },
      { from: 'user', user: 'sdr', ago: 2500, text: 'Vou levar sua proposta para aprovação. Você prefere boleto ou cartão corporativo?' },
      { from: 'contact', ago: 130, text: 'Cartão corporativo. E precisamos da nota fiscal até dia 5.' },
      { from: 'note', user: 'sdr', ago: 100, text: 'Aprovação da diretoria: desconto máximo até R$ 1.520/mês no anual. Não oferecer antes de confirmar o fechamento.' },
    ],
  },
  {
    key: 'go-yuri', brand: '21-go', channel: 'go-comercial',
    name: 'Yuri Campos', phone: '5511954324005', email: 'yuri.campos@email.com',
    tags: ['Go Start', 'Onboarding'],
    custom: { plano: 'Go Start', proposta: 'R$ 397/mês', status_comercial: 'Fechado', unidades: 1 },
    stage: 4, assigned: 'agent', aiMode: 'OFF', status: 'OPEN', unread: 0,
    messages: [
      { from: 'contact', ago: 1700, text: 'Oi, fechamos o Go Start. Quando começa a valer?' },
      { from: 'user', user: 'agent', ago: 1650, text: 'Oi, Yuri! Assim que o pagamento for confirmado, seu ambiente fica ativo em até 24h.' },
      { from: 'contact', ago: 1500, text: 'Pix enviado agora. Segue o comprovante.' },
      { from: 'user', user: 'agent', ago: 1450, text: 'Recebido! Já estou liberando seu número de WhatsApp. Vou te enviar o link de pareamento.' },
      { from: 'contact', ago: 40, text: 'Perfeito, aguardo o link.' },
    ],
  },
];

// ── Leads extras (sem conversa ativa) para funil e relatórios ────────────────
const EXTRA_LEADS: ExtraLeadSeed[] = [
  { key: 'x-cefas-aurora', brand: 'cefas', name: 'Studio Aurora Arquitetura', phone: '5511987651090', email: 'financeiro@studioaurora.com.br', tags: ['Cliente'], custom: { plano: 'Performance', proposta: 'R$ 2.508/mês', status_comercial: 'Fechado', observacoes: 'Cliente desde o início do mês.' }, stage: 5, assigned: 'agent', estimatedValue: 14500, createdDaysAgo: 5 },
  { key: 'x-cefas-vilanova', brand: 'cefas', name: 'Mercado Vila Nova', phone: '5511987651091', tags: ['Perdido'], custom: { plano: 'Essencial', proposta: '', status_comercial: 'Diagnóstico', observacoes: 'Sensível a preço.' }, stage: 6, assigned: 'sdr', estimatedValue: 0, lossReason: 'Preço acima do orçamento', createdDaysAgo: 6 },
  { key: 'x-cefas-horizonte', brand: 'cefas', name: 'Construtora Horizonte', phone: '5511987651092', email: 'compras@horizonte.com.br', tags: ['Proposta enviada'], custom: { plano: 'Enterprise', proposta: 'R$ 6.900/mês', status_comercial: 'Proposta enviada', observacoes: 'Aguardando retorno do comitê.' }, stage: 3, assigned: 'sdr', estimatedValue: 6900, createdDaysAgo: 2 },

  { key: 'x-imo-marcos', brand: 'imobiliaria', name: 'Marcos Vieira', phone: '5511976542090', email: 'marcos.vieira@email.com', tags: ['Parceiro Carlos', 'Proposta'], custom: { tipo_imovel: 'Casa', bairro_interesse: 'Alto de Pinheiros', faixa_valor: 'R$ 1,8 mi a R$ 2,2 mi', finalidade: 'Compra', data_visita: futureDate(5) }, stage: 3, assigned: 'sdr', estimatedValue: 1950000, partner: true, createdDaysAgo: 3 },
  { key: 'x-imo-renata', brand: 'imobiliaria', name: 'Renata Lopes', phone: '5511976542091', email: 'renata.lopes@email.com', tags: ['Parceiro Carlos', 'Cliente'], custom: { tipo_imovel: 'Apartamento', bairro_interesse: 'Moema', faixa_valor: 'R$ 1,1 mi', finalidade: 'Compra', data_visita: '' }, stage: 5, assigned: 'sdr', estimatedValue: 1150000, partner: true, createdDaysAgo: 7 },
  { key: 'x-imo-paulo', brand: 'imobiliaria', name: 'Paulo Ribeiro', phone: '5511976542092', tags: ['Parceiro Carlos', 'Perdido'], custom: { tipo_imovel: 'Apartamento', bairro_interesse: 'Pinheiros', faixa_valor: 'R$ 700 mil', finalidade: 'Compra', data_visita: '' }, stage: 6, assigned: 'sdr', estimatedValue: 0, lossReason: 'Cliente adiou a compra para 2027', partner: true, createdDaysAgo: 3 },

  { key: 'x-zen-patricia', brand: 'zen-seguros', name: 'Patrícia Gomes', phone: '5511965433090', email: 'patricia.gomes@email.com', tags: ['Cliente', 'Auto'], custom: { cpf: '111.222.333-44', placa: 'QRS-1A23', modelo_veiculo: 'Honda HR-V 2024', tipo_seguro: 'Auto', vigencia: futureDate(30), status_cotacao: 'Aprovada' }, stage: 5, assigned: 'agent', estimatedValue: 4680, createdDaysAgo: 4 },
  { key: 'x-zen-ricardo', brand: 'zen-seguros', name: 'Ricardo Alencar', phone: '5511965433091', tags: ['Perdido', 'Auto'], custom: { cpf: '', placa: 'TUV-9D87', modelo_veiculo: 'VW T-Cross 2023', tipo_seguro: 'Auto', vigencia: '', status_cotacao: 'Recusada' }, stage: 6, assigned: 'sdr', estimatedValue: 0, lossReason: 'Cotação mais cara que a concorrência', createdDaysAgo: 5 },
  { key: 'x-zen-sandra', brand: 'zen-seguros', name: 'Sandra Belmonte', phone: '5511965433092', email: 'sandra.belmonte@email.com', tags: ['Novo lead'], custom: { cpf: '', placa: '', modelo_veiculo: '', tipo_seguro: 'Residencial', vigencia: '', status_cotacao: 'Em análise' }, stage: 0, assigned: 'sdr', estimatedValue: 3200, createdDaysAgo: 1 },

  { key: 'x-go-bruno', brand: '21-go', name: 'Bruno e Carla Studio', phone: '5511954324090', email: 'contato@brunoecarla.com.br', tags: ['Cliente', 'Go Pro'], custom: { plano: 'Go Pro', proposta: 'R$ 1.890/mês', status_comercial: 'Fechado', unidades: 2 }, stage: 5, assigned: 'sdr', estimatedValue: 22680, createdDaysAgo: 6 },
  { key: 'x-go-ponto', brand: '21-go', name: 'Mecânica Ponto Certo', phone: '5511954324091', tags: ['Perdido'], custom: { plano: 'Go Start', proposta: 'R$ 497/mês', status_comercial: 'Diagnóstico', unidades: 1 }, stage: 6, assigned: 'sdr', estimatedValue: 0, lossReason: 'Optou por solução gratuita', createdDaysAgo: 4 },
  { key: 'x-go-bemviver', brand: '21-go', name: 'Clínica Bem Viver', phone: '5511954324092', email: 'recepcao@bemviver.com.br', tags: ['Go Pro', 'Triagem IA'], custom: { plano: 'Go Pro', proposta: '', status_comercial: 'Lead', unidades: 3 }, stage: 1, assigned: 'sdr', estimatedValue: 2388, createdDaysAgo: 1 },
];

// ── Tarefas / follow-ups ─────────────────────────────────────────────────────
const TASKS = [
  { key: 'task-ana-call', conv: 'cefas-ana', title: 'Ligar para apresentar proposta anual', due: hoursFromNow(18), completed: false },
  { key: 'task-bruno-follow', conv: 'cefas-bruno', title: 'Follow-up da proposta Essencial', due: hoursFromNow(46), completed: false },
  { key: 'task-camila-sap', conv: 'cefas-camila', title: 'Validar integração SAP com produto', due: hoursFromNow(-3), completed: true },
  { key: 'task-fer-confirm', conv: 'imo-fernanda', title: 'Confirmar visita ao apartamento de Moema', due: hoursFromNow(20), completed: false },
  { key: 'task-helena-visit', conv: 'imo-helena', title: 'Confirmar visita na cobertura de Vila Madalena', due: hoursFromNow(44), completed: false },
  { key: 'task-gabriel-options', conv: 'imo-gabriel', title: 'Selecionar opções de aluguel pet friendly', due: hoursFromNow(26), completed: false },
  { key: 'task-kleber-return', conv: 'zen-kleber', title: 'Retornar cotação com carro reserva de 30 dias', due: hoursFromNow(8), completed: false },
  { key: 'task-larissa-urgent', conv: 'zen-larissa', title: 'Priorizar cotação residencial urgente', due: hoursFromNow(4), completed: false },
  { key: 'task-marcio-claim', conv: 'zen-marcio', title: 'Acompanhar abertura do sinistro #ZN-48213', due: hoursFromNow(3), completed: false },
  { key: 'task-tiago-integration', conv: 'go-tiago', title: 'Validar integração de agendamento com produto', due: hoursFromNow(24), completed: false },
  { key: 'task-xenia-approval', conv: 'go-xenia', title: 'Confirmar aprovação da condição especial', due: hoursFromNow(12), completed: false },
  { key: 'task-vanessa-migration', conv: 'go-vanessa', title: 'Mapear migração de históricos das 9 lojas', due: hoursFromNow(50), completed: false },
];

async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

    await client.query('BEGIN');
    await client.query(`
      TRUNCATE TABLE audit_logs, lead_events, quick_replies, tasks, messages, conversations, leads,
        contacts, pipeline_stages, pipelines, channels, user_brands, refresh_tokens, brands, users
      CASCADE
    `);

    // ── Usuários ─────────────────────────────────────────────────────────────
    for (const user of USERS) {
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6)`,
        [id(`user:${user.key}`), user.name, user.email, passwordHash, user.role, minutesAgo(60 * 24 * 30)],
      );
    }

    // ── Marcas + funil + etapas + respostas rápidas ──────────────────────────
    for (const [brandIndex, brand] of BRANDS.entries()) {
      const brandId = id(`brand:${brand.slug}`);
      // created_at escalonado garante a ordem oficial das colunas: Cefas, Imobiliária, Zen Seguros, 21 Go.
      const brandCreatedAt = minutesAgo(60 * 24 * 20 - brandIndex * 7);
      await client.query(
        `INSERT INTO brands (id, name, slug, theme_config, custom_fields_schema, ai_config, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, TRUE, $7, $7)`,
        [
          brandId,
          brand.name,
          brand.slug,
          JSON.stringify(brand.theme),
          JSON.stringify(brand.customFields),
          JSON.stringify(brand.aiConfig),
          brandCreatedAt,
        ],
      );

      const pipelineId = id(`pipeline:${brand.slug}`);
      await client.query(
        `INSERT INTO pipelines (id, brand_id, name, is_default, created_at, updated_at)
         VALUES ($1, $2, $3, TRUE, $4, $4)`,
        [pipelineId, brandId, brand.pipelineName, minutesAgo(60 * 24 * 20)],
      );

      for (const [index, stage] of STAGES.entries()) {
        await client.query(
          `INSERT INTO pipeline_stages (id, pipeline_id, brand_id, name, position, color, is_won, is_lost, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            id(`stage:${brand.slug}:${index}`),
            pipelineId,
            brandId,
            stage.name,
            index,
            stage.color,
            stage.isWon,
            stage.isLost,
            minutesAgo(60 * 24 * 20),
          ],
        );
      }

      for (const reply of QUICK_REPLIES[brand.slug] ?? []) {
        await client.query(
          `INSERT INTO quick_replies (id, brand_id, shortcut, content, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5)`,
          [id(`quick:${brand.slug}:${reply.shortcut}`), brandId, reply.shortcut, reply.content, minutesAgo(60 * 24 * 20)],
        );
      }
    }

    // ── Vínculo usuários × marcas (após as marcas existirem) ─────────────────
    for (const user of USERS) {
      for (const slug of user.brands) {
        await client.query(`INSERT INTO user_brands (user_id, brand_id) VALUES ($1, $2)`, [
          id(`user:${user.key}`),
          id(`brand:${slug}`),
        ]);
      }
    }

    // ── Canais ───────────────────────────────────────────────────────────────
    for (const [index, channel] of CHANNELS.entries()) {
      const metadata: Record<string, unknown> = {
        sandbox: true,
        lastSyncAt: minutesAgo(index * 7 + 2).toISOString(),
        ...(channel.status === 'CONNECTING' ? { note: 'Aguardando leitura do QR Code de pareamento.' } : {}),
      };
      await client.query(
        `INSERT INTO channels (id, brand_id, name, provider, phone_number, external_instance_id, external_phone_number_id,
                               status, webhook_secret, metadata, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $11)`,
        [
          id(`channel:${channel.key}`),
          id(`brand:${channel.brand}`),
          channel.name,
          channel.provider,
          channel.phone,
          channel.key,
          channel.phoneNumberId,
          channel.status,
          `whsec_${channel.key.replace(/-/g, '_')}_demo`,
          JSON.stringify(metadata),
          minutesAgo(60 * 24 * 20),
        ],
      );
    }

    let auditOffset = 0;
    const addAudit = async (input: {
      brandSlug?: string;
      userKey?: string;
      action: string;
      entityType: string;
      entityId?: string;
      payload?: Record<string, unknown>;
      at: Date;
      ip?: string;
    }) => {
      auditOffset += 1;
      await client.query(
        `INSERT INTO audit_logs (brand_id, user_id, action, entity_type, entity_id, payload, ip, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [
          input.brandSlug ? id(`brand:${input.brandSlug}`) : null,
          input.userKey ? id(`user:${input.userKey}`) : null,
          input.action,
          input.entityType,
          input.entityId ?? null,
          JSON.stringify(input.payload ?? {}),
          input.ip ?? `191.36.14.${20 + auditOffset}`,
          input.at,
        ],
      );
    };

    for (const brand of BRANDS) {
      await addAudit({
        brandSlug: brand.slug,
        userKey: 'admin',
        action: 'BRAND_CREATED',
        entityType: 'brand',
        entityId: id(`brand:${brand.slug}`),
        payload: { name: brand.name, slug: brand.slug, theme: brand.theme },
        at: minutesAgo(60 * 24 * 20 - BRANDS.indexOf(brand) * 3),
      });
    }
    for (const brand of BRANDS) {
      await addAudit({
        brandSlug: brand.slug,
        userKey: 'admin',
        action: 'AI_CONFIG_UPDATED',
        entityType: 'brand',
        entityId: id(`brand:${brand.slug}`),
        payload: { mode: brand.aiConfig.mode, tone: brand.aiConfig.tone },
        at: minutesAgo(60 * 24 * 3 - BRANDS.indexOf(brand) * 11),
      });
    }
    await addAudit({
      brandSlug: 'zen-seguros',
      userKey: 'sdr',
      action: 'LEAD_UPDATED',
      entityType: 'lead',
      entityId: id('lead:zen-kleber'),
      payload: { fromStage: 'Qualificando', toStage: 'Proposta Enviada' },
      at: minutesAgo(1685),
    });
    await addAudit({
      brandSlug: 'imobiliaria',
      userKey: 'sdr',
      action: 'CONVERSATION_TRANSFERRED',
      entityType: 'conversation',
      entityId: id('conv:imo-fernanda'),
      payload: { assignedUserId: id('user:sdr') },
      at: minutesAgo(1580),
    });
    await addAudit({
      brandSlug: '21-go',
      userKey: 'admin',
      action: 'CHANNEL_STATUS_UPDATED',
      entityType: 'channel',
      entityId: id('channel:go-expansao'),
      payload: { from: 'DISCONNECTED', to: 'CONNECTING', channel: '21 Go · Expansão' },
      at: minutesAgo(90),
    });
    await addAudit({
      brandSlug: 'zen-seguros',
      userKey: 'agent',
      action: 'MESSAGE_SENT',
      entityType: 'conversation',
      entityId: id('conv:zen-marcio'),
      payload: { simulated: true, provider: 'META_CLOUD_SANDBOX' },
      at: minutesAgo(1800),
    });
    await addAudit({
      brandSlug: 'cefas',
      userKey: 'gestor',
      action: 'AUTH_LOGIN',
      entityType: 'user',
      entityId: id('user:gestor'),
      payload: { role: 'MANAGER' },
      at: minutesAgo(320),
    });

    const leadIdByKey = new Map<string, { id: string; brandId: string; contactId: string; createdAt: Date; stage: number }>();

    const insertEvent = async (input: {
      brandId: string;
      leadId: string;
      conversationId?: string | null;
      userKey?: string | null;
      eventType: string;
      description: string;
      payload?: Record<string, unknown>;
      at: Date;
    }) => {
      await client.query(
        `INSERT INTO lead_events (brand_id, lead_id, conversation_id, user_id, event_type, description, payload, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
        [
          input.brandId,
          input.leadId,
          input.conversationId ?? null,
          input.userKey ? id(`user:${input.userKey}`) : null,
          input.eventType,
          input.description,
          JSON.stringify(input.payload ?? {}),
          input.at,
        ],
      );
    };

    // ── Conversas, contatos, leads e mensagens ───────────────────────────────
    for (const conv of CONVERSATIONS) {
      const brandId = id(`brand:${conv.brand}`);
      const channelId = id(`channel:${conv.channel}`);
      const contactId = id(`contact:${conv.key}`);
      const leadId = id(`lead:${conv.key}`);
      const conversationId = id(`conv:${conv.key}`);
      const pipelineId = id(`pipeline:${conv.brand}`);
      const stageId = id(`stage:${conv.brand}:${conv.stage}`);
      const assignedUserId = conv.assigned ? id(`user:${conv.assigned}`) : null;

      const sortedMessages = [...conv.messages].sort((a, b) => b.ago - a.ago);
      const oldestAgo = sortedMessages[0]?.ago ?? 60;
      const newestAgo = sortedMessages[sortedMessages.length - 1]?.ago ?? 0;
      const createdAt = minutesAgo(oldestAgo + 20);
      const lastMessageAt = minutesAgo(newestAgo);

      await client.query(
        `INSERT INTO contacts (id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $9)`,
        [
          contactId,
          brandId,
          conv.name,
          conv.phone,
          conv.email ?? null,
          conv.document ?? null,
          JSON.stringify(conv.custom),
          conv.tags,
          createdAt,
        ],
      );

      await client.query(
        `INSERT INTO leads (id, brand_id, contact_id, pipeline_id, stage_id, assigned_user_id, partner_user_id,
                            source_channel_id, estimated_value, loss_reason, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, 'OPEN', $10, $10)`,
        [
          leadId,
          brandId,
          contactId,
          pipelineId,
          stageId,
          assignedUserId,
          conv.partner ? id('user:partner') : null,
          channelId,
          0,
          createdAt,
        ],
      );

      await client.query(
        `INSERT INTO conversations (id, brand_id, channel_id, contact_id, lead_id, assigned_user_id, status,
                                    unread_count, ai_mode, last_message_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $10)`,
        [
          conversationId,
          brandId,
          channelId,
          contactId,
          leadId,
          assignedUserId,
          conv.status,
          conv.unread,
          conv.aiMode,
          lastMessageAt,
          createdAt,
        ],
      );

      leadIdByKey.set(conv.key, { id: leadId, brandId, contactId, createdAt, stage: conv.stage });

      const channelName = CHANNELS.find((channel) => channel.key === conv.channel)?.name ?? 'WhatsApp';
      await insertEvent({
        brandId,
        leadId,
        conversationId,
        eventType: 'LEAD_CREATED',
        description: conv.partner
          ? `Lead indicado pelo parceiro Carlos Mendes via ${channelName}`
          : `Lead criado automaticamente via ${channelName}`,
        payload: { channelId, source: conv.partner ? 'partner' : 'whatsapp' },
        at: createdAt,
      });

      // Progressão de etapas até a etapa atual
      const lastStageEvent = Math.min(conv.stage, 4);
      for (let step = 1; step <= lastStageEvent; step += 1) {
        const targetStage = STAGES[step];
        const eventAt = new Date(createdAt.getTime() + step * 45 * 60_000);
        await insertEvent({
          brandId,
          leadId,
          conversationId,
          userKey: step >= 3 ? conv.assigned : null,
          eventType: 'STAGE_CHANGED',
          description:
            step === 2
              ? `Lead qualificado na etapa "${targetStage.name}"`
              : `Etapa alterada de "${STAGES[step - 1].name}" para "${targetStage.name}"`,
          payload: { fromStage: STAGES[step - 1].name, toStage: targetStage.name },
          at: eventAt > new Date() ? minutesAgo(5) : eventAt,
        });
      }

      let firstContactHandled = false;
      let firstUserHandled = false;

      for (const [index, message] of sortedMessages.entries()) {
        const messageAt = minutesAgo(message.ago);
        const senderType: MessageSenderType =
          message.from === 'contact' ? 'CONTACT' : message.from === 'ai' ? 'AI' : 'USER';
        const senderUserId =
          message.from === 'user' || message.from === 'note'
            ? id(`user:${message.user ?? conv.assigned ?? 'sdr'}`)
            : null;
        const isInternalNote = message.from === 'note';
        const messageType: MessageType = message.type ?? 'TEXT';
        const status: MessageStatus = isInternalNote
          ? 'LOCAL'
          : senderType === 'CONTACT'
            ? 'RECEIVED'
            : 'SENT';
        const externalMessageId = isInternalNote ? null : `seed:${conv.key}:${index + 1}`;

        await client.query(
          `INSERT INTO messages (conversation_id, brand_id, external_message_id, sender_type, sender_user_id,
                                 message_type, body, media_url, is_internal_note, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            conversationId,
            brandId,
            externalMessageId,
            senderType,
            senderUserId,
            messageType,
            message.text,
            message.mediaUrl ?? null,
            isInternalNote,
            status,
            messageAt,
          ],
        );

        if (message.from === 'contact' && !firstContactHandled) {
          firstContactHandled = true;
          await insertEvent({
            brandId,
            leadId,
            conversationId,
            eventType: 'MESSAGE_RECEIVED',
            description: `Mensagem recebida de ${conv.name}: ${message.text.slice(0, 96)}${message.text.length > 96 ? '...' : ''}`,
            payload: { channelId },
            at: messageAt,
          });
        }
        if (message.from === 'user' && !firstUserHandled) {
          firstUserHandled = true;
          await insertEvent({
            brandId,
            leadId,
            conversationId,
            userKey: message.user ?? conv.assigned,
            eventType: 'MESSAGE_SENT',
            description: `Mensagem enviada: ${message.text.slice(0, 96)}${message.text.length > 96 ? '...' : ''}`,
            payload: { channelId },
            at: messageAt,
          });
        }
        if (isInternalNote) {
          await insertEvent({
            brandId,
            leadId,
            conversationId,
            userKey: message.user ?? conv.assigned ?? 'sdr',
            eventType: 'NOTE_ADDED',
            description: `Nota interna adicionada: ${message.text.slice(0, 96)}${message.text.length > 96 ? '...' : ''}`,
            at: messageAt,
          });
        }
      }
    }

    // ── Leads extras (sem conversa) ──────────────────────────────────────────
    for (const lead of EXTRA_LEADS) {
      const brandId = id(`brand:${lead.brand}`);
      const pipelineId = id(`pipeline:${lead.brand}`);
      const stageId = id(`stage:${lead.brand}:${lead.stage}`);
      const contactId = id(`contact:${lead.key}`);
      const leadId = id(`lead:${lead.key}`);
      const createdAt = minutesAgo(lead.createdDaysAgo * 24 * 60 + 120);
      const status = lead.stage === 5 ? 'WON' : lead.stage === 6 ? 'LOST' : 'OPEN';

      await client.query(
        `INSERT INTO contacts (id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NULL, $6::jsonb, $7, $8, $8)`,
        [
          contactId,
          brandId,
          lead.name,
          lead.phone,
          lead.email ?? null,
          JSON.stringify(lead.custom),
          lead.tags,
          createdAt,
        ],
      );

      await client.query(
        `INSERT INTO leads (id, brand_id, contact_id, pipeline_id, stage_id, assigned_user_id, partner_user_id,
                            source_channel_id, estimated_value, loss_reason, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, $10, $11, $11)`,
        [
          leadId,
          brandId,
          contactId,
          pipelineId,
          stageId,
          lead.assigned ? id(`user:${lead.assigned}`) : null,
          lead.partner ? id('user:partner') : null,
          lead.estimatedValue,
          lead.lossReason ?? null,
          status,
          createdAt,
        ],
      );
      leadIdByKey.set(lead.key, { id: leadId, brandId, contactId, createdAt, stage: lead.stage });

      await insertEvent({
        brandId,
        leadId,
        eventType: 'LEAD_CREATED',
        description: lead.partner
          ? 'Lead indicado pelo parceiro Carlos Mendes'
          : 'Lead cadastrado manualmente pela equipe comercial',
        payload: { source: lead.partner ? 'partner' : 'manual' },
        at: createdAt,
      });

      if (lead.stage === 5) {
        await insertEvent({
          brandId,
          leadId,
          userKey: lead.assigned ?? 'sdr',
          eventType: 'LEAD_WON',
          description: `Lead convertido em Ganho (${STAGES[5].name})`,
          payload: { estimatedValue: lead.estimatedValue },
          at: new Date(createdAt.getTime() + 24 * 60 * 60_000),
        });
      } else if (lead.stage === 6) {
        await insertEvent({
          brandId,
          leadId,
          userKey: lead.assigned ?? 'sdr',
          eventType: 'LEAD_LOST',
          description: `Lead marcado como perdido (${STAGES[6].name}): ${lead.lossReason}`,
          payload: { lossReason: lead.lossReason },
          at: new Date(createdAt.getTime() + 12 * 60 * 60_000),
        });
      } else if (lead.stage > 0) {
        await insertEvent({
          brandId,
          leadId,
          userKey: lead.assigned ?? 'sdr',
          eventType: 'STAGE_CHANGED',
          description: `Etapa alterada para "${STAGES[lead.stage].name}"`,
          payload: { toStage: STAGES[lead.stage].name },
          at: new Date(createdAt.getTime() + 35 * 60_000),
        });
      }

      if (lead.stage === 4) {
        await addAudit({
          brandSlug: lead.brand,
          userKey: lead.assigned ?? 'sdr',
          action: 'LEAD_UPDATED',
          entityType: 'lead',
          entityId: leadId,
          payload: { toStage: STAGES[lead.stage].name, estimatedValue: lead.estimatedValue },
          at: new Date(createdAt.getTime() + 40 * 60_000),
        });
      }
    }

    // ── Tarefas e eventos de follow-up ───────────────────────────────────────
    for (const task of TASKS) {
      const lead = leadIdByKey.get(task.conv);
      if (!lead) continue;
      const taskId = id(`task:${task.key}`);
      const createdAt = minutesAgo(60 * 3);
      const completedAt = task.completed ? minutesAgo(80) : null;
      const assigneeKey = task.completed ? 'sdr' : (CONVERSATIONS.find((item) => item.key === task.conv)?.assigned ?? 'sdr');

      await client.query(
        `INSERT INTO tasks (id, brand_id, lead_id, assigned_user_id, title, due_at, completed_at, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
        [
          taskId,
          lead.brandId,
          lead.id,
          id(`user:${assigneeKey}`),
          task.title,
          task.due,
          completedAt,
          id('user:sdr'),
          createdAt,
        ],
      );

      await insertEvent({
        brandId: lead.brandId,
        leadId: lead.id,
        conversationId: id(`conv:${task.conv}`),
        userKey: 'sdr',
        eventType: 'TASK_CREATED',
        description: `Follow-up agendado: ${task.title}`,
        payload: { taskId, dueAt: task.due.toISOString() },
        at: createdAt,
      });

      if (task.completed) {
        await insertEvent({
          brandId: lead.brandId,
          leadId: lead.id,
          conversationId: id(`conv:${task.conv}`),
          userKey: 'sdr',
          eventType: 'TASK_COMPLETED',
          description: `Follow-up concluído: ${task.title}`,
          payload: { taskId },
          at: completedAt as Date,
        });
      }
    }

    await client.query('COMMIT');

    const counts = await client.query<{ brand_count: string; conv_count: string; msg_count: string; lead_count: string }>(`
      SELECT (SELECT COUNT(*) FROM brands)::text AS brand_count,
             (SELECT COUNT(*) FROM conversations)::text AS conv_count,
             (SELECT COUNT(*) FROM messages)::text AS msg_count,
             (SELECT COUNT(*) FROM leads)::text AS lead_count
    `);
    const summary = counts.rows[0];
    logger.info('Seed do Orbe CRM concluído', {
      brands: Number(summary.brand_count),
      conversations: Number(summary.conv_count),
      messages: Number(summary.msg_count),
      leads: Number(summary.lead_count),
      demoPassword: DEMO_PASSWORD,
    });
    // eslint-disable-next-line no-console
    console.log(`\n  ✦ Orbe CRM pronto para uso!\n  Marcas: ${summary.brand_count} · Leads: ${summary.lead_count} · Conversas: ${summary.conv_count} · Mensagens: ${summary.msg_count}\n  Login demo: admin@orbe.crm | gestor@orbe.crm | sdr@orbe.crm | atendente@orbe.crm | parceiro@orbe.crm\n  Senha: ${DEMO_PASSWORD}\n`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    logger.error('Falha ao executar seed', { error });
    throw error;
  } finally {
    client.release();
  }
}

seed()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error('Seed abortado', { error });
    await closePool().catch(() => undefined);
    process.exit(1);
  });
