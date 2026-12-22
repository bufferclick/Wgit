import { setupReleaseIndicator } from './release-indicator.js';
import './polyfills.js';
import { githubUsername } from './identity.js';
import { verifiedUser, signIn, signOut, providerToken } from './auth.js';
import { prepareGithubClone, executeGithubClone, validateCloneName } from './github-clone.js';
import { prepareGithubRelease, publishGithubRelease, MAX_RELEASE_FILE_SIZE } from './github-release.js';
import * as git from 'isomorphic-git';
import LightningFS from '@isomorphic-git/lightning-fs';
import { createIcons, GitBranch, Github, ArrowUpRight, BookMarked, CodeXml, CircleDot, Terminal, FolderOpen, Trash2, Command, Link, Folder, ArrowUpLeft, Settings, MessageSquare, History, Maximize2, Minimize2, Moon, Sun, Bell, ChevronDown } from 'lucide';
const icons = { GitBranch, Github, ArrowUpRight, BookMarked, CodeXml, CircleDot, Terminal, FolderOpen, Trash2, Command, Link, Folder, ArrowUpLeft, Settings, MessageSquare, History, Maximize2, Minimize2, Moon, Sun, Bell, ChevronDown };
import { nativeFS } from './native-fs.js';
import { importFolderCopy } from './folder-copy.js';
import { repositoryState, initRepository, incompleteMessage } from './repository.js';
import { remoteCommand, preparePush, pushBranch } from './remotes.js';
import { prepareSync, syncBranch } from './sync.js';
import { prepareAutoPush, autoPush } from './auto-push.js';
import { readTextFile } from './cat.js';
import { mountTools } from './workspace-tools.js';
import { saveHandle, loadHandle, saveState, loadState } from './workspace-session.js';
import { version } from '../package.json';
import gitIcon from '../favicon.svg';
import './style.css';

const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;
document.querySelector('#app').innerHTML = `
<header class="topbar">
  <div class="top-left"><a class="brand-mark" href="#" aria-label="Wgit home">${icon('git-branch')}</a><span class="top-divider"></span><span class="top-product">Wgit <span class="version-badge">v${version}</span></span><span class="top-slash">/</span><span class="top-context">workspace</span></div>
  <div class="top-right"><span class="open-source">Open source &amp; free</span><button class="theme-button" id="theme-toggle" type="button" aria-label="Switch to dark mode" title="Switch theme">${icon('moon')}</button><button class="settings-button" id="open-settings">${icon('settings')} Settings</button><a class="github-top" href="https://github.com/bufferclick/Wgit" target="_blank" rel="noopener noreferrer">${icon('github')} <span>View on GitHub</span> ${icon('arrow-up-right', 'external')}</a></div>
</header>
<div class="repo-head"><div class="repo-title"><div class="repo-icon">${icon('book-marked')}</div><a href="https://github.com/bufferclick/Wgit" target="_blank" rel="noopener noreferrer">bufferclick</a><span class="slash">/</span><strong>Wgit</strong><span class="public-pill">Public</span></div></div>
<nav class="tabs" aria-label="Project navigation"><div class="tabs-inner"><a class="tab active" href="/" aria-current="page">${icon('code-xml')} Workspace</a><a class="tab" href="/community">${icon('message-square')} Community</a><a class="tab" href="/notifications">${icon('bell')} Notifications</a><a class="tab" href="/logs">${icon('history')} Logs</a></div></nav>
<main id="workspace" class="layout">
  <section class="main-column">
    <div class="workspace-label"><img src="${gitIcon}" alt="" /><h1>Browser-based Git workspace</h1></div>
    <div class="panel folder-panel"><div class="folder-illustration">${icon('folder-open')}</div><div class="folder-copy"><div class="folder-title" id="folder-title">Open a project folder</div><div class="folder-description" id="folder-description">Choose a local folder to use with Git.</div></div><div class="folder-actions"><button class="button" id="open-file" type="button">Open file</button><button class="button" id="clear-release-file" type="button" hidden>Clear file</button><button class="button" id="open-folder-copy" type="button">Open folder copy</button><button class="button primary" id="open-folder">${icon('folder-open')} Open folder</button></div><input id="folder-copy-input" type="file" webkitdirectory multiple hidden /><input id="release-file-input" type="file" hidden /></div><p id="release-file-status" class="release-file-status" aria-live="polite">Release file: none selected</p>
    <div class="terminal panel"><div class="terminal-top"><div class="terminal-title">${icon('terminal')} <strong>Terminal</strong><span class="terminal-divider"></span><span>Wgit shell</span></div><div class="terminal-actions"><span id="copy-state" role="status" aria-live="polite">Select text to copy</span><button id="fullscreen-terminal" class="icon-button" title="Expand terminal" aria-label="Expand terminal">${icon('maximize-2')}</button><button id="clear-terminal" class="icon-button" title="Clear terminal" aria-label="Clear terminal">${icon('trash-2')}</button></div></div><div class="terminal-body" id="terminal-body"><div class="terminal-welcome"><div class="terminal-hint">Open a folder or type <span>help</span> for commands.</div></div><div id="terminal-output" aria-live="polite"></div><form id="terminal-form" autocomplete="off"><label for="command-input" class="prompt"><svg class="prompt-git" viewBox="0 0 32 32" aria-hidden="true"><path fill="#3fb950" d="M14.59 1.17a2 2 0 0 1 2.82 0l13.42 13.42a2 2 0 0 1 0 2.82L17.41 30.83a2 2 0 0 1-2.82 0L1.17 17.41a2 2 0 0 1 0-2.82z"/><path d="M9.3 5.9 13.1 9.7v8.2m0-8.2 7.2 7.2" fill="none" stroke="#0d1117" stroke-width="2.1" stroke-linecap="round"/><circle cx="13.1" cy="9.7" r="2.1" fill="#0d1117"/><circle cx="13.1" cy="19.2" r="2.1" fill="#0d1117"/><circle cx="21.1" cy="17.7" r="2.1" fill="#0d1117"/></svg> <span class="prompt-path" id="prompt-path">$</span></label><input id="command-input" aria-label="Terminal command" spellcheck="false" placeholder="Type a command..." /></form></div><div class="terminal-bottom"><span>${icon('command')} Wgit shell <span class="terminal-shortcut">· ↑ ↓ command history</span></span><span>Type <kbd>help</kbd> for a list of commands</span></div></div>
    <div class="repository-selector"><button id="select-github-repo" type="button" aria-label="Select GitHub repository">${icon('github')} <span id="selected-repo-label">Select GitHub repository</span> ${icon('chevron-down')}</button><span class="repo-picker-hint" id="repo-picker-hint">Local origin: not set</span></div>
    <div class="demo-row"><span>Demo project: Wgit files · stored in browser only</span><button id="try-demo" type="button">Open demo</button></div>
  </section>
  <aside class="sidebar"><div class="about"><h2>About Wgit</h2><p>Wgit (Web-Git) runs Git commands in your browser.</p><a href="https://github.com/bufferclick/Wgit" target="_blank" rel="noopener noreferrer">${icon('link')} github.com/bufferclick/Wgit</a></div><div class="side-section"><h3>YOUR WORKSPACE</h3><div class="side-status"><div class="side-icon">${icon('folder')}</div><div><strong id="side-folder">No folder selected</strong><p id="side-detail">Open a folder to get started</p></div></div><div class="side-meta"><span>${icon('git-branch')} Branch</span><strong id="branch-label">—</strong></div><div class="side-meta"><span>${icon('circle-dot')} Status</span><strong id="status-label">Not connected</strong></div></div><div class="side-section commands"><div class="side-heading"><h3>WORKSPACE TOOLS</h3></div><div class="tool-grid"></div></div></aside>
</main><dialog id="settings-dialog" aria-labelledby="settings-title"><form id="settings-form"><h2 id="settings-title">Settings</h2><p>Default commit identity for projects in this browser. A repository's own Git config takes precedence.</p><label for="settings-name">Name</label><input id="settings-name" autocomplete="off" /><label for="settings-email">GitHub email</label><input id="settings-email" type="email" autocomplete="off" placeholder="username@github.com" /><p class="dialog-note">Use your GitHub username followed by @github.com.</p><label for="settings-token">GitHub personal access token</label><input id="settings-token" type="password" autocomplete="new-password" spellcheck="false" placeholder="Leave blank to keep existing token" /><p id="token-status" class="dialog-note"></p><p class="dialog-note warning-note">If saved, the token is stored unencrypted in this browser. Anyone with access to this browser profile, developer tools, extensions, or a compromised site can read it. Only save it on a trusted device. Pushes send it through this site's GitHub relay.</p><a href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens" target="_blank" rel="noopener noreferrer">GitHub token permissions ↗</a><div class="auth-settings"><strong>GitHub verification</strong><p id="auth-status">Checking sign-in…</p><button id="auth-login" type="button" class="button">Verify with GitHub</button><button id="auth-logout" type="button" class="button" hidden>Sign out</button></div><div class="conflict-preference"><div><label for="settings-always-local">Always use local for conflicts</label><p id="conflict-preference-description">Applies to all repositories in this browser. Conflicting GitHub files will be replaced by your local files or deletions after a successful push.</p></div><input id="settings-always-local" class="preference-toggle" type="checkbox" role="switch" aria-describedby="conflict-preference-description" /></div><p id="settings-error" class="settings-error" role="alert"></p><div class="dialog-actions"><button type="button" id="clear-saved-token" class="button">Remove saved token</button><button type="button" id="cancel-settings" class="button">Cancel</button><button type="submit" class="button primary">Save settings</button></div></form></dialog><dialog id="conflict-dialog" aria-labelledby="conflict-title"><h2 id="conflict-title">Choose a version</h2><p>Both your project and GitHub changed <strong id="conflict-path"></strong>. Choose which version to include in the merged project.</p><p class="conflict-explanation" id="conflict-explanation"></p><p class="conflict-settings-hint">You can choose to always pick local in <button type="button" id="conflict-open-settings" class="text-button">Settings</button>.</p><div class="dialog-actions"><button type="button" id="cancel-sync" class="button">Cancel sync</button><button type="button" id="keep-remote" class="button"></button><button type="button" id="keep-local" class="button primary"></button></div></dialog><dialog id="push-dialog" aria-labelledby="push-title"><form id="push-form"><h2 id="push-title">Connect to GitHub</h2><p><span id="auth-action">Push</span> <strong id="push-branch"></strong> to <strong id="push-target"></strong>.</p><label for="github-token">GitHub personal access token</label><input id="github-token" type="password" required autocomplete="off" spellcheck="false" placeholder="Paste token here" /><p class="dialog-note">Use a fine-grained token with repository Contents read and write access. It is sent through this site's GitHub-only relay to GitHub, and is not saved by Wgit. Never enter it in the terminal.</p><a href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens" target="_blank" rel="noopener noreferrer">How to create a token ↗</a><div class="dialog-actions"><button type="button" id="cancel-push" class="button">Cancel</button><button type="submit" class="button primary">Push to GitHub</button></div></form></dialog><footer><div><span class="footer-logo">${icon('git-branch')}</span> <strong>Wgit</strong><span>Made by Buffer</span><span>© 2026 Wgit contributors</span></div><div><a href="https://github.com/bufferclick/Wgit" target="_blank" rel="noopener noreferrer">GitHub ${icon('arrow-up-right')}</a></div></footer>`;
createIcons({ icons });
setupReleaseIndicator();

