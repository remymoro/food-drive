import { isIPv4, isIPv6 } from 'node:net';

/**
 * The part of an address that a visitor cannot change at will. In IPv6 one home receives
 * billions of addresses, which share their first four groups.
 */
export function networkOf(address = ''): string {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '');
  if (isIPv4(plain)) {
    return plain;
  }
  if (!isIPv6(plain)) {
    return 'unknown';
  }
  const [start = '', end] = plain.toLowerCase().split('::');
  const groupsOf = (text: string | undefined) => (text ? text.split(':') : []);
  const missing = 8 - groupsOf(start).length - groupsOf(end).length;
  const zeros = Array.from({ length: end === undefined ? 0 : missing }, () => '0');
  return [...groupsOf(start), ...zeros, ...groupsOf(end)]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':');
}
