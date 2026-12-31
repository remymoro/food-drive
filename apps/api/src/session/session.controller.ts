import { Body, Controller, HttpCode, Inject, Ip, Post } from '@nestjs/common';
import { SignIn } from '@food-drive/identity-application';
import { Public } from '../access/public.js';
import { readTexts } from '../read-texts.js';
import { networkOf } from './network-of.js';

@Controller('api/session')
export class SessionController {
  constructor(@Inject(SignIn) private readonly signIn: SignIn) {}

  @Public()
  @Post()
  @HttpCode(204)
  async open(@Body() body: unknown, @Ip() ip: string | undefined): Promise<void> {
    const { login, password } = readTexts(body, 'login', 'password');
    await this.signIn.execute({ login, password, address: networkOf(ip) });
  }
}
