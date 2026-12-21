import { InternalServerErrorException } from '@nestjs/common';

/**
 * OpenAI refused the request itself (a text too long for the model, a bad
 * API key), so sending it again fails the same way. A queued job should turn
 * this into BullMQ's UnrecoverableError instead of retrying.
 */
export class AiRequestRejectedException extends InternalServerErrorException {
  constructor() {
    super("AI couldn't process this request.");
  }
}
