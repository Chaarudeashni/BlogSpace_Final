require('dotenv').config();

const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const db = require('./db');
const requireAuth = require('./middleware/authMiddleware');

const app = express();
const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
    console.error('ERROR: Set JWT_SECRET in your environment (at least 32 characters). Backend startup stopped.');
    process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

// Where the website files (HTML/CSS/JS) live. The server serves them, so the
// website and the API share ONE address (same origin) - no CORS or cookie trouble.
const FRONTEND_DIR = process.env.FRONTEND_DIR || path.join(__dirname, '..', 'Blog_Application');

// Render (and most hosts) put a proxy in front of your app. This lets Express see
// the visitor's real IP address and know the request arrived over HTTPS.
if (IS_PROD) app.set('trust proxy', 1);

// Extra browser origins allowed to call the API (only needed if the frontend is
// hosted on a DIFFERENT address, e.g. VS Code Live Server on port 5500).
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

// Keep these in sync with the dropdown in the frontend (js/script.js).
const CATEGORIES = ['Technology', 'Education', 'Lifestyle', 'Programming', 'Other'];
const LIMITS = { name: 100, email: 255, passwordMin: 6, passwordMax: 72, title: 150, content: 15000 };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------------------------------------------ */
/* Middleware (runs on every request, in this order)                   */
/* ------------------------------------------------------------------ */

// Security headers (blocks clickjacking, content sniffing, injected scripts...).
// "upgrade-insecure-requests" is switched off so plain http://localhost still works.
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: { useDefaults: true, directives: { 'upgrade-insecure-requests': null } }
}));

app.use(cors((req, callback) => {
    const origin = req.header('Origin');
    // Browsers attach an Origin header even to same-site POST requests, so the
    // site's own address must always be accepted.
    const isSameOrigin = origin && origin === `${req.protocol}://${req.get('host')}`;
    const allowed = !origin || isSameOrigin || allowedOrigins.includes(origin);
    callback(allowed ? null : new Error('Origin is not allowed by CORS'), { origin: allowed, credentials: true });
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Brute-force protection: limits login and registration attempts per IP address.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a few minutes and try again.' }
});
app.use('/api/login', authLimiter);
app.use('/api/register', authLimiter);

/* ------------------------------------------------------------------ */
/* Cookie + token helpers                                              */
/* ------------------------------------------------------------------ */

// "lax" is right when the site and API share one address (our default).
// Use COOKIE_SAMESITE=none ONLY if you host the frontend on another domain.
const sameSite = ['lax', 'strict', 'none'].includes(process.env.COOKIE_SAMESITE)
    ? process.env.COOKIE_SAMESITE
    : 'lax';

const cookieOptions = {
    httpOnly: true,                              // JavaScript in the page cannot read the token
    secure: IS_PROD || sameSite === 'none',      // HTTPS-only in production
    sameSite,
    path: '/',
    maxAge: 60 * 60 * 1000                       // 1 hour
};

function createToken(user) {
    return jwt.sign(
        { id: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: '1h', issuer: 'blogspace', audience: 'blogspace-users' }
    );
}

function publicUser(user) {
    return { id: user.id, name: user.name, email: user.email };
}

// Checks title/category/content and returns either { error } or clean values.
function validateBlog(body) {
    const title = String(body.title || '').trim();
    const category = String(body.category || '').trim();
    const content = String(body.content || '').trim();

    if (!title || !category || !content) return { error: 'Title, category and content are required.' };
    if (title.length > LIMITS.title) return { error: `Title must be ${LIMITS.title} characters or fewer.` };
    if (content.length > LIMITS.content) return { error: `Content must be ${LIMITS.content} characters or fewer.` };
    if (!CATEGORIES.includes(category)) return { error: 'Please choose a valid category.' };
    return { title, category, content };
}

/* ------------------------------------------------------------------ */
/* API routes                                                          */
/* ------------------------------------------------------------------ */

// Used by hosting platforms to check the app is alive.
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
});

