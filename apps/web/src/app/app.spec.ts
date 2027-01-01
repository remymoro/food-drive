import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { App } from './app.js';

describe('the website', () => {
  it('says what it is for, in its main title', async () => {
    const page = TestBed.createComponent(App);
    await page.whenStable();

    const titles = page.nativeElement.querySelectorAll('h1');

    expect(Array.from(titles, (title: Element) => title.textContent)).toEqual([
      'Collecte alimentaire',
    ]);
  });
});
