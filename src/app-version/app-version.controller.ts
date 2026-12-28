import { Controller, Get } from '@nestjs/common';

import { Public } from '../common/public.decorator';
import { AppVersionPolicyService } from './app-version-policy.service';

@Controller('version-policy')
export class AppVersionController {
  constructor(private readonly policy: AppVersionPolicyService) {}

  @Get()
  @Public()
  async getPolicy() {
    return { minimumVersion: await this.policy.getMinimumVersion() };
  }
}