# Wgit

Wgit (Web-Git) is an open-source, browser-based Git workspace. Open a local project folder and use a focused set of Git commands without installing Git. Git operations are powered by [isomorphic-git](https://isomorphic-git.org/) and run in your browser.

## Getting started

```sh
npm install
npm run dev
```

Open the local URL, choose **Open folder**, and run `git init`. Use **Settings** to save a default name and email for this browser; a repository’s own Git config takes precedence. Set your commit identity with `git config user.name "Your Name"` and `git config user.email "username@github.com"`, then use `git add .` and `git commit -m "First commit"`.

Local folder access requires a secure context (HTTPS or localhost) and a browser that supports the File System Access API, such as a recent Chromium-based browser. Wgit reads and writes directly in the selected folder, including its `.git` directory. The demo project contains a build-time snapshot of Wgit’s own public source files and folders. It is a browser-storage sandbox: it has no Git history or remote by default, does not touch local files, and preserves your changes on reopening. Your earlier demo workspace is not overwritten.

Some browsers do not support direct folder access, and some Chromium configurations block writes inside `.git` (including `config`). Choose **Open folder copy** to import selected files into a separate browser-stored workspace instead. This works in browsers that support directory uploads; it is not a direct filesystem connection. Files and Git history are stored unencrypted in browser storage and can be cleared or evicted; the original folder is never changed and browser-copy changes are **not synced back** to it. All `.git` folders are excluded and their existing history is not imported. Run `git init` in the copy, select your remote, and sync/push as needed; back up your files and check the remote first. The copy supports up to 10,000 files and 250 MiB; empty directories are not imported. Only import trusted folders, check `.gitignore`, and avoid uploading secrets. The current tab can restore the copy between pages and reloads, but closing the tab loses the link to it.

Wgit skips Chromium's blocked optional `.git/hooks` directory during direct initialization. If direct initialization is blocked or an existing `.git` is incomplete, Wgit never deletes or overwrites that data. Inspect or back it up before using a native Git client; alternatively use a separate folder copy as described above.

Commands can be typed and queued while an earlier command runs; they execute in order. Use the theme button in the header to switch between light and dark mode; your choice is saved in this browser. Use the expand button in the terminal header for a larger terminal. Select terminal text and release to copy it; the terminal shows “Copied” when it succeeds. If clipboard access is blocked, use Ctrl+C or Cmd+C.

## Quick push

After initializing your repository and configuring `origin`, run:

```sh
wgit push main
```

This stages **all non-ignored changes in the repository**, including deletions and previously staged changes, creates a local commit named `Wgit: update project` when needed, and pushes the current local branch to the specified branch on `origin`. Review your files and `.gitignore` first: secrets that are not ignored can be included. It uses your saved commit identity and asks for GitHub authentication if none is saved. If the remote has conflicting history, it fetches and merges that history into the **current local branch**, asks you to choose a version of each conflicting file, then retries the push without force. Canceling a conflict leaves any automatic local commit in place. Network, permissions, protected-branch errors, unsafe file collisions, and other failures may still need your attention; inspect `git status` and GitHub before retrying. If you target a differently named branch, Wgit does not switch your local branch or change its upstream.

By default, Wgit asks which version to keep for each conflict. To skip those prompts, enable **Always use local for conflicts** in Settings, including directly from a conflict prompt. This applies to every repository in this browser, for both `wgit push` and `git sync`, until you turn it off. It chooses the whole local file (or local deletion), including when GitHub also changed it; after a successful push that choice replaces the GitHub version. The other version remains in Git history. Non-conflicting GitHub files are still preserved, and pushes are never forced. Wgit logs each automatic choice in the terminal.

## Push to GitHub

Create a GitHub repository, then in Wgit run:

```sh
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

Replace the URL and branch with your own. On push or sync, Wgit asks in a separate password field for a GitHub fine-grained personal access token with access to that repository and **Contents: read and write** permission (some repositories may require additional permissions or organization approval). Do not put a token in a terminal command or URL. By default Wgit keeps it only for that operation and sends it through the site's GitHub-only relay to GitHub. If you explicitly save it in Settings, it persists in browser localStorage **unencrypted**; anyone with access to the browser profile, developer tools, extensions, or a compromised site can read it. The field is masked and there is no reveal control, but masking is not encryption. Use only a trusted device, and remove the token in Settings when finished. The token is not stored in Git config or terminal history. Only use a Wgit deployment you trust: its operator handles the proxied requests. `git remote -v`, `git remote get-url`, `git remote set-url` and `git remote remove` are also supported. After `-u`, plain `git push` uses the configured upstream. Pushes are not forced. If the remote has existing commits, run `git sync origin main` first (substitute your remote and branch). Sync fetches the remote history, asks you to choose the local or GitHub version of each conflicting file, and creates a merge commit containing both histories. Commit or move local changes first. After syncing, run `git push -u origin main` again. Wgit will not overwrite untracked or ignored files; unsupported file/directory conflicts, special file modes, and multiple merge bases need another Git client. Keep a backup before syncing.

The relay is a Cloudflare Pages Function in `functions/`; deploy via Pages Git integration with build output `dist`. A static-only deployment cannot push without the relay. Cloudflare request size limits, GitHub file limits, branch protection, and repository permissions still apply. Local development and Vite preview run the same relay.

Type `help` in the terminal for the supported commands, including `cat README.md` to display UTF-8 text files up to 1 MiB, `git status --short`, `git log --oneline -n 5`, `git ls-files`, `git config --get user.name`, and `git switch -c <branch>`. Wgit is not a full shell: only GitHub HTTPS push and the guided `git sync` are supported; standalone fetch, pull, clone, force push, SSH, arbitrary shell commands, symlinks, and many Git options are not currently supported. Switching branches is blocked when the working tree has changes. Keep backups of important projects.

Build the static site with `npm run build`; deploy the generated `dist` directory to a static host such as Cloudflare Pages.

Run the filesystem and repository tests with `npm test`. For the browser workflow test, build and start the preview (`npm run build && npm run preview`), then run `WGit_CHROME_PATH=/path/to/chromium npm run test:browser`. The browser test uses an origin-private filesystem handle in place of an interactive local folder picker.

Made by Buffer.

## Community, verification, and administration

New discussions and replies require GitHub OAuth verification. The server validates the Supabase session and obtains the GitHub identity from Supabase's verified provider identity, not editable user metadata or the name typed in Wgit. New posts display the verified GitHub username. Older posts were made without verification and are marked **unverified**. The existing one-minute rate limit applies per GitHub account and per network address. Ban checks and posting occur in the same database transaction.

Posts are public. Wgit stores a salted hash of the network IP for rate limiting, not the raw address. People sharing an IP share the limit; changing networks cannot bypass the per-account limit. Newly created posts retain the browser-held deletion key from previous versions; clearing browser storage loses that key. Deleting a discussion removes its replies too; deleting a reply retains its children with a deleted placeholder. Existing posts created before deletion keys cannot be deleted by their authors through Wgit.

The Logs tab lists released updates, newest first, with details. A blue dot marks a release newer than the last one opened in this browser; opening Logs clears it. If browser storage is unavailable, the marker may reappear. A verified account can upvote, downvote, change, or remove its one vote per update. When shipping another release, add its entry to `src/releases.js` and its ID to the Edge Function and SQL vote allowlists.

`/settings/admin` checks the verified GitHub provider's immutable user ID on the server. Only the BufferClick account can ban or unban username@github.com accounts or delete data. Ban records store the resolved GitHub ID to remain effective after username changes. Data deletion offers separate choices for discussions/replies, votes, bans, rate-limit records, and Supabase authentication accounts. It requires three explicit confirmations; app-data deletion is atomic and reports counts by category; account deletion uses Supabase Auth's admin API and is not atomic with the database wipe, so an error can mean a partial wipe. A network failure can make the result uncertain, so check Supabase before retrying. Project settings, database schema, and Storage files are not removed. Deleting accounts includes the current admin account; users must sign in again. No wipe runs during installation or migration.

### GitHub OAuth setup (required before enabling verified posting)

1. In GitHub Developer Settings, register an OAuth app. Set its homepage to `https://wgit.pages.dev` and its authorization callback URL to `https://jjkuljatqsjndqwrqtxe.supabase.co/auth/v1/callback`.
2. In the WgitDB Supabase dashboard, open **Authentication → Sign In / Providers → GitHub**, enable GitHub, and paste the OAuth app's client ID and client secret directly there. Never commit or share the secret in chat.
3. In Supabase **Authentication → URL Configuration**, use `https://wgit.pages.dev` as the site URL and allow `https://wgit.pages.dev/**` (and local URLs only if needed). The connected project has been configured for production and local Vite ports.
4. Apply all migrations in `supabase/migrations`, set a random `COMMUNITY_IP_SALT` secret in Supabase, then deploy `supabase/functions/community` with JWT verification disabled at the gateway. The function validates user sessions and verified GitHub identities itself; never expose the Supabase service role key in browser code. Once the secure function is deployed, old clients can read but cannot post without verification. Verify the sign-in flow with a real GitHub account and test that non-admin accounts cannot access admin operations before release.

The public discussion data is prefetched in the workspace and cached for the browser session, then refreshed on the Community page. The Edge Function relies on Supabase Cloud's Cloudflare-provided `cf-connecting-ip`; missing or invalid addresses share a rate-limit bucket. Verify this trusted-header assumption on another hosting setup. Run browser checks with `WGit_CHROME_PATH=/path/to/chromium npm run test:community` after starting the preview.

## Workspace tools and guided lessons

The workspace tools in the sidebar include a read-only file browser, a text diff of the working tree against HEAD (up to 256 KiB per file), a graph of up to 100 commits reachable from local branches, and a commit composer for **already-staged** files. The terminal supports Tab completion for common commands, local branches, and simple file paths. The Learn Wgit tour explains Wgit's workflows and can open the demo or insert example commands; examples are not run automatically.

The **Select GitHub repository** button below the terminal optionally reconnects GitHub OAuth with the `repo` scope to list repositories visible to that token. GitHub's scope gives broad read **and write** access to private repositories, not merely read access; consent is requested before redirecting to GitHub and can be revoked in GitHub's authorized OAuth apps settings. Wgit keeps the OAuth session/provider token in sessionStorage in the current tab, associated with the signed-in account and retained across Supabase session refreshes, and sends the provider token directly to GitHub's API. Do not use an untrusted Wgit deployment or browser. The picker searches names across all accessible pages, including authorized private repositories, and reports an API error instead of silently claiming complete results. An uninitialized folder offers a `git init` link that inserts the command without executing it. Selecting a repository only adds or explicitly replaces `origin`; it does not clone or push. Git pushes continue to use the separately configured PAT. Reconnect if the provider token expires or a prior sign-in lacks repository permissions.

**Snapshots** are browser-local, unencrypted file copies, limited to 500 files, 2,000 total entries, and 20 MiB per snapshot. They can contain secrets and ignored files; `.git` is excluded. Creating a snapshot does not change files. Restoring requires confirmation, overwrites saved paths in the currently selected folder, does not delete extra files, and does not restore Git history or the index. A failed restore can be partial. Browser storage may be cleared or evicted: snapshots are not a substitute for an external backup.

**Notifications** displays replies to your verified GitHub-authored discussions and comments, based on public discussion data. It checks when the page opens or Refresh is clicked, not by email or background push. Read status is stored locally per GitHub account and does not sync between devices. Legacy unverified posts cannot be matched reliably to an account.

Run the new browser workflow with `WGit_CHROME_PATH=/path/to/chromium npm run test:tools` after building and starting the preview. The OAuth and GitHub responses are mocked in the automated test; a real authorization requires user testing. For v0.1.6 deployment, apply `20261114000000_safe_wipe.sql` and `20261115000000_release_vote_016.sql`, then deploy the updated `community` Edge Function before the frontend. The database fix is already live on WgitDB; it adds explicit predicates required by Supabase’s safe-update extension.

### Returning to your workspace

The current tab remembers the folder or demo, current path, recent terminal output and command history, and unfinished terminal input across Wgit pages and reloads. Folder handles are stored in browser IndexedDB; the browser may require you to click **Reconnect folder** and grant access again. Terminal text is stored unencrypted in that tab’s sessionStorage (up to 250 lines and 250,000 characters), so it can contain sensitive file contents; use a trusted browser and clear the terminal or close the tab when needed. In-progress commands are not resumed after navigation. Browser storage can be cleared or unavailable.

For v0.1.7, apply `20261116000000_release_vote_017.sql` and deploy the updated `community` Edge Function before the frontend. Run the release indicator checks with `WGit_CHROME_PATH=/path/to/chromium npm run test:releases` against the preview.

For v0.1.8, apply `20261117000000_release_vote_018.sql` and deploy the updated community Edge Function before the frontend.


## Copy a GitHub repository

Choose **New empty repository** or use **Clone into** next to an existing repository owned by the connected GitHub account in the repository menu, then enter `wgit clone https://github.com/OWNER/REPOSITORY`. This is a GitHub-to-GitHub **file snapshot copy**, not a Git clone or GitHub fork: it does not download or alter your local folder, and does not copy source history, issues, pull requests, releases or settings. You need to connect GitHub with the `repo` OAuth scope; it has broad private repository access and can be revoked in GitHub. Creating or updating workflow files may require additional GitHub permissions. New repositories default to private; choose a name and visibility in the prompt. Ensure you have the right to copy and publish the source.

For an existing destination, only its **default branch** is changed. Its previous commits and other branches remain; a README may be replaced, and if other files exist Wgit requires `CONTINUE` before replacing all files. Wgit rechecks the destination and does not force-update the branch; protected branches and concurrent updates may reject the operation. Copying a private source to a public target requires typed confirmation. Files are copied with their binary content and supported file modes. Submodule gitlinks retain their pinned commit and `.gitmodules` configuration, but submodule files are not copied: consumers need access to the original submodule repositories, and relative submodule URLs may need updating. Git LFS pointers, truncated trees, files over 20 MiB, and sources over 1,000 file/submodule entries or 50 MiB are not supported and are rejected. GitHub API quotas, storage limits, permissions and network failures apply. A failed new copy may leave the new repository (or an initialization README in an empty destination); inspect GitHub before retrying.

For v0.1.9 apply `20261118000000_release_vote_019.sql` and deploy the updated community Edge Function before the frontend.

## Upload a file to a GitHub release

Select **Open file** beside the folder options and choose one file (up to 20 MiB). This does not open or change your folder, and the selection is held only in the current page; choose it again after a reload or GitHub OAuth redirect. Use **Clear file** to deselect it and restore normal repository-picker behavior. In **Select GitHub repository**, connect GitHub with repository access and select an existing repository where you have push access. With a release file selected, choosing the repository does not change the local Git origin. Then enter:

```text
wgit release "My release title" "Description of this release"
```

Quote multi-word values. Confirm the repository, visibility, filename, generated tag and default-branch commit before publishing. Wgit chooses a unique tag based on the title, creates a draft GitHub release, uploads the selected file as an asset through this site's restricted same-origin GitHub upload relay (which receives the GitHub OAuth token and file), and publishes the release. A public repository makes its release and asset public. The destination must already have a commit; GitHub permissions, tag rules, asset size limits, OAuth scope, network and browser restrictions apply. If a step fails or its response is lost, a draft, tag or even a published release may remain: inspect the GitHub releases page before retrying. GitHub may normalize asset filenames. Wgit does not upload the selected folder or modify local files. Deploy the Cloudflare Pages release-upload function together with the frontend.
