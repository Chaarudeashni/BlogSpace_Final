"use strict";

/* =====================================================================
   BlogSpace - frontend logic
   Structure of this file:
     1. Settings            5. Navbar (changes with login state)
     2. Small helpers       6. Page: home        10. Page: edit
     3. Talking to the API  7. Page: login       11. Page: details
     4. Card builder        8. Page: register    12. Start-up
                            9. Page: dashboard / create
   ===================================================================== */

/* 1. SETTINGS ------------------------------------------------------- */
const API_BASE = window.BLOGSPACE_API_BASE || "/api";
// Keep this list in sync with CATEGORIES in BlogSpace-Backend/server.js
const CATEGORIES = ["Technology", "Education", "Lifestyle", "Programming", "Other"];

/* 2. SMALL HELPERS -------------------------------------------------- */

// Builds a DOM element safely. Text is added with textContent, never innerHTML,
// so a blog title like "<script>..." can only ever appear as plain text (no XSS).
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === "text") node.textContent = value;
        else if (key === "class") node.className = value;
        else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? "" : value);
    }
    children.flat().forEach((child) => {
        if (child !== null && child !== undefined) node.append(child);
    });
    return node;
}

const byId = (id) => document.getElementById(id);

function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// Shortens long text for the cards (the full text is on the details page).
function excerpt(text, length = 150) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length > length ? clean.slice(0, length).trimEnd() + "…" : clean;
}

const initialOf = (name) => (String(name || "?").trim()[0] || "?").toUpperCase();

// Shows a red/green message under a form.
function setMessage(element, text, type = "error") {
    if (!element) return;
    element.textContent = text;
    element.className = `form-message ${text ? (type === "success" ? "is-success" : "is-error") : ""}`;
}

// Disables a button while a request is running (prevents double submits).
function setBusy(button, busy, busyLabel = "Please wait…") {
    if (!button) return;
    if (busy) {
        button.dataset.label = button.textContent;
        button.textContent = busyLabel;
    } else if (button.dataset.label) {
        button.textContent = button.dataset.label;
    }
    button.disabled = busy;
}

function fillCategorySelect(select, selected = "") {
    select.replaceChildren(el("option", { value: "", text: "Select a category" }));
    const options = [...CATEGORIES];
    // Posts written before this version may use a category that is not in the list.
    if (selected && !options.includes(selected)) options.push(selected);
    options.forEach((name) => select.append(el("option", { value: name, text: name })));
    select.value = selected;
}

/* 3. TALKING TO THE API --------------------------------------------- */

// One function for every request. "credentials: include" sends the login cookie.
async function api(path, options = {}) {
    const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers };

    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, { credentials: "include", ...options, headers });
    } catch (networkError) {
        throw new Error("Unable to reach the server. Check your connection and try again.");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.message || "Something went wrong. Please try again.");
        error.status = response.status;
        throw error;
    }
    return data;
}

/* 4. CARD BUILDER (used by the home page and the dashboard) ---------- */
function blogCard(blog, { owner = false, onDelete } = {}) {
    const title = el("h3", {}, el("a", { href: `blog-details.html?id=${encodeURIComponent(blog.id)}`, text: blog.title }));
    const card = el("article", { class: "blog-card" },
        el("span", { class: "chip", text: blog.category }),
        title,
        el("p", { class: "excerpt", text: excerpt(blog.content) })
    );

    if (owner) {
        card.append(
            el("div", { class: "card-meta", text: `Published ${formatDate(blog.createdAt)}` }),
            el("div", { class: "card-actions" },
                el("a", { class: "btn btn-outline btn-sm", href: `edit-blog.html?id=${encodeURIComponent(blog.id)}`, text: "Edit" }),
                el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Delete", onclick: (event) => onDelete(blog, card, event.currentTarget) })
            )
        );
    } else {
        card.append(
            el("div", { class: "card-meta" },
                el("span", { class: "avatar", "aria-hidden": "true", text: initialOf(blog.author) }),
                el("span", { text: `${blog.author || "Unknown author"} · ${formatDate(blog.createdAt)}` })
            ),
            el("a", { class: "read-more", href: `blog-details.html?id=${encodeURIComponent(blog.id)}`, text: "Read more →" })
        );
    }
    return card;
}

