import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRefrigerator } from '../guards/sensor-api-key.guard';

export const CurrentRefrigerator = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedRefrigerator => {
    const request = ctx.switchToHttp().getRequest<{ refrigerator?: AuthenticatedRefrigerator }>();
    if (!request.refrigerator) {
      throw new Error('CurrentRefrigerator decorator used without SensorApiKeyGuard');
    }
    return request.refrigerator;
  },
);
