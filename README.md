# My Blog

A tiny personal blog: plain HTML/CSS/JS, no build step, hosted free on
GitHub Pages. Posts live in `data/posts.json`. A **+** button lets you
publish a new post straight from the site — it writes the change to
your GitHub repo through the GitHub API, and GitHub Pages rebuilds the
site automatically.

## 1. Put this on GitHub

1. Create a new **public** repository on GitHub (public repos get free
   Pages hosting; a private repo needs a paid plan for Pages).
2. Upload these files to it (or `git push` them) — keep them at the
   repo root: `index.html`, `style.css`, `app.js`, `.nojekyll`, and the
   `data/` folder.
3. In the repo, go to **Settings → Pages**. Under "Build and
   deployment", set **Source** to "Deploy from a branch", pick your
   default branch (usually `main`) and folder `/ (root)`, then Save.
4. Wait a minute, then visit the URL GitHub shows you (something like
   `https://yourusername.github.io/your-repo/`). That's your blog.

## 2. Turn on the "+" button

The button only appears once you're signed in as admin — visitors
never see it.

1. Create a GitHub **fine-grained personal access token**:
   [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new)
   - **Repository access**: "Only select repositories" → pick this repo.
   - **Permissions**: under Repository permissions, set **Contents** to
     **Read and write**. Leave everything else as-is.
   - Set an expiration you're comfortable with (you can always make a
     new one later).
   - Generate it and copy the token (starts with `github_pat_`).
2. On your live blog, click **Admin** in the footer.
3. Enter your GitHub username, the repo name, the branch (`main` by
   default), and paste the token. Click **Save & sign in**.
4. A round **+** button appears in the bottom-right corner.

The token is stored only in that browser's `localStorage` — it's never
sent anywhere except directly to `api.github.com`. Use **Sign out** to
remove it from a shared or public computer.

## 3. Write a post

Click **+**, fill in a title, date, and Markdown content (there's a
Write/Preview toggle), then **Publish**. This:

1. Reads the current `data/posts.json` from your repo.
2. Adds your new post to it.
3. Commits the updated file back via the GitHub API.

GitHub Pages notices the commit and rebuilds — usually live within
30–60 seconds. The app also updates the page immediately from memory,
so you'll see your new post right away without waiting.

## How it's built

- **No backend.** GitHub Pages only serves static files, so instead of
  a database, posts are one JSON file (`data/posts.json`) that the
  page fetches on load.
- **No build step.** Plain HTML/CSS/JS — edit and refresh, nothing to
  compile.
- **Publishing** uses the [GitHub Contents
  API](https://docs.github.com/en/rest/repos/contents) to commit
  directly to your repo from the browser, authenticated with your
  personal token.
- **Routing** is hash-based (`#/post/some-id`, `#/archive/2026/08`) so
  there's no server-side URL rewriting to configure.
- **Markdown** is rendered client-side with `marked`, then sanitized
  with `DOMPurify` before being inserted into the page.

## What to extend first

Roughly in order of what you'll want soonest:

1. **Edit/delete posts.** Right now the admin panel only adds posts.
   Add an edit button on each post (pre-fills the modal, PUTs with the
   same `id`) and a delete button (removes it from the array, PUTs the
   rest). The `publishPost` function in `app.js` already does the
   fetch-sha-then-PUT dance you'd reuse.
2. **Images.** Add an upload field that PUTs an image file (base64) to
   e.g. `images/<filename>` via the same Contents API pattern, then
   insert the resulting URL into the Markdown.
3. **Pagination.** The list view currently renders every post; add a
   "load more" or page-by-page view once you have dozens of posts.
4. **RSS feed.** Generate a static `feed.xml` from `posts.json` (a
   small script or a GitHub Action) so people can subscribe.
5. **Comments.** Since there's no backend, a third-party embed (giscus,
   which stores comments as GitHub Discussions, fits the "free on
   GitHub" theme nicely) is the easiest route.
6. **Drafts.** Add a `"draft": true` field posts can carry, and filter
   drafts out of the public list view.
7. **Custom domain.** Settings → Pages lets you add one for free
   (you just pay for the domain itself).

## A note on the token

This setup is meant for a single owner publishing to their own repo,
not a multi-user CMS. The fine-grained token above is scoped to just
this one repo's contents, which limits the blast radius if it ever
leaked — but still only enter it on a device you trust, and rotate it
if you're ever unsure.