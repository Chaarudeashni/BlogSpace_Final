/*
 * Where does the website find the API?
 *
 *  - Deployed (Render) or opened through the Node server (http://localhost:5000):
 *      the website and API share one address, so we use the relative path "/api".
 *  - Opened with VS Code Live Server (port 5500 / 5501 / 5502):
 *      the API runs separately on port 5000 of the same host.
 *
 * Need something different? Uncomment and edit the next line:
 */
// window.BLOGSPACE_API_BASE = "https://your-api.example.com/api";

(function () {
    if (window.BLOGSPACE_API_BASE) return;

    const { protocol, hostname, port } = window.location;
    const isLiveServer =
        (hostname === "localhost" || hostname === "127.0.0.1") &&
        ["5500", "5501", "5502"].includes(port);

    window.BLOGSPACE_API_BASE = isLiveServer
        ? `${protocol}//${hostname}:5000/api`
        : "/api";
})();
