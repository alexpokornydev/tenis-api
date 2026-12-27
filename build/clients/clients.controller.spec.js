"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class PrismaService {
    } }));
jest.mock('../generated/prisma/client', () => ({ UserRole: { CLIENT: 'CLIENT' } }));
const clients_controller_1 = require("./clients.controller");
describe('ClientsController credit management', () => {
    const prisma = {
        profile: { findFirst: jest.fn() },
        trainingCredit: { upsert: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    };
    const controller = new clients_controller_1.ClientsController(prisma, {}, {});
    beforeEach(() => jest.clearAllMocks());
    it('adds hours to a client credit balance as minutes', async () => {
        prisma.profile.findFirst.mockResolvedValue({ id: 'client-id' });
        prisma.trainingCredit.upsert.mockResolvedValue({ balanceMinutes: 240, reservedMinutes: 60 });
        await expect(controller.addCredit('client-id', { hours: 2 })).resolves.toEqual({
            addedMinutes: 120,
            credit: { balanceMinutes: 240, reservedMinutes: 60 },
        });
        expect(prisma.trainingCredit.upsert).toHaveBeenCalledWith({
            where: { profileId: 'client-id' },
            create: { profileId: 'client-id', balanceMinutes: 120 },
            update: { balanceMinutes: { increment: 120 } },
            select: { balanceMinutes: true, reservedMinutes: true },
        });
    });
    it('rejects a credit change for a missing client', async () => {
        prisma.profile.findFirst.mockResolvedValue(null);
        await expect(controller.addCredit('missing-id', { hours: 1 })).rejects.toBeInstanceOf(common_1.NotFoundException);
        expect(prisma.trainingCredit.upsert).not.toHaveBeenCalled();
    });
    it('rejects invalid hour amounts', async () => {
        await expect(controller.addCredit('client-id', { hours: 0 })).rejects.toBeInstanceOf(common_1.BadRequestException);
        expect(prisma.profile.findFirst).not.toHaveBeenCalled();
    });
    it('removes hours only from the available credit balance', async () => {
        prisma.profile.findFirst.mockResolvedValue({ id: 'client-id' });
        prisma.trainingCredit.findUnique
            .mockResolvedValueOnce({ balanceMinutes: 240, reservedMinutes: 60 })
            .mockResolvedValueOnce({ balanceMinutes: 180, reservedMinutes: 60 });
        prisma.trainingCredit.updateMany.mockResolvedValue({ count: 1 });
        await expect(controller.removeCredit('client-id', { hours: 1 })).resolves.toEqual({
            removedMinutes: 60,
            credit: { balanceMinutes: 180, reservedMinutes: 60 },
        });
        expect(prisma.trainingCredit.updateMany).toHaveBeenCalledWith({
            where: { profileId: 'client-id', balanceMinutes: 240, reservedMinutes: 60 },
            data: { balanceMinutes: { decrement: 60 } },
        });
    });
    it('rejects removing credit held for reservations', async () => {
        prisma.profile.findFirst.mockResolvedValue({ id: 'client-id' });
        prisma.trainingCredit.findUnique.mockResolvedValue({ balanceMinutes: 120, reservedMinutes: 60 });
        await expect(controller.removeCredit('client-id', { hours: 1.5 })).rejects.toBeInstanceOf(common_1.BadRequestException);
        expect(prisma.trainingCredit.updateMany).not.toHaveBeenCalled();
    });
});
