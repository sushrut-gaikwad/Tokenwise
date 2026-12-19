CREATE TABLE "leads" (
	"id" text PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"email" text NOT NULL,
	"company" text,
	"role" text,
	"spend_band" text,
	"intent" text NOT NULL,
	"submissions" integer DEFAULT 1 NOT NULL,
	"email_status" text DEFAULT 'pending' NOT NULL,
	"email_attempts" integer DEFAULT 0 NOT NULL,
	"email_last_attempt_at" timestamp with time zone,
	"email_message_id" text,
	"email_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" text PRIMARY KEY NOT NULL,
	"schema_version" integer NOT NULL,
	"workload" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"pricing_catalog_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "leads_report_email_intent_unique" ON "leads" USING btree ("report_id","email","intent");--> statement-breakpoint
CREATE INDEX "leads_email_idx" ON "leads" USING btree ("email");