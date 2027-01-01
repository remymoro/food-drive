import { BadRequestException } from '@nestjs/common';
import type { WeighingLineSnapshot } from '@food-drive/food-drive-domain';
import { hasExactly } from '../read-texts.js';

/** Takes the lines of a weighing out of a body. Whether they make sense is for the rules. */
export function readLines(body: unknown): WeighingLineSnapshot[] {
  if (!hasExactly(body, 'lines') || !Array.isArray(body.lines)) {
    throw new BadRequestException();
  }
  return body.lines.map((line: unknown) => {
    if (!hasExactly(line, 'productFamilyId', 'kilograms')) {
      throw new BadRequestException();
    }
    const { productFamilyId, kilograms } = line;
    if (typeof productFamilyId !== 'string' || typeof kilograms !== 'number') {
      throw new BadRequestException();
    }
    return { productFamilyId, kilograms };
  });
}
