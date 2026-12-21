export interface AiCompletionInput {
  systemPrompt: string;
  userPrompt: string;
}

export interface AiCompletionResult {
  text: string;
  model: string;
}

export interface AiGateway {
  isConfigured(): boolean;
  complete(input: AiCompletionInput): Promise<AiCompletionResult | null>;
}
