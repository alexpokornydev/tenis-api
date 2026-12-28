import { HttpException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AppVersionGuard } from './app-version.guard';
import type { AppVersionPolicyService } from './app-version-policy.service';

describe('AppVersionGuard', () => {
  const policy = { getMinimumVersion: jest.fn() };
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new AppVersionGuard(reflector as unknown as Reflector, policy as unknown as AppVersionPolicyService);

  function context(version?: string) {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => ({ headers: version ? { 'x-app-version': version } : {} }) }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    reflector.getAllAndOverride.mockReturnValue(false);
    policy.getMinimumVersion.mockResolvedValue('1.3.1');
  });

  it('allows the current and newer versions', async () => {
    await expect(guard.canActivate(context('1.3.1'))).resolves.toBe(true);
    await expect(guard.canActivate(context('1.4.0'))).resolves.toBe(true);
  });

  it('rejects an old or missing app version with HTTP 426', async () => {
    for (const version of ['1.3.0', undefined]) {
      try {
        await guard.canActivate(context(version));
        throw new Error('Expected the outdated app request to be rejected.');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(426);
        expect((error as HttpException).getResponse()).toMatchObject({ code: 'APP_UPDATE_REQUIRED', minimumVersion: '1.3.1' });
      }
    }
  });

  it('allows legacy clients until the minimum version is raised beyond 1.2.6', async () => {
    policy.getMinimumVersion.mockResolvedValue('1.2.6');
    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('does not block public endpoints such as health and version policy', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(policy.getMinimumVersion).not.toHaveBeenCalled();
  });
});