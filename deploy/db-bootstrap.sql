-- /opt/academia/deploy/db-bootstrap.sql
-- VM 01 - executar como root do MySQL:
--   sudo mysql < db-bootstrap.sql
--
-- Troque <SENHA_DB> antes de rodar.

CREATE DATABASE IF NOT EXISTS academia
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'gym_user'@'10.0.8.%' IDENTIFIED BY '<SENHA_DB>';

GRANT ALL PRIVILEGES ON academia.* TO 'gym_user'@'10.0.8.%';

CREATE USER IF NOT EXISTS 'gym_user'@'localhost' IDENTIFIED BY '<SENHA_DB>';

GRANT ALL PRIVILEGES ON academia.* TO 'gym_user'@'localhost';

FLUSH PRIVILEGES;
