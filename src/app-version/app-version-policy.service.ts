import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../prisma/prisma.service';

const semverPattern = /^\d+\.\d+\.\d+$/;
const releaseMinimumVersion = '1.3.1';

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

    const configuredMinimum = this.config.get<string>('MINIMUM_APP_VERSION', releaseMinimumVersion);
    const candidates = [releaseMinimumVersion];
    if (semverPattern.test(configuredMinimum)) candidates.push(configuredMinimum);
    try {
      const rows = await this.prisma.$queryRaw<Array<{ minimum_version: string }>>`
        SELECT minimum_version
        FROM public.app_version_policy
        WHERE id = true
        LIMIT 1
      `;
      const databaseMinimum = rows[0]?.minimum_version;
      if (typeof databaseMinimum === 'string' && semverPattern.test(databaseMinimum)) candidates.push(databaseMinimum);
    } catch {
      this.logger.warn(`Could not read app version policy; using configured minimum ${configuredMinimum}.`);
    }

    this.cachedMinimumVersion = candidates.reduce((highest, candidate) =>
      isVersionSupported(candidate, highest) ? candidate : highest,
    releaseMinimumVersion);
    this.cacheExpiresAt = Date.now() + 30_000;
    return this.cachedMinimumVersion;
  }
}