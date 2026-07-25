// AI-scoring limits, shared between the client and the route. A separate
// module because lib/ai.ts pulls in groq-sdk, which must not be imported into
// the client bundle.
//
// Values tuned for Groq's free-tier 8000 tokens/min:
// 12 jobs × (500-char description + metadata) + profile ≈ 3.1k input
// tokens, plus the response budget — ~5.8k total. See the TPM comment
// in lib/ai.ts.
export const MAX_AI_JOBS = 12;
export const MAX_AI_DESC_LEN = 500;
