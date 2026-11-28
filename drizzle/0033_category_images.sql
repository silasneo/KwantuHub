ALTER TABLE `categories` ADD `imageUrl` varchar(512);
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/african-food-groceries.webp' WHERE `slug` = 'african-food-groceries' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/agriculture-african-products.webp' WHERE `slug` = 'agriculture-african-products' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/arts-crafts-culture.webp' WHERE `slug` = 'arts-crafts-culture' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/automotive-transport.webp' WHERE `slug` = 'automotive-transport' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/beauty-personal-care.webp' WHERE `slug` = 'beauty-personal-care' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/community-organizations.webp' WHERE `slug` = 'community-organizations' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/education-learning.webp' WHERE `slug` = 'education-learning' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/events-celebrations.webp' WHERE `slug` = 'events-celebrations' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/family-community.webp' WHERE `slug` = 'family-community' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/fashion-textiles.webp' WHERE `slug` = 'fashion-textiles' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/health-wellness.webp' WHERE `slug` = 'health-wellness' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/home-living.webp' WHERE `slug` = 'home-living' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/jobs-opportunities.webp' WHERE `slug` = 'jobs-opportunities' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/media-music-entertainment.webp' WHERE `slug` = 'media-music-entertainment' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/other-general.webp' WHERE `slug` = 'other-general' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/professional-business-services.webp' WHERE `slug` = 'professional-business-services' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/real-estate-housing.webp' WHERE `slug` = 'real-estate-housing' AND `imageUrl` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET `imageUrl` = '/images/categories/travel-experiences.webp' WHERE `slug` = 'travel-experiences' AND `imageUrl` IS NULL;
