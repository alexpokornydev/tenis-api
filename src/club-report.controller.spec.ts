import { ClubReportController } from "./club-report.controller";
import { PrismaService } from "./prisma/prisma.service";

describe("ClubReportController", () => {
  it("uses the stored reservation total for revenue", async () => {
    const prisma = {
      reservation: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            priceCents: 60000,
            startsAt: new Date("2026-12-02T10:00:00.000Z"),
            endsAt: new Date("2026-12-02T11:00:00.000Z"),
            trainer: { trainerRateCents: 20000 },
            participants: [{ priceCents: 0 }],
          },
        ]),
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

    expect(report.revenueCents).toBe(60000);
    expect(report.trainerPayCents).toBe(20000);
    expect(report.profitCents).toBe(40000);
  });
});
