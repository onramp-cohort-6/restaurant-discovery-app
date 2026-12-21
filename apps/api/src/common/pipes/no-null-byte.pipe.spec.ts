import { BadRequestException, type ArgumentMetadata } from '@nestjs/common';
import { NoNullBytePipe } from './no-null-byte.pipe';

describe('NoNullBytePipe', () => {
  const pipe = new NoNullBytePipe();
  const as = (type: ArgumentMetadata['type']): ArgumentMetadata => ({ type });

  it('passes a route param without a null byte', () => {
    expect(pipe.transform('a1b2', as('param'))).toBe('a1b2');
    expect(pipe.transform({ id: 'a1b2' }, as('param'))).toEqual({ id: 'a1b2' });
  });

  it('rejects a route param with a null byte', () => {
    expect(() => pipe.transform('a\0b', as('param'))).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform({ id: '\0' }, as('param'))).toThrow(
      BadRequestException,
    );
  });

  // Their Zod contracts check those
  it('leaves query strings, bodies and custom decorators alone', () => {
    for (const type of ['query', 'body', 'custom'] as const) {
      expect(pipe.transform('\0', as(type))).toBe('\0');
    }
  });
});
