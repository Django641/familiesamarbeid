CREATE TABLE "dinners" (
	"day" date PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"ingredients" text[] DEFAULT '{}'::text[] NOT NULL,
	"at_home" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evening_runs" (
	"day" date PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "evening_push" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "dinners" ADD CONSTRAINT "dinners_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;