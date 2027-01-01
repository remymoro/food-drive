import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Ip,
  Post,
  Res,
} from '@nestjs/common';
import { type SignedInAccount, SignIn, SignOut } from '@food-drive/identity-application';
import type { Response } from 'express';
import { CurrentAccount, Public, SignedIn } from '../access/access.js';
import { readTexts } from '../read-texts.js';
import { networkOf } from './network-of.js';
import { COOKIE_OPTIONS, readSessionToken, SESSION_COOKIE } from './session-cookie.js';

/** What the screens need to open the right space. */
interface SessionBody {
  login: string;
  role: 'administrator' | 'center';
  centerId?: string;
}

@Controller('api/session')
export class SessionController {
  constructor(
    @Inject(SignIn) private readonly signIn: SignIn,
    @Inject(SignOut) private readonly signOut: SignOut,
  ) {}

  @Public()
  @Post()
  @HttpCode(204)
  async open(
    @Body() body: unknown,
    @Ip() ip: string | undefined,
    @Headers('cookie') cookies: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { login, password } = readTexts(body, 'login', 'password');
    const session = await this.signIn.execute({ login, password, address: networkOf(ip) });
    // The browser only keeps the new one: the session it leaves must not live on.
    await this.end(cookies);
    response.cookie(SESSION_COOKIE, session.token, {
      ...COOKIE_OPTIONS,
      expires: session.expiresAt,
    });
  }

  @SignedIn()
  @Get()
  read(@CurrentAccount() { login, role }: SignedInAccount): SessionBody {
    return role.kind === 'center'
      ? { login, role: role.kind, centerId: role.centerId }
      : { login, role: role.kind };
  }

  /** Public, so that a session already over can also be left without an error. */
  @Public()
  @Delete()
  @HttpCode(204)
  async close(
    @Headers('cookie') cookies: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.end(cookies);
    response.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
  }

  private async end(cookies: string | undefined): Promise<void> {
    const token = readSessionToken(cookies);
    if (token !== undefined) {
      await this.signOut.execute(token);
    }
  }
}