function showSkeletons(container, count = 6) {
    container.replaceChildren(...Array.from({ length: count }, () =>
        el("div", { class: "blog-card skeleton-card", "aria-hidden": "true" },
            el("div", { class: "skeleton-line", style: "width:30%" }),
            el("div", { class: "skeleton-line", style: "width:80%;height:20px" }),
            el("div", { class: "skeleton-line" }),
            el("div", { class: "skeleton-line", style: "width:60%" })
        )
    ));
}

function showState(container, { title, text, error = false, action }) {
    container.replaceChildren(
        el("div", { class: `state-box${error ? " is-error" : ""}`, role: error ? "alert" : "status" },
            title ? el("h3", { text: title }) : null,
            el("p", { text }),
            action || null
        )
    );
}

/* 5. NAVBAR ----------------------------------------------------------- */
function renderNavbar(user) {
    const header = byId("siteHeader");
    if (!header) return;
    const page = document.body.dataset.page;

    const link = (href, label, key) =>
        el("a", { href, text: label, "aria-current": page === key ? "page" : false });

    const links = [link("index.html", "Home", "home")];
    if (user) {
        links.push(
            link("dashboard.html", "Dashboard", "dashboard"),
            link("create-blog.html", "Write", "create"),
            el("span", { class: "nav-user", text: `Hi, ${user.name}` }),
            el("button", { class: "btn btn-outline btn-sm", type: "button", text: "Logout", onclick: logout })
        );
    } else {
        links.push(
            link("login.html", "Login", "login"),
            el("a", { class: "btn btn-sm", href: "register.html", text: "Register" })
        );
    }

    const navLinks = el("nav", { class: "nav-links", id: "primaryNav", "aria-label": "Main" }, links);

    const toggle = el("button", {
        class: "nav-toggle", type: "button", "aria-label": "Toggle menu",
        "aria-expanded": "false", "aria-controls": "primaryNav"
    });
    toggle.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M4 6h16M4 12h16M4 18h16"/></svg>';

    const setOpen = (open) => {
        navLinks.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.addEventListener("click", () => setOpen(!navLinks.classList.contains("open")));
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") setOpen(false); });
    window.addEventListener("resize", () => { if (window.innerWidth > 768) setOpen(false); });

    const brand = el("a", { class: "brand", href: "index.html", "aria-label": "BlogSpace home" },
        el("span", { class: "brand-mark", "aria-hidden": "true", text: "B" }),
        el("span", { text: "BlogSpace" })
    );

    header.replaceChildren(el("div", { class: "container nav" }, brand, toggle, navLinks));
}

async function logout() {
    try {
        await api("/logout", { method: "POST" });
    } finally {
        window.location.replace("login.html");
    }
}

/* 6. PAGE: HOME (public feed with search + category filter) ----------- */
function initHome(user) {
    const grid = byId("blogContainer");
    const search = byId("searchInput");
    const chipBox = byId("categoryChips");
    const count = byId("resultsCount");
    const cta = byId("heroCta");
    let allBlogs = [];
    let activeCategory = "All";

    if (cta) {
        cta.textContent = user ? "Write a post" : "Get started";
        cta.href = user ? "create-blog.html" : "register.html";
    }

    function renderChips() {
        const names = ["All", ...new Set(allBlogs.map((blog) => blog.category))];
        chipBox.replaceChildren(...names.map((name) =>
            el("button", {
                class: "chip-btn", type: "button", text: name,
                "aria-pressed": String(name === activeCategory),
                onclick: () => { activeCategory = name; renderChips(); renderBlogs(); }
            })
        ));
    }

    function renderBlogs() {
        const term = search.value.trim().toLowerCase();
        const matches = allBlogs.filter((blog) =>
            (activeCategory === "All" || blog.category === activeCategory) &&
            [blog.title, blog.category, blog.content, blog.author].some((value) => String(value || "").toLowerCase().includes(term))
        );

        count.textContent = allBlogs.length ? `Showing ${matches.length} of ${allBlogs.length} posts` : "";

        if (!matches.length) {
            showState(grid, allBlogs.length
                ? { title: "No matching posts", text: "Try a different search word or category." }
                : { title: "No posts yet", text: "Be the first to share something with the community.",
                    action: el("a", { class: "btn", href: user ? "create-blog.html" : "register.html", text: user ? "Write a post" : "Join BlogSpace" }) });
            return;
        }
        grid.replaceChildren(...matches.map((blog) => blogCard(blog)));
    }

    async function load() {
        showSkeletons(grid);
        try {
            allBlogs = (await api("/blogs")).blogs || [];
            renderChips();
            renderBlogs();
        } catch (error) {
            showState(grid, {
                title: "Could not load posts", text: error.message, error: true,
                action: el("button", { class: "btn btn-sm", type: "button", text: "Try again", onclick: load })
            });
        }
    }

    search.addEventListener("input", renderBlogs);
    load();
}

/* 7. PAGE: LOGIN ----------------------------------------------------- */
function initLogin(user) {
    if (user) return window.location.replace("dashboard.html");

    const form = byId("loginForm");
    const message = byId("loginMessage");
    const button = form.querySelector("button[type=submit]");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        setMessage(message, "");
        setBusy(button, true, "Signing in…");
        try {
            await api("/login", {
                method: "POST",
                body: JSON.stringify({ email: byId("loginEmail").value.trim(), password: byId("loginPassword").value })
            });
            setMessage(message, "Login successful. Redirecting…", "success");
            window.location.href = "dashboard.html";
        } catch (error) {
            setMessage(message, error.message);
            setBusy(button, false);
        }
    });
}

