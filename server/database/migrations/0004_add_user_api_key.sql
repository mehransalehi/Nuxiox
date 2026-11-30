ALTER TABLE user_data ADD COLUMN user_api_key text;
--> statement-breakpoint
ALTER TABLE user_data ADD COLUMN deployment_status text DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE user_data ADD COLUMN deployment_id text;