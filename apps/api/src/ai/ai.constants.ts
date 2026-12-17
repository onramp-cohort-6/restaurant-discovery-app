// The vector columns and their HNSW indexes are built for exactly this model:
// changing it means a migration and re-embedding everything stored
export const EMBEDDING_MODEL = 'text-embedding-3-small';
export const EMBEDDING_DIMENSIONS = 1536;

// The OpenAI SDK client, or null when OPENAI_API_KEY is empty
export const OPENAI_CLIENT = 'OPENAI_CLIENT';
