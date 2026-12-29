import { calculateClubFinancials, calculateTrainerPayCents, type FinancialReservation } from './finance-calculator';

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
           participants: [{ creditUsed: false, creditMinutes: 0, clientHourlyRateCents: 60_000 }],
      },
      {
        startsAt,
        endsAt: new Date(startsAt.getTime() + 90 * 60_000),
        paymentMethod: 'FREE_TRAINING',
        priceCents: 0,
        trainer: { trainerRateCents: null },
        participants: [
             { creditUsed: true, creditMinutes: 90, clientHourlyRateCents: 60_000 },
             { creditUsed: false, creditMinutes: 0, clientHourlyRateCents: 60_000 },
        ],
      },
    ], 18_000, 60_000);

    expect(report).toEqual({
      completedMinutes: 150,
      cashTurnoverCents: 60_000,
            creditValueCents: 90_000,
            serviceTurnoverCents: 150_000,
      cashReservations: 1,
      creditReservations: 1,
      creditMinutesUsed: 90,
      trainerReservations: 2,
      trainerPaidMinutes: 150,
      trainerPayCents: 47_000,
         profitAfterTrainerPayCents: 103_000,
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

  it('calculates 22 one-hour sessions at 200 CZK per hour as 4,400 CZK trainer pay', () => {
    const start = new Date('2026-12-01T10:00:00.000Z');
    const reservations = Array.from({ length: 22 }, (_, index) => {
      const startsAt = new Date(start.getTime() + index * 60 * 60_000);
      return {
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        paymentMethod: 'CASH' as const,
        priceCents: 60_000,
        trainer: { trainerRateCents: 20_000 },
        participants: [{ creditUsed: false, creditMinutes: 0, clientHourlyRateCents: 60_000 }],
      };
    });

    const report = calculateClubFinancials(reservations, 20_000, 60_000);
    expect(report.trainerReservations).toBe(22);
    expect(report.trainerPaidMinutes).toBe(22 * 60);
    expect(report.trainerPayCents).toBe(440_000);
    expect(report.serviceTurnoverCents - report.trainerPayCents).toBe(880_000);
  });

    it('values credit use using each client\'s hourly rate and club fallback', () => {
        const startsAt = new Date('2026-12-02T10:00:00.000Z');
        const reservation: FinancialReservation = {
            startsAt,
            endsAt: new Date(startsAt.getTime() + 90 * 60_000),
            paymentMethod: 'FREE_TRAINING',
            priceCents: 0,
            trainer: null,
            participants: [
                { creditUsed: true, creditMinutes: 60, clientHourlyRateCents: 60_000 },
                { creditUsed: true, creditMinutes: 30, clientHourlyRateCents: null },
            ],
        };

        expect(calculateClubFinancials([reservation], 20_000, 50_000)).toMatchObject({
            creditValueCents: 85_000,
            serviceTurnoverCents: 85_000,
            profitAfterTrainerPayCents: 85_000,
        });
    });
});