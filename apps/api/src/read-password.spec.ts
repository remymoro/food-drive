import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readPassword } from './read-password.js';

function terminal(isTTY: boolean) {
  const input = Object.assign(new PassThrough(), { isTTY });
  const output = new PassThrough();
  let shown = '';
  output.on('data', (data) => (shown += data));
  return { input, output, shown: () => shown };
}

describe('the password given to a program', () => {
  it('is the first line of what another program sends', async () => {
    const { input, output } = terminal(false);
    input.end('correct horse \nsomething else\n');

    expect(await readPassword(input, output)).toBe('correct horse ');
  });

  it('is typed twice by a person, and never shown', async () => {
    const { input, output, shown } = terminal(true);
    const password = readPassword(input, output);
    await expect.poll(shown).toContain('Password: ');
    input.write('correct horse\r');
    await expect.poll(shown).toContain('Again: ');
    input.write('correct horse\r');

    expect(await password).toBe('correct horse');
    expect(shown()).toBe('Password: \nAgain: \n');
  });

  it('is refused when the person types something else the second time', async () => {
    const { input, output, shown } = terminal(true);
    const password = readPassword(input, output);
    const refusal = expect(password).rejects.toMatchObject({ code: 'password-typed-differently' });
    await expect.poll(shown).toContain('Password: ');
    input.write('correct horse\r');
    await expect.poll(shown).toContain('Again: ');
    input.write('correct house\r');

    await refusal;
  });
});
