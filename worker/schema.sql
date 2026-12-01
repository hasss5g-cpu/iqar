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
