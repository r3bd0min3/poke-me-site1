CREATE TABLE "post_comment_nuzzles" (
	"comment_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "post_comment_nuzzles_comment_id_user_id_pk" PRIMARY KEY("comment_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "post_comment_nuzzles" ADD CONSTRAINT "post_comment_nuzzles_comment_id_post_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."post_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_comment_nuzzles" ADD CONSTRAINT "post_comment_nuzzles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_comment_nuzzles_user_idx" ON "post_comment_nuzzles" USING btree ("user_id","created_at");