import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env.js';

/** Single shared Claude client. Server-side only — the API key never leaves
 * this process, unlike the earlier client-side prototype. */
export const anthropic = new Anthropic({ apiKey: env.anthropicApiKey });

/**
 * 'quality': objection letters, case assessments, contract analysis and
 * drafting — where a mistake ends up in a legal document.
 * 'fast': intake, reading documents, the chat assistant and conversation
 * practice — high volume, well-bounded tasks.
 */
export type ModelTier = 'quality' | 'fast';

// The quality tier thinks before it answers (adaptive thinking is on by
// default on current Sonnet models), and those thinking tokens count
// towards max_tokens. This headroom keeps a letter from being cut off.
const QUALITY_THINKING_HEADROOM = 8000;
const MAX_NON_STREAMING_TOKENS = 16000;

/** Model, max_tokens and thinking settings for one request of a tier.
 * `maxTokens` is the size of the answer itself. */
export function modelParams(
  tier: ModelTier,
  maxTokens: number,
): Pick<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'max_tokens' | 'thinking'> {
  if (tier === 'quality') {
    return {
      model: env.anthropicModel,
      max_tokens: Math.min(maxTokens + QUALITY_THINKING_HEADROOM, MAX_NON_STREAMING_TOKENS),
    };
  }
  const model = env.anthropicModelFast;
  return {
    model,
    max_tokens: maxTokens,
    // Haiku accepts thinking switched off, which keeps these calls quick and
    // cheap. Other models may reject it, so it is only sent to Haiku.
    ...(model.startsWith('claude-haiku') ? { thinking: { type: 'disabled' as const } } : {}),
  };
}

/** Builds a correctly-typed vision content block for either an image or a
 * PDF, so callers don't have to fight the SDK's discriminated union. */
export function buildDocumentContentBlock(
  mimeType: string,
  base64: string,
): Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam {
  if (mimeType === 'application/pdf') {
    return {
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: base64 },
    };
  }
  const imageMediaType = (
    ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mimeType)
      ? mimeType
      : 'image/jpeg'
  ) as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  return {
    type: 'image',
    source: { type: 'base64', media_type: imageMediaType, data: base64 },
  };
}

/**
 * Calls Claude and parses the reply as JSON matching `T`. We ask for JSON in
 * the prompt and parse manually rather than relying on a provider-specific
 * structured-output parameter — that keeps this working across SDK/model
 * versions without a hard dependency on one exact feature flag.
 */
export async function callClaudeJSON<T>(params: {
  system: string;
  content: Anthropic.MessageParam['content'];
  tier: ModelTier;
  maxTokens?: number;
}): Promise<T> {
  const response = await anthropic.messages.create({
    ...modelParams(params.tier, params.maxTokens ?? 800),
    system: `${params.system}\n\nAntwoord UITSLUITEND met geldige JSON, zonder markdown-codeblok en zonder extra tekst.`,
    messages: [{ role: 'user', content: params.content }],
  });
  const textBlock = response.content.find(
    (block): block is Anthropic.TextBlock => block.type === 'text',
  );
  if (response.stop_reason === 'refusal') throw new Error('model_refused');
  // Cut-off JSON would fail to parse anyway; say why.
  if (response.stop_reason === 'max_tokens') throw new Error('model_output_truncated');
  if (!textBlock) throw new Error('no_model_text_response');
  const cleaned = textBlock.text.trim().replace(/^```json\s*/i, '').replace(/```$/, '');
  return JSON.parse(cleaned) as T;
}
