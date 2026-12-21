import {
  DEFAULT_AI_CONFIG,
  type AiConfig,
  type AiMode,
  type BrandTheme,
  type CustomFieldSchema,
} from '../../domain/entities/brand';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const AI_MODES: AiMode[] = ['AUTO', 'COPILOT', 'OFF'];

export function safeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value.toUpperCase() : fallback;
}

export function normalizeTheme(input: unknown): BrandTheme {
  const raw = (input ?? {}) as Record<string, unknown>;
  const theme: BrandTheme = {
    primary: safeColor(raw.primary, '#6366F1'),
    secondary: safeColor(raw.secondary, '#818CF8'),
  };
  if (typeof raw.soft === 'string' && raw.soft.trim().length > 0) {
    theme.soft = raw.soft;
  }
  return theme;
}

export function normalizeAiConfig(input: unknown): AiConfig {
  const raw = (input ?? {}) as Record<string, unknown>;
  const mode = AI_MODES.includes(raw.mode as AiMode) ? (raw.mode as AiMode) : DEFAULT_AI_CONFIG.mode;
  return {
    mode,
    systemPrompt: typeof raw.systemPrompt === 'string' ? raw.systemPrompt : '',
    knowledgeBase: typeof raw.knowledgeBase === 'string' ? raw.knowledgeBase : '',
    handoffRules: typeof raw.handoffRules === 'string' ? raw.handoffRules : '',
    tone: typeof raw.tone === 'string' && raw.tone.trim() ? raw.tone : DEFAULT_AI_CONFIG.tone,
  };
}

export function normalizeCustomFields(input: unknown): CustomFieldSchema[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .filter((item) => typeof item.key === 'string' && typeof item.label === 'string')
    .map((item) => ({
      key: String(item.key),
      label: String(item.label),
      type: (['text', 'textarea', 'select', 'date', 'number'] as const).includes(
        item.type as CustomFieldSchema['type'],
      )
        ? (item.type as CustomFieldSchema['type'])
        : 'text',
      ...(Array.isArray(item.options) ? { options: item.options.map(String) } : {}),
      ...(typeof item.placeholder === 'string' ? { placeholder: item.placeholder } : {}),
      ...(item.required === true ? { required: true } : {}),
    }));
}

const SENSITIVE_KEYS = new Set([
  'access_token',
  'accessToken',
  'token',
  'api_key',
  'apiKey',
  'authorization',
  'webhook_secret',
  'webhookSecret',
]);

/** Remove qualquer credencial de provedor antes de devolver metadados ao frontend. */
export function sanitizeChannelMetadata(input: unknown): Record<string, unknown> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    safe[key] = value;
  }
  return safe;
}
