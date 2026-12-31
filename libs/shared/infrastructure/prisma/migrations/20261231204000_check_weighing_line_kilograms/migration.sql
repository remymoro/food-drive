-- Prisma has no word for a check, so its schema does not show this one.
ALTER TABLE "food_drive"."weighing_line" ADD CONSTRAINT "weighing_line_kilograms_check" CHECK ("kilograms" BETWEEN 1 AND 2000);
