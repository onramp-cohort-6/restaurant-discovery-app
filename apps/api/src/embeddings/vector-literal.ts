/** pgvector's text format, to pass as a parameter and cast with ::vector */
export function toVectorLiteral(vector: number[]): string {
  if (!vector.every(Number.isFinite)) {
    throw new Error('A vector can only hold finite numbers.');
  }
  return `[${vector.join(',')}]`;
}
