const db = require('../config/database');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function columnExists(table, column) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS count
       FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column]
  );
  return Number(rows[0].count) > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (!(await columnExists(table, column))) {
    await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    console.log(`[Migration] Added ${table}.${column}`);
  }
}

async function connectWithRetry() {
  let lastError;
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await db.query('SELECT 1');
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 30) await sleep(2000);
    }
  }
  throw lastError;
}

async function migrate() {
  await connectWithRetry();

  await addColumnIfMissing('users', 'verification_code', 'VARCHAR(10) DEFAULT NULL');
  await addColumnIfMissing('users', 'verification_code_expires', 'DATETIME DEFAULT NULL');
  await addColumnIfMissing('kos', 'payment_bank', 'VARCHAR(100) DEFAULT NULL');
  await addColumnIfMissing('kos', 'payment_account_no', 'VARCHAR(100) DEFAULT NULL');
  await addColumnIfMissing('kos', 'payment_account_name', 'VARCHAR(150) DEFAULT NULL');
  await addColumnIfMissing('kos', 'payment_note', 'TEXT DEFAULT NULL');
  await addColumnIfMissing('bookings', 'ktp_image', 'VARCHAR(255) DEFAULT NULL');

  const [statusRows] = await db.query(
    `SELECT column_type, column_default
       FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'status'`
  );
  if (statusRows.length && (
    !statusRows[0].COLUMN_TYPE.includes("'pending_verification'") ||
    !statusRows[0].COLUMN_TYPE.includes("'waiting_payment'") ||
    !statusRows[0].COLUMN_TYPE.includes("'pending_confirmation'") ||
    statusRows[0].COLUMN_DEFAULT !== 'pending_verification'
  )) {
    await db.query(
      `ALTER TABLE bookings
         MODIFY COLUMN status ENUM(
           'pending','pending_verification','waiting_payment','pending_confirmation',
           'approved','rejected','cancelled'
         ) NOT NULL DEFAULT 'pending_verification'`
    );
    console.log('[Migration] Expanded bookings.status values');
  }

  const [legacyRows] = await db.query(
    "UPDATE bookings SET status = 'pending_verification' WHERE status = 'pending'"
  );
  if (legacyRows.affectedRows) {
    console.log(`[Migration] Mapped ${legacyRows.affectedRows} legacy pending booking(s) to pending_verification`);
  }

  console.log('[Migration] Database schema is up to date');
}

migrate()
  .catch((error) => {
    console.error('[Migration] Failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end();
  });
