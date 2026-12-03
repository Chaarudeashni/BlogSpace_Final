-- BlogSpace database schema (MySQL 8 / MariaDB / TiDB compatible)
-- Safe to run more than once: tables are only created if they do not exist yet.

CREATE TABLE IF NOT EXISTS users (
    id         INT          NOT NULL AUTO_INCREMENT,
    name       VARCHAR(100) NOT NULL,
    email      VARCHAR(255) NOT NULL,
    password   VARCHAR(255) NOT NULL,            -- bcrypt hash, never plain text
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)            -- lets the API reject duplicate sign-ups
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS blogs (
    id         INT          NOT NULL AUTO_INCREMENT,
    title      VARCHAR(150) NOT NULL,
    category   VARCHAR(50)  NOT NULL,
    content    TEXT         NOT NULL,
    author_id  INT          NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_blogs_author (author_id),
    KEY idx_blogs_created (created_at),
    CONSTRAINT fk_blogs_author FOREIGN KEY (author_id)
        REFERENCES users (id) ON DELETE CASCADE  -- deleting a user removes their posts
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