// Registration: passwords are stored as bcrypt hashes.
app.post('/api/register', async (req, res) => {
    try {
        const body = req.body || {};
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!name || !email || !password) {
            return res.status(400).json({ message: 'All fields are required.' });
        }
        if (name.length > LIMITS.name) {
            return res.status(400).json({ message: `Name must be ${LIMITS.name} characters or fewer.` });
        }
        if (email.length > LIMITS.email || !EMAIL_PATTERN.test(email)) {
            return res.status(400).json({ message: 'Please enter a valid email address.' });
        }
        if (password.length < LIMITS.passwordMin || password.length > LIMITS.passwordMax) {
            return res.status(400).json({
                message: `Password must be between ${LIMITS.passwordMin} and ${LIMITS.passwordMax} characters.`
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        db.query(
            'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
            [name, email, hashedPassword],
            (err, result) => {
                if (err) {
                    if (err.code === 'ER_DUP_ENTRY') {
                        return res.status(409).json({ message: 'Email already registered.' });
                    }
                    console.error('Registration database error:', err);
                    return res.status(500).json({ message: 'Database error while registering.' });
                }
                return res.status(201).json({
                    message: 'Registration successful. Please log in.',
                    user: { id: result.insertId, name, email }
                });
            }
        );
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error during registration.' });
    }
});

// Login: issue an HttpOnly JWT cookie; no token is stored in localStorage.
app.post('/api/login', (req, res) => {
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    db.query('SELECT id, name, email, password FROM users WHERE email = ? LIMIT 1', [email], async (err, rows) => {
        if (err) {
            console.error('Login database error:', err);
            return res.status(500).json({ message: 'Database error during login.' });
        }
        // Same message for "no such email" and "wrong password" so attackers cannot
        // discover which emails are registered.
        if (!rows.length) return res.status(401).json({ message: 'Invalid email or password.' });

        try {
            const user = rows[0];
            const matches = await bcrypt.compare(password, user.password);
            if (!matches) return res.status(401).json({ message: 'Invalid email or password.' });

            res.cookie('blogspace_token', createToken(user), cookieOptions);
            return res.json({ message: 'Login successful.', user: publicUser(user) });
        } catch (error) {
            console.error('Login error:', error);
            return res.status(500).json({ message: 'Server error during login.' });
        }
    });
});

// Logout clears the authentication cookie.
app.post('/api/logout', (req, res) => {
    res.clearCookie('blogspace_token', cookieOptions);
    res.json({ message: 'Logged out successfully.' });
});

// Who is logged in right now? Returns { user: {...} } or { user: null } for guests.
// It answers 200 for guests on purpose, so visitors never see red errors in the console.
app.get('/api/me', requireAuth.optional, (req, res) => {
    if (!req.user) return res.json({ user: null });

    db.query('SELECT id, name, email FROM users WHERE id = ? LIMIT 1', [req.user.id], (err, rows) => {
        if (err) {
            console.error('Profile database error:', err);
            return res.status(500).json({ message: 'Unable to load profile.' });
        }
        // Token is valid but the account was deleted: treat as logged out.
        if (!rows.length) return res.json({ user: null });
        res.json({ user: publicUser(rows[0]) });
    });
});

// Public feed.
app.get('/api/blogs', (req, res) => {
    const sql = `
        SELECT blogs.id, blogs.title, blogs.category, blogs.content,
               blogs.author_id, users.name AS author, blogs.created_at AS createdAt
        FROM blogs
        JOIN users ON blogs.author_id = users.id
        ORDER BY blogs.created_at DESC, blogs.id DESC
    `;
    db.query(sql, (err, rows) => {
        if (err) {
            console.error('Fetch blogs error:', err);
            return res.status(500).json({ message: 'Unable to fetch blogs.' });
        }
        res.json({ message: 'Blogs fetched successfully.', blogs: rows });
    });
});

// Authenticated user's own blogs only. The user ID comes from the verified JWT.
app.get('/api/my-blogs', requireAuth, (req, res) => {
    const sql = `
        SELECT id, title, category, content, author_id, created_at AS createdAt
        FROM blogs
        WHERE author_id = ?
        ORDER BY created_at DESC, id DESC
    `;
    db.query(sql, [req.user.id], (err, rows) => {
        if (err) {
            console.error('My blogs error:', err);
            return res.status(500).json({ message: 'Unable to fetch your blogs.' });
        }
        res.json({ blogs: rows });
    });
});

// Public single-blog details.
app.get('/api/blogs/:id', (req, res) => {
    const blogId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(blogId) || blogId < 1) return res.status(400).json({ message: 'Invalid blog ID.' });

    const sql = `
        SELECT blogs.id, blogs.title, blogs.category, blogs.content,
               blogs.author_id, users.name AS author, blogs.created_at AS createdAt
        FROM blogs JOIN users ON blogs.author_id = users.id
        WHERE blogs.id = ?
    `;
    db.query(sql, [blogId], (err, rows) => {
        if (err) {
            console.error('Blog details error:', err);
            return res.status(500).json({ message: 'Unable to fetch blog details.' });
        }
        if (!rows.length) return res.status(404).json({ message: 'Blog not found.' });
        res.json({ blog: rows[0] });
    });
});

// Create blog: never accept author or author_id from the browser.
app.post('/api/blogs', requireAuth, (req, res) => {
    const blog = validateBlog(req.body || {});
    if (blog.error) return res.status(400).json({ message: blog.error });

    db.query(
        'INSERT INTO blogs (title, category, content, author_id) VALUES (?, ?, ?, ?)',
        [blog.title, blog.category, blog.content, req.user.id],
        (err, result) => {
            if (err) {
                console.error('Create blog error:', err);
                return res.status(500).json({ message: 'Unable to publish blog.' });
            }
            res.status(201).json({ message: 'Blog published successfully.', blogId: result.insertId });
        }
    );
});

// Update only a blog owned by the logged-in user.
app.put('/api/blogs/:id', requireAuth, (req, res) => {
    const blogId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(blogId) || blogId < 1) return res.status(400).json({ message: 'Invalid blog ID.' });

    const blog = validateBlog(req.body || {});
    if (blog.error) return res.status(400).json({ message: blog.error });

    // "AND author_id = ?" is what stops one user editing another user's post.
    const sql = 'UPDATE blogs SET title = ?, category = ?, content = ? WHERE id = ? AND author_id = ?';
    db.query(sql, [blog.title, blog.category, blog.content, blogId, req.user.id], (err, result) => {
        if (err) {
            console.error('Update blog error:', err);
            return res.status(500).json({ message: 'Unable to update blog.' });
        }
        if (!result.affectedRows) return res.status(404).json({ message: 'Blog not found or you do not have permission to edit it.' });
        res.json({ message: 'Blog updated successfully.' });
    });
});

