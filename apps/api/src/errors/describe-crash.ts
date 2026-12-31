const MOST_CAUSES = 3;

/**
 * What the log may say about a crash: its type, its code and the lines of our code it went
 * through. A message can repeat a password, an e-mail or what somebody typed, so it always
 * stays out, whatever the type of the error.
 */
export function describeCrash(error: unknown): string {
  const descriptions: string[] = [];
  let current = error;
  while (current instanceof Error && descriptions.length < MOST_CAUSES) {
    descriptions.push(describe(current));
    current = current.cause;
  }
  return descriptions.length > 0 ? descriptions.join('\nCaused by ') : typeof error;
}

function describe(error: Error): string {
  const code = 'code' in error && /^[A-Z0-9_]+$/i.test(String(error.code)) ? ` ${error.code}` : '';
  return [`${error.constructor.name}${code}`, ...framesOf(error)].join('\n');
}

/** The calls listed after the message, which may itself have several lines. */
function framesOf({ stack = '', message }: Error): string[] {
  const afterMessage = stack.slice(stack.indexOf(message) + message.length);
  return afterMessage.split('\n').filter((line) => /^ {4}at .*:\d+:\d+\)?$/.test(line));
}
