-- setup_riders.sql
-- Run this in phpMyAdmin to seed 5 sample delivery riders
-- These are stored in localStorage (deliveryRiders), not in DB users table
-- But this SQL shows the structure for reference

-- If you want to add delivery users to the users table:
INSERT IGNORE INTO users (username, password, role, phone) VALUES
  ('rider1', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uZutHiiiC', 'delivery', '0911000001'),
  ('rider2', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uZutHiiiC', 'delivery', '0911000002'),
  ('rider3', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uZutHiiiC', 'delivery', '0911000003'),
  ('rider4', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uZutHiiiC', 'delivery', '0911000004'),
  ('rider5', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uZutHiiiC', 'delivery', '0911000005');
-- Default password for all: 'password' (hashed above)
-- Change passwords after seeding!
