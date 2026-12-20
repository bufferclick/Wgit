// Copies one GitHub default-branch snapshot, without changing the local workspace
// or force-updating refs. Every API request goes to the fixed GitHub API origin.
import { githubUrl } from './remotes.js';
const API = 'https://api.github.com';
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value);
const enc = encodeURIComponent;
const repoPath = ({owner, name}) => `/repos/${enc(owner)}/${enc(name)}`;
function parseRepo(value) {
  const url = githubUrl(value);
  const [owner, nameWithGit] = new URL(url).pathname.slice(1).split('/');
  return {owner, name:nameWithGit.slice(0,-4)};
}
function validBranch(branch) { return typeof branch === 'string' && branch.length > 0 && branch.length < 256 && !/[\x00-\x20~^:?*\[\\]/.test(branch) && !branch.includes('..') && !branch.startsWith('/') && !branch.endsWith('/'); }
async function api(token, path, {method='GET', body, allowEmpty=false} = {}) {
  if (!token) throw new Error('Connect GitHub with repository access from the repository menu first.');
  let response;
  try { response = await fetch(API + path, { method, redirect:'error', headers:{Authorization:`Bearer ${token}`, Accept:'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28', ...(body ? {'Content-Type':'application/json'} : {})}, ...(body ? {body:JSON.stringify(body)} : {}) }); }
  catch { throw new Error('Could not reach GitHub. Check your connection and try again.'); }
  if (allowEmpty && response.status === 409) { const detail=await response.json().catch(()=>null); if (/git repository is empty/i.test(detail?.message || '')) return null; }
  if (!response.ok) throw new Error(`GitHub rejected the request (${response.status}). Check access, permissions, rate limits and branch protection.`);
  try { return await response.json(); } catch { throw new Error('Unexpected response from GitHub.'); }
}
async function metadata(token, repo) {
  const data = await api(token, repoPath(repo));
  if (!data?.owner?.login || !data.name || data.owner.login.toLowerCase() !== repo.owner.toLowerCase() || data.name.toLowerCase() !== repo.name.toLowerCase() || !validBranch(data.default_branch)) throw new Error('Unexpected GitHub repository information.');
  return data;
}
async function branchHead(token, repo, branch, emptyAllowed=false) {
  // An empty GitHub repository returns 409 from the commits endpoint. A missing
  // branch or permissions error is never assumed to mean an empty repository.
  if (emptyAllowed) {
    const commits = await api(token, `${repoPath(repo)}/commits?per_page=1`, {allowEmpty:true});
    if (commits === null) return null;
    if (!Array.isArray(commits)) throw new Error('Unexpected GitHub commit response.');
  }
  const ref = await api(token, `${repoPath(repo)}/git/ref/heads/${enc(branch)}`);
  if (!sha(ref?.object?.sha) || ref.object.type !== 'commit') throw new Error('Could not verify the branch head.');
  return ref.object.sha;
}
async function tree(token, repo, commit) {
  const object = await api(token, `${repoPath(repo)}/git/commits/${commit}`);
  if (!sha(object?.tree?.sha)) throw new Error('Could not verify the repository tree.');
  const data = await api(token, `${repoPath(repo)}/git/trees/${object.tree.sha}?recursive=1`);
  if (data?.truncated || !Array.isArray(data?.tree)) throw new Error('The repository tree is too large to copy safely.');
  return data.tree;
}
function sourceEntries(items) {
  const files=[]; let bytes=0;
  for (const entry of items) {
    if (entry.type === 'tree') continue;
    const isBlob=entry.type === 'blob' && ['100644','100755','120000'].includes(entry.mode);
    const isSubmodule=entry.type === 'commit' && entry.mode === '160000';
    if ((!isBlob && !isSubmodule) || !sha(entry.sha)) throw new Error('This repository contains unsupported Git entries; no files were changed.');
    if (typeof entry.path !== 'string' || entry.path.split('/').some(p=>!p || p==='.' || p==='..' || p.toLowerCase()==='.git') || /[\x00-\x1f]/.test(entry.path)) throw new Error('This repository has an unsupported file path.');
    const size=isSubmodule ? 0 : entry.size;
    if (!Number.isSafeInteger(size) || size < 0 || size > 20 * 1024 * 1024) throw new Error('A source file exceeds the 20 MiB copy limit.');
    bytes += size; files.push({path:entry.path,mode:entry.mode,type:entry.type,sha:entry.sha,size});
    if (files.length > 1000 || bytes > 50 * 1024 * 1024) throw new Error('Copy limit: 1,000 entries and 50 MiB. No repository files were changed.');
  }
  if (!files.length) throw new Error('The source repository contains no files to copy.');
  return files;
}
// GitHub can create UTF-8 blobs directly while creating a tree. Round-trip the
// bytes (including BOM) first so arbitrary binary data is never changed.
function asUtf8(base64) {
  const binary=atob(base64), bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  if (bytes.includes(0)) return null;
  try {
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    const roundtrip=new TextEncoder().encode(text);
    return roundtrip.length===bytes.length && roundtrip.every((v,i)=>v===bytes[i]) ? text : null;
  } catch { return null; }
}
async function verifyTree(token, repo, treeSha, files) {
  const result=await api(token,`${repoPath(repo)}/git/trees/${treeSha}?recursive=1`);
  if (result?.truncated || !Array.isArray(result?.tree)) throw new Error('Could not verify the copied tree. No branch was changed.');
  const found=result.tree.filter(x=>x.type!=='tree');
  if (found.length!==files.length) throw new Error('Copied tree differs from the source. No branch was changed.');
  const expected=new Map(files.map(f=>[f.path,f]));
  for(const item of found) {
    const f=expected.get(item.path);
    if(!f || item.mode!==f.mode || item.type!==f.type || typeof item.sha!=='string' || item.sha.toLowerCase()!==f.sha.toLowerCase()) throw new Error('Copied tree differs from the source. No branch was changed.');
    expected.delete(item.path);
  }
  if(expected.size) throw new Error('Copied tree differs from the source. No branch was changed.');
}
export async function prepareGithubClone(token, sourceUrl, target) {
  const source = parseRepo(sourceUrl);
  if (!target || !['new','existing'].includes(target.mode)) throw new Error('Choose New empty repository or one of your repositories in the repository menu first.');
  const user = await api(token, '/user');
  if (typeof user?.login !== 'string' || !/^[A-Za-z0-9-]{1,39}$/.test(user.login)) throw new Error('Could not verify your GitHub account.');
  const sourceInfo = await metadata(token, source);
  const sourceHead = await branchHead(token, source, sourceInfo.default_branch);
  const files = sourceEntries(await tree(token, source, sourceHead));
  const plan = {source, sourceHead, sourceBranch:sourceInfo.default_branch, sourcePrivate:!!sourceInfo.private, files, submodules:files.filter(f=>f.type==='commit').map(f=>f.path), login:user.login, targetMode:target.mode};
  if (target.mode === 'existing') {
    const dest = parseRepo(target.url);
    if (dest.owner.toLowerCase() !== user.login.toLowerCase()) throw new Error('Choose a repository owned by the GitHub account you connected.');
    if (dest.owner.toLowerCase() === source.owner.toLowerCase() && dest.name.toLowerCase() === source.name.toLowerCase()) throw new Error('Source and destination are the same repository.');
    const info = await metadata(token, dest);
    if (info.archived || info.permissions?.push !== true) throw new Error('The selected repository is archived or you do not have push access.');
    const head = await branchHead(token, dest, info.default_branch, true);
    const entries = head ? await tree(token, dest, head) : [];
    plan.dest = dest; plan.destHead = head; plan.destBranch = info.default_branch; plan.destPrivate = !!info.private;
    plan.nonReadme = entries.some(e => e.type !== 'tree' && !(e.type === 'blob' && /^readme(?:\.[^/]*)?$/i.test(e.path)));
    plan.hasFiles = entries.some(e => e.type !== 'tree');
  }
  return plan;
}
export function validateCloneName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(name) && !['.','..'].includes(name) && !name.endsWith('.git');
}
export async function executeGithubClone(token, plan, options = {}, progress = () => {}) {
  if (plan.targetMode === 'new' && !validateCloneName(options.name)) throw new Error('Choose a valid GitHub repository name (letters, numbers, hyphen, underscore or dot).');
  // Download and validate every blob before creating a repository or changing a branch.
  const contents = new Map(); let total=0;
  for (const file of plan.files) {
    if (file.type === 'commit' || contents.has(file.sha)) continue;
    const blob = await api(token, `${repoPath(plan.source)}/git/blobs/${file.sha}`);
    if (blob?.encoding !== 'base64' || blob.sha !== file.sha || blob.size !== file.size || typeof blob.content !== 'string') throw new Error('GitHub returned an incomplete source file. No repository files were changed.');
    const base64 = blob.content.replace(/\s/g,'');
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64) || Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0) !== file.size) throw new Error('GitHub returned an invalid source file. No repository files were changed.');
    if (file.size < 1024 && atob(base64).startsWith('version https://git-lfs.github.com/spec/v1\n')) throw new Error('Git LFS content cannot be copied safely yet. No repository files were changed.');
    total += file.size; if (total > 50 * 1024 * 1024) throw new Error('Source exceeds the 50 MiB copy limit.');
    contents.set(file.sha, {base64,text:asUtf8(base64)}); progress(`Read ${contents.size} source files…`);
  }
  let dest=plan.dest, branch=plan.destBranch, head=plan.destHead, created=false;
  if (plan.targetMode === 'new') {
    let repo;
    try { repo = await api(token, '/user/repos', {method:'POST',body:{name:options.name,private:options.private !== false,auto_init:true}}); }
    catch (error) { throw new Error(`Could not confirm creation of the new repository. Check your GitHub account before retrying. ${error.message}`); }
    created=true; dest={owner:plan.login,name:options.name}; branch=repo.default_branch;
    if (repo.owner?.login?.toLowerCase() !== dest.owner.toLowerCase() || repo.name?.toLowerCase() !== dest.name.toLowerCase() || !validBranch(branch)) throw new Error('The repository may have been created, but GitHub returned unexpected information. Check GitHub before retrying.');
    try { head=await branchHead(token,dest,branch,false); } catch (error) { throw new Error(`The new repository ${dest.owner}/${dest.name} was created, but its initial branch could not be verified. Check GitHub before retrying. ${error.message}`); }
  }
  try {
    // Recheck the target and branch before writing anything. A concurrent branch
    // advance is also rejected by GitHub's non-force update below.
    const info=await metadata(token,dest);
    if (info.owner.login.toLowerCase() !== plan.login.toLowerCase() || info.archived || info.permissions?.push !== true || info.default_branch !== branch || !!info.private !== (created ? options.private !== false : plan.destPrivate)) throw new Error('Destination permissions, visibility or default branch changed. Start again.');
    if ((await branchHead(token,dest,branch,true)) !== head) throw new Error('Destination changed since you reviewed it. Start again.');
    if (!head) {
      // GitHub refuses creating refs in a truly empty repository through the
      // Git Data API. Initialize it via Contents, then verify it really was the
      // first commit before proceeding; never overwrite a concurrent writer.
      let init;
      try { init=await api(token,`${repoPath(dest)}/contents/README.md`,{method:'PUT',body:{message:'Initialize repository',content:'V2dpdCBjb3B5IHNldHVwLgo=',branch}}); }
      catch (error) { throw new Error(`Could not confirm initialization of the empty repository. Check GitHub before retrying. ${error.message}`); }
      head=init?.commit?.sha;
      if (!sha(head)) throw new Error('The repository may have been initialized. Check GitHub before retrying.');
      const initial=await api(token,`${repoPath(dest)}/git/commits/${head}`);
      if (!Array.isArray(initial.parents) || initial.parents.length !== 0 || (await branchHead(token,dest,branch,false)) !== head) throw new Error('The repository changed during initialization. No existing files were replaced; check GitHub before retrying.');
    }
    const blobs=new Map(); let uploaded=0;
    for (const [sourceSha,value] of contents) {
      if (value.text !== null) continue;
      // Blob writes are content-addressed; only non-UTF-8 files need a
      // separate request. Pacing reduces GitHub's content-generation limits.
      if (uploaded) await new Promise(resolve=>setTimeout(resolve,1100));
      const result=await api(token,`${repoPath(dest)}/git/blobs`,{method:'POST',body:{content:value.base64,encoding:'base64'}});
      if (!sha(result?.sha) || result.sha.toLowerCase() !== sourceSha.toLowerCase()) throw new Error('GitHub did not confirm a copied file.');
      blobs.set(sourceSha,result.sha); uploaded++; progress(`Copied ${uploaded} binary files…`);
    }
    const entries=plan.files.map(f=>{
      if(f.type==='commit') return {path:f.path,mode:f.mode,type:'commit',sha:f.sha};
      const value=contents.get(f.sha);
      return value.text !== null ? {path:f.path,mode:f.mode,type:'blob',content:value.text} : {path:f.path,mode:f.mode,type:'blob',sha:blobs.get(f.sha)};
    });
    progress('Creating and verifying the copied tree…');
    const madeTree=await api(token,`${repoPath(dest)}/git/trees`,{method:'POST',body:{tree:entries}});
    if (!sha(madeTree?.sha)) throw new Error('GitHub did not confirm the copied tree.');
    await verifyTree(token,dest,madeTree.sha,plan.files);
    const commit=await api(token,`${repoPath(dest)}/git/commits`,{method:'POST',body:{message:`Copy files from ${plan.source.owner}/${plan.source.name}`,tree:madeTree.sha,parents:head?[head]:[]}});
    if (!sha(commit?.sha)) throw new Error('GitHub did not confirm the new commit.');
    const finalInfo=await metadata(token,dest);
    if (finalInfo.owner.login.toLowerCase() !== plan.login.toLowerCase() || finalInfo.archived || finalInfo.permissions?.push !== true || finalInfo.default_branch !== branch || !!finalInfo.private !== (created ? options.private !== false : plan.destPrivate)) throw new Error('Destination permissions, visibility or default branch changed. Start again.');
    if ((await branchHead(token,dest,branch,true)) !== head) throw new Error('Destination changed since you reviewed it. Start again.');
    try {
      if (head) await api(token,`${repoPath(dest)}/git/refs/heads/${enc(branch)}`,{method:'PATCH',body:{sha:commit.sha,force:false}});
      else await api(token,`${repoPath(dest)}/git/refs`,{method:'POST',body:{ref:`refs/heads/${branch}`,sha:commit.sha}});
    } catch (error) { throw new Error(`Could not confirm the branch update. It may have succeeded; check ${dest.owner}/${dest.name} on GitHub before retrying. ${error.message}`); }
    return {name:`${dest.owner}/${dest.name}`,url:`https://github.com/${dest.owner}/${dest.name}`,branch};
  } catch (error) {
    if (created) throw new Error(`The new repository ${dest.owner}/${dest.name} was created, but the copy did not finish. Check it on GitHub before retrying. ${error.message}`);
    throw error;
  }
}
