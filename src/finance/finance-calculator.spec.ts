import { calculateClubFinancials, calculateTrainerPayCents } from './finance-calculator';

describe('finance calculator', () => {
  it('calculates cash turnover, credit usage, trainer rewards, and remaining margin', () => {
    const startsAt = new Date('2026-12-02T10:00:00.000Z');
    const report = calculateClubFinancials([
      {
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        paymentMethod: 'CASH',
        priceCents: 60_000,
        trainer: { trainerRateCents: 20_000 },
        participants: [{ creditUsed: false, creditMinutes: 0 }],
      },
      {
        startsAt,
        endsAt: new Date(startsAt.getTime() + 90 * 60_000),
        paymentMethod: 'FREE_TRAINING',
        priceCents: 0,
        trainer: { trainerRateCents: null },
        participants: [
          { creditUsed: true, creditMinutes: 90 },
          { creditUsed: false, creditMinutes: 0 },
        ],
      },
    ], 18_000);

    expect(report).toEqual({
      completedMinutes: 150,
      cashTurnoverCents: 60_000,
      cashReservations: 1,
      creditReservations: 1,
      creditMinutesUsed: 90,
      trainerPayCents: 47_000,
      profitAfterTrainerPayCents: 13_000,
    });
  });

  it('rounds trainer pay separately for every session', () => {
    const start = new Date('2026-12-02T10:00:00.000Z');
    const sessions = [0, 1].map((minute) => {
      const startsAt = new Date(start.getTime() + minute * 60_000);
      return { startsAt, endsAt: new Date(startsAt.getTime() + 60_000) };
    });

    expect(calculateTrainerPayCents(sessions, 20_000)).toBe(666);
  });
});