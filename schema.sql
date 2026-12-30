CREATE TABLE IF NOT EXISTS secrets (id INTEGER PRIMARY KEY, key TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS oauth (state TEXT PRIMARY KEY, browser TEXT, verifier TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, sub TEXT, name TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, token TEXT, start INTEGER,
      offset INTEGER, round INTEGER, total REAL, expires INTEGER);
CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, sub TEXT NOT NULL,
      played INTEGER, rank TEXT, score TEXT, seed INTEGER);
CREATE TABLE IF NOT EXISTS ranking_names (sub TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS daily_records ON records(played);
CREATE INDEX IF NOT EXISTS history ON records(sub, played DESC);

INSERT OR IGNORE INTO secrets VALUES(1,hex(randomblob(32)));
CREATE INDEX IF NOT EXISTS game_expiry ON games(expires);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS oauth_expiry ON oauth(expires);
CREATE UNIQUE INDEX IF NOT EXISTS one_round_per_user ON records(sub, played);
