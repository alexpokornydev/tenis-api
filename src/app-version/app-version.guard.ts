import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { AppVersionPolicyService, isVersionSupported } from './app-version-policy.service';

@Injectable()
export class AppVersionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly policy: AppVersionPolicyService) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers['x-app-version'];
    const currentVersion = typeof header === 'string' ? header : '1.2.6';
    const minimumVersion = await this.policy.getMinimumVersion();
    if (isVersionSupported(currentVersion, minimumVersion)) return true;

    throw new HttpException({
      statusCode: 426,
      code: 'APP_UPDATE_REQUIRED',
      minimumVersion,
      message: `Update the app to version ${minimumVersion} or newer.`,
    }, 426);
  }
}