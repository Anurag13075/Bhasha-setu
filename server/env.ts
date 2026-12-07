/**
 * Resolves the server-side Gemini API key across AI Studio, Node, and Vercel deployments.
 * Supports GEMINI_API_KEY (primary) as well as GOOGLE_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY.
 */
export function getGeminiApiKey(): string {
  const raw =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    '';
  return raw.trim();
}
