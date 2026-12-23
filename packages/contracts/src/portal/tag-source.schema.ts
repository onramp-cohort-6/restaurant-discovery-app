import { z } from 'zod';

// Where a branch's tag came from: the imported listing, the owner or a
// manager, review analysis (AI), or an admin
export const tagSourceSchema = z.enum(['IMPORT', 'OWNER', 'AI', 'ADMIN']);
export type TagSource = z.infer<typeof tagSourceSchema>;
