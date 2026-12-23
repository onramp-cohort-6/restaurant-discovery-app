// Postgres text can't hold a null byte: the query would fail with a 500. Add
// .refine(noNullByte, NO_NULL_BYTE) to any free text that reaches the database.
export const noNullByte = (value: string) => !value.includes('\0');
export const NO_NULL_BYTE = 'Must not contain a null byte';
