require('dotenv').config();
const mysql = require('mysql2');

/*
 * Database connection POOL.
 *
 * Why a pool instead of a single connection?
 * A single connection (mysql.createConnection) is closed by the database server
 * after it has been idle for a while, and after that EVERY request fails until
 * you restart the server. A pool opens several connections, replaces broken ones
 * automatically and shares them between requests.
 *
 * Every value comes from environment variables (.env locally, the hosting
 * dashboard in production) so no secret is ever written in the source code.
 */
const config = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'blogspace_user',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'blogspace_db',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
};

// Cloud databases (TiDB Cloud, PlanetScale, Aiven, AWS...) require an encrypted
// (TLS) connection. Set DB_SSL=true in the environment to turn it on.
if (String(process.env.DB_SSL || '').toLowerCase() === 'true') {
    config.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
}
// For a MySQL 8 server on YOUR OWN computer: lets the driver fetch the server's
// public key. Only enable this locally, never for a database over the internet.
if (String(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || '').toLowerCase() === 'true') {
    config.allowPublicKeyRetrieval = true;
}

// Optional: only needed if a LOCAL MySQL 8 server complains about
// "RSA public key is not available client side". Paste the server's public key
// into DB_SERVER_PUBLIC_KEY (use \n for new lines). Leave empty otherwise.
if (process.env.DB_SERVER_PUBLIC_KEY) {
    config.serverPublicKey = process.env.DB_SERVER_PUBLIC_KEY.replace(/\\n/g, '\n');
}

const db = mysql.createPool(config);

// Quick start-up check so you immediately see whether the database is reachable.
db.getConnection((err, connection) => {
    if (err) {
        console.error('MySQL connection failed:', err.message);
        return;
    }
    console.log('MySQL Database Connected Successfully!');
    connection.release();
});

module.exports = db;
