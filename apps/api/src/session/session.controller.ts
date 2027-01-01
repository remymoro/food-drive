import { Body, Controller, Get, HttpCode, Inject, Ip, Post, Res } from '@nestjs/common';
import { SignIn, type SignedInAccount } from '@food-drive/identity-application';
import type { Response } from 'express';
import { CurrentAccount, Public, SignedIn } from '../access/access.js';
import { readTexts } from '../read-texts.js';
import { networkOf } from './network-of.js';
import { COOKIE_OPTIONS, SESSION_COOKIE } from './session-cookie.js';

@Controller('api/session')
export class SessionController {
  constructor(@Inject(SignIn) private readonly signIn: SignIn) {}

  @Public()
  @Post()
  @HttpCode(204)
  async open(
    @Body() body: unknown,
    @Ip() ip: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { login, password } = readTexts(body, 'login', 'password');
    const session = await this.signIn.execute({ login, password, address: networkOf(ip) });
    response.cookie(SESSION_COOKIE, session.token, {
      ...COOKIE_OPTIONS,
      expires: session.expiresAt,
    });
  }

  @SignedIn()
  @Get()
  read(@CurrentAccount() { login }: SignedInAccount): { login: string } {
    return { login };
  }
}
