DROP TABLE IF EXISTS `rounds`;
DROP TABLE IF EXISTS `games`;
DROP TABLE IF EXISTS `multiplayer_rooms`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
INSERT IGNORE INTO `users` (`id`, `username`, `email`, `password_hash`) VALUES (1, 'AI', 'ai@geoguesser.local', 'system_user_no_login');

CREATE TABLE IF NOT EXISTS `games` (
  `id` varchar(100) NOT NULL,
  `user_id` int NOT NULL,
  `mode` varchar(20) NOT NULL DEFAULT 'solo',
  `region_type` varchar(50) DEFAULT 'global',
  `region_value` varchar(100) DEFAULT 'global',
  `total_score` int DEFAULT '0',
  `total_rounds` int DEFAULT '5',
  `current_round` int DEFAULT '0',
  `locations_json` text NOT NULL,
  `status` varchar(20) DEFAULT 'active',
  `time_left` int DEFAULT '120',
  `hints_enabled` tinyint(1) DEFAULT '1',
  `current_hint` text,
  `hint_used` tinyint(1) DEFAULT '0',
  `room_id` varchar(100) DEFAULT NULL,
  `is_deleted` tinyint(1) DEFAULT '0',
  `decay_km` decimal(10,2) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `games_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `rounds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `game_id` varchar(100) NOT NULL,
  `round_number` int NOT NULL,
  `location_name` varchar(255) DEFAULT NULL,
  `guess_lat` double DEFAULT NULL,
  `guess_lng` double DEFAULT NULL,
  `actual_lat` double NOT NULL,
  `actual_lng` double NOT NULL,
  `actual_pano_id` varchar(100) DEFAULT NULL,
  `distance_km` double DEFAULT NULL,
  `score` int DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `game_id` (`game_id`),
  CONSTRAINT `rounds_ibfk_1` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `multiplayer_rooms` (
  `id` varchar(100) NOT NULL,
  `host_id` int NOT NULL,
  `guest_id` int DEFAULT NULL,
  `host_username` varchar(50) NOT NULL,
  `guest_username` varchar(50) DEFAULT NULL,
  `region_type` varchar(50) DEFAULT 'global',
  `region_value` varchar(100) DEFAULT 'global',
  `total_rounds` int DEFAULT '5',
  `status` varchar(20) DEFAULT 'waiting',
  `locations_json` text,
  `current_hint` text,
  `hints_enabled` tinyint(1) DEFAULT '1',
  `decay_km` decimal(10,2) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `host_id` (`host_id`),
  CONSTRAINT `multiplayer_rooms_ibfk_1` FOREIGN KEY (`host_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
