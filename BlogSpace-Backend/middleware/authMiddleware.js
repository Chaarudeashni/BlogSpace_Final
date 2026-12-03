const jwt = require('jsonwebtoken');

/*
 * Reads and verifies the login cookie.
 * Returns { user } when the visitor is logged in, or { error } with a message.
 */
function readSession(req) {
    const token = req.cookies && req.cookies.blogspace_token;
    if (!token) return { error: 'Please log in to continue.' };

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, {
            issuer: 'blogspace',
            audience: 'blogspace-users'
        });
        const user = { id: Number(payload.id), email: payload.email };
        if (!Number.isInteger(user.id) || user.id < 1) {
            return { error: 'Invalid login session. Please log in again.' };
        }
        return { user };
    } catch (error) {
        return { error: 'Your session has expired. Please log in again.' };
    }
}

// STRICT: blocks the request with 401 unless the visitor is logged in.
// Used on every route that creates, changes or reveals private data.
function requireAuth(req, res, next) {
    const session = readSession(req);
    if (session.error) return res.status(401).json({ message: session.error });
    req.user = session.user;
    next();
}

// OPTIONAL: never blocks. Sets req.user when logged in, or null for guests.
// Used by /api/me so a guest visit is a normal answer instead of a red 401 error.
requireAuth.optional = function optionalAuth(req, res, next) {
    req.user = readSession(req).user || null;
    next();
};

module.exports = requireAuth;
