import {
  BadRequestException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { UPLOAD_LIMITS } from '@repo/contracts';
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

describe('StorageService.upload', () => {
  const restaurantId = '0b6f1c2e-6c3a-4f5e-9d2a-1a2b3c4d5e6f';
  const claimId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  const pdf = Buffer.from('%PDF-1.7 rest of the document');
  let send: jest.SpyInstance;
  let storage: StorageService;

  beforeEach(() => {
    send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValue({} as never);
    storage = new StorageService();
  });

  afterEach(() => jest.restoreAllMocks());

  const putSent = () =>
    send.mock.calls
      .map(([command]: [unknown]) => command)
      .filter((c): c is PutObjectCommand => c instanceof PutObjectCommand);

  it('stores the file under a key built from the owner, with its real type', async () => {
    const stored = await storage.upload(
      { kind: 'restaurantLogo', restaurantId },
      png,
    );

    expect(stored.key).toMatch(
      new RegExp(`^restaurants/${restaurantId}/logo/`),
    );
    expect(stored).toMatchObject({
      contentType: 'image/png',
      size: png.length,
    });
    const puts = putSent();
    expect(puts).toHaveLength(1);
    expect(puts[0]?.input).toMatchObject({
      Key: stored.key,
      ContentType: 'image/png',
    });
  });

  it('accepts a PDF for a claim document', async () => {
    await expect(
      storage.upload({ kind: 'claimDocument', claimId }, pdf),
    ).resolves.toMatchObject({ contentType: 'application/pdf' });
  });

  it('refuses a type the kind does not accept, without storing anything', async () => {
    // A real PDF is fine for a claim, but not as a logo
    await expect(
      storage.upload({ kind: 'restaurantLogo', restaurantId }, pdf),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(putSent()).toHaveLength(0);
  });

  it('refuses bytes that are not a known type, whatever the file claims to be', async () => {
    const script = Buffer.from('<script>alert(1)</script>');
    await expect(
      storage.upload({ kind: 'claimDocument', claimId }, script),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(putSent()).toHaveLength(0);
  });

  it('refuses a file over the size limit, without storing anything', async () => {
    const tooBig = Buffer.concat([
      png,
      Buffer.alloc(UPLOAD_LIMITS.restaurantLogo.maxBytes),
    ]);
    await expect(
      storage.upload({ kind: 'restaurantLogo', restaurantId }, tooBig),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
    expect(putSent()).toHaveLength(0);
  });

  it('accepts a file exactly at the size limit', async () => {
    const atLimit = Buffer.concat([
      png,
      Buffer.alloc(UPLOAD_LIMITS.restaurantLogo.maxBytes - png.length),
    ]);
    await expect(
      storage.upload({ kind: 'restaurantLogo', restaurantId }, atLimit),
    ).resolves.toMatchObject({ size: UPLOAD_LIMITS.restaurantLogo.maxBytes });
  });

  it('refuses an empty file', async () => {
    await expect(
      storage.upload({ kind: 'claimDocument', claimId }, Buffer.alloc(0)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(putSent()).toHaveLength(0);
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
