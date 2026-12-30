/** Resolves the server-side Groq API key. */
export function getGroqApiKey(): string {
  return (process.env.GROQ_API_KEY || '').trim();
}
