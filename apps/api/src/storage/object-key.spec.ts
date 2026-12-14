import { buildObjectKey } from './object-key';

const restaurantId = '0b6f1c2e-6c3a-4f5e-9d2a-1a2b3c4d5e6f';
const branchId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const claimId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

describe('buildObjectKey', () => {
  it('puts claim documents under their claim', () => {
    expect(buildObjectKey({ kind: 'claimDocument', claimId })).toMatch(
      new RegExp(`^claims/${claimId}/documents/${uuid}$`),
    );
  });

  it('puts branch photos under their restaurant and branch', () => {
    expect(
      buildObjectKey({ kind: 'branchPhoto', restaurantId, branchId }),
    ).toMatch(
      new RegExp(
        `^restaurants/${restaurantId}/branches/${branchId}/photos/${uuid}$`,
      ),
    );
  });

  it('puts logos under their restaurant', () => {
    expect(buildObjectKey({ kind: 'restaurantLogo', restaurantId })).toMatch(
      new RegExp(`^restaurants/${restaurantId}/logo/${uuid}$`),
    );
  });

  it('gives every upload a new key', () => {
    const target = { kind: 'restaurantLogo', restaurantId } as const;
    expect(buildObjectKey(target)).not.toBe(buildObjectKey(target));
  });

  it.each(['../other-restaurant', 'a/b', '', 'not-a-uuid'])(
    'refuses an ID that is not a UUID (%p)',
    (badId) => {
      expect(() =>
        buildObjectKey({ kind: 'restaurantLogo', restaurantId: badId }),
      ).toThrow('restaurantId must be a UUID');
    },
  );
});
