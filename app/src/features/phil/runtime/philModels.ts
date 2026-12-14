export type PhilModelProvider = 'google' | 'openrouter';

export interface PhilModelDefinition {
  id: string;
  label: string;
  provider: PhilModelProvider;
  helperText: string;
  badge: string;
}

export const PHIL_MODELS: PhilModelDefinition[] = [
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    provider: 'google',
    helperText: 'Balanced speed for everyday nonprofit work.',
    badge: 'Default',
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    provider: 'google',
    helperText: 'Stronger reasoning for planning, analysis, and writing.',
    badge: 'Deep',
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro (preview)',
    provider: 'google',
    helperText:
      'Latest frontier model for the hardest agentic and reasoning tasks. Preview pricing and limits apply — use for evaluation, not bulk volume.',
    badge: '3.1 · Preview',
  },
  {
    id: 'gemini-2.0-flash-lite',
    label: 'Gemini 2.0 Flash Lite',
    provider: 'google',
    helperText: 'Fastest option for quick drafting and iteration.',
    badge: 'Fast',
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    label: 'Claude Sonnet 4.5 (via OpenRouter)',
    provider: 'openrouter',
    helperText: 'Frontier performance for coding, writing, and deep agent actions.',
    badge: 'OpenRouter · Best',
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    label: 'Llama 3.3 70B (via OpenRouter)',
    provider: 'openrouter',
    helperText: 'Blazing fast, highly capable open model for daily tasks.',
    badge: 'OpenRouter · Fast',
  },
  {
    id: 'deepseek/deepseek-chat',
    label: 'DeepSeek V3 (via OpenRouter)',
    provider: 'openrouter',
    helperText: 'Highly intelligent reasoning model at extremely low cost.',
    badge: 'OpenRouter · Value',
  },
];

export const DEFAULT_PHIL_MODEL_ID = PHIL_MODELS[0].id;

export const getPhilModelById = (modelId?: string | null) =>
  PHIL_MODELS.find((model) => model.id === modelId) || PHIL_MODELS[0];
