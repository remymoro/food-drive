-- CreateIndex
CREATE UNIQUE INDEX "notification_food_drive_id_center_id_type_key" ON "food_drive"."notification"("food_drive_id", "center_id", "type");
