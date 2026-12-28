import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../prisma/prisma.service';

const semverPattern = /^\d+\.\d+\.\d+$/;

export function isVersionSupported(currentVersion: string, minimumVersion: string) {
  if (!semverPattern.test(currentVersion) || !semverPattern.test(minimumVersion)) return false;
  const current = currentVersion.split('.').map(Number);
  const minimum = minimumVersion.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (current[index] !== minimum[index]) return current[index] > minimum[index];
  }
  return true;
}

@Injectable()
export class AppVersionPolicyService {
  private readonly logger = new Logger(AppVersionPolicyService.name);
  private cachedMinimumVersion: string | null = null;
  private cacheExpiresAt = 0;

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async getMinimumVersion() {
    if (this.cachedMinimumVersion && Date.now() < this.cacheExpiresAt) return this.cachedMinimumVersion;

    const configuredMinimum = this.config.get<string>('MINIMUM_APP_VERSION', '1.2.6');
    try {
      const rows = await this.prisma.$queryRaw<Array<{ minimum_version: string }>>`
        SELECT minimum_version
        FROM public.app_version_policy
        WHERE id = true
        LIMIT 1
      `;
      const databaseMinimum = rows[0]?.minimum_version;
      if (typeof databaseMinimum === 'string' && semverPattern.test(databaseMinimum)) {
        this.cachedMinimumVersion = databaseMinimum;
      } else {
        this.cachedMinimumVersion = configuredMinimum;
      }
    } catch {
      this.logger.warn(`Could not read app version policy; using configured minimum ${configuredMinimum}.`);
      this.cachedMinimumVersion = configuredMinimum;
    }

    if (!semverPattern.test(this.cachedMinimumVersion)) {
      this.logger.error('MINIMUM_APP_VERSION must use major.minor.patch format.');
      this.cachedMinimumVersion = '1.2.6';
    }
    this.cacheExpiresAt = Date.now() + 30_000;
    return this.cachedMinimumVersion;
  }
}