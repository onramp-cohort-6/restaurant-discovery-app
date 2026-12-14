import { Logger } from '@nestjs/common';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  NotFound,
  S3Client,
} from '@aws-sdk/client-s3';
import { attachmentDisposition, StorageService } from './storage.service';

describe('StorageService bucket setup on startup', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalBucket = process.env.S3_BUCKET;
  let send: jest.SpyInstance;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    process.env.S3_BUCKET = 'test-bucket';
    process.env.NODE_ENV = 'development';
    send = jest.spyOn(S3Client.prototype, 'send');
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.S3_BUCKET = originalBucket;
    jest.restoreAllMocks();
  });

  const commandsSent = () =>
    send.mock.calls.map(([command]: [unknown]) => command);

  it('does nothing in production, where infrastructure creates the bucket', async () => {
    process.env.NODE_ENV = 'production';

    await new StorageService().onModuleInit();

    expect(send).not.toHaveBeenCalled();
  });

  it('leaves an existing bucket alone', async () => {
    send.mockResolvedValue({});

    await new StorageService().onModuleInit();

    const commands = commandsSent();
    expect(commands).toHaveLength(1);
    expect(commands[0]).toBeInstanceOf(HeadBucketCommand);
    expect((commands[0] as HeadBucketCommand).input).toEqual({
      Bucket: 'test-bucket',
    });
  });

  it('creates the bucket when it is missing', async () => {
    send
      .mockRejectedValueOnce(
        new NotFound({ message: 'missing', $metadata: {} }),
      )
      .mockResolvedValueOnce({});

    await new StorageService().onModuleInit();

    const commands = commandsSent();
    expect(commands).toHaveLength(2);
    expect(commands[1]).toBeInstanceOf(CreateBucketCommand);
    expect((commands[1] as CreateBucketCommand).input).toEqual({
      Bucket: 'test-bucket',
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns but still lets the API start when storage is unreachable', async () => {
    send.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:9000'));

    await expect(new StorageService().onModuleInit()).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Could not set up bucket "test-bucket"'),
    );
    expect(commandsSent().some((c) => c instanceof CreateBucketCommand)).toBe(
      false,
    );
  });
});

describe('attachmentDisposition', () => {
  it('keeps plain ASCII names as they are', () => {
    expect(attachmentDisposition('report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    );
  });

  it('encodes UTF-8 names and gives an ASCII fallback', () => {
    expect(attachmentDisposition('café menu.pdf')).toBe(
      `attachment; filename="caf_ menu.pdf"; filename*=UTF-8''caf%C3%A9%20menu.pdf`,
    );
  });

  it('cannot be broken out of by quotes or backslashes', () => {
    expect(attachmentDisposition(`a"b\\c'(1).txt`)).toBe(
      `attachment; filename="a_b_c'(1).txt"; filename*=UTF-8''a%22b%5Cc%27%281%29.txt`,
    );
  });
});
