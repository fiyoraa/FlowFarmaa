import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { EnvConfig } from '../config/env.validation';
import { PrismaService } from './prisma.service';
import { MONGO_MODELS } from './schemas';

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => {
        const uri =
          process.env.NODE_ENV === 'test' && process.env.MONGODB_URI
            ? process.env.MONGODB_URI
            : configService.get('MONGODB_URI', { infer: true });
        return {
          uri,
          serverSelectionTimeoutMS: 3000,
          retryAttempts: 1,
          retryDelay: 500,
        };
      },
    }),
    MongooseModule.forFeature(MONGO_MODELS),
  ],
  providers: [PrismaService],
  exports: [PrismaService, MongooseModule],
})
export class DatabaseModule {}
