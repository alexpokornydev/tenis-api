import { ClubReportController } from "./club-report.controller";
import { PrismaService } from "./prisma/prisma.service";

describe("ClubReportController", () => {
  it("counts only completed paid reservations and sums per-reservation trainer pay", async () => {
    const completedReservations = Array.from({ length: 22 }, (_, index) => ({
      priceCents: 60000,
      paymentMethod: "CASH",
      startsAt: new Date(
        `2026-12-${String(index + 1).padStart(2, "0")}T10:00:00.000Z`,
      ),
      endsAt: new Date(
        `2026-12-${String(index + 1).padStart(2, "0")}T11:00:00.000Z`,
      ),
      trainer: { trainerRateCents: 20000 },
      participants: [{ priceCents: 0, creditUsed: false, creditMinutes: 0, profile: { clientHourlyRateCents: 60000 } }],
    }));
    const prisma = {
      reservation: {
        count: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              where.status === "COMPLETED"
                ? 22
                : where.status === "CANCELLED"
                  ? 1
                  : 23,
            ),
          ),
        findMany: jest.fn().mockResolvedValue(completedReservations),
      },
      membership: { count: jest.fn().mockResolvedValue(0) },
      clubSettings: { findUnique: jest.fn().mockResolvedValue({ defaultTrainerRateCents: 20000, defaultHourlyRateCents: 60000 }) },
    } as unknown as PrismaService;

    const report = await new ClubReportController(prisma).club(
      "2026-12-01T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
    );

    expect(report.total).toBe(23);
    expect(report.completed).toBe(22);
    expect(report.cancelled).toBe(1);
    expect(report.completedMinutes).toBe(22 * 60);
    expect(report.revenueCents).toBe(22 * 60000);
    expect(report.cashTurnoverCents).toBe(22 * 60000);
    expect(report.cashReservations).toBe(22);
    expect(report.creditReservations).toBe(0);
    expect(report.creditMinutesUsed).toBe(0);
    expect(report.trainerPayCents).toBe(22 * 20000);
    expect(report.profitCents).toBe(22 * 40000);
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "COMPLETED",
          startsAt: expect.any(Object),
          endsAt: { lte: expect.any(Date) },
        }),
      }),
    );
  });

  it("rounds trainer pay for each completed reservation before summing", async () => {
    const startsAt = new Date("2026-12-02T10:00:00.000Z");
    const reservations = [0, 1].map((minute) => {
      const start = new Date(startsAt.getTime() + minute * 60_000);
      return {
        priceCents: 100,
        paymentMethod: "CASH",
        startsAt: start,
        endsAt: new Date(start.getTime() + 60_000),
        trainer: { trainerRateCents: 20000 },
        participants: [],
      };
    });
    const prisma = {
      reservation: {
        count: jest.fn().mockResolvedValue(2),
        findMany: jest.fn().mockResolvedValue(reservations),
      },
      membership: { count: jest.fn().mockResolvedValue(0) },
      clubSettings: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ defaultTrainerRateCents: 20000 }),
      },
    } as unknown as PrismaService;

    const report = await new ClubReportController(prisma).club(
      "2026-12-01T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
    );

    expect(report.trainerPayCents).toBe(666);
    expect(report.profitCents).toBe(-466);
  });

  it("counts credit-paid completed training as hours and trainer pay, not cash revenue", async () => {
    const startsAt = new Date("2026-12-02T10:00:00.000Z");
    const prisma = {
      reservation: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            priceCents: 0,
            paymentMethod: "FREE_TRAINING",
            startsAt,
            endsAt: new Date(startsAt.getTime() + 60 * 60_000),
            trainer: { trainerRateCents: 20000 },
            participants: [{ priceCents: 0, creditUsed: true, creditMinutes: 60, profile: { clientHourlyRateCents: 60000 } }],
          },
        ]),
      },
      membership: { count: jest.fn().mockResolvedValue(0) },
      clubSettings: { findUnique: jest.fn().mockResolvedValue({ defaultTrainerRateCents: 20000, defaultHourlyRateCents: 50000 }) },
    } as unknown as PrismaService;

    const report = await new ClubReportController(prisma).club(
      "2026-12-01T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
    );

    expect(report.completedMinutes).toBe(60);
    expect(report.revenueCents).toBe(60_000);
    expect(report.cashTurnoverCents).toBe(0);
    expect(report.creditValueCents).toBe(60_000);
    expect(report.serviceTurnoverCents).toBe(60_000);
    expect(report.creditReservations).toBe(1);
    expect(report.creditMinutesUsed).toBe(60);
    expect(report.trainerPayCents).toBe(20000);
    expect(report.profitCents).toBe(40_000);
  });
});
