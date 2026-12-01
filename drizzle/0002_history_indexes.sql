CREATE INDEX "cardio_sessions_created_idx" ON "cardio_sessions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "workout_sessions_started_idx" ON "workout_sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "workout_sets_created_idx" ON "workout_sets" USING btree ("user_id","created_at");