// Delete only a blog owned by the logged-in user.
app.delete('/api/blogs/:id', requireAuth, (req, res) => {
    const blogId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(blogId) || blogId < 1) return res.status(400).json({ message: 'Invalid blog ID.' });
    db.query('DELETE FROM blogs WHERE id = ? AND author_id = ?', [blogId, req.user.id], (err, result) => {
        if (err) {
            console.error('Delete blog error:', err);
            return res.status(500).json({ message: 'Unable to delete blog.' });
        }
        if (!result.affectedRows) return res.status(404).json({ message: 'Blog not found or you do not have permission to delete it.' });
        res.json({ message: 'Blog deleted successfully.' });
    });
});

// Any other /api/... address is a mistake: answer with JSON, not an HTML page.
app.use('/api', (req, res) => {
    res.status(404).json({ message: 'API route not found.' });
});

/* ------------------------------------------------------------------ */
/* Website (frontend) files                                            */
/* ------------------------------------------------------------------ */

app.use(express.static(FRONTEND_DIR, { maxAge: IS_PROD ? '1h' : 0 }));

app.use((req, res) => {
    res.status(404).sendFile(path.join(FRONTEND_DIR, '404.html'));
});

/* ------------------------------------------------------------------ */
/* Error handler (must be last)                                        */
/* ------------------------------------------------------------------ */

app.use((err, req, res, next) => {
    if (err.message === 'Origin is not allowed by CORS') {
        return res.status(403).json({ message: 'This website is not allowed to use the API.' });
    }
    // Malformed JSON and similar client mistakes.
    if (err.status && err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({ message: 'Invalid request.' });
    }
    console.error('Unhandled server error:', err.message);
    res.status(500).json({ message: 'Unexpected server error.' });
});

app.listen(PORT, () => {
    console.log(`BlogSpace backend running at http://localhost:${PORT}`);
});
