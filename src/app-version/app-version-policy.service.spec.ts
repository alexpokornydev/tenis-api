import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service';
import { AppVersionPolicyService } from './app-version-policy.service';

describe('AppVersionPolicyService', () => {
  it('uses the configured minimum if the Supabase policy table is missing', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('table missing')) };
    const config = { get: jest.fn().mockReturnValue('1.3.1') };
    const service = new AppVersionPolicyService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );

    await expect(service.getMinimumVersion()).resolves.toBe('1.3.1');
  });

  it('uses the database policy when it is available', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ minimum_version: '1.3.1' }]) };
    const config = { get: jest.fn().mockReturnValue('1.2.6') };
    const service = new AppVersionPolicyService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );

    await expect(service.getMinimumVersion()).resolves.toBe('1.3.1');
  });

  it('never lets an old database policy or runtime env lower the shipped release floor', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ minimum_version: '1.2.6' }]) };
    const config = { get: jest.fn().mockReturnValue('1.2.6') };
    const service = new AppVersionPolicyService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );

    await expect(service.getMinimumVersion()).resolves.toBe('1.3.1');
  });
});