const $ = s => document.querySelector(s);
const input = $('#command-input'), output = $('#terminal-output'), body = $('#terminal-body');
let fs = null, cwd = '/workspace', rootName = '', repo = null, history = [], historyIndex = 0, busy = false;
let workspaceType = null, workspaceId = null, restoringWorkspace = false;
let cloneTarget = null, releaseFile = null;
try { const saved=JSON.parse(sessionStorage.getItem('wgit.clone.target')); if (saved?.mode === 'new' || (saved?.mode === 'existing' && typeof saved.url === 'string' && typeof saved.name === 'string')) cloneTarget=saved; } catch {}
function selectCloneTarget(target) { cloneTarget=target; try { sessionStorage.setItem('wgit.clone.target',JSON.stringify(target)); } catch {} updateCloneLabel(); }
function updateCloneLabel() { const label=$('#selected-repo-label'); if (cloneTarget) label.textContent=cloneTarget.mode === 'new' ? 'New empty repository' : cloneTarget.name; }
const pfs = () => fs.promises;
const themeToggle = $('#theme-toggle');
function setTheme(theme, persist = false) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  themeToggle.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
  createIcons({ icons });
  if (persist) { try { localStorage.setItem('wgit.theme', theme); } catch {} }
}
let preferredTheme;
try { preferredTheme = localStorage.getItem('wgit.theme'); } catch {}
setTheme(['dark', 'light'].includes(preferredTheme) ? preferredTheme : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
themeToggle.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
const storageKeys = { name: 'wgit.name', email: 'wgit.email', token: 'wgit.token', alwaysLocal: 'wgit.alwaysLocal' };
function stored(key) { try { return localStorage.getItem(storageKeys[key]) || ''; } catch { return ''; } }
async function identity(opts) { return { name: await git.getConfig({ ...opts, path: 'user.name' }) || stored('name'), email: await git.getConfig({ ...opts, path: 'user.email' }) || stored('email') }; }
const settings = $('#settings-dialog'), settingsToken = $('#settings-token');
async function updateAuthStatus() { try { const user = await verifiedUser(); $('#auth-status').textContent = user ? `Verified as @${user.login}` : 'Verify your GitHub account to post in the community.'; $('#auth-login').hidden = !!user; $('#auth-logout').hidden = !user; } catch { $('#auth-status').textContent = 'Could not check GitHub sign-in.'; } }
$('#auth-login').addEventListener('click', () => signIn().catch(error => { $('#settings-error').textContent = error.message; }));
$('#auth-logout').addEventListener('click', () => signOut().then(updateAuthStatus).catch(error => { $('#settings-error').textContent = error.message; }));
function openSettings() { updateAuthStatus(); if (location.pathname !== '/settings') window.history.pushState({ wgitSettings: true }, '', '/settings'); $('#settings-name').value = stored('name'); $('#settings-email').value = stored('email'); $('#settings-always-local').checked = stored('alwaysLocal') === 'true'; settingsToken.value = ''; $('#token-status').textContent = stored('token') ? 'A token is saved. Leave blank to keep it.' : 'No token saved. Leave blank to ask on each push.'; $('#settings-error').textContent = ''; settings.showModal(); }
$('#open-settings').addEventListener('click', () => { if (!busy) openSettings(); });
function clearSettingsRoute() { if (location.pathname === '/settings') window.history.replaceState(null, '', '/'); }
$('#cancel-settings').addEventListener('click', () => { settingsToken.value = ''; settings.close(); clearSettingsRoute(); });
window.addEventListener('popstate', () => { if (location.pathname === '/settings' && !settings.open && !busy) openSettings(); else if (location.pathname !== '/settings' && settings.open) settings.close(); });
if (location.pathname === '/settings') openSettings();
settings.addEventListener('cancel', () => { settingsToken.value = ''; clearSettingsRoute(); });
$('#clear-saved-token').addEventListener('click', () => { try { localStorage.removeItem(storageKeys.token); settingsToken.value = ''; $('#token-status').textContent = 'Saved token removed.'; } catch { $('#settings-error').textContent = 'Could not access browser storage.'; } });
$('#settings-form').addEventListener('submit', event => {
  event.preventDefault();
  const email = $('#settings-email').value.trim();
  if (email && !githubUsername(email)) { $('#settings-error').textContent = 'Use a GitHub username email, for example username@github.com.'; return; }
  const secret = settingsToken.value.trim();
  if (secret && !/^[\x21-\x7e]+$/.test(secret)) { $('#settings-error').textContent = 'The token cannot contain spaces.'; return; }
  try { localStorage.setItem(storageKeys.name, $('#settings-name').value.trim()); localStorage.setItem(storageKeys.email, $('#settings-email').value.trim()); localStorage.setItem(storageKeys.alwaysLocal, String($('#settings-always-local').checked)); if (secret) localStorage.setItem(storageKeys.token, secret); settingsToken.value = ''; settings.close(); clearSettingsRoute(); }
  catch { settingsToken.value = ''; $('#settings-error').textContent = 'Could not save settings in browser storage.'; }
});
const terminal = document.querySelector('.terminal'), fullscreen = $('#fullscreen-terminal');
function setExpanded(expanded) { terminal.classList.toggle('expanded', expanded); fullscreen.setAttribute('aria-label', expanded ? 'Exit fullscreen terminal' : 'Expand terminal'); fullscreen.title = expanded ? 'Exit fullscreen terminal' : 'Expand terminal'; fullscreen.innerHTML = icon(expanded ? 'minimize-2' : 'maximize-2'); createIcons({ icons }); }
fullscreen.addEventListener('click', () => setExpanded(!terminal.classList.contains('expanded')));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && terminal.classList.contains('expanded') && !document.querySelector('dialog[open]')) setExpanded(false); });
function resolveConflict(conflict) {
  const automaticLocal = () => { print(`Conflict: using local ${conflict.ours ? 'file' : 'deletion'} for ${conflict.path} (Settings).`); return 'local'; };
  if (stored('alwaysLocal') === 'true') return Promise.resolve(automaticLocal());
  return new Promise(resolve => {
    const dialog = $('#conflict-dialog'); $('#conflict-path').textContent = conflict.path;
    $('#conflict-explanation').textContent = conflict.ours ? 'Using your local file means it will replace the version on GitHub after a successful push. The other version remains in Git history. Nothing is pushed until the push succeeds.' : 'Using your local deletion will remove this file from GitHub after a successful push. The other version remains in Git history. Nothing is pushed until the push succeeds.';
    $('#keep-local').textContent = conflict.ours ? 'Use my local file' : 'Use my local deletion';
    $('#keep-remote').textContent = conflict.theirs ? 'Use GitHub file' : 'Use GitHub deletion';
    const local = () => finish('local'), remote = () => finish('remote'), cancel = event => { event.preventDefault(); finish(null); };
    const openConflictSettings = () => { openSettings(); $('#settings-always-local').focus(); };
    const settingsClosed = () => { if (stored('alwaysLocal') === 'true') finish(automaticLocal()); };
    function finish(value) { $('#conflict-open-settings').removeEventListener('click', openConflictSettings); settings.removeEventListener('close', settingsClosed); $('#keep-local').removeEventListener('click', local); $('#keep-remote').removeEventListener('click', remote); $('#cancel-sync').removeEventListener('click', cancel); dialog.removeEventListener('cancel', cancel); if (dialog.open) dialog.close(); resolve(value); }
    $('#conflict-open-settings').addEventListener('click', openConflictSettings); settings.addEventListener('close', settingsClosed); $('#keep-local').addEventListener('click', local); $('#keep-remote').addEventListener('click', remote); $('#cancel-sync').addEventListener('click', cancel); dialog.addEventListener('cancel', cancel); dialog.showModal();
  });
}
const clean = path => { const result = []; for (const part of path.split('/')) { if (!part || part === '.') continue; if (part === '..') { if (result.length > 1) result.pop(); } else result.push(part); } return '/' + result.join('/'); };
const resolve = path => clean(path?.startsWith('/') ? path : `${cwd}/${path || ''}`);
const displayPath = path => '~/' + [rootName, ...path.split('/').slice(2)].filter(Boolean).join('/');
function print(text, type = '') { const line = document.createElement('div'); line.className = `output-line ${type}`; line.textContent = text; output.append(line); body.scrollTop = body.scrollHeight; }
function printFile(name, text) {
  const container = document.createElement('div'); container.className = 'output-line file-output';
  const heading = document.createElement('div'); heading.className = 'file-output-heading';
  const glyph = document.createElement('span'); glyph.className = 'file-output-glyph'; glyph.textContent = '▤';
  const label = document.createElement('span'); label.textContent = name;
  const badge = document.createElement('span'); badge.className = 'file-output-badge'; badge.textContent = text ? 'TEXT' : 'EMPTY FILE';
  heading.append(glyph, label, badge);
  const content = document.createElement('pre'); content.className = 'file-output-content'; content.textContent = text;
  container.append(heading, content); output.append(container); body.scrollTop = body.scrollHeight;
}
async function findRepo() { if (!fs) return null; let path = cwd; while (path === '/workspace' || path.startsWith('/workspace/')) { if (await repositoryState(fs, path) !== 'absent') return path; if (path === '/workspace') break; path = path.substring(0, path.lastIndexOf('/')); } return null; }
async function refresh() {
  $('#prompt-path').textContent = fs ? displayPath(cwd).replace(/^~/, '$') : '$';
  repo = await findRepo();
  const remoteLabel = $('#selected-repo-label'); remoteLabel.textContent = 'Select GitHub repository'; $('#repo-picker-hint').textContent = 'Local origin: not set';
  if (repo) { try { const origin = (await git.listRemotes({fs,dir:repo})).find(r => r.remote === 'origin'); if (origin) { const u = new URL(origin.url); if (u.hostname === 'github.com' && !u.username && !u.password) { const localOrigin=u.pathname.replace(/^\//, '').replace(/\.git\/?$/, ''); remoteLabel.textContent=localOrigin; $('#repo-picker-hint').textContent=`Local origin: ${localOrigin}`; } } } catch {} }
  updateCloneLabel();
  $('#branch-label').textContent = '—';
  $('#status-label').textContent = fs ? 'No repository' : 'Not connected';
  if (repo) {
    if (await repositoryState(fs, repo) !== 'ready') { $('#status-label').textContent = 'Incomplete repository'; return; }
    try { $('#branch-label').textContent = await git.currentBranch({ fs, dir: repo, fullname: false }) || 'Detached HEAD'; } catch {}
    try { const matrix = await git.statusMatrix({ fs, dir: repo }); const count = matrix.filter(([,h,w,s]) => h !== w || h !== s).length; $('#status-label').textContent = count ? `${count} changed ${count === 1 ? 'file' : 'files'}` : 'Clean'; } catch { $('#status-label').textContent = 'Repository open'; }
  }
}
async function setWorkspace(newFs, name, demo = false, options = {}) {
  fs = newFs; cwd = options.cwd || '/workspace'; rootName = name; workspaceType = options.type || (demo ? 'demo' : 'folder'); workspaceId = options.id || null;
  $('#reconnect-folder')?.remove();
  $('#folder-title').textContent = name;
  $('#folder-description').textContent = workspaceType === 'copy' ? 'Browser-stored copy; original files and Git history are not changed.' : demo ? 'A sandbox saved in this browser. Your local files are untouched.' : 'Local folder connected. Commands run directly on your files.';
  $('#side-folder').textContent = name; $('#side-detail').textContent = workspaceType === 'copy' ? 'Browser-stored folder copy' : demo ? 'Browser demo workspace' : 'Local folder connected';
  $('#open-folder').innerHTML = `${icon('folder-open')} Change folder`; createIcons({ icons });
  if (!options.silent) print(`Opened ${workspaceType === 'copy' ? 'browser-stored folder copy' : demo ? 'demo workspace' : 'folder'}: ${name}`, 'success'); await refresh(); if (!options.silent) input.focus();
}
async function chooseFolder() {
  if (busy || restoringWorkspace) return;
  if (!window.showDirectoryPicker) { print('Direct folder access is unavailable in this browser. Use Open folder copy to work with a browser-stored copy instead.', 'error'); input.focus(); return; }
  try { const handle = await window.showDirectoryPicker({ mode: 'readwrite' }); try { await saveHandle(handle); } catch {} await setWorkspace(nativeFS(handle), handle.name); }
  catch (e) { if (e.name !== 'AbortError') print(`Could not open folder: ${e.message}`, 'error'); }
}
$('#open-folder').addEventListener('click', chooseFolder);
const releaseFileInput=$('#release-file-input');
$('#open-file').addEventListener('click',()=>{if(busy || restoringWorkspace)return; releaseFileInput.value=''; releaseFileInput.click();});
releaseFileInput.addEventListener('change',()=>{
  const file=releaseFileInput.files?.[0]; if(!file || busy || restoringWorkspace)return;
  if(file.size > MAX_RELEASE_FILE_SIZE) { print('Release files must be at most 20 MiB. The previous selection was not changed.','error'); return; }
  releaseFile=file; $('#clear-release-file').hidden=false; $('#release-file-status').textContent=`Release file: ${file.name} (${file.size.toLocaleString()} bytes). Select a GitHub repository, then run wgit release "title" "description". File selection lasts until this tab reloads.`;
  print(`Selected release file: ${file.name}. Your folder and local files were not changed.`,'success'); input.focus();
});
$('#clear-release-file').addEventListener('click',()=>{if(busy || restoringWorkspace)return;releaseFile=null;releaseFileInput.value='';$('#clear-release-file').hidden=true;$('#release-file-status').textContent='Release file: none selected';print('Cleared the selected release file.','success');input.focus();});
const folderCopyInput = $('#folder-copy-input');
$('#open-folder-copy').addEventListener('click', () => {
  if (busy || restoringWorkspace) return;
  if (!confirm('Open a browser-stored COPY of this folder? Files are stored unencrypted in this browser. Changes do not sync back to your original folder. Existing .git folders and history are NOT imported; you will start a separate Git repository. The copy can be reopened in this tab, but closing the tab loses access to it. Back up important work. Select only a folder you trust. Continue?')) return;
  folderCopyInput.value = ''; folderCopyInput.click();
});
folderCopyInput.addEventListener('change', async () => {
  if (!folderCopyInput.files?.length || busy || restoringWorkspace) return;
  busy = true; const id = `wgit-folder-copy-${crypto.randomUUID()}`;
  try {
    const copyFS = new LightningFS(id); print('Copying selected files into browser storage…');
    const result = await importFolderCopy(copyFS, folderCopyInput.files);
    await copyFS.promises.flush();
    await setWorkspace(copyFS, result.name, false, {type:'copy', id});
    print(`Copied ${result.files} files. Original files are unchanged; existing .git folders and history were not imported. Run git init to start a new repository.`, 'success');
  } catch (error) { print(`Could not open folder copy: ${error.message}. No workspace was opened; your original files were not changed.`, 'error'); }
  finally { busy = false; folderCopyInput.value = ''; if (commandQueue.length) void runQueue(); input.focus(); }
});
$('#try-demo').addEventListener('click', async () => {
  if (busy || restoringWorkspace) return;
  try { const demoFS = new LightningFS('wgit-demo-wgit'); const { openDemo } = await import('./demo.js'); await openDemo(demoFS); await demoFS.promises.flush(); await setWorkspace(demoFS, 'Wgit (demo)', true); }
  catch (e) { print(`Could not open demo: ${e.message}`, 'error'); }
});
$('#clear-terminal').addEventListener('click', () => { output.replaceChildren(); rememberWorkspace(); input.focus(); });
document.querySelectorAll('[data-command]').forEach(button => button.addEventListener('click', () => { input.value = button.dataset.command; input.focus(); }));
// Preserve selected text: focusing the input on every click used to clear it.
body.addEventListener('click', event => {
  const selection = window.getSelection();
  if (event.target !== input && (!selection || selection.isCollapsed)) input.focus();
});
const copyState = $('#copy-state');
let copyTimer;
function showCopyState(message, isError = false) {
  clearTimeout(copyTimer);
  copyState.textContent = message;
  copyState.classList.toggle('copy-error', isError);
  copyState.classList.toggle('copied', !isError);
  copyTimer = setTimeout(() => { copyState.textContent = 'Select text to copy'; copyState.classList.remove('copied', 'copy-error'); }, 4000);
}
body.addEventListener('pointerup', async () => {
  let text = '';
  if (document.activeElement === input && input.selectionStart !== input.selectionEnd) {
    text = input.value.slice(input.selectionStart, input.selectionEnd);
  } else {
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && body.contains(selection.anchorNode) && body.contains(selection.focusNode)) text = selection.toString();
  }
  if (!text) return;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(text);
    showCopyState('Copied');
  } catch {
    // Older browsers can copy the current selection during the same gesture.
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Clipboard access was denied. */ }
    showCopyState(copied ? 'Copied' : 'Copy blocked — use Ctrl/Cmd+C', !copied);
  }
});
const completions = ['help','pwd','ls','cat','cd','clear','git init','git status','git add','git commit','git log','git ls-files','git branch','git switch','git checkout','git config','git remote','git sync','git push','wgit push','wgit release'];
input.addEventListener('keydown', async e => {
  if (e.key !== 'Tab' || !input.value.trim() || input.selectionStart !== input.value.length) return;
  e.preventDefault(); const original=input.value; let matches=[];
  const parts=original.split(/\s+/), trailing=/\s$/.test(original);
  try {
    if (fs && /^(?:cat|cd|git add)\s+/.test(original) && !/["']/.test(original)) {
      const fragment=trailing?'':parts.at(-1), slash=fragment.lastIndexOf('/'), folder=slash>=0?fragment.slice(0,slash+1):'', prefix=fragment.slice(slash+1), path=resolve(folder || '.');
      if(path !== '/workspace' && !path.startsWith('/workspace/')) return;
      for(const name of await fs.promises.readdir(path)){ if(!name.startsWith(prefix) || name==='.git') continue; const stat=await fs.promises.stat(`${path}/${name}`); if(original.startsWith('cd ') && !stat.isDirectory())continue; const full=folder+name+(stat.isDirectory()?'/':''); matches.push((/\s/.test(full)?`"${full}"`:full)); }
      const base=original.slice(0,original.length-fragment.length);matches=matches.map(x=>base+x);
    } else if (repo && /^git (?:switch|checkout)\s+/.test(original)) { const prefix=trailing?'':parts.at(-1),base=original.slice(0,original.length-prefix.length); matches=(await git.listBranches({fs,dir:repo})).filter(x=>x.startsWith(prefix)).map(x=>base+x); }
    else matches=completions.filter(x=>x.startsWith(original));
  } catch { return; }
  if(input.value!==original || !matches.length)return;
  if(matches.length===1) input.value=matches[0];
  else { let common=matches[0]; for(const m of matches.slice(1)){let i=0;while(i<common.length && common[i]===m[i])i++;common=common.slice(0,i);} if(common.length>original.length) input.value=common; else print(matches.join('  ')); }
});
input.addEventListener('keydown', e => { if (e.key === 'ArrowUp') { e.preventDefault(); if (historyIndex > 0) input.value = history[--historyIndex]; } if (e.key === 'ArrowDown') { e.preventDefault(); if (historyIndex < history.length) historyIndex++; input.value = history[historyIndex] || ''; } });
function tokenize(str) { const tokens = []; const re = /(?:[^\s"']+|"[^"]*"|'[^']*')+/g; for (const match of str.matchAll(re)) tokens.push(match[0].replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b)); return tokens; }
const help = `Available commands\n  pwd                     Show the current folder\n  ls                      List files and folders\n  cat <file>              Display a UTF-8 text file\n  cd <folder>             Change folder (cd .. to go back)\n  clear                   Clear terminal output\n  git init                Initialize a repository\n  git status [-s]         Show changed files\n  git add <file|.>        Stage files\n  git commit -m "message"  Commit staged changes\n  git log [--oneline] [-n N]  Show commit history\n  git ls-files            List tracked files\n  git branch [name]       List or create branches\n  git branch -M <name>    Rename the current branch\n  git switch <branch>     Switch branches\n  git switch -c <branch>  Create and switch to a branch\n  git config user.name <name>\n  git config user.email <email>\n  git config --get user.name|user.email\n  git remote add <name> <https-url>  Add a GitHub remote\n  git remote -v           List remotes\n  git remote set-url <name> <url>  Change a remote\n  git remote remove <name>       Remove a remote\n  git sync <remote> <branch>      Merge remote history safely\n  git push -u <remote> <branch>   Push and set upstream\n  git push                Push the current branch to its upstream\n  wgit push <branch>      Stage, commit, sync if needed, and push to origin\n  wgit clone <https-url>  Copy a GitHub repository into your selected GitHub destination\n  wgit release "title" "description"  Publish the selected file as a GitHub release\n\nGitHub HTTPS push is supported. wgit push stages all non-ignored changes and creates an automatic commit. Conflicts require your choice; no force push is used. Use git sync before a regular push when the remote has existing history. Other hosts, force pushes, pull and shell commands are not supported yet.`;
function requestPushToken(target, action = 'Push') {
  const saved = stored('token'); if (saved) return Promise.resolve(saved);
  return new Promise(resolve => {
    const dialog = $('#push-dialog'), form = $('#push-form'), token = $('#github-token');
    $('#auth-action').textContent = action;
    $('#push-target').textContent = target.url;
    $('#push-branch').textContent = target.remoteBranch || target.branch;
    function finish(value) { token.value = ''; form.removeEventListener('submit', submit); $('#cancel-push').removeEventListener('click', cancel); dialog.removeEventListener('cancel', cancel); if (dialog.open) dialog.close(); resolve(value); }
    function cancel(event) { event.preventDefault(); finish(null); }
    function submit(event) { event.preventDefault(); const value = token.value.trim(); if (!value || !/^[\x21-\x7e]+$/.test(value)) { token.setCustomValidity('Enter a token without spaces.'); token.reportValidity(); token.setCustomValidity(''); return; } finish(value); }
    form.addEventListener('submit', submit); $('#cancel-push').addEventListener('click', cancel); dialog.addEventListener('cancel', cancel); dialog.showModal(); token.focus();
  });
}
// These dialogs identify the exact source, destination and default branch. They
// never put an OAuth token in terminal history or a URL.
function cloneDialog({title, description, name=false, typed=false, actionLabel='Continue'}) {
  return new Promise(resolve => {
    const dialog=document.createElement('dialog'); dialog.setAttribute('aria-labelledby','clone-dialog-title');
    const form=document.createElement('form'); const heading=document.createElement('h2'); heading.id='clone-dialog-title'; heading.textContent=title; form.append(heading);
    const text=document.createElement('p'); text.textContent=description; form.append(text);
    let field, privacy;
    if (name) { const label=document.createElement('label'); label.htmlFor='clone-name'; label.textContent='What should the repository name be?'; field=document.createElement('input'); field.id='clone-name'; field.required=true; field.maxLength=100; field.autocomplete='off'; field.placeholder='my-repository'; form.append(label,field);
      const row=document.createElement('label'); row.className='clone-privacy'; privacy=document.createElement('input'); privacy.type='checkbox'; privacy.checked=true; row.append(privacy,document.createTextNode(' Private repository')); form.append(row); }
    if (typed) { const label=document.createElement('label'); label.htmlFor='clone-confirm'; label.textContent='Type CONTINUE to confirm'; field=document.createElement('input'); field.id='clone-confirm'; field.required=true; field.autocomplete='off'; form.append(label,field); }
    const error=document.createElement('p'); error.className='settings-error'; error.setAttribute('role','alert'); form.append(error);
    const actions=document.createElement('div'); actions.className='dialog-actions'; const cancel=document.createElement('button'); cancel.type='button'; cancel.className='button'; cancel.textContent='Cancel'; const submit=document.createElement('button'); submit.type='submit'; submit.className='button primary'; submit.textContent=name?'Create and copy':actionLabel; actions.append(cancel,submit); form.append(actions); dialog.append(form); document.body.append(dialog);
    function finish(value){ dialog.close(); dialog.remove(); resolve(value); }
    cancel.onclick=()=>finish(null); dialog.addEventListener('cancel',event=>{event.preventDefault();finish(null);});
    form.onsubmit=event=>{event.preventDefault(); if (name && !validateCloneName(field.value.trim())) { error.textContent='Use a valid repository name: letters, numbers, dot, hyphen or underscore.'; return; } if (typed && field.value!=='CONTINUE') { error.textContent='Type CONTINUE exactly to proceed.'; return; } finish(name?{name:field.value.trim(),private:privacy.checked}:true); };
    dialog.showModal(); (field || submit).focus();
  });
}
async function cloneGithub(url) {
  if (!cloneTarget) throw new Error('Choose New empty repository or one of your repositories in the repository menu first.');
  const token=await providerToken(); if (!token) throw new Error('Connect GitHub with repository access in the repository menu first.');
  print('Checking source and destination on GitHub…');
  const plan=await prepareGithubClone(token,url,cloneTarget);
  let options={}; const source=`${plan.source.owner}/${plan.source.name} (${plan.sourceBranch})`;
  const submoduleNote=plan.submodules.length ? ` This preserves ${plan.submodules.length} submodule pointer${plan.submodules.length===1?'':'s'} (${plan.submodules.join(', ')}), not the contents of those repositories. Relative submodule URLs may need updating.` : '';
  if (plan.targetMode==='new') {
    options=await cloneDialog({title:'New repository',name:true,description:`Copy files from ${source} into a new repository owned by ${plan.login}. This copies the current files only, not Git history, issues or pull requests. Your local folder is not changed.${submoduleNote}`});
    if (!options) return print('Clone cancelled. No repository was created.');
    if (plan.sourcePrivate && !options.private) { const ok=await cloneDialog({title:'Publish private source files?',typed:true,description:`This will publish files from private repository ${source} in a public repository named ${plan.login}/${options.name}. Anyone can read them.`}); if(!ok)return print('Clone cancelled. No repository was created.'); }
  } else {
    const dest=`${plan.dest.owner}/${plan.dest.name}`; const privacy=plan.sourcePrivate && !plan.destPrivate;
    const warning=plan.nonReadme ? `Continuing will replace every file on ${dest}'s ${plan.destBranch} branch with files from ${source}. Existing files disappear from that branch, but its earlier commits remain. Other branches are not changed.` : plan.hasFiles ? `The README on ${dest}'s ${plan.destBranch} branch will be replaced with files from ${source}. Earlier commits and other branches remain.` : `Copy files from ${source} into the empty repository ${dest}, on its ${plan.destBranch} branch?`;
    const ok=await cloneDialog({title:plan.nonReadme?'Replace repository files?':'Copy repository files?',typed:plan.nonReadme || privacy,description:`${warning} ${privacy?'This also publishes private source files in a public repository. ':''}Only current files are copied, not the source history, issues or pull requests. Your local folder is not changed.${submoduleNote}`});
    if(!ok)return print('Clone cancelled. No repository files were changed.');
  }
  print('Copying files on GitHub…');
  const progress=document.createElement('div'); progress.className='output-line'; progress.setAttribute('role','status'); progress.setAttribute('aria-live','polite'); output.append(progress);
  const result=await executeGithubClone(token,plan,options,message=>{progress.textContent=message; body.scrollTop=body.scrollHeight;}); selectCloneTarget({mode:'existing',name:result.name,url:result.url});
  print(`Copied ${source} to ${result.url} (branch ${result.branch}). Local files were not changed.`, 'success');
}
async function releaseGithub(title, description) {
  if (!releaseFile) throw new Error('Choose a file with Open file first.');
  if (!cloneTarget || cloneTarget.mode !== 'existing') throw new Error('Select an existing GitHub repository in the repository menu first.');
  const token=await providerToken();
  if(!token) throw new Error('Connect GitHub with repository access in the repository menu first.');
  print('Checking the GitHub release destination…');
  const plan=await prepareGithubRelease(token,cloneTarget,releaseFile,title,description);
  const ok=await cloneDialog({title:'Publish GitHub release?',actionLabel:'Publish release',description:`Publish ${plan.file.name} (${plan.file.size.toLocaleString()} bytes) to ${plan.repo.owner}/${plan.repo.name} (${plan.private?'private':'PUBLIC'} repository). Title: ${plan.title}. Description: ${plan.description}. New tag: ${plan.tag}, pointing to ${plan.branch} commit ${plan.commit}. A public repository makes the release and file public. The file and GitHub token pass through this site's GitHub upload relay. A draft and tag may remain if uploading fails. Your local files will not be changed.`});
  if(!ok)return print('Release cancelled. Nothing was created.');
  const progress=document.createElement('div');progress.className='output-line';progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');output.append(progress);
  const result=await publishGithubRelease(token,plan,message=>{progress.textContent=message;body.scrollTop=body.scrollHeight;});
  print(`Published ${result.asset}: ${result.url} (tag ${result.tag}).`, 'success');
}
async function command(line) {
  const args = tokenize(line), cmd = args.shift(); if (!cmd) return;
  if (cmd === 'help') return print(help);
  if (cmd === 'clear') { output.replaceChildren(); return; }
  if (cmd === 'wgit' && args[0] === 'clone') { args.shift(); if (args.length !== 1) throw new Error('Use wgit clone https://github.com/owner/repository'); return cloneGithub(args[0]); }
  if (cmd === 'wgit' && args[0] === 'release') { args.shift(); if(args.length!==2) throw new Error('Use wgit release "title" "description". Put multi-word values in quotes.'); return releaseGithub(args[0],args[1]); }
  if (!fs) return print('Open a folder or try the demo workspace first.', 'error');
  if (cmd === 'pwd') return print(displayPath(cwd));
  if (cmd === 'ls') { const names = await pfs().readdir(cwd); return print(names.filter(n => args.includes('-a') || !n.startsWith('.')).sort().join('  ') || '(empty folder)'); }
  if (cmd === 'cat') { if (!args.length || args.some(arg => arg.startsWith('-'))) throw new Error('Use cat <file> [file...] for UTF-8 text files.'); for (const name of args) { try { printFile(name, await readTextFile(fs, resolve(name))); } catch (error) { throw new Error(`cat: ${name}: ${error.message}`); } } return; }
  if (cmd === 'cd') { const target = args[0] ? resolve(args[0]) : '/workspace'; if ((target !== '/workspace' && !target.startsWith('/workspace/')) || !(await pfs().stat(target)).isDirectory()) throw new Error('Not a directory'); cwd = target; return; }
  if (cmd !== 'git' && cmd !== 'wgit') return print(`Command not supported: ${cmd}. Type help to see available commands.`, 'error');
  const sub = args.shift();
  if (cmd === 'wgit') {
    if (sub !== 'push' || args.length !== 1) throw new Error('Use wgit push <branch>, for example wgit push main.');
    if (!repo) throw new Error('Not a Git repository. Run git init and add an origin remote first.');
    if (await repositoryState(fs, repo) !== 'ready') throw new Error(incompleteMessage);
    const opts = { fs, dir: repo }, target = await prepareAutoPush(opts, args[0]), author = await identity(opts);
    if (!author.name || !author.email) throw new Error('Set your name and email in Settings before using wgit push.');
    const token = await requestPushToken(target); if (!token) return print('Push cancelled. This command made no changes.');
    print(`Preparing ${displayPath(repo)} for ${target.url} (${target.remoteBranch}). All non-ignored changes, including deletions, will be committed; check for secrets.`);
    const result = await autoPush(opts, target, author, token, resolveConflict, message => print(message));
    if (result.cancelled) return print('Sync cancelled. No push was made; any new local commit was kept.');
    if (!result.upstreamSaved) return print(`Pushed to ${target.remoteBranch}, but could not save upstream settings. Check folder permissions.`, 'error');
    return print(`Pushed ${target.branch} to ${target.url} branch ${target.remoteBranch}${result.synced ? ' after syncing' : ''}.`, 'success');
  }
  if (sub === '--version' || sub === 'version') return print(`Wgit v${version} · powered by isomorphic-git`);
  if (sub === 'init') { if (args.length) throw new Error('Use cd to choose a folder before running git init.'); try { await initRepository(fs, cwd); } catch (error) { if (workspaceType === 'folder' && (error.code === 'EACCES' || error.message === incompleteMessage)) throw new Error(`${error.message} Your folder was not deleted. To continue without changing its .git folder, use Open folder copy; it starts separate Git history in browser storage.`); throw error; } return print(`Initialized empty Git repository in ${displayPath(cwd)}/.git/`, 'success'); }
  if (!repo) return print('Not a Git repository. Run git init to create one.', 'error');
  const state = await repositoryState(fs, repo);
  if (state === 'empty') throw new Error('The .git folder is empty from an incomplete initialization. Run git init to retry.');
  if (state === 'unsupported') throw new Error('This folder uses a .git file; linked worktrees are not supported by Wgit.');
  if (state !== 'ready') throw new Error(incompleteMessage);
  const opts = { fs, dir: repo };
  if (sub === 'remote') return print(await remoteCommand(opts, args));
  if (sub === 'sync') {
    const target = await prepareSync(opts, args), author = await identity(opts);
    if (!author.name || !author.email) throw new Error('Set your name and email in Settings or Git config before syncing.');
    const token = await requestPushToken(target, 'Sync'); if (!token) return print('Sync cancelled.');
    print(`Fetching ${target.remote}/${target.branch} from ${target.url}...`);
    let result;
    try { result = await syncBranch(opts, target, token, author, resolveConflict); }
    catch (error) {
      if (error.code === 'HttpError') throw new Error('Could not fetch from GitHub. Check the URL, access permissions, and connection.');
      throw error;
    }
    if (result.cancelled) return print('Sync cancelled. Your branch and project files were not changed.');
    if (result.already) return print('Your branch already includes the remote history.');
    return print(`Synced ${target.remote}/${target.branch}. Your local and GitHub histories are preserved. You can now run git push -u ${target.remote} ${target.branch}.`, 'success');
  }
  if (sub === 'push') {
    const target = await preparePush(opts, args);
    const token = await requestPushToken(target);
    if (!token) return print('Push cancelled.');
    print(`Pushing ${target.branch} to ${target.url}...`);
    let result;
    try { result = await pushBranch(opts, target, token); }
    catch (error) {
      if (error.code === 'PushRejectedError' || /not-fast-forward|non-fast-forward/.test(error.message || '')) throw new Error(`Push rejected: the remote has commits not in this branch. No force push was attempted. Run git sync ${target.remote} ${target.branch}, choose how to resolve any conflicts, then push again.`);
      if (error.code === 'HttpError' && /\b(401|403|404)\b/.test(error.message || '')) throw new Error('GitHub denied access or the repository was not found. Check the URL, token permissions, and repository access.');
      throw new Error('Push could not be confirmed. Check GitHub before retrying, then check the connection, token permissions, and branch protections.');
    }
    if (!result.upstreamSaved) return print(`Pushed ${target.branch} to ${target.url}, but could not save upstream settings. Check folder permissions.`, 'error');
    return print(`Pushed ${target.branch} to ${target.url}${target.upstream ? ` and set upstream to ${target.remote}/${target.branch}` : ''}.`, 'success');
  }
  if (sub === 'status') {
    if (args.length && !(args.length === 1 && ['-s', '--short'].includes(args[0]))) throw new Error('Use git status or git status --short.');
    if (args.length) { const matrix = await git.statusMatrix(opts); const lines = matrix.flatMap(([name, h, w, st]) => { if (h === w && h === st) return []; if (h === 0 && st === 0 && w !== 0) return [`?? ${name}`]; const x = h === st ? ' ' : st === 0 ? 'D' : h === 0 ? 'A' : 'M'; const y = w === st ? ' ' : w === 0 ? 'D' : 'M'; return [`${x}${y} ${name}`]; }); return print(lines.join('\n')); }
    const branch = await git.currentBranch({ ...opts, fullname: false }); const matrix = await git.statusMatrix(opts); const staged = [], changes = [], untracked = [];
    for (const [name,h,w,s] of matrix) { if (h !== s) staged.push(`  ${s === 0 ? 'deleted' : h === 0 ? 'new file' : 'modified'}: ${name}`); if (w !== s) (h === 0 && s === 0 ? untracked : changes).push(`  ${w === 0 ? 'deleted: ' : ''}${name}`); }
    let text = `On branch ${branch || '(detached HEAD)'}`;
    if (staged.length) text += `\n\nChanges to be committed:\n${staged.join('\n')}`;
    if (changes.length) text += `\n\nChanges not staged for commit:\n${changes.join('\n')}`;
    if (untracked.length) text += `\n\nUntracked files:\n${untracked.join('\n')}`;
    if (!staged.length && !changes.length && !untracked.length) text += '\n\nnothing to commit, working tree clean';
    return print(text);
  }
  if (sub === 'add') {
    if (!args.length) throw new Error('Specify a file or use git add .');
    const matrix = await git.statusMatrix(opts); let count = 0;
    for (const arg of args) { const target = resolve(arg); if (target !== repo && !target.startsWith(repo + '/')) throw new Error('Path is outside the repository.'); const relative = target === repo ? '' : target.slice(repo.length + 1); const matches = matrix.filter(([name]) => !relative || name === relative || name.startsWith(relative + '/')); if (!matches.length && relative) throw new Error(`Path did not match any files: ${arg}`); for (const [filepath,,workdir] of matches) { if (workdir === 0) await git.remove({ ...opts, filepath }); else await git.add({ ...opts, filepath }); count++; } }
    return print(`Staged ${count} ${count === 1 ? 'file' : 'files'}.`, 'success');
  }
  if (sub === 'ls-files') { if (args.length) throw new Error('Use git ls-files without options.'); return print((await git.listFiles(opts)).join('\n') || '(no tracked files)'); }
  if (sub === 'config') { if (args.length === 2 && args[0] === '--get' && ['user.name', 'user.email'].includes(args[1])) { const value = await git.getConfig({ ...opts, path: args[1] }) || stored(args[1] === 'user.name' ? 'name' : 'email'); return print(value || '(not set)'); } if (!['user.name','user.email'].includes(args[0]) || !args[1]) throw new Error('Use git config user.name "Your Name" or git config user.email "username@github.com".'); const value = args.slice(1).join(' '); if (args[0] === 'user.email' && !githubUsername(value)) throw new Error('Use a GitHub username email, for example username@github.com.'); await git.setConfig({ ...opts, path: args[0], value }); try { localStorage.setItem(storageKeys[args[0] === 'user.name' ? 'name' : 'email'], value); } catch {} return print(`Set ${args[0]}.`, 'success'); }
  if (sub === 'commit') { const i = args.indexOf('-m'), message = args[i + 1]; if (i < 0 || !message) throw new Error('Use git commit -m "Your message".'); const { name, email } = await identity(opts); if (!name || !email) throw new Error('Set your identity in Settings or with git config user.name "Your Name" and git config user.email "username@github.com".'); const matrix = await git.statusMatrix(opts); if (!matrix.some(([,h,,s]) => h !== s)) throw new Error('Nothing staged to commit. Use git add first.'); const oid = await git.commit({ ...opts, author: { name, email }, message }); return print(`[${(await git.currentBranch({ ...opts, fullname: false })) || 'HEAD'} ${oid.slice(0, 7)}] ${message}`, 'success'); }
  if (sub === 'log') { let depth = 20, oneline = false; for (let i = 0; i < args.length; i++) { if (args[i] === '--oneline') oneline = true; else if (args[i] === '-n' && /^\d+$/.test(args[i + 1] || '')) depth = Number(args[++i]); else throw new Error('Use git log [--oneline] [-n N].'); } if (depth < 1 || depth > 1000) throw new Error('Log count must be between 1 and 1000.'); const commits = await git.log({ ...opts, depth }); return print(commits.map(({oid,commit}) => oneline ? `${oid.slice(0, 7)} ${commit.message.trim().split('\n')[0]}` : `commit ${oid}\nAuthor: ${commit.author.name} <${commit.author.email}>\nDate:   ${new Date(commit.author.timestamp * 1000).toLocaleString()}\n\n    ${commit.message.trim()}\n`).join('\n')); }
  if (sub === 'branch') { if (args[0] === '-M' || args[0] === '-m') { if (args.length !== 2 || args[1].startsWith('-')) throw new Error('Use git branch -M <new-name>.'); const current = await git.currentBranch({ ...opts, fullname: false }); if (!current) throw new Error('Cannot rename a detached HEAD.'); if (current === args[1]) return print(`Already on branch ${current}.`); if ((await git.listBranches(opts)).includes(args[1])) throw new Error('A branch with that name exists. Wgit will not overwrite it.'); if (await git.getConfig({ ...opts, path: `branch.${current}.remote` })) throw new Error('Renaming branches with upstream settings is not supported yet.'); await git.renameBranch({ ...opts, oldref: current, ref: args[1] }); return print(`Renamed branch ${current} to ${args[1]}.`, 'success'); } if (args[0]?.startsWith('-') || args.length > 1) throw new Error('Unsupported branch option. Use git branch, git branch <name>, or git branch -M <name>.'); if (args[0]) { await git.branch({ ...opts, ref: args[0] }); return print(`Created branch ${args[0]}.`, 'success'); } const current = await git.currentBranch({ ...opts, fullname: false }); const branches = await git.listBranches(opts); return print(branches.map(b => `${b === current ? '*' : ' '} ${b}`).join('\n') || `* ${current || 'main'} (no commits yet)`); }
  if (sub === 'switch' || sub === 'checkout') { const create = args[0] === '-c' && sub === 'switch' || args[0] === '-b' && sub === 'checkout'; const branch = create ? args[1] : args[0]; if (!branch || args.length !== (create ? 2 : 1) || branch.startsWith('-')) throw new Error('Use git switch <branch> or git switch -c <branch>.'); const matrix = await git.statusMatrix(opts); if (matrix.some(([,h,w,s]) => h !== w || h !== s)) throw new Error('Working tree has changes. Commit or remove them before switching branches.'); if (create) await git.branch({ ...opts, ref: branch }); try { await git.checkout({ ...opts, ref: branch }); } catch (error) { if (create) throw new Error(`Branch ${branch} was created, but checkout failed. Inspect the working tree before retrying.`); throw error; } return print(`Switched to ${create ? 'new ' : ''}branch '${branch}'`, 'success'); }
  print(`Git command not supported yet: ${sub || '(none)'}. Type help to see available commands.`, 'error');
}
// Accept and queue commands immediately, but execute them in order. Long Git or
// refresh operations must not prevent the user from typing the next command.
const commandQueue = [];
async function runQueue() {
  if (busy) return;
  busy = true; $('#terminal-form').dataset.busy = 'true';
  try {
    while (commandQueue.length) {
      const line = commandQueue.shift();
      const entered = document.createElement('div'); entered.className = 'output-line entered';
      entered.append(document.querySelector('.prompt-git').cloneNode(true), document.createTextNode(` ${fs ? displayPath(cwd).replace(/^~/, '$') : '$'}  ${line}`));
      output.append(entered); body.scrollTop = body.scrollHeight;
      try { await command(line); } catch (err) { print(`Error: ${err.message || err}`, 'error'); }
      if (fs?.promises?.flush) try { await fs.promises.flush(); } catch (err) { print(`Could not save browser workspace: ${err.message}. Keep this tab open and back up your work.`, 'error'); }
      // Read-only commands do not need an expensive full Git status scan.
      if (/^(?:cd(?:\s|$)|git\s+(?:init|status|add|commit|branch|switch|checkout|sync|push|remote|config)(?:\s|$)|wgit\s+push(?:\s|$))/.test(line)) {
        try { await refresh(); } catch {}
      }
    }
  } finally {
    busy = false; $('#terminal-form').dataset.busy = 'false';
    if (document.activeElement === input) body.scrollTop = body.scrollHeight;
    if (commandQueue.length) void runQueue();
  }
}
$('#terminal-form').addEventListener('submit', e => {
  e.preventDefault(); const line = input.value.trim(); if (!line) return;
  if (/https?:\/\/[^\s/]*@/i.test(line) || /https?:\/\/[^\s]*[?#]/i.test(line)) { input.value = ''; print('Do not put credentials in a URL or terminal command. Use the secure push dialog instead.', 'error'); return; }
  history.push(line); historyIndex = history.length; input.value = ''; commandQueue.push(line); void runQueue();
});

mountTools({
  getState: () => ({hasReleaseFile:!!releaseFile, fs, repo, cwd, name: rootName }), identity, refresh,
  insertCommand: value => { input.value = value; input.focus(); }, selectCloneTarget,
  openDemo: () => $('#try-demo').click(), openFolder: () => ($('#open-folder') || $('#reconnect-folder'))?.click(),
  exclusive: async fn => {
    if (busy) throw new Error('Wait for the current command or operation to finish.');
    busy = true;
    try { return await fn(); } finally { if (fs?.promises?.flush) try { await fs.promises.flush(); } catch (err) { print(`Could not save browser workspace: ${err.message}. Keep this tab open and back up your work.`, 'error'); } busy = false; if (commandQueue.length) void runQueue(); }
  }
});
updateCloneLabel();

// Keep the current tab's workspace and terminal when navigating to Community,
// Logs or Notifications. Directory permissions are never silently requested.
const savedWorkspace = loadState();
function validWorkspacePath(path) {
  return typeof path === 'string' && (path === '/workspace' || path.startsWith('/workspace/')) && !path.split('/').some(part => part === '.' || part === '..');
}
function rememberWorkspace() {
  let remaining = 250000;
  const lines = [];
  for (const item of [...output.children].slice(-250).reverse()) {
    const text = (item.querySelector('.file-output-content')?.textContent ?? item.textContent ?? '').slice(0, Math.min(remaining, 100000));
    const file = item.classList.contains('file-output');
    if (!remaining || (!text && !file)) continue;
    remaining -= text.length;
    const heading = file ? item.querySelector('.file-output-heading')?.children[1]?.textContent || 'File' : '';
    lines.push({ text, file, heading, type: item.classList.contains('error') ? 'error' : item.classList.contains('success') ? 'success' : item.classList.contains('entered') ? 'entered' : '' });
  }
  saveState({type:workspaceType, id:workspaceId, name:rootName, cwd:validWorkspacePath(cwd)?cwd:'/workspace', history:history.slice(-200).map(line => line.slice(0,4000)), input:input.value.slice(0,4000), lines:lines.reverse()});
}
window.addEventListener('pagehide', rememberWorkspace);
async function restoreWorkspace(state) {
  if (!state || !['demo','folder','copy'].includes(state.type)) return;
  restoringWorkspace = true;
  try {
    let restoredFs;
    if (state.type === 'copy') { if (typeof state.id !== 'string' || !/^wgit-folder-copy-[0-9a-f-]{36}$/i.test(state.id)) throw new Error('Could not restore this folder copy.'); restoredFs = new LightningFS(state.id); if (!(await restoredFs.promises.stat('/workspace')).isDirectory()) throw new Error('The stored folder copy is unavailable.'); }
    else if (state.type === 'demo') { restoredFs = new LightningFS('wgit-demo-wgit'); const { openDemo } = await import('./demo.js'); await openDemo(restoredFs); }
    else {
      workspaceType = 'folder'; rootName = state.name || ''; cwd = validWorkspacePath(state.cwd) ? state.cwd : '/workspace';
      const handle = await loadHandle();
      if (!handle) throw new Error('Choose your folder again to reconnect the workspace.');
      const permission = handle.queryPermission ? await handle.queryPermission({mode:'readwrite'}) : 'prompt';
      if (permission !== 'granted') {
        workspaceType = 'folder'; rootName = state.name || handle.name;
        $('#folder-title').textContent = rootName;
        $('#folder-description').textContent = 'Reconnect this folder to continue your workspace.';
        $('#side-folder').textContent = rootName; $('#side-detail').textContent = 'Permission needed to reconnect';
        const reconnect = document.createElement('button'); reconnect.type='button'; reconnect.className='button primary'; reconnect.textContent='Reconnect folder';
        reconnect.id='reconnect-folder'; $('#open-folder').before(reconnect); $('#open-folder').innerHTML=`${icon('folder-open')} Choose another folder`; createIcons({icons});
        reconnect.addEventListener('click', async function reconnectHandler() {
          try {
            if (!handle.requestPermission || await handle.requestPermission({mode:'readwrite'}) !== 'granted') throw new Error('Folder permission was not granted.');
            reconnect.removeEventListener('click', reconnectHandler);
            await setWorkspace(nativeFS(handle),rootName,false,{cwd:validWorkspacePath(state.cwd)?state.cwd:'/workspace',silent:true});
          } catch(error) { print(`Could not reconnect folder: ${error.message}`, 'error'); }
        });
        return;
      }
      restoredFs = nativeFS(handle);
    }
    let path = validWorkspacePath(state.cwd) ? state.cwd : '/workspace';
    try { if (!(await restoredFs.promises.stat(path)).isDirectory()) path='/workspace'; } catch { path='/workspace'; }
    await setWorkspace(restoredFs, state.name || (state.type==='demo'?'Wgit (demo)':'Workspace'), state.type==='demo', {cwd:path,silent:true,type:state.type,id:state.id});
  } catch(error) { print(`Could not restore the workspace: ${error.message}`, 'error'); }
  finally { restoringWorkspace = false; }
}
if (savedWorkspace) {
  history = Array.isArray(savedWorkspace.history) ? savedWorkspace.history.filter(x=>typeof x==='string').slice(-200) : [];
  historyIndex = history.length;
  if (typeof savedWorkspace.input === 'string') input.value=savedWorkspace.input.slice(0,4000);
  if (Array.isArray(savedWorkspace.lines)) for (const line of savedWorkspace.lines.slice(-250)) {
    if (typeof line?.text !== 'string') continue;
    if (line.file) printFile(String(line.heading || 'File').slice(0,300),line.text.slice(0,100000));
    else print(line.text.slice(0,100000), ['error','success','entered'].includes(line.type)?line.type:'');
  }
  void restoreWorkspace(savedWorkspace);
}
