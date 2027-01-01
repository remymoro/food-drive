import { provideHttpClient } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app.js';

await bootstrapApplication(App, { providers: [provideHttpClient()] });
