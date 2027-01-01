const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Every id that we make has this shape. Anything else was typed by somebody. */
export function isId(text: string): boolean {
  return ID.test(text);
}
