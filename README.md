# BlogSpace

A full-stack blogging platform where people can register, log in, publish posts, and manage their own content from a personal dashboard. Built with **Node.js, Express and MySQL**, with a responsive vanilla HTML/CSS/JavaScript frontend and secure JWT cookie authentication.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-compatible-4479A1?logo=mysql&logoColor=white)
![License](https://img.shields.io/badge/license-ISC-blue)

**Live demo:** _add your deployed link here after deployment_ (see [Deployment](#deployment))

![BlogSpace home page](docs/screenshots/home-desktop.png)

---

## Table of contents

1. [Features](#features)
2. [Screenshots](#screenshots)
3. [Tech stack](#tech-stack)
4. [Project structure](#project-structure)
5. [Getting started](#getting-started)
6. [Environment variables](#environment-variables)
7. [API reference](#api-reference)
8. [Security](#security)
9. [Deployment](#deployment)
10. [Troubleshooting](#troubleshooting)
11. [Future improvements](#future-improvements)

---

## Features

**For visitors**
- Browse every published post on the home page
- Live search by title, topic, content or author
- Filter posts by category
- Read a full post on its own page

**For members**
- Register and log in (passwords are hashed, sessions use an HttpOnly cookie)
- Personal dashboard with profile details and post count
- Create, edit and delete **your own** posts
- Navigation that adapts to login state

**Quality**
- Fully responsive: tested at 320px, 375px, 768px and 1280px widths with no horizontal scrolling
- Mobile hamburger menu, large touch targets, 16px form fields (no zoom on iPhones)
- Loading skeletons, empty states and friendly error messages with a retry button
- Keyboard accessible: visible focus rings, ARIA labels, Escape closes the menu
- Respects the "reduce motion" system setting

## Screenshots

| Dashboard (desktop) | Reading a post (desktop) |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard-desktop.png) | ![Article](docs/screenshots/article-desktop.png) |

| Home (mobile) | Menu (mobile) | Editor (mobile) |
| --- | --- | --- |
| ![Home mobile](docs/screenshots/home-mobile.png) | ![Menu mobile](docs/screenshots/menu-mobile.png) | ![Editor mobile](docs/screenshots/editor-mobile.png) |

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3 (custom properties, grid, flexbox), vanilla JavaScript (ES2020) |
| Backend | Node.js 18+, Express 5 |
| Database | MySQL / MariaDB / TiDB Cloud (via `mysql2` connection pool) |
| Authentication | JSON Web Tokens in HttpOnly cookies, `bcryptjs` password hashing |
| Security | `helmet` (security headers), `express-rate-limit`, parameterised SQL queries, CORS allow-list |

## Project structure

```
BlogSpace/
├── Blog_Application/            # Frontend (served by the Node server)
│   ├── index.html               # Home: feed, search, category filter
│   ├── login.html / register.html
│   ├── dashboard.html           # Private: profile + my posts
│   ├── create-blog.html / edit-blog.html
│   ├── blog-details.html        # Single post
│   ├── 404.html
│   ├── css/style.css            # All styling and responsive rules
│   └── js/
│       ├── config.js            # Decides where the API lives
│       └── script.js            # All page logic
├── BlogSpace-Backend/           # Backend
│   ├── server.js                # Express app and API routes
│   ├── db.js                    # MySQL connection pool
│   ├── middleware/authMiddleware.js
│   ├── database/schema.sql      # Table definitions
│   ├── scripts/init-db.js       # Creates the tables (npm run db:init)
│   └── .env.example             # Template for your settings
├── docs/screenshots/
├── render.yaml                  # One-click Render deployment blueprint
└── README.md
```

The Express server **serves the frontend files as well as the API**, so the whole app runs from one address. That keeps login cookies simple and secure (no cross-site cookie issues) and means only one service needs deploying.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- MySQL 8 (or MariaDB) running locally, or a cloud MySQL-compatible database

### 1. Get the code

```bash
git clone https://github.com/Chaarudeashni/BlogSpace-Authentication.git
cd BlogSpace-Authentication/BlogSpace-Backend
```

### 2. Create the database and a user

Open the MySQL shell (`mysql -u root -p`) and run:

```sql
CREATE DATABASE blogspace_db CHARACTER SET utf8mb4;
CREATE USER 'blogspace_user'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON blogspace_db.* TO 'blogspace_user'@'localhost';
FLUSH PRIVILEGES;
```

### 3. Configure the environment

```bash
cp .env.example .env
```

Open `.env`, fill in `DB_PASSWORD`, then generate a secret for `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Paste the output after `JWT_SECRET=` (no quotes).

### 4. Install, create the tables, run

```bash
npm install
npm run db:init     # creates the users and blogs tables
npm run dev         # starts the server with auto-restart
```

You should see:

```
BlogSpace backend running at http://localhost:5000
MySQL Database Connected Successfully!
```

### 5. Open the app

Visit **http://localhost:5000**. The server delivers both the website and the API.

> **Using VS Code Live Server instead?** Open `Blog_Application/index.html` with Live Server (port 5500/5501). `js/config.js` automatically points the API at `http://localhost:5000/api`. Use `localhost` consistently (not `127.0.0.1`) so the login cookie works.

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `JWT_SECRET` | Yes | – | Signs login tokens. At least 32 characters. |
| `DB_HOST` | Yes | `localhost` | Database host. |
| `DB_PORT` | No | `3306` | Database port (TiDB Cloud uses `4000`). |
| `DB_USER` | Yes | `blogspace_user` | Database user. |
| `DB_PASSWORD` | Yes | – | Database password. |
| `DB_NAME` | Yes | `blogspace_db` | Database name. |
| `DB_SSL` | No | `false` | Set `true` for cloud databases that require TLS. |
| `PORT` | No | `5000` | Port the server listens on (hosts set this for you). |
| `NODE_ENV` | No | – | Set `production` when deployed: enables secure cookies. |
| `CORS_ORIGINS` | No | Live Server ports | Extra origins allowed to call the API. |
| `COOKIE_SAMESITE` | No | `lax` | Use `none` only if the frontend is on a different domain. |
| `AUTH_RATE_LIMIT_MAX` | No | `20` | Login/register attempts per IP per 15 minutes. |

## API reference

Base URL: `/api`. Request and response bodies are JSON. 🔒 means a valid login cookie is required.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | – | Health check. |
| `POST` | `/register` | – | Create an account (`name`, `email`, `password`). |
| `POST` | `/login` | – | Log in; sets the HttpOnly cookie. |
| `POST` | `/logout` | – | Clears the cookie. |
| `GET` | `/me` | – | Returns `{ user }`, or `{ user: null }` for guests. |
| `GET` | `/blogs` | – | All posts, newest first. |
| `GET` | `/blogs/:id` | – | One post. |
| `GET` | `/my-blogs` | 🔒 | Posts written by the logged-in user. |
| `POST` | `/blogs` | 🔒 | Create a post (`title`, `category`, `content`). |
| `PUT` | `/blogs/:id` | 🔒 | Update **your own** post. |
| `DELETE` | `/blogs/:id` | 🔒 | Delete **your own** post. |

Errors use a consistent shape: `{ "message": "Human-readable explanation" }` with a suitable status code (`400` bad input, `401` not logged in, `404` not found or not yours, `409` duplicate email, `429` too many attempts).

## Security

- **Passwords** are hashed with bcrypt (12 rounds); plain passwords are never stored.
- **Sessions** use a signed JWT in an `HttpOnly` cookie, so page scripts cannot read it. The cookie is `Secure` in production and expires after 1 hour.
- **Ownership** is enforced in SQL (`WHERE id = ? AND author_id = ?`). The author always comes from the verified token, never from the browser.
- **SQL injection** is prevented by parameterised queries everywhere.
- **XSS** is prevented because user content is inserted with `textContent`, never `innerHTML`.
- **Brute force** is limited by rate-limiting login and registration.
- **Headers** from `helmet` add a Content Security Policy, clickjacking protection and more.
- **Input** is validated on the server (lengths, email format, allowed categories), regardless of what the browser sends.
- **Secrets** live in environment variables. `.env` is git-ignored.

## Deployment

The whole app deploys as **one Render web service**, with the database on **TiDB Cloud** (free, MySQL-compatible).

> **Why TiDB Cloud?** Render does not host MySQL, and several former free MySQL options (Aiven, PlanetScale) have ended their free plans. Free tiers change often, so check each provider's current pricing page.

### Step 1: Create the database (TiDB Cloud)

1. Sign up at [tidbcloud.com](https://tidbcloud.com) and create a **Starter** cluster.
2. Click **Connect** and note the **host**, **port** (4000), **user** (looks like `abc123.root`), **password** and **database name**.
3. Optionally create a dedicated database in the SQL editor: `CREATE DATABASE blogspace;`

### Step 2: Create the tables

On your own computer, put the TiDB values in `BlogSpace-Backend/.env` (with `DB_SSL=true` and `DB_PORT=4000`), then run:

```bash
cd BlogSpace-Backend
npm run db:init
```

You should see `Database ready: 2 statements executed.`

### Step 3: Push the code to GitHub

```bash
git add .
git commit -m "Final BlogSpace application"
git push
```

Confirm `.env` does **not** appear in the commit (it is git-ignored).

### Step 4: Deploy on Render

1. Sign in at [render.com](https://render.com) and choose **New → Web Service**, then connect your GitHub repository.
2. Use these settings:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | _(leave empty)_ |
| Build Command | `npm install --prefix BlogSpace-Backend` |
| Start Command | `node BlogSpace-Backend/server.js` |
| Instance type | Free |
| Health Check Path | `/api/health` |

3. Under **Environment**, add: `NODE_ENV=production`, `NODE_VERSION=22`, `JWT_SECRET` (a new random value), `DB_HOST`, `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`.
4. Click **Create Web Service**. After the build finishes, open the `https://your-app.onrender.com` link.

Alternatively, choose **New → Blueprint** and Render will read `render.yaml` for you; you only need to fill in the database values.

> **Free-tier behaviour:** Render's free web services sleep after 15 minutes without traffic and take about a minute to wake on the next visit. This is normal for the free plan.

### Step 5: Verify

- `https://your-app.onrender.com/api/health` returns `{"status":"ok"}`
- Register a user, log in, publish a post, then view it on the home page

## Troubleshooting

| Problem | Likely cause and fix |
| --- | --- |
| `Backend startup stopped` / JWT error | `JWT_SECRET` is missing or shorter than 32 characters. |
| `MySQL connection failed: ECONNREFUSED` | Database is not running, or `DB_HOST`/`DB_PORT` is wrong. |
| `Access denied for user` | Wrong `DB_USER` or `DB_PASSWORD`. |
| Cloud database refuses the connection | Set `DB_SSL=true` and use the correct port (TiDB uses 4000). |
| `Table ... doesn't exist` | Run `npm run db:init`. |
| Login works, but dashboard redirects to login (Live Server) | Use `localhost` consistently, and add your Live Server origin to `CORS_ORIGINS`. |
| `Too many attempts` message | Rate limit hit: wait 15 minutes. |
| First page load on Render takes a minute | Free instance was asleep; it wakes on the first request. |

## Future improvements

- Pagination for the home feed
- Comments and likes
- Rich-text or Markdown editor and image uploads
- Password reset by email
- Automated test suite in CI

## Author

Built by [@Chaarudeashni](https://github.com/Chaarudeashni).

## License

ISC
