/* ---------------------------------------------------------------------
 * Simple static blog app.
 * Reads posts from data/posts.json (public, no auth needed).
 * Publishing a new post writes to that same file via the GitHub
 * Contents API, authenticated with a token the owner enters once.
 * ------------------------------------------------------------------- */

const POSTS_PATH = "data/posts.json"; // relative — works under a project subpath too
const LS = {
  owner: "blog_owner",
  repo: "blog_repo",
  branch: "blog_branch",
  token: "blog_token",
};

let posts = []; // in-memory cache, kept in sync with the repo

/* ---------------- utilities ---------------- */

function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "2-digit" });
}

function toExcerpt(md, len = 220) {
  const text = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[.*?\]\(.*?\)/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/[#>*_`~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= len) return text;
  return text.slice(0, len).replace(/\s+\S*$/, "") + "\u2026";
}

function slugify(title) {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "post";
  const stamp = Date.now().toString(36);
  return `${base}-${stamp}`;
}

function renderMarkdown(md) {
  if (window.marked && window.DOMPurify) {
    const raw = marked.parse(md);
    return DOMPurify.sanitize(raw);
  }
  const esc = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<pre>${esc}</pre>`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// UTF-8 safe base64 helpers (GitHub Contents API expects base64 bytes)
function b64EncodeUnicode(str) {
  return btoa(
    encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
      String.fromCharCode("0x" + p1)
    )
  );
}
function b64DecodeUnicode(str) {
  return decodeURIComponent(
    atob(str.replace(/\n/g, ""))
      .split("")
      .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
      .join("")
  );
}

/* ---------------- data loading ---------------- */

async function loadPosts() {
  try {
    const res = await fetch(POSTS_PATH, { cache: "no-store" });
    if (!res.ok) throw new Error("no posts.json yet");
    posts = await res.json();
  } catch (e) {
    posts = [];
  }
  posts.sort((a, b) => (a.date < b.date ? 1 : -1));
}

function groupByYearMonth(list) {
  const tree = {};
  for (const p of list) {
    const [y, m] = p.date.split("-");
    tree[y] = tree[y] || {};
    tree[y][m] = tree[y][m] || [];
    tree[y][m].push(p);
  }
  return tree;
}

/* ---------------- rendering ---------------- */

const mainEl = document.getElementById("main");
const archiveListEl = document.getElementById("archive-list");
const recentListEl = document.getElementById("recent-list");

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function renderSidebar() {
  // Archive tree
  const tree = groupByYearMonth(posts);
  const years = Object.keys(tree).sort((a, b) => b - a);
  archiveListEl.innerHTML = years
    .map((y) => {
      const months = Object.keys(tree[y]).sort((a, b) => b - a);
      const yearCount = months.reduce((n, m) => n + tree[y][m].length, 0);
      const monthItems = months
        .map((m) => {
          const label = MONTH_NAMES[parseInt(m, 10) - 1] || m;
          return `<li><a href="#/archive/${y}/${m}">${label} <span class="archive-count">(${tree[y][m].length})</span></a></li>`;
        })
        .join("");
      return `<li><details><summary>${y} <span class="archive-count">(${yearCount})</span></summary><ul class="month-list">${monthItems}</ul></details></li>`;
    })
    .join("");
  if (!years.length) archiveListEl.innerHTML = `<li class="archive-count">No posts yet</li>`;

  // Recent posts
  recentListEl.innerHTML = posts
    .slice(0, 5)
    .map(
      (p) =>
        `<li><a href="#/post/${p.id}">${escapeHtml(p.title)}</a><br><span class="archive-count">${formatDate(p.date)}</span></li>`
    )
    .join("");
}

function renderListView(filter) {
  let list = posts;
  if (filter.year) {
    list = list.filter((p) => {
      const [y, m] = p.date.split("-");
      return y === filter.year && (!filter.month || m === filter.month);
    });
  }

  if (!list.length) {
    mainEl.innerHTML = `<div class="empty-state">No posts here yet.${
      filter.year ? ` <a href="#/">View all posts</a>` : ""
    }</div>`;
    return;
  }

  mainEl.innerHTML = list
    .map(
      (p) => `
      <article class="post-card">
        <h2 class="post-title"><a href="#/post/${p.id}">${escapeHtml(p.title)}</a></h2>
        <div class="post-meta"><span class="dot"></span>${formatDate(p.date)}</div>
        <p class="post-excerpt">${escapeHtml(p.excerpt || toExcerpt(p.content || ""))}</p>
        <a class="read-more" href="#/post/${p.id}">Read more &rarr;</a>
      </article>`
    )
    .join("");
}

function renderPostView(id) {
  const post = posts.find((p) => p.id === id);
  if (!post) {
    mainEl.innerHTML = `<div class="empty-state">Post not found. <a href="#/">Back to all posts</a></div>`;
    return;
  }
  mainEl.innerHTML = `
    <article class="post-full">
      <a class="back-link" href="#/">&larr; All posts</a>
      <h1 class="post-title">${escapeHtml(post.title)}</h1>
      <div class="post-meta"><span class="dot"></span>${formatDate(post.date)}</div>
      <div class="post-body">${renderMarkdown(post.content || "")}</div>
    </article>`;
}

function route() {
  const hash = location.hash || "#/";
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "post" && parts[1]) {
    renderPostView(parts[1]);
  } else if (parts[0] === "archive" && parts[1]) {
    renderListView({ year: parts[1], month: parts[2] });
  } else {
    renderListView({});
  }
  window.scrollTo(0, 0);
}

/* ---------------- admin / config ---------------- */

function getConfig() {
  return {
    owner: localStorage.getItem(LS.owner) || "",
    repo: localStorage.getItem(LS.repo) || "",
    branch: localStorage.getItem(LS.branch) || "main",
    token: localStorage.getItem(LS.token) || "",
  };
}

function isAdmin() {
  const c = getConfig();
  return Boolean(c.owner && c.repo && c.token);
}

const fabBtn = document.getElementById("new-post-btn");
const adminToggle = document.getElementById("admin-toggle");

function updateAdminUI() {
  fabBtn.hidden = !isAdmin();
  adminToggle.textContent = isAdmin() ? "Sign out" : "Admin";
}

adminToggle.addEventListener("click", (e) => {
  e.preventDefault();
  if (isAdmin()) {
    if (confirm("Sign out and clear the saved GitHub token from this browser?")) {
      Object.values(LS).forEach((k) => localStorage.removeItem(k));
      updateAdminUI();
    }
  } else {
    openSettingsModal();
  }
});

/* ---------------- settings modal ---------------- */

const settingsModal = document.getElementById("settings-modal");
const settingsForm = document.getElementById("settings-form");

function openSettingsModal() {
  const c = getConfig();
  document.getElementById("gh-owner").value = c.owner;
  document.getElementById("gh-repo").value = c.repo;
  document.getElementById("gh-branch").value = c.branch;
  document.getElementById("gh-token").value = "";
  settingsModal.hidden = false;
}
function closeSettingsModal() {
  settingsModal.hidden = true;
}
document.getElementById("settings-modal-close").addEventListener("click", closeSettingsModal);
settingsModal.addEventListener("click", (e) => {
  if (e.target === settingsModal) closeSettingsModal();
});
document.getElementById("logout-btn").addEventListener("click", () => {
  Object.values(LS).forEach((k) => localStorage.removeItem(k));
  updateAdminUI();
  closeSettingsModal();
});
settingsForm.addEventListener("submit", (e) => {
  e.preventDefault();
  localStorage.setItem(LS.owner, document.getElementById("gh-owner").value.trim());
  localStorage.setItem(LS.repo, document.getElementById("gh-repo").value.trim());
  localStorage.setItem(LS.branch, document.getElementById("gh-branch").value.trim() || "main");
  const token = document.getElementById("gh-token").value.trim();
  if (token) localStorage.setItem(LS.token, token);
  updateAdminUI();
  closeSettingsModal();
});

/* ---------------- new post modal ---------------- */

const postModal = document.getElementById("post-modal");
const postForm = document.getElementById("post-form");
const contentField = document.getElementById("post-content");
const previewEl = document.getElementById("post-preview");
const statusEl = document.getElementById("publish-status");
const publishBtn = document.getElementById("publish-btn");

function openPostModal() {
  if (!isAdmin()) {
    openSettingsModal();
    return;
  }
  postForm.reset();
  document.getElementById("post-date").value = new Date().toISOString().slice(0, 10);
  statusEl.textContent = "";
  statusEl.className = "publish-status";
  setTab("write");
  postModal.hidden = false;
}
function closePostModal() {
  postModal.hidden = true;
}
fabBtn.addEventListener("click", openPostModal);
document.getElementById("post-modal-close").addEventListener("click", closePostModal);
postModal.addEventListener("click", (e) => {
  if (e.target === postModal) closePostModal();
});

function setTab(tab) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "preview") {
    previewEl.innerHTML = renderMarkdown(contentField.value);
    previewEl.hidden = false;
    contentField.hidden = true;
  } else {
    previewEl.hidden = true;
    contentField.hidden = false;
  }
}
document.querySelectorAll(".tab-btn").forEach((b) =>
  b.addEventListener("click", () => setTab(b.dataset.tab))
);

postForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = document.getElementById("post-title").value.trim();
  const date = document.getElementById("post-date").value;
  const content = contentField.value;
  if (!title || !date || !content.trim()) return;

  const newPost = {
    id: slugify(title),
    title,
    date,
    excerpt: toExcerpt(content),
    content,
  };

  publishBtn.disabled = true;
  statusEl.className = "publish-status";
  statusEl.textContent = "Publishing to GitHub\u2026";

  try {
    await publishPost(newPost);
    statusEl.className = "publish-status success";
    statusEl.textContent = "Published! Your site will update in a minute as GitHub Pages rebuilds.";
    posts.unshift(newPost);
    posts.sort((a, b) => (a.date < b.date ? 1 : -1));
    renderSidebar();
    route();
    setTimeout(closePostModal, 1400);
  } catch (err) {
    statusEl.className = "publish-status error";
    statusEl.textContent = "Failed to publish: " + err.message;
  } finally {
    publishBtn.disabled = false;
  }
});

/* ---------------- GitHub Contents API ---------------- */

async function publishPost(newPost) {
  const { owner, repo, branch, token } = getConfig();
  if (!owner || !repo || !token) throw new Error("Admin sign-in is incomplete.");

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${POSTS_PATH}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  // 1. Fetch current file (need its sha to update it; 404 means it doesn't exist yet)
  let currentPosts = [];
  let sha;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.status === 200) {
    const data = await getRes.json();
    sha = data.sha;
    try {
      currentPosts = JSON.parse(b64DecodeUnicode(data.content));
    } catch {
      currentPosts = [];
    }
  } else if (getRes.status !== 404) {
    const body = await getRes.json().catch(() => ({}));
    throw new Error(body.message || `GET failed (${getRes.status})`);
  }

  // 2. Build the updated file and PUT it back
  const updated = [newPost, ...currentPosts];
  const body = {
    message: `Add post: ${newPost.title}`,
    content: b64EncodeUnicode(JSON.stringify(updated, null, 2)),
    branch,
  };
  if (sha) body.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(errBody.message || `PUT failed (${putRes.status})`);
  }
}

/* ---------------- init ---------------- */

document.getElementById("year").textContent = new Date().getFullYear();
window.addEventListener("hashchange", route);

(async function init() {
  updateAdminUI();
  await loadPosts();
  renderSidebar();
  route();
})();