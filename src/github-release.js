// Create a draft first, upload to GitHub's fixed upload host, then publish.
// No local Git metadata or files are modified.
import { githubUrl } from './remotes.js';
const enc = encodeURIComponent;
const sha = s => typeof s === 'string' && /^[a-f0-9]{40}$/i.test(s);
const API = 'https://api.github.com';
export const MAX_RELEASE_FILE_SIZE = 20 * 1024 * 1024;
function repository(url) {
  const [owner, nameGit] = new URL(githubUrl(url)).pathname.slice(1).split('/');
  return {owner, name:nameGit.slice(0,-4)};
}
const pathFor = ({owner,name}) => `/repos/${enc(owner)}/${enc(name)}`;
async function request(token, url, {method='GET', json, body, contentType, missing=false}={}) {
  if (!token) throw new Error('Connect GitHub with repository access in the repository menu first.');
  let res;
  try {
    res = await fetch(url, {method, redirect:'error', headers:{Authorization:`Bearer ${token}`, Accept:'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28', ...(json !== undefined ? {'Content-Type':'application/json'} : contentType ? {'Content-Type':contentType} : {})}, ...(json !== undefined ? {body:JSON.stringify(json)} : body !== undefined ? {body} : {})});
  } catch { throw new Error('Could not reach GitHub or the request was interrupted.'); }
  if (missing && res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub rejected the request (${res.status}). Check repository permissions, rate limits and tag protection.`);
  try { return await res.json(); } catch { throw new Error('GitHub returned an unexpected response.'); }
}
export async function prepareGithubRelease(token, target, file, title, description) {
  if (!file || typeof file.name !== 'string' || !file.name || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > MAX_RELEASE_FILE_SIZE) throw new Error('Select one file up to 20 MiB using Open file.');
  if (file.name.length > 255 || /[\x00-\x1f\x7f/\\]/.test(file.name)) throw new Error('The selected filename is not supported. Rename the file and select it again.');
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || typeof description !== 'string' || !description.trim() || description.length > 125000) throw new Error('Use wgit release "title" "description" (title up to 200 characters).');
  if (!target || target.mode !== 'existing') throw new Error('Select an existing GitHub repository in the repository menu first.');
  const repo=repository(target.url), path=pathFor(repo);
  const info=await request(token,API+path);
  if (info?.owner?.login?.toLowerCase() !== repo.owner.toLowerCase() || info?.name?.toLowerCase() !== repo.name.toLowerCase() || typeof info.default_branch !== 'string' || !info.default_branch || info.archived || info.permissions?.push !== true || typeof info.private !== 'boolean') throw new Error('Cannot verify a writable, active GitHub repository and its default branch.');
  const ref=await request(token,`${API}${path}/git/ref/heads/${enc(info.default_branch)}`);
  if (ref?.object?.type !== 'commit' || !sha(ref.object.sha)) throw new Error('The destination needs a default branch with a commit before creating a release.');
  const slug=title.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'') || 'release';
  const tag=`${slug}-${crypto.randomUUID().replaceAll('-','').slice(0,12)}`;
  return {repo,path,branch:info.default_branch,commit:ref.object.sha,private:info.private,title:title.trim(),description,tag,file};
}
export async function publishGithubRelease(token, plan, progress=()=>{}) {
  const {repo,path,tag,file}=plan;
  const releases=`${API}${path}/releases`;
  const releasePage=`https://github.com/${enc(repo.owner)}/${enc(repo.name)}/releases`;
  // Never intentionally attach the release to a pre-existing tag.
  if (await request(token,`${API}${path}/git/ref/tags/${enc(tag)}`,{missing:true})) throw new Error('The generated tag already exists. Run the command again to generate a different tag.');
  let draft;
  try {
    progress('Creating a draft release…');
    draft=await request(token,releases,{method:'POST',json:{tag_name:tag,target_commitish:plan.commit,name:plan.title,body:plan.description,draft:true,prerelease:false}});
  } catch (error) { throw new Error(`${error.message} A draft may have been created; check ${releasePage} before retrying.`); }
  if (!Number.isSafeInteger(draft?.id) || draft.id <= 0 || draft.draft !== true || draft.tag_name !== tag) throw new Error(`GitHub returned an unexpected draft. Check ${releasePage} before retrying.`);
  const editPage=`${releasePage}/edit/${enc(tag)}`;
  try {
    progress(`Uploading ${file.name}…`);
    // Use our same-origin fixed-host relay, never the API response upload_url.
    const asset=await request(token,`/api/release/${enc(repo.owner)}/${enc(repo.name)}/${draft.id}?name=${enc(file.name)}`,{method:'POST',body:file,contentType:'application/octet-stream'});
    if (!Number.isSafeInteger(asset?.id) || asset.id <= 0 || asset.state !== 'uploaded' || asset.size !== file.size || typeof asset.name !== 'string' || !asset.name) throw new Error('GitHub did not confirm the uploaded asset.');
    progress('Publishing release…');
    const result=await request(token,`${releases}/${draft.id}`,{method:'PATCH',json:{draft:false}});
    if (result?.id !== draft.id || result.draft !== false || result.tag_name !== tag) throw new Error('GitHub did not confirm publication.');
    return {url:`${releasePage}/tag/${enc(tag)}`,tag,asset:asset.name};
  } catch(error) { throw new Error(`${error.message} The draft may remain, or publication may have succeeded. Check ${editPage} (or ${releasePage}) before retrying.`); }
}
