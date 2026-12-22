import { openingHoursProblem, portalOpeningHoursSchema } from '@repo/contracts';

// The opening-hours rules live in the contract, so the API refuses (and the
// web form shows) the same problems
describe('opening hours rules', () => {
  const period = (dayOfWeek: number, opensAt: number, closesAt: number) => ({
    dayOfWeek,
    opensAt,
    closesAt,
  });

  it('accepts lunch and dinner on the same day', () => {
    expect(
      openingHoursProblem([period(1, 720, 900), period(1, 1140, 1380)]),
    ).toBeNull();
  });

  it('accepts a period past midnight (closesAt above 1440)', () => {
    expect(openingHoursProblem([period(5, 1200, 1560)])).toBeNull();
  });

  it('refuses a period that closes before it opens', () => {
    expect(openingHoursProblem([period(1, 900, 720)])?.message).toMatch(
      /after opening/,
    );
  });

  it('refuses a period longer than 24 hours', () => {
    expect(openingHoursProblem([period(1, 600, 2100)])?.message).toMatch(
      /24 hours/,
    );
  });

  it('refuses overlapping periods on one day', () => {
    expect(
      openingHoursProblem([period(2, 720, 960), period(2, 900, 1200)]),
    ).toEqual({
      index: 1,
      message: expect.stringMatching(/Tuesday overlaps/) as string,
    });
  });

  it('refuses a late night that runs into the next day’s opening', () => {
    // Monday 20:00 to 02:00, Tuesday from 01:00
    expect(
      openingHoursProblem([period(1, 1200, 1560), period(2, 60, 600)]),
    ).not.toBeNull();
  });

  it('refuses Saturday past midnight running into Sunday', () => {
    expect(
      openingHoursProblem([period(0, 60, 600), period(6, 1200, 1560)]),
    ).not.toBeNull();
  });

  it('accepts periods that only touch', () => {
    expect(
      openingHoursProblem([period(1, 1200, 1560), period(2, 120, 600)]),
    ).toBeNull();
  });

  it('refuses more than three periods on a day', () => {
    const day = [0, 1, 2, 3].map((i) => period(3, i * 300, i * 300 + 60));
    expect(openingHoursProblem(day)?.message).toMatch(/At most 3/);
  });

  it('points the schema error at the period', () => {
    const result = portalOpeningHoursSchema.safeParse([
      period(1, 720, 960),
      period(1, 900, 1200),
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([1]);
  });
});
