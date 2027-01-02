-- On its own: a new value of a type cannot be used in the migration that adds it.
ALTER TABLE "food_drive"."notification" ADD CONSTRAINT "notification_store_check"
  CHECK (("type" IN ('store_received', 'store_handed_over')) = ("store_id" IS NOT NULL));
