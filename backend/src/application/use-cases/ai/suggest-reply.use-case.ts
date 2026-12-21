import type { AccessContext } from '../../../domain/entities/identity';
import { ConflictError, NotFoundError } from '../../../domain/errors/domain-error';
import type { ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { AiGateway } from '../../../domain/gateways/ai.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export interface ReplySuggestion {
  suggestion: string;
  source: 'AI' | 'PLAYBOOK';
  model: string;
  handoffRecommended: boolean;
  generatedAt: Date;
}

const HANDOFF_KEYWORDS = [
  'cancelar',
  'cancelamento',
  'reclamação',
  'reclamacao',
  'procon',
  'advogado',
  'processo',
  'sinistro',
  'urgente',
  'falar com humano',
  'atendente',
];

const QUALIFICATION_QUESTION: Record<string, string> = {
  'zen-seguros':
    'Para adiantar sua cotação de seguro, me confirma três coisinhas: modelo e ano do veículo, placa e o CEP de circulação?',
  imobiliaria:
    'Para eu separar as melhores opções, me conta: você procura compra ou aluguel, qual bairro e qual faixa de investimento?',
  cefas:
    'Para indicar o plano ideal da Cefas, qual é o tamanho da sua equipe hoje e o que você mais precisa resolver?',
  '21-go':
    'Para te mostrar o plano da 21 Go que faz mais sentido, quantos atendimentos vocês fazem por mês hoje?',
};

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

function playbookSuggestion(input: {
  brandName: string;
  brandSlug: string;
  stageName: string | null;
  contactName: string;
}): ReplySuggestion {
  const name = firstName(input.contactName);
  const stage = input.stageName ?? 'Novo Lead';
  let suggestion: string;

  if (stage === 'Proposta Enviada') {
    suggestion = `Oi, ${name}! Passando para saber se ficou alguma dúvida sobre a proposta que enviei. Posso te ajudar com algum ponto específico?`;
  } else if (stage === 'Negociação') {
    suggestion = `Oi, ${name}! Consegui avaliar uma condição especial para fecharmos essa semana. Podemos avançar com a sua proposta hoje?`;
  } else if (stage === 'Ganho') {
    suggestion = `Oi, ${name}! Que ótima notícia! Já estou alinhando os próximos passos com a equipe da ${input.brandName} e te retorno em seguida com tudo certinho.`;
  } else {
    const question =
      QUALIFICATION_QUESTION[input.brandSlug] ??
      'Para te ajudar de forma mais assertiva, pode me contar um pouco mais sobre o que você precisa?';
    suggestion = `Olá, ${name}! Aqui é da equipe ${input.brandName}. ${question}`;
  }

  return {
    suggestion,
    source: 'PLAYBOOK',
    model: 'playbook-da-marca',
    handoffRecommended: false,
    generatedAt: new Date(),
  };
}

export class SuggestReplyUseCase {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly aiGateway: AiGateway,
  ) {}

  async execute(ctx: AccessContext, conversationId: string): Promise<ReplySuggestion> {
    const conversation = await this.conversationRepository.findDetailById(conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    assertBrandInternalAccess(ctx, conversation.brandId);

    const aiConfig = conversation.brand.aiConfig;
    if (aiConfig.mode === 'OFF') {
      throw new ConflictError('O copiloto está desligado para esta marca. Ative o modo Copiloto nas configurações de IA.');
    }

    const messages = (await this.conversationRepository.listMessages(conversation.id, conversation.brandId))
      .filter((message) => !message.isInternalNote)
      .slice(-12);

    const contactMessages = messages.filter((message) => message.senderType === 'CONTACT');
    const lastContactText = contactMessages[contactMessages.length - 1]?.body ?? '';
    const normalized = lastContactText.toLowerCase();
    const handoffRecommended = HANDOFF_KEYWORDS.some((keyword) => normalized.includes(keyword));

    if (handoffRecommended) {
      return {
        suggestion:
          'Sinto muito por isso. Entendo a sua urgência e quero resolver da melhor forma. Já estou chamando um especialista humano da nossa equipe para assumir este atendimento agora.',
        source: 'PLAYBOOK',
        model: 'guardrail-de-handoff',
        handoffRecommended: true,
        generatedAt: new Date(),
      };
    }

    if (!contactMessages.length) {
      return playbookSuggestion({
        brandName: conversation.brand.name,
        brandSlug: conversation.brand.slug,
        stageName: conversation.stage?.name ?? null,
        contactName: conversation.contact.name,
      });
    }

    if (this.aiGateway.isConfigured()) {
      const transcript = messages
        .map((message) => {
          const who =
            message.senderType === 'CONTACT'
              ? conversation.contact.name
              : message.senderType === 'AI'
                ? 'Copiloto IA'
                : 'Equipe';
          return `${who}: ${message.body}`;
        })
        .join('\n');

      const systemPrompt = [
        `Você é o copiloto comercial da marca ${conversation.brand.name} dentro do CRM Orbe.`,
        `Tom de voz: ${aiConfig.tone}. Responda sempre em português do Brasil.`,
        'Regra de isolamento absoluto: fale somente sobre esta marca e nunca cite outras marcas, clientes ou produtos.',
        'Nunca prometa condições que não estejam na base de conhecimento. Se faltar informação, faça uma pergunta objetiva.',
        'Entregue apenas o texto da próxima mensagem para o cliente, sem aspas, sem rótulos e com no máximo 600 caracteres.',
        aiConfig.systemPrompt ? `Prompt da marca:\n${aiConfig.systemPrompt}` : '',
        aiConfig.knowledgeBase ? `Base de conhecimento da marca:\n${aiConfig.knowledgeBase}` : '',
        aiConfig.handoffRules ? `Regras de handoff humano:\n${aiConfig.handoffRules}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const userPrompt = [
        `Cliente: ${conversation.contact.name}`,
        `Etapa do funil: ${conversation.stage?.name ?? 'Sem etapa'}`,
        `Status do lead: ${conversation.lead?.status ?? 'OPEN'}`,
        `Histórico recente da conversa:\n${transcript}`,
        'Gere a próxima resposta ideal do atendente para este cliente.',
      ].join('\n');

      const completion = await this.aiGateway.complete({ systemPrompt, userPrompt });
      if (completion) {
        return {
          suggestion: completion.text.slice(0, 1400),
          source: 'AI',
          model: completion.model,
          handoffRecommended: false,
          generatedAt: new Date(),
        };
      }
    }

    // Sem chave de IA configurada, o copiloto usa o playbook isolado da marca.
    return playbookSuggestion({
      brandName: conversation.brand.name,
      brandSlug: conversation.brand.slug,
      stageName: conversation.stage?.name ?? null,
      contactName: conversation.contact.name,
    });
  }
}
