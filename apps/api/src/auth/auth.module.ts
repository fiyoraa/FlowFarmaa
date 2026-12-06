import { Global, Module } from '@nestjs/common';
import { AccessPolicyService } from './access-policy.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { JwtTokenService } from './jwt-token.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtTokenService, AccessPolicyService, JwtAuthGuard, RolesGuard],
  exports: [JwtTokenService, AccessPolicyService, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
