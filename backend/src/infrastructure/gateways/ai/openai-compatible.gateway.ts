import { env } from '../../../config/env';
import type {
  AiCompletionInput,
  AiCompletionResult,
  AiGateway,
} from '../../../domain/gateways/ai.gateway';
import { logger } from '../../logging/logger';

/** Integração opcional com qualquer provedor compatível com OpenAI (OpenAI, Groq, OpenRouter, Ollama...). */
export class OpenAiCompatibleGateway implements AiGateway {
  isConfigured(): boolean {
    return Boolean(env.AI_API_KEY);
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult | null> {
    if (!env.AI_API_KEY) return null;

    const base = env.AI_BASE_URL.replace(/\/$/, '');
    try {
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.AI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: env.AI_MODEL,
          temperature: 0.35,
          max_tokens: 450,
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: input.userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (!response.ok) {
        logger.warn('Provedor de IA retornou erro', { status: response.status });
        return null;
      }

      const payload = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = payload.choices?.[0]?.message?.content?.trim();
      if (!text) return null;
      return { text, model: payload.model ?? env.AI_MODEL };
    } catch (error) {
      logger.warn('Falha ao consultar provedor de IA; usando playbook local', { error });
      return null;
    }
  }
}