/* 8. PAGE: REGISTER -------------------------------------------------- */
function initRegister(user) {
    if (user) return window.location.replace("dashboard.html");

    const form = byId("registerForm");
    const message = byId("registerMessage");
    const button = form.querySelector("button[type=submit]");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const password = byId("regPassword").value;

        if (password.length < 6) return setMessage(message, "Password must contain at least 6 characters.");
        if (password !== byId("confirmPassword").value) return setMessage(message, "Passwords do not match.");

        setMessage(message, "");
        setBusy(button, true, "Creating account…");
        try {
            await api("/register", {
                method: "POST",
                body: JSON.stringify({ name: byId("regName").value.trim(), email: byId("regEmail").value.trim(), password })
            });
            form.reset();
            setMessage(message, "Account created! Redirecting to login…", "success");
            setTimeout(() => { window.location.href = "login.html"; }, 1200);
        } catch (error) {
            setMessage(message, error.message);
            setBusy(button, false);
        }
    });
}

/* 9a. PAGE: DASHBOARD (only the logged-in user's posts) -------------- */
async function initDashboard(user) {
    const grid = byId("dashboardBlogs");
    const total = byId("totalPosts");
    byId("profileName").textContent = user.name;
    byId("profileEmail").textContent = user.email;
    byId("welcomeName").textContent = user.name;

    const emptyState = () => showState(grid, {
        title: "No posts yet", text: "Your published posts will appear here.",
        action: el("a", { class: "btn", href: "create-blog.html", text: "Write your first post" })
    });

    async function deletePost(blog, card, button) {
        if (!window.confirm(`Delete "${blog.title}"? This cannot be undone.`)) return;
        setBusy(button, true, "Deleting…");
        try {
            await api(`/blogs/${encodeURIComponent(blog.id)}`, { method: "DELETE" });
            card.remove();
            const remaining = grid.querySelectorAll(".blog-card").length;
            total.textContent = remaining;
            if (!remaining) emptyState();
        } catch (error) {
            setBusy(button, false);
            window.alert(error.message);
        }
    }

    showSkeletons(grid, 3);
    try {
        const blogs = (await api("/my-blogs")).blogs || [];
        total.textContent = blogs.length;
        if (!blogs.length) return emptyState();
        grid.replaceChildren(...blogs.map((blog) => blogCard(blog, { owner: true, onDelete: deletePost })));
    } catch (error) {
        showState(grid, { title: "Could not load your posts", text: error.message, error: true });
    }
}

/* 9b. PAGE: CREATE BLOG ---------------------------------------------- */
function initCreate() {
    const form = byId("blogForm");
    const message = byId("blogMessage");
    const button = form.querySelector("button[type=submit]");
    fillCategorySelect(byId("blogCategory"));

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        setMessage(message, "");
        setBusy(button, true, "Publishing…");
        try {
            await api("/blogs", {
                method: "POST",
                body: JSON.stringify({
                    title: byId("blogTitle").value.trim(),
                    category: byId("blogCategory").value,
                    content: byId("blogContent").value.trim()
                })
            });
            setMessage(message, "Published! Taking you to your dashboard…", "success");
            setTimeout(() => { window.location.href = "dashboard.html"; }, 800);
        } catch (error) {
            setMessage(message, error.message);
            setBusy(button, false);
        }
    });
}

