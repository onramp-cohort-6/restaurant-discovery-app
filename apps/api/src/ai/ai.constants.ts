// The vector columns and their HNSW indexes are built for exactly this model:
// changing it means a migration and re-embedding everything stored
export const EMBEDDING_MODEL = 'text-embedding-3-small';
export const EMBEDDING_DIMENSIONS = 1536;

// Turns text into structured data. The cheapest current model: these are small,
// focused tasks.
export const CHAT_MODEL = 'gpt-6-luna';

// Defaults for background jobs, which can wait. Three attempts of 15 seconds
// take about 45 seconds at worst: pass lower values when someone is
// waiting for the answer.
export const AI_TIMEOUT_MS = 15_000;
export const AI_MAX_RETRIES = 2;

// The OpenAI SDK client, or null when OPENAI_API_KEY is empty
export const OPENAI_CLIENT = 'OPENAI_CLIENT';
