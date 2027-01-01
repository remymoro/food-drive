import { createInterface } from 'node:readline/promises';
import { type Readable, Writable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { DomainError } from '@food-drive/shared-domain';

/**
 * Never an argument of the command: those stay in the history of the terminal, and every
 * program of the machine can see them.
 */
export async function readPassword(
  input: Readable & { isTTY?: boolean },
  output: Writable,
): Promise<string> {
  if (!input.isTTY) {
    return (await text(input)).split(/\r?\n/, 1)[0] ?? '';
  }
  const silence = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = createInterface({ input, output: silence, terminal: true });
  terminal.once('SIGINT', () => process.exit(130));
  const ask = async (question: string) => {
    output.write(question);
    const answer = await terminal.question('');
    output.write('\n');
    return answer;
  };
  try {
    const password = await ask('Password: ');
    if ((await ask('Again: ')) !== password) {
      throw new DomainError('password-typed-differently', 'The two passwords are different.');
    }
    return password;
  } finally {
    terminal.close();
  }
}
