-- Only a reminder can come again. The start of a food drive is told once to each center: with the
-- unique index, no other number lets a second one in.
ALTER TABLE "food_drive"."notification" ADD CONSTRAINT "notification_start_once_check"
  CHECK ("type" <> 'food_drive_started' OR "occurrence" = 1);
