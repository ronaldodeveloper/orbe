export type AiMode = 'AUTO' | 'COPILOT' | 'OFF';

export interface BrandTheme {
  primary: string;
  secondary: string;
  soft?: string;
}

export type CustomFieldType = 'text' | 'textarea' | 'select' | 'date' | 'number';

export interface CustomFieldSchema {
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  placeholder?: string;
  required?: boolean;
}

export interface AiConfig {
  mode: AiMode;
  systemPrompt: string;
  knowledgeBase: string;
  handoffRules: string;
  tone: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  theme: BrandTheme;
  customFields: CustomFieldSchema[];
  aiConfig: AiConfig;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BrandRef {
  id: string;
  name: string;
  slug: string;
  theme: BrandTheme;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  mode: 'COPILOT',
  systemPrompt: '',
  knowledgeBase: '',
  handoffRules: '',
  tone: 'Consultivo',
};
