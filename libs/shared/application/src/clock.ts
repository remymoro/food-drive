/** Port: the only way for a use case to know what time it is. */
export interface Clock {
  now(): Date;
}
