import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { App } from './app.js';

describe('the website', () => {
  it('asks who is there before anything else', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    const page = TestBed.createComponent(App);
    await page.whenStable();

    const titles = page.nativeElement.querySelectorAll('h1');

    expect(Array.from(titles, (title: Element) => title.textContent)).toEqual([
      'Collecte alimentaire',
    ]);
    expect(page.nativeElement.querySelector('input[type=password]')).not.toBeNull();
  });
});
