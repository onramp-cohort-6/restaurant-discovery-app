export const EMBEDDINGS_QUEUE = 'embeddings';

export const EMBEDDINGS_JOBS = {
  EMBED_BRANCH: 'embed-branch',
};

export interface EmbedBranchJobData {
  branchId: string;
  restaurantId: string;
}
