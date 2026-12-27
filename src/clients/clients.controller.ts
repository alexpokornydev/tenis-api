import { BadRequestException, Body, ConflictException, Controller, Get, InternalServerErrorException, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileProvisioner } from '../auth/profile-provisioner';
import { SupabaseAdminService } from './supabase-admin.service';

@Controller('clients')
@UseGuards(AuthGuard, RolesGuard)
export class ClientsController {
  constructor(private readonly prisma: PrismaService, private readonly supabaseAdmin: SupabaseAdminService, private readonly provisioner: ProfileProvisioner) {}

  @Post()
  @Roles('OWNER', 'ADMIN')
  async createAccount(@Body() body: unknown) {
    const parsed = z.object({
      email: z.string().trim().email().max(320),
      fullName: z.string().trim().min(2).max(120),
      password: z.string().min(8).max(128),
      membership: z.object({ validFrom: z.iso.date(), validUntil: z.iso.date().nullable().optional() }).optional(),
    }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((issue) => issue.message).join('; '));
    if (parsed.data.membership?.validUntil && parsed.data.membership.validUntil < parsed.data.membership.validFrom) {
      throw new BadRequestException('Membership end date cannot be before its start date.');
    }

    const details = { ...parsed.data, email: parsed.data.email.toLowerCase(), fullName: parsed.data.fullName.trim() };
    const identity = await this.supabaseAdmin.createUser(details);
    try {
      const profile = await this.provisioner.ensureProfile({ id: identity.id, email: identity.email, fullName: details.fullName });
      if (details.membership) {
        const validFrom = new Date(`${details.membership.validFrom}T00:00:00.000Z`);
        const validUntil = details.membership.validUntil ? new Date(`${details.membership.validUntil}T00:00:00.000Z`) : null;
        await this.prisma.membership.create({ data: { profileId: profile.id, type: 'annual', status: 'ACTIVE', validFrom, validUntil } });
      }
      return profile;
    } catch {
      await this.prisma.profile.deleteMany({ where: { id: identity.id } }).catch(() => null);
      await this.supabaseAdmin.deleteUser(identity.id);
      throw new InternalServerErrorException('The login was created but the client profile could not be provisioned. Please retry.');
    }
  }

