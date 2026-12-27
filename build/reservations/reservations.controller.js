"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReservationsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("../generated/prisma/client");
const zod_1 = require("zod");
const auth_guard_1 = require("../auth/auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_1 = require("../auth/roles");
const current_user_decorator_1 = require("../auth/current-user.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const settlement_service_1 = require("./settlement.service");
const createSchema = zod_1.z.object({ trainerId: zod_1.z.uuid().optional(), startsAt: zod_1.z.iso.datetime(), endsAt: zod_1.z.iso.datetime(), participantIds: zod_1.z.array(zod_1.z.uuid()).min(1).max(12), memberParticipantIds: zod_1.z.array(zod_1.z.uuid()).max(12).default([]), paymentMethod: zod_1.z.enum(['FREE_TRAINING', 'CASH']).default('CASH'), priceCents: zod_1.z.number().int().min(0).optional(), capacity: zod_1.z.number().int().min(1).max(12).default(1) });
const updateSchema = zod_1.z.object({
    startsAt: zod_1.z.iso.datetime(),
    endsAt: zod_1.z.iso.datetime(),
    trainerId: zod_1.z.uuid().nullable(),
    participantIds: zod_1.z.array(zod_1.z.uuid()).min(1).max(12),
    memberParticipantIds: zod_1.z.array(zod_1.z.uuid()).max(12),
    paymentMethod: zod_1.z.enum(['FREE_TRAINING', 'CASH']),
});
const cancellationSchema = zod_1.z.object({ reason: zod_1.z.string().trim().max(500).optional() });
let ReservationsController = class ReservationsController {
    prisma;
    settlement;
    constructor(prisma, settlement) {
        this.prisma = prisma;
        this.settlement = settlement;
    }
    async options(user) {
        if (user.role !== 'OWNER' && user.role !== 'ADMIN')
            throw new common_1.ForbiddenException('Only club administrators can load reservation options.');
        const [clients, trainers, settings] = await Promise.all([
            this.prisma.profile.findMany({ where: { role: 'CLIENT' }, select: { id: true, fullName: true, email: true, clientHourlyRateCents: true, membership: { select: { status: true, validFrom: true, validUntil: true } }, credit: { select: { balanceMinutes: true, reservedMinutes: true } } }, orderBy: { fullName: 'asc' }, take: 500 }),
            this.prisma.profile.findMany({ where: { role: { in: ['TRAINER', 'ADMIN'] } }, select: { id: true, fullName: true, trainerRateCents: true }, orderBy: { fullName: 'asc' } }),
            this.prisma.clubSettings.findUnique({ where: { id: 1 } }),
        ]);
        const effectiveSettings = settings ?? { id: 1, defaultHourlyRateCents: 60000, defaultTrainerRateCents: 20000 };
        return {
            clients: clients.map((client) => ({ ...client, effectiveClientHourlyRateCents: client.clientHourlyRateCents ?? effectiveSettings.defaultHourlyRateCents })),
            trainers: trainers.map((trainer) => ({ ...trainer, effectiveTrainerRateCents: trainer.trainerRateCents ?? effectiveSettings.defaultTrainerRateCents })),
            settings: effectiveSettings,
        };
    }
    listCancellationRequests() {
        return this.prisma.cancellationRequest.findMany({
            where: { status: 'PENDING' },
            include: {
                requester: { select: { id: true, fullName: true, email: true } },
                reservation: { include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } },
            },
            orderBy: { createdAt: 'asc' },
            take: 200,
        });
    }
    list(user, from, to, status) {
        if (status && !['RESERVED', 'CANCELLED', 'COMPLETED'].includes(status))
            throw new common_1.BadRequestException('Invalid reservation status.');
        const where = {
            ...(user.role === 'CLIENT' ? { participants: { some: { profileId: user.id } } } : user.role === 'TRAINER' ? { trainerId: user.id } : {}),
            ...(from || to ? { startsAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lt: new Date(to) } : {}) } } : {}),
            ...(status ? { status: status } : {}),
        };
        return this.prisma.reservation.findMany({ where, include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } }, orderBy: { startsAt: 'asc' }, take: 200 });
    }
    history() {
        return this.prisma.reservation.findMany({
            where: { status: { in: ['CANCELLED', 'COMPLETED'] } },
            include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } },
            orderBy: { startsAt: 'desc' },
            take: 500,
        });
    }
    async get(id, user) {
        const reservation = await this.prisma.reservation.findUnique({ where: { id }, include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } });
        if (!reservation)
            throw new common_1.BadRequestException('Reservation not found.');
        const allowed = user.role === 'OWNER' || user.role === 'ADMIN' || (user.role === 'TRAINER' ? reservation.trainerId === user.id : reservation.participants.some((participant) => participant.profile.id === user.id));
        if (!allowed)
            throw new common_1.BadRequestException('You cannot view this reservation.');
        return reservation;
    }
    async create(body, user) {
        if (user.role !== 'OWNER' && user.role !== 'ADMIN')
            throw new common_1.ForbiddenException('Only club administrators can create reservations.');
        const parsed = createSchema.safeParse(body);
        if (!parsed.success)
            throw new common_1.BadRequestException(parsed.error.issues.map((issue) => issue.message).join('; '));
        const data = parsed.data;
        const startsAt = new Date(data.startsAt), endsAt = new Date(data.endsAt);
        if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt <= new Date() || endsAt <= startsAt)
            throw new common_1.BadRequestException('Reservation must have valid future start and end times.');
        const duration = Math.ceil((endsAt.getTime() - startsAt.getTime()) / 60_000);
        try {
            return await this.prisma.$transaction(async (tx) => {
                const participantIds = [...new Set(data.participantIds)];
                if (participantIds.length !== data.participantIds.length)
                    throw new common_1.BadRequestException('Each client can only be added once to a reservation.');
                const memberParticipantIds = [...new Set(data.memberParticipantIds)];
                if (memberParticipantIds.length !== data.memberParticipantIds.length || memberParticipantIds.some((id) => !participantIds.includes(id))) {
                    throw new common_1.BadRequestException('Member status can only be applied once to a selected client.');
                }
                const participants = await tx.profile.findMany({ where: { id: { in: participantIds }, role: 'CLIENT' }, select: { id: true, clientHourlyRateCents: true } });
                if (participants.length !== participantIds.length || participants.length > data.capacity)
                    throw new common_1.BadRequestException('Selected clients are invalid or exceed the reservation capacity.');
                if (memberParticipantIds.length) {
                    const membershipDay = new Date(Date.UTC(startsAt.getUTCFullYear(), startsAt.getUTCMonth(), startsAt.getUTCDate()));
                    const eligibleMemberships = await tx.membership.findMany({ where: { profileId: { in: memberParticipantIds }, status: 'ACTIVE', validFrom: { lte: membershipDay }, OR: [{ validUntil: null }, { validUntil: { gte: membershipDay } }] }, select: { profileId: true } });
                    if (eligibleMemberships.length !== memberParticipantIds.length)
                        throw new common_1.BadRequestException('Selected client membership is not active on the reservation date.');
                }
                const trainer = data.trainerId
                    ? await tx.profile.findFirst({ where: { id: data.trainerId, role: { in: ['TRAINER', 'ADMIN'] } }, select: { id: true, trainerRateCents: true } })
                    : null;
                if (data.trainerId && !trainer)
                    throw new common_1.BadRequestException('Selected trainer was not found.');
                const settings = await tx.clubSettings.findUnique({ where: { id: 1 } });
                const trainerHourlyRate = trainer?.trainerRateCents ?? settings?.defaultTrainerRateCents ?? 0;
                const participantPrices = new Map(participants.map((participant) => {
                    const hourlyRate = memberParticipantIds.includes(participant.id)
                        ? trainerHourlyRate
                        : participant.clientHourlyRateCents ?? settings?.defaultHourlyRateCents ?? 0;
                    const priceCents = data.paymentMethod === 'CASH'
                        ? Math.round(hourlyRate * duration / 60)
                        : data.paymentMethod === 'FREE_TRAINING' ? 0 : data.priceCents ?? 0;
                    return [participant.id, priceCents];
                }));
                const calculatedPriceCents = [...participantPrices.values()].reduce((sum, price) => sum + price, 0);
                if (data.paymentMethod === 'FREE_TRAINING') {
                    for (const participant of participants) {
                        const credit = await tx.trainingCredit.findUnique({ where: { profileId: participant.id } });
                        if (!credit || credit.balanceMinutes - credit.reservedMinutes < duration)
                            throw new common_1.BadRequestException('Client has insufficient available training credit.');
                        const hold = await tx.trainingCredit.updateMany({ where: { profileId: participant.id, balanceMinutes: { gte: duration }, reservedMinutes: { lte: credit.balanceMinutes - duration } }, data: { reservedMinutes: { increment: duration } } });
                        if (hold.count !== 1)
                            throw new common_1.ConflictException('Training credit changed while this reservation was being created.');
                    }
                }
                return tx.reservation.create({ data: { trainerId: data.trainerId, startsAt, endsAt, paymentMethod: data.paymentMethod, priceCents: calculatedPriceCents, capacity: data.capacity, createdBy: user.id, participants: { create: participants.map(({ id }) => ({ profileId: id, memberPricingApplied: memberParticipantIds.includes(id), priceCents: participantPrices.get(id) ?? 0, creditUsed: data.paymentMethod === 'FREE_TRAINING', creditMinutes: data.paymentMethod === 'FREE_TRAINING' ? duration : 0 })) } }, include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } });
            }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
                throw new common_1.ConflictException('Another reservation changed at the same time. Please retry.');
            }
            throw error;
        }
    }
    async update(id, body, user) {
        const parsed = updateSchema.safeParse(body);
        if (!parsed.success)
            throw new common_1.BadRequestException(parsed.error.issues.map((issue) => issue.message).join('; '));
        const data = parsed.data;
        const startsAt = new Date(data.startsAt);
        const endsAt = new Date(data.endsAt);
        if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt <= new Date() || endsAt <= startsAt) {
            throw new common_1.BadRequestException('Reservation must have valid future start and end times.');
        }
        const duration = Math.ceil((endsAt.getTime() - startsAt.getTime()) / 60_000);
        try {
            return await this.prisma.$transaction(async (tx) => {
                const reservation = await tx.reservation.findUnique({ where: { id }, include: { participants: true } });
                if (!reservation)
                    throw new common_1.BadRequestException('Reservation not found.');
                if (reservation.status !== 'RESERVED')
                    throw new common_1.BadRequestException('Only active reservations can be edited.');
                if (user.role !== 'OWNER' && user.role !== 'ADMIN')
                    throw new common_1.ForbiddenException('Only club administrators can edit reservations.');
                const participantIds = [...new Set(data.participantIds)];
                const memberParticipantIds = [...new Set(data.memberParticipantIds)];
                if (participantIds.length !== data.participantIds.length)
                    throw new common_1.BadRequestException('Each client can only be added once to a reservation.');
                if (memberParticipantIds.length !== data.memberParticipantIds.length || memberParticipantIds.some((participantId) => !participantIds.includes(participantId))) {
                    throw new common_1.BadRequestException('Member pricing can only be applied once to a selected client.');
                }
                const participants = await tx.profile.findMany({
                    where: { id: { in: participantIds }, role: 'CLIENT' },
                    select: { id: true, clientHourlyRateCents: true },
                });
                if (participants.length !== participantIds.length || participants.length > reservation.capacity) {
                    throw new common_1.BadRequestException('Selected clients are invalid or exceed the reservation capacity.');
                }
                if (memberParticipantIds.length) {
                    const membershipDay = new Date(Date.UTC(startsAt.getUTCFullYear(), startsAt.getUTCMonth(), startsAt.getUTCDate()));
                    const memberships = await tx.membership.findMany({
                        where: {
                            profileId: { in: memberParticipantIds },
                            status: 'ACTIVE',
                            validFrom: { lte: membershipDay },
                            OR: [{ validUntil: null }, { validUntil: { gte: membershipDay } }],
                        },
                        select: { profileId: true },
                    });
                    if (memberships.length !== memberParticipantIds.length)
                        throw new common_1.BadRequestException('Selected client membership is not active on the reservation date.');
                }
                const trainerId = data.trainerId;
                const trainer = trainerId
                    ? await tx.profile.findFirst({ where: { id: trainerId, role: { in: ['TRAINER', 'ADMIN'] } }, select: { id: true, trainerRateCents: true } })
                    : null;
                if (trainerId && !trainer)
                    throw new common_1.BadRequestException('Selected trainer was not found.');
                for (const participant of reservation.participants.filter((item) => item.creditUsed && item.creditMinutes > 0)) {
                    const release = await tx.trainingCredit.updateMany({ where: { profileId: participant.profileId, reservedMinutes: { gte: participant.creditMinutes } }, data: { reservedMinutes: { decrement: participant.creditMinutes } } });
                    if (release.count !== 1)
                        throw new common_1.ConflictException('Reserved training credit changed. Please retry.');
                }
                if (data.paymentMethod === 'FREE_TRAINING') {
                    for (const participant of participants) {
                        const credit = await tx.trainingCredit.findUnique({ where: { profileId: participant.id } });
                        if (!credit || credit.balanceMinutes - credit.reservedMinutes < duration)
                            throw new common_1.BadRequestException('Client has insufficient available training credit.');
                        const hold = await tx.trainingCredit.updateMany({ where: { profileId: participant.id, balanceMinutes: { gte: duration }, reservedMinutes: { lte: credit.balanceMinutes - duration } }, data: { reservedMinutes: { increment: duration } } });
                        if (hold.count !== 1)
                            throw new common_1.ConflictException('Training credit changed while this reservation was being edited.');
                    }
                }
                const settings = await tx.clubSettings.findUnique({ where: { id: 1 } });
                const trainerHourlyRate = trainer?.trainerRateCents ?? settings?.defaultTrainerRateCents ?? 0;
                const existingParticipants = new Map(reservation.participants.map((participant) => [participant.profileId, participant]));
                const retainedIds = participants.map((participant) => participant.id);
                await tx.reservationParticipant.deleteMany({ where: { reservationId: id, profileId: { notIn: retainedIds } } });
                let totalPriceCents = 0;
                for (const participant of participants) {
                    const hourlyRate = memberParticipantIds.includes(participant.id)
                        ? trainerHourlyRate
                        : participant.clientHourlyRateCents ?? settings?.defaultHourlyRateCents ?? 0;
                    const priceCents = data.paymentMethod === 'FREE_TRAINING'
                        ? 0
                        : Math.round(hourlyRate * duration / 60);
                    totalPriceCents += priceCents;
                    const participantData = {
                        memberPricingApplied: memberParticipantIds.includes(participant.id),
                        priceCents,
                        creditUsed: data.paymentMethod === 'FREE_TRAINING',
                        creditMinutes: data.paymentMethod === 'FREE_TRAINING' ? duration : 0,
                    };
                    const existing = existingParticipants.get(participant.id);
                    if (existing) {
                        await tx.reservationParticipant.update({ where: { id: existing.id }, data: participantData });
                    }
                    else {
                        await tx.reservationParticipant.create({ data: { reservationId: id, profileId: participant.id, ...participantData } });
                    }
                }
                return tx.reservation.update({ where: { id }, data: { startsAt, endsAt, trainerId, paymentMethod: data.paymentMethod, priceCents: totalPriceCents }, include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } });
            }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
                throw new common_1.ConflictException('Another reservation changed at the same time. Please retry.');
            }
            throw error;
        }
    }
    async requestCancellation(id, body, user) {
        const parsed = cancellationSchema.safeParse(body);
        if (!parsed.success)
            throw new common_1.BadRequestException(parsed.error.issues.map((issue) => issue.message).join('; '));
        const reservation = await this.prisma.reservation.findUnique({ where: { id }, include: { participants: { select: { profileId: true } } } });
        if (!reservation || reservation.status !== 'RESERVED')
            throw new common_1.BadRequestException('Active reservation not found.');
        const allowed = user.role === 'TRAINER' ? reservation.trainerId === user.id : reservation.participants.some((participant) => participant.profileId === user.id);
        if (!allowed)
            throw new common_1.BadRequestException('You cannot request cancellation for this reservation.');
        const pending = await this.prisma.cancellationRequest.findFirst({ where: { reservationId: id, requesterId: user.id, status: 'PENDING' } });
        if (pending)
            return pending;
        return this.prisma.cancellationRequest.create({ data: { reservationId: id, requesterId: user.id, reason: parsed.data.reason }, include: { reservation: { include: { trainer: { select: { id: true, fullName: true } } } } } });
    }
    async cancel(id, user) {
        return this.prisma.$transaction(async (tx) => {
            const reservation = await tx.reservation.findUnique({ where: { id }, include: { participants: true } });
            if (!reservation)
                throw new common_1.BadRequestException('Reservation not found.');
            if (reservation.status !== 'RESERVED')
                throw new common_1.BadRequestException('Reservation is not active.');
            for (const participant of reservation.participants.filter((item) => item.creditUsed && item.creditMinutes > 0)) {
                await tx.trainingCredit.updateMany({ where: { profileId: participant.profileId, reservedMinutes: { gte: participant.creditMinutes } }, data: { reservedMinutes: { decrement: participant.creditMinutes } } });
            }
            await tx.cancellationRequest.updateMany({ where: { reservationId: id, status: 'PENDING' }, data: { status: 'APPROVED', reviewedBy: user.id, reviewedAt: new Date() } });
            return tx.reservation.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy: user.id }, include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } });
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable });
    }
    async complete(id, user) {
        const reservation = await this.prisma.reservation.findUnique({ where: { id } });
        if (user.role === 'TRAINER' && reservation?.trainerId !== user.id)
            throw new common_1.BadRequestException('You can only complete your own training session.');
        if (!reservation)
            throw new common_1.BadRequestException('Reservation not found.');
        if (reservation.endsAt > new Date())
            throw new common_1.BadRequestException('Training is not over yet.');
        return this.settlement.settle(id);
    }
};
exports.ReservationsController = ReservationsController;
__decorate([
    (0, common_1.Get)('options'),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "options", null);
__decorate([
    (0, common_1.Get)('cancellation-requests'),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ReservationsController.prototype, "listCancellationRequests", null);
__decorate([
    (0, common_1.Get)(),
    (0, roles_1.Roles)('OWNER', 'ADMIN', 'TRAINER', 'CLIENT'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('from')),
    __param(2, (0, common_1.Query)('to')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], ReservationsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('history'),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ReservationsController.prototype, "history", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, roles_1.Roles)('OWNER', 'ADMIN', 'TRAINER', 'CLIENT'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "get", null);
__decorate([
    (0, common_1.Post)(),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/cancellation-requests'),
    (0, roles_1.Roles)('CLIENT', 'TRAINER'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "requestCancellation", null);
__decorate([
    (0, common_1.Post)(':id/cancel'),
    (0, roles_1.Roles)('OWNER', 'ADMIN'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "cancel", null);
__decorate([
    (0, common_1.Post)(':id/complete'),
    (0, roles_1.Roles)('OWNER', 'ADMIN', 'TRAINER'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ReservationsController.prototype, "complete", null);
exports.ReservationsController = ReservationsController = __decorate([
    (0, common_1.Controller)('reservations'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, settlement_service_1.SettlementService])
], ReservationsController);
