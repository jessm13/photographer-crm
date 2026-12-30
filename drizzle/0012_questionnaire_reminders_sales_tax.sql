ALTER TYPE "public"."message_trigger" ADD VALUE 'questionnaire_reminder' BEFORE 'final_payment_reminder';--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "tax_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "questionnaire_reminder_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "questionnaire_last_reminder_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "sales_tax_basis_points" integer DEFAULT 0 NOT NULL;