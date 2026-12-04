"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const reservations_controller_1 = require("./reservations.controller");
describe('ReservationsController update', () => {
    const reservationId = '11111111-1111-4111-8111-111111111111';
    const existingParticipant = {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        profileId: '22222222-2222-4222-8222-222222222222',
        memberPricingApplied: false,
        creditUsed: true,
        creditMinutes: 60,
        priceCents: 0,
    };
    const reservation = {
        id: reservationId,
        status: 'RESERVED',
        startsAt: new Date(Date.now() + 60 * 60_000),
        endsAt: new Date(Date.now() + 120 * 60_000),
        trainerId: null,
        paymentMethod: 'FREE_TRAINING',
        priceCents: 0,
        capacity: 2,
        participants: [existingParticipant],
    };
    const tx = {
        reservation: {
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        profile: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
        },
        membership: { findMany: jest.fn() },
        trainingCredit: {
            findUnique: jest.fn(),
            updateMany: jest.fn(),
        },
        clubSettings: { findUnique: jest.fn() },
        reservationParticipant: {
            deleteMany: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
        },
    };
    const prisma = {
        $transaction: jest.fn((callback) => callback(tx)),
    };
    const controller = new reservations_controller_1.ReservationsController(prisma, {});
    const user = { id: '55555555-5555-4555-8555-555555555555', email: 'owner@example.test', role: 'OWNER' };
    beforeEach(() => {
        jest.clearAllMocks();
        tx.reservation.findUnique.mockResolvedValue(reservation);
        tx.profile.findMany.mockResolvedValue([
            { id: '22222222-2222-4222-8222-222222222222', clientHourlyRateCents: 60_000 },
            { id: '33333333-3333-4333-8333-333333333333', clientHourlyRateCents: 50_000 },
        ]);
        tx.profile.findFirst.mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444', trainerRateCents: 20_000 });
        tx.membership.findMany.mockResolvedValue([{ profileId: '22222222-2222-4222-8222-222222222222' }]);
        tx.trainingCredit.findUnique.mockResolvedValue({ balanceMinutes: 300, reservedMinutes: 0 });
        tx.trainingCredit.updateMany.mockResolvedValue({ count: 1 });
        tx.clubSettings.findUnique.mockResolvedValue({ defaultHourlyRateCents: 60_000, defaultTrainerRateCents: 20_000 });
        tx.reservationParticipant.update.mockResolvedValue({});
        tx.reservationParticipant.create.mockResolvedValue({});
        tx.reservationParticipant.deleteMany.mockResolvedValue({ count: 0 });
        tx.reservation.update.mockResolvedValue({ id: reservationId });
    });
    it('updates schedule, trainer, clients, member pricing, payment, and held credits in one transaction', async () => {
        const startsAt = new Date(Date.now() + 24 * 60 * 60_000);
        const endsAt = new Date(startsAt.getTime() + 120 * 60_000);
        await expect(controller.update(reservationId, {
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            trainerId: '44444444-4444-4444-8444-444444444444',
            participantIds: ['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'],
            memberParticipantIds: ['22222222-2222-4222-8222-222222222222'],
            paymentMethod: 'FREE_TRAINING',
        }, user)).resolves.toEqual({ id: reservationId });
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(tx.trainingCredit.updateMany).toHaveBeenNthCalledWith(1, {
            where: { profileId: '22222222-2222-4222-8222-222222222222', reservedMinutes: { gte: 60 } },
            data: { reservedMinutes: { decrement: 60 } },
        });
        expect(tx.trainingCredit.updateMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
            where: expect.objectContaining({ profileId: '22222222-2222-4222-8222-222222222222' }),
            data: { reservedMinutes: { increment: 120 } },
        }));
        expect(tx.trainingCredit.updateMany).toHaveBeenNthCalledWith(3, expect.objectContaining({
            where: expect.objectContaining({ profileId: '33333333-3333-4333-8333-333333333333' }),
            data: { reservedMinutes: { increment: 120 } },
        }));
        expect(tx.reservationParticipant.deleteMany).toHaveBeenCalledWith({ where: { reservationId, profileId: { notIn: ['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'] } } });
        expect(tx.reservationParticipant.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
            data: expect.objectContaining({ memberPricingApplied: true, creditUsed: true, creditMinutes: 120 }),
        }));
        expect(tx.reservationParticipant.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ reservationId, profileId: '33333333-3333-4333-8333-333333333333', creditUsed: true, creditMinutes: 120 }),
        }));
        expect(tx.reservation.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: reservationId },
            data: expect.objectContaining({ startsAt, endsAt, trainerId: '44444444-4444-4444-8444-444444444444', paymentMethod: 'FREE_TRAINING' }),
        }));
    });
    it('uses the trainer rate for members and the client rate for other participants', async () => {
        const startsAt = new Date(Date.now() + 24 * 60 * 60_000);
        const endsAt = new Date(startsAt.getTime() + 120 * 60_000);
        await controller.update(reservationId, {
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            trainerId: '44444444-4444-4444-8444-444444444444',
            participantIds: ['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'],
            memberParticipantIds: ['22222222-2222-4222-8222-222222222222'],
            paymentMethod: 'CASH',
        }, user);
        expect(tx.reservationParticipant.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
            data: expect.objectContaining({ memberPricingApplied: true, priceCents: 40_000, creditUsed: false }),
        }));
        expect(tx.reservationParticipant.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ profileId: '33333333-3333-4333-8333-333333333333', memberPricingApplied: false, priceCents: 100_000 }),
        }));
        expect(tx.reservation.update).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ paymentMethod: 'CASH', priceCents: 140_000 }),
        }));
    });
});
