import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareGithubRelease, publishGithubRelease, MAX_RELEASE_FILE_SIZE } from '../src/github-release.js';
import { onRequest as uploadRelay } from '../functions/api/release/[[path]].js';
const commit='a'.repeat(40), target={mode:'existing',url:'https://github.com/owner/project.git'}, file=new File([new Uint8Array([0,255,1])],'archive + file.bin');
const j=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
async function mocked(fn, options={}) {
  const previous=globalThis.fetch, calls=[]; let tag;
  globalThis.fetch=async(url,opts)=>{
    calls.push({url,opts});assert.equal(opts.headers.Authorization,'Bearer secret');assert.equal(opts.redirect,'error');
    if(url==='https://api.github.com/repos/owner/project') return j({owner:{login:'owner'},name:'project',private:false,default_branch:'main',permissions:{push:!options.readonly}});
    if(url.endsWith('/git/ref/heads/main')) return j({object:{type:'commit',sha:commit}});
    if(url.includes('/git/ref/tags/')) return options.tagExists?j({object:{sha:commit}}):j({message:'Not Found'},404);
    if(url==='https://api.github.com/repos/owner/project/releases' && opts.method==='POST') {let b=JSON.parse(opts.body);tag=b.tag_name; assert.equal(b.target_commitish,commit);assert.equal(b.draft,true);assert.equal(b.name,'My Version');assert.equal(b.body,'Description');return j({id:123,draft:true,tag_name:tag,upload_url:'https://evil.example/steal'});}
    if(url.startsWith('/api/release/owner/project/123?')) {assert.equal(opts.body,file);assert.equal(opts.headers['Content-Type'],'application/octet-stream');return options.failUpload?j({message:'failed'},500):j({id:55,state:'uploaded',name:'archive.file.bin',size:options.badSize?1:file.size});}
    if(url==='https://api.github.com/repos/owner/project/releases/123' && opts.method==='PATCH') {assert.deepEqual(JSON.parse(opts.body),{draft:false});return options.failPublish?j({},500):j({id:123,draft:false,tag_name:tag});}
    throw Error(`Unexpected ${url}`);
  };
  try {await fn(calls);} finally {globalThis.fetch=previous;}
}
test('creates a pinned draft, uploads the selected binary and publishes using only trusted endpoints',()=>mocked(async calls=>{
  const p=await prepareGithubRelease('secret',target,file,'My Version','Description'); assert.equal(p.private,false);assert.match(p.tag,/^my-version-[a-f0-9]{12}$/);assert.ok(calls.every(c=>c.opts.method==='GET'));
  const progress=[];const result=await publishGithubRelease('secret',p,m=>progress.push(m));assert.equal(result.asset,'archive.file.bin');assert.equal(result.url,`https://github.com/owner/project/releases/tag/${p.tag}`);assert.equal(progress.length,3);assert.equal(calls.filter(c=>c.opts.method==='POST').length,2);
}));
test('validation and repository permissions prevent mutations',()=>mocked(async calls=>{
  await assert.rejects(prepareGithubRelease('secret',target,null,'x','y'),/Select one file/);
  await assert.rejects(prepareGithubRelease('secret',target,{name:'big',size:MAX_RELEASE_FILE_SIZE+1},'x','y'),/20 MiB/);
  await assert.rejects(prepareGithubRelease('secret',target,{name:'bad/name',size:1},'x','y'),/filename/);
  await assert.rejects(prepareGithubRelease('secret',{mode:'new'},file,'x','y'),/existing GitHub/);
  await assert.rejects(prepareGithubRelease('secret',{mode:'existing',url:'https://evil.example/x/y'},file,'x','y'),/GitHub/);
  await assert.rejects(prepareGithubRelease('secret',target,file,'','y'),/title/);
  assert.equal(calls.length,0);
}));
test('refuses a read-only repository or an existing tag',async()=>{
 await mocked(async calls=>{await assert.rejects(prepareGithubRelease('secret',target,file,'x','y'),/writable/);assert.ok(calls.every(c=>c.opts.method==='GET'));},{readonly:true});
 await mocked(async calls=>{const p=await prepareGithubRelease('secret',target,file,'My Version','Description');await assert.rejects(publishGithubRelease('secret',p),/already exists/);assert.ok(calls.every(c=>c.opts.method==='GET'));},{tagExists:true});
});
test('upload failures leave the draft unpublished and report where to inspect it',()=>mocked(async calls=>{
  const p=await prepareGithubRelease('secret',target,file,'My Version','Description');await assert.rejects(publishGithubRelease('secret',p),/draft may remain.*before retrying/);assert.ok(!calls.some(c=>c.opts.method==='PATCH'));
},{failUpload:true}));
test('unconfirmed asset is never published; uncertain publication is disclosed',async()=>{
 await mocked(async calls=>{const p=await prepareGithubRelease('secret',target,file,'My Version','Description');await assert.rejects(publishGithubRelease('secret',p),/did not confirm/);assert.ok(!calls.some(c=>c.opts.method==='PATCH'));},{badSize:true});
 await mocked(async()=>{const p=await prepareGithubRelease('secret',target,file,'My Version','Description');await assert.rejects(publishGithubRelease('secret',p),/publication may have succeeded/);},{failPublish:true});
});
test('release upload relay only forwards a bounded binary asset to GitHub and never redirects credentials',async()=>{
 let count=0;
 const fetch=async(url,opts)=>{count++;assert.equal(url,'https://uploads.github.com/repos/owner/project/releases/123/assets?name=a%20b.zip');assert.equal(opts.headers.Authorization,'Bearer secret');assert.equal(opts.redirect,'manual');assert.deepEqual([...opts.body],[0,1,255]);return j({id:1},201);};
 const make=(url='https://wgit.example/api/release/owner/project/123?name=a%20b.zip',extra={})=>new Request(url,{method:'POST',headers:{origin:'https://wgit.example',authorization:'Bearer secret','content-type':'application/octet-stream',...extra},body:new Uint8Array([0,1,255])});
 assert.equal((await uploadRelay({request:make()},fetch)).status,201);assert.equal(count,1);
 for(const req of [make(undefined,{origin:'https://evil.example'}),make('https://wgit.example/api/release/owner/project/123?name=a&name=b'),make('https://wgit.example/api/release/owner/project/123?name=a%2Fb'),make(undefined,{'content-length':String(MAX_RELEASE_FILE_SIZE+1)}),make(undefined,{'content-type':'text/plain'}),make(undefined,{authorization:'Basic token'})]) assert.notEqual((await uploadRelay({request:req},fetch)).status,201);
 assert.equal(count,1);assert.equal((await uploadRelay({request:make()},async()=>new Response(null,{status:302,headers:{location:'https://evil.example'}}))).status,502);
});

test('relay rejects oversized streamed requests even without a content-length',async()=>{
  let forwarded=false;
  const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(MAX_RELEASE_FILE_SIZE));controller.enqueue(new Uint8Array(1));controller.close();}});
  const request=new Request('https://wgit.example/api/release/owner/project/1?name=large.bin',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/octet-stream'},body:stream,duplex:'half'});
  const response=await uploadRelay({request},async()=>{forwarded=true;return j({});});
  assert.equal(response.status,413);assert.equal(forwarded,false);
});