/* 10. PAGE: EDIT BLOG ------------------------------------------------ */
async function initEdit(user) {
    const form = byId("editBlogForm");
    const message = byId("editMessage");
    const button = form.querySelector("button[type=submit]");
    const blogId = new URLSearchParams(window.location.search).get("id");

    if (!blogId || !/^\d+$/.test(blogId)) {
        setMessage(message, "Invalid blog ID.");
        button.disabled = true;
        return;
    }

    try {
        const { blog } = await api(`/blogs/${encodeURIComponent(blogId)}`);
        // This check only improves the experience; the SERVER enforces ownership.
        if (Number(blog.author_id) !== Number(user.id)) throw new Error("You do not have permission to edit this post.");
        byId("editTitle").value = blog.title;
        fillCategorySelect(byId("editCategory"), blog.category);
        byId("editContent").value = blog.content;
    } catch (error) {
        fillCategorySelect(byId("editCategory"));
        setMessage(message, error.message);
        button.disabled = true;
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        setMessage(message, "");
        setBusy(button, true, "Saving…");
        try {
            await api(`/blogs/${encodeURIComponent(blogId)}`, {
                method: "PUT",
                body: JSON.stringify({
                    title: byId("editTitle").value.trim(),
                    category: byId("editCategory").value,
                    content: byId("editContent").value.trim()
                })
            });
            setMessage(message, "Saved! Taking you back to your dashboard…", "success");
            setTimeout(() => { window.location.href = "dashboard.html"; }, 800);
        } catch (error) {
            setMessage(message, error.message);
            setBusy(button, false);
        }
    });
}

/* 11. PAGE: BLOG DETAILS (public) ------------------------------------ */
async function initDetails(user) {
    const box = byId("blogDetails");
    const blogId = new URLSearchParams(window.location.search).get("id");

    if (!blogId || !/^\d+$/.test(blogId)) {
        return showState(box, { title: "Invalid blog ID", text: "That link does not point to a post.", error: true });
    }

    try {
        const { blog } = await api(`/blogs/${encodeURIComponent(blogId)}`);
        document.title = `BlogSpace | ${blog.title}`;

        const actions = el("div", { class: "article-actions" },
            el("a", { class: "btn btn-outline", href: "index.html", text: "← Back to all posts" })
        );
        if (user && Number(user.id) === Number(blog.author_id)) {
            actions.append(el("a", { class: "btn", href: `edit-blog.html?id=${encodeURIComponent(blog.id)}`, text: "Edit this post" }));
        }

        box.replaceChildren(
            el("h1", { text: blog.title }),
            el("div", { class: "article-meta" },
                el("span", { class: "chip", text: blog.category }),
                el("span", { class: "avatar", "aria-hidden": "true", text: initialOf(blog.author) }),
                el("span", { text: `By ${blog.author}` }),
                el("span", { text: formatDate(blog.createdAt) })
            ),
            el("div", { class: "article-body", text: blog.content }),
            actions
        );
    } catch (error) {
        showState(box, {
            title: error.status === 404 ? "Post not found" : "Could not load this post",
            text: error.message, error: true,
            action: el("a", { class: "btn btn-sm", href: "index.html", text: "Back to home" })
        });
    }
}

/* 12. START-UP -------------------------------------------------------- */
async function init() {
    // 1) Ask the server who is logged in ({ user: null } = nobody).
    let user = null;
    try {
        user = (await api("/me")).user || null;
    } catch (error) {
        user = null;
    }

    // 2) Draw the navbar for that state and fill in the footer year.
    renderNavbar(user);
    document.querySelectorAll("[data-year]").forEach((node) => { node.textContent = new Date().getFullYear(); });

    // 3) Private pages (marked data-protected in the HTML) need a login.
    if (document.body.hasAttribute("data-protected") && !user) {
        return window.location.replace("login.html");
    }

    // 4) Run the code for this page (the <body data-page="..."> value).
    const pages = {
        home: initHome, login: initLogin, register: initRegister, dashboard: initDashboard,
        create: initCreate, edit: initEdit, details: initDetails
    };
    const run = pages[document.body.dataset.page];
    if (run) run(user);
}

init();
