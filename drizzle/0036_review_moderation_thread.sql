CREATE TABLE `review_replies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reviewId` int NOT NULL,
	`authorId` int,
	`role` enum('vendor_response','buyer_rebuttal','vendor_final','admin_resolution') NOT NULL,
	`body` text NOT NULL,
	`hiddenAt` timestamp,
	`hiddenReason` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `review_replies_id` PRIMARY KEY(`id`),
	CONSTRAINT `review_reply_role_unique` UNIQUE(`reviewId`,`role`)
);
--> statement-breakpoint
ALTER TABLE `notifications` MODIFY COLUMN `notificationType` enum('inquiry_created','inquiry_reply_received','inquiry_resolved','vendor_approved','vendor_rejected','account_status_changed','vendor_status_changed','review_moderated','review_thread_reply','email_address_action_required','email_delivery_alert','contact_verification_otp','saved_search_match','saved_search_digest') NOT NULL;--> statement-breakpoint
ALTER TABLE `reviews` ADD `moderationReason` text;--> statement-breakpoint
ALTER TABLE `reviews` ADD `moderatedAt` timestamp;--> statement-breakpoint
ALTER TABLE `reviews` ADD `resubmissionCount` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `reviews` ADD `proofStoragePath` varchar(512);--> statement-breakpoint
ALTER TABLE `reviews` ADD `proofMimeType` varchar(64);--> statement-breakpoint
ALTER TABLE `review_replies` ADD CONSTRAINT `review_replies_reviewId_reviews_id_fk` FOREIGN KEY (`reviewId`) REFERENCES `reviews`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `review_replies` ADD CONSTRAINT `review_replies_authorId_users_id_fk` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;