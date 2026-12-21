import {
  type ArgumentMetadata,
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';

/**
 * Global: a route param with a null byte answers 400. Postgres text can't hold
 * one, so looking it up would fail with a 500 (error 22021). Query strings and
 * bodies are checked in their Zod contracts.
 */
@Injectable()
export class NoNullBytePipe implements PipeTransform {
  transform(value: unknown, { type }: ArgumentMetadata): unknown {
    if (type !== 'param') return value;
    // @Param('id') gives one string, @Param() all of them
    const params =
      typeof value === 'object' && value !== null
        ? Object.values(value)
        : [value];
    if (
      params.some((param) => typeof param === 'string' && param.includes('\0'))
    ) {
      throw new BadRequestException(
        'Route parameters must not contain a null byte',
      );
    }
    return value;
  }
}
