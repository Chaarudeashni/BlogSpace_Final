/*
 * Creates the BlogSpace tables using the same DB_* settings as the server.
 * Run it once after setting up your .env:   npm run db:init
 *
 * It only uses CREATE TABLE IF NOT EXISTS, so running it again is harmless
 * and it never deletes existing data.
 */
const fs = require('fs');
const path = require('path');
const db = require('../db');

const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');

// Remove "-- comments", then split the file into individual statements.
const statements = fs
    .readFileSync(schemaPath, 'utf8')
    .replace(/--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

async function run() {
    const connection = db.promise();
    try {
        for (const statement of statements) {
            await connection.query(statement);
        }
        console.log(`Database ready: ${statements.length} statements executed.`);
    } catch (error) {
        console.error('Database setup failed:', error.message);
        process.exitCode = 1;
    } finally {
        db.end();
    }
}

run();
