import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import type { RequestWithContext } from '../../common/http/request-context';
import { NodeEnvironment, type AppConfig } from '../../config/app-config';
import { AuthService } from '../auth/auth.service';
import { SessionUserDto } from '../auth/dto/auth.dto';
import { SESSION_COOKIE, buildSessionCookieOptions } from '../auth/session-cookie';
import { toSessionUserDto } from '../auth/session-user';
import {
  SignupCodeSentDto,
  SignupOptionsDto,
  SignupRequestDto,
  SignupVerifyDto,
} from './dto/signup.dto';
import { SignupService } from './signup.service';

/** Registro abierto con código por correo (ADR-0024). Sin sesión, como el login. */
@ApiTags('auth')
@Controller('auth/signup')
export class SignupController {
  constructor(
    private readonly signup: SignupService,
    private readonly auth: AuthService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Si el registro está abierto y qué incluye la cuenta gratuita' })
  @ApiResponse({ status: HttpStatus.OK, type: SignupOptionsDto })
  options(): Promise<SignupOptionsDto> {
    return this.signup.options();
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Envía al correo el código para crear la cuenta' })
  @ApiResponse({ status: HttpStatus.ACCEPTED, type: SignupCodeSentDto })
  request(
    @Body() body: SignupRequestDto,
    @Req() request: RequestWithContext,
  ): Promise<SignupCodeSentDto> {
    return this.signup.request(body, request.ip ?? 'desconocida');
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifica el código, crea la cuenta Gratuita y deja la sesión' })
  @ApiResponse({ status: HttpStatus.OK, type: SessionUserDto })
  async verify(
    @Body() body: SignupVerifyDto,
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUserDto> {
    const userId = await this.signup.verify(body.email, body.code, request.requestId);
    const sesion = await this.auth.openSession(userId, request.requestId);
    response.cookie(
      SESSION_COOKIE,
      sesion.token,
      buildSessionCookieOptions({
        secure: this.config.get('NODE_ENV', { infer: true }) === NodeEnvironment.Production,
        maxAgeMs: this.auth.sessionMaxAgeMs(),
      }),
    );
    return toSessionUserDto(sesion.user, this.config);
  }
}
