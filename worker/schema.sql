-- قاعدة بيانات المزامنة السحابية لتطبيق عقار
CREATE TABLE IF NOT EXISTS vaults (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL,
  data TEXT,
  updated_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vaults_created ON vaults (created_at);

-- سندات الاستلام المختصرة (روابط قصيرة)
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_receipts_created ON receipts (created_at);

-- ربط الموقع بالخزنة والرقم السري (للدخول من أي جهاز)
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  vault_id TEXT NOT NULL,
  vault_key TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- حد محاولات الدخول
CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY (ip_hash, window_start)
);
