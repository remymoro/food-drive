import { BadRequestException } from '@nestjs/common';
import type { RecordWeighingCommand } from '@food-drive/food-drive-application';
import { hasExactly, isText } from '../read-texts.js';

/** Takes the lines of a weighing out of a body. Whether they make sense is for the rules. */
export function readLines(body: unknown): RecordWeighingCommand['lines'] {
  if (!hasExactly(body, 'lines') || !Array.isArray(body.lines)) {
    throw new BadRequestException();
  }
  return body.lines.map((line: unknown) => {
    if (!hasExactly(line, 'productId', 'kilograms')) {
      throw new BadRequestException();
    }
    const { productId, kilograms } = line;
    if (!isText(productId) || typeof kilograms !== 'number') {
      throw new BadRequestException();
    }
    return { productId, kilograms };
  });
}