  @Patch(':id/membership')
  @Roles('OWNER', 'ADMIN')
  async setMembership(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = z.object({ active: z.boolean() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Membership active must be a boolean.');
    const client = await this.prisma.profile.findFirst({ where: { id, role: 'CLIENT' }, select: { id: true } });
    if (!client) throw new NotFoundException('Client not found.');
    if (!parsed.data.active) {
      await this.prisma.membership.deleteMany({ where: { profileId: id } });
      return { active: false };
    }
    const today = new Date();
    const validFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const validUntil = new Date(Date.UTC(today.getUTCFullYear(), 11, 31));
    const membership = await this.prisma.membership.upsert({
      where: { profileId: id },
      create: { profileId: id, type: 'annual', status: 'ACTIVE', validFrom, validUntil },
      update: { status: 'ACTIVE', validFrom, validUntil },
      select: { type: true, status: true, validUntil: true },
    });
    return { active: true, membership };
  }

  @Patch(':id/credit')
  @Roles('OWNER', 'ADMIN')
  async addCredit(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = z.object({ hours: z.number().finite().positive().max(1000) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Hours must be a positive number no greater than 1000.');
    const minutes = Math.round(parsed.data.hours * 60);
    if (minutes < 1) throw new BadRequestException('The credit amount is too small.');
    const client = await this.prisma.profile.findFirst({ where: { id, role: 'CLIENT' }, select: { id: true } });
    if (!client) throw new NotFoundException('Client not found.');
    const credit = await this.prisma.trainingCredit.upsert({
      where: { profileId: id },
      create: { profileId: id, balanceMinutes: minutes },
      update: { balanceMinutes: { increment: minutes } },
      select: { balanceMinutes: true, reservedMinutes: true },
    });
    return { addedMinutes: minutes, credit };
  }

  @Patch(':id/credit/remove')
  @Roles('OWNER', 'ADMIN')
  async removeCredit(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = z.union([
      z.object({ hours: z.number().finite().positive().max(1000) }),
      z.object({ all: z.literal(true) }),
    ]).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Provide a positive number of hours no greater than 1000, or set all to true.');
    const client = await this.prisma.profile.findFirst({ where: { id, role: 'CLIENT' }, select: { id: true } });
    if (!client) throw new NotFoundException('Client not found.');

    const credit = await this.prisma.trainingCredit.findUnique({ where: { profileId: id }, select: { balanceMinutes: true, reservedMinutes: true } });
    if (!credit) return { removedMinutes: 0, credit: null };
    const availableMinutes = Math.max(0, credit.balanceMinutes - credit.reservedMinutes);
    const minutes = 'all' in parsed.data ? availableMinutes : Math.round(parsed.data.hours * 60);
    if (!('all' in parsed.data) && minutes < 1) throw new BadRequestException('The credit amount is too small.');
    if (minutes > availableMinutes) throw new BadRequestException('Cannot remove hours reserved for active reservations.');
    if (minutes === 0) return { removedMinutes: 0, credit };

    const updated = await this.prisma.trainingCredit.updateMany({
      where: { profileId: id, balanceMinutes: credit.balanceMinutes, reservedMinutes: credit.reservedMinutes },
      data: { balanceMinutes: { decrement: minutes } },
    });
    if (updated.count !== 1) throw new ConflictException('Training credit changed. Please retry.');
    const nextCredit = await this.prisma.trainingCredit.findUnique({ where: { profileId: id }, select: { balanceMinutes: true, reservedMinutes: true } });
    return { removedMinutes: minutes, credit: nextCredit };
  }

  @Patch(':id/rate')
  @Roles('OWNER', 'ADMIN')
  async setClientRate(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = z.object({ hourlyRate: z.number().finite().nonnegative().max(100000).nullable() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Client hourly rate must be a non-negative number or null.');
    const client = await this.prisma.profile.findFirst({ where: { id, role: 'CLIENT' }, select: { id: true } });
    if (!client) throw new NotFoundException('Client not found.');
    const updated = await this.prisma.profile.update({ where: { id }, data: { clientHourlyRateCents: parsed.data.hourlyRate === null ? null : Math.round(parsed.data.hourlyRate * 100) }, select: { clientHourlyRateCents: true } });
    const settings = await this.prisma.clubSettings.findUnique({ where: { id: 1 } });
    return {
      hourlyRate: updated.clientHourlyRateCents === null ? null : updated.clientHourlyRateCents / 100,
      effectiveHourlyRate: (updated.clientHourlyRateCents ?? settings?.defaultHourlyRateCents ?? 60000) / 100,
    };
  }

  @Get(':id')
  @Roles('OWNER', 'ADMIN')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const [client, settings] = await Promise.all([
      this.prisma.profile.findFirst({ where: { id, role: 'CLIENT' }, select: { id: true, email: true, fullName: true, phone: true, createdAt: true, clientHourlyRateCents: true, membership: true, credit: { select: { balanceMinutes: true, reservedMinutes: true } }, reservationsAsClient: { take: 200, orderBy: { reservation: { startsAt: 'desc' } }, include: { reservation: { include: { trainer: { select: { id: true, fullName: true } }, participants: { include: { profile: { select: { id: true, fullName: true } } } } } } } } } }),
      this.prisma.clubSettings.findUnique({ where: { id: 1 } }),
    ]);
    if (!client) throw new NotFoundException('Client not found.');
    return { ...client, effectiveClientHourlyRateCents: client.clientHourlyRateCents ?? settings?.defaultHourlyRateCents ?? 60000 };
  }

  @Get()
  @Roles('OWNER', 'ADMIN')
  async list(@Query('search') search?: string) {
    const term = search?.trim();
    const [clients, settings] = await Promise.all([
      this.prisma.profile.findMany({
        where: { role: 'CLIENT', ...(term ? { OR: [{ fullName: { contains: term, mode: 'insensitive' } }, { email: { contains: term, mode: 'insensitive' } }] } : {}) },
        select: { id: true, email: true, fullName: true, phone: true, createdAt: true, clientHourlyRateCents: true, membership: true, credit: { select: { balanceMinutes: true, reservedMinutes: true } } },
        orderBy: { fullName: 'asc' },
        take: 200,
      }),
      this.prisma.clubSettings.findUnique({ where: { id: 1 } }),
    ]);
    const defaultHourlyRateCents = settings?.defaultHourlyRateCents ?? 60000;
    return clients.map((client) => ({ ...client, effectiveClientHourlyRateCents: client.clientHourlyRateCents ?? defaultHourlyRateCents }));
  }
}
