import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { SignIn } from '@food-drive/identity-application';
import { Public } from '../access/public.js';
import { readTexts } from '../read-texts.js';

@Controller('api/session')
export class SessionController {
  constructor(@Inject(SignIn) private readonly signIn: SignIn) {}

  @Public()
  @Post()
  @HttpCode(204)
  async open(@Body() body: unknown): Promise<void> {
    await this.signIn.execute(readTexts(body, 'login', 'password'));
  }
}
