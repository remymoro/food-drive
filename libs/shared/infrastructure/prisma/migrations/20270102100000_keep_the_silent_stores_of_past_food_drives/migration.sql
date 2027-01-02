-- From now on, the first closure writes down the stores that never answered. The food drives that
-- were closed before were invented: they receive the stores of today, once.
INSERT INTO "food_drive"."store_participation" ("food_drive_id", "store_id", "managing_center_id")
SELECT "food_drive"."id", "store"."id", "store"."center_id"
FROM "food_drive"."food_drive" CROSS JOIN "directory"."store"
WHERE "food_drive"."status" IN ('finished', 'correcting')
ON CONFLICT DO NOTHING;
