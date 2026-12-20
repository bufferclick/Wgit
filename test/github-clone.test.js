import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareGithubClone, executeGithubClone, validateCloneName } from '../src/github-clone.js';
const A='a'.repeat(40), B='b'.repeat(40), C='c'.repeat(40), D='d'.repeat(40), E='e'.repeat(40), F='f'.repeat(40);
function mockGithub({targetFiles=['README.md','old.txt'],empty=false,sourcePrivate=false,advance=false,lfs=false,sourceTruncated=false,otherOwner=false,submodule=false,text=false,corrupt=false}={}) {
  const optionsText=text; const calls=[];let head=empty?null:B, refReads=0, created=false, treeMade=false;
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
  const fetch=async(url,opts={})=>{
    assert.ok(String(url).startsWith('https://api.github.com/'));assert.equal(opts.headers.Authorization,'Bearer token');assert.equal(opts.redirect,'error');
    const u=new URL(url),path=u.pathname, method=opts.method || 'GET', body=opts.body && JSON.parse(opts.body);calls.push({path,method,body});
    if(path==='/user')return json({login:'me'});
    if(path==='/repos/author/source')return json({owner:{login:'author'},name:'source',default_branch:'main',private:sourcePrivate});
    if(path==='/repos/me/target'||path==='/repos/me/new-repo')return json({owner:{login:otherOwner?'someone':'me'},name:path.split('/').at(-1),default_branch:'main',private:true,permissions:{push:true},archived:false});
    if(path==='/repos/author/source/git/ref/heads/main')return json({object:{sha:A,type:'commit'}});
    if(path==='/repos/author/source/git/commits/'+A)return json({tree:{sha:C},parents:[]});
    if(path==='/repos/author/source/git/trees/'+C)return json({truncated:sourceTruncated,tree:[{path:'src/a.bin',mode:'100644',type:'blob',sha:D,size:lfs?Buffer.byteLength('version https://git-lfs.github.com/spec/v1\n'):text?Buffer.byteLength('Hello ☃\n'):3},...(submodule?[{path:'wpfui',mode:'160000',type:'commit',sha:F}]:[])]});
    if(path==='/repos/author/source/git/blobs/'+D){const text='version https://git-lfs.github.com/spec/v1\n';const data=lfs?Buffer.from(text):optionsText?Buffer.from('Hello ☃\n'):Buffer.from([0,1,255]);return json({sha:D,size:data.length,encoding:'base64',content:data.toString('base64')});}
    if(path==='/user/repos'&&method==='POST'){created=true;head=B;return json({owner:{login:'me'},name:body.name,default_branch:'main'});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/commits')&&method==='GET')return head?json([{sha:head}]):json({message:'Git Repository is empty.'},409);
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/ref/heads/main')){if(advance&&++refReads>=3)head=F;return json({object:{sha:head,type:'commit'}});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/commits/'+B))return json({tree:{sha:E},parents:[]});
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/trees/'+E))return json({truncated:false,tree:treeMade?[{path:'src/a.bin',mode:'100644',type:'blob',sha:corrupt?A:D},...(submodule?[{path:'wpfui',mode:'160000',type:'commit',sha:F}]:[])]:targetFiles.map(p=>({path:p,type:'blob'}))});
    if(path.startsWith('/repos/me/')&&path.endsWith('/contents/README.md')&&method==='PUT'){head=B;return json({commit:{sha:B}});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/blobs')&&method==='POST'){assert.equal(body.content,'AAH/');return json({sha:D});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/trees')&&method==='POST'){assert.deepEqual(body.tree,[text?{path:'src/a.bin',mode:'100644',type:'blob',content:'Hello ☃\n'}:{path:'src/a.bin',mode:'100644',type:'blob',sha:D},...(submodule?[{path:'wpfui',mode:'160000',type:'commit',sha:F}]:[])]);assert.equal(body.base_tree,undefined);treeMade=true;return json({sha:E});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/commits')&&method==='POST'){assert.deepEqual(body.parents,[B]);return json({sha:C});}
    if(path.startsWith('/repos/me/')&&path.endsWith('/git/refs/heads/main')&&method==='PATCH'){assert.deepEqual(body,{sha:C,force:false});head=C;return json({object:{sha:C}});}
    throw new Error(`Unexpected request ${method} ${url}`);
  };
  return {fetch,calls,get head(){return head;},get created(){return created;}};
}
async function withMock(options,fn){const old=globalThis.fetch,m=mockGithub(options);globalThis.fetch=m.fetch;try{return await fn(m);}finally{globalThis.fetch=old;}}
const existing={mode:'existing',url:'https://github.com/me/target'};
test('copies binary files into a replacement tree with destination history and no force',()=>withMock({},async m=>{
  const plan=await prepareGithubClone('token','https://github.com/author/source.git',existing);assert.equal(plan.nonReadme,true);assert.equal(plan.destHead,B);
  assert.ok(m.calls.every(c=>c.method==='GET'));const result=await executeGithubClone('token',plan);assert.equal(result.name,'me/target');assert.equal(m.head,C);assert.equal(m.calls.filter(c=>c.method==='PATCH').length,1);
}));
test('new repository starts private, uses the requested name, and is created only after validating source blobs',()=>withMock({},async m=>{
 const plan=await prepareGithubClone('token','https://github.com/author/source',{mode:'new'});assert.equal(m.created,false);const result=await executeGithubClone('token',plan,{name:'new-repo',private:true});assert.equal(result.name,'me/new-repo');const create=m.calls.find(x=>x.path==='/user/repos');assert.deepEqual(create.body,{name:'new-repo',private:true,auto_init:true});assert.ok(m.calls.findIndex(x=>x.path.includes('/author/source/git/blobs'))<m.calls.indexOf(create));
}));
test('readme-only repositories are distinguished, while changes during copying prevent a ref update',()=>withMock({targetFiles:['README.md'],advance:true},async m=>{
 const plan=await prepareGithubClone('token','https://github.com/author/source',existing);assert.equal(plan.nonReadme,false);await assert.rejects(executeGithubClone('token',plan),/changed since/);assert.equal(m.calls.filter(c=>c.method==='PATCH').length,0);
}));
test('empty existing repository is initialized only after source validation and gets a non-force commit',()=>withMock({empty:true,targetFiles:[]},async m=>{
 const plan=await prepareGithubClone('token','https://github.com/author/source',existing);assert.equal(plan.destHead,null);await executeGithubClone('token',plan);assert.equal(m.calls.filter(x=>x.method==='PUT').length,1);assert.equal(m.head,C);
}));
test('unsupported sources, unsafe urls, wrong owner and LFS cannot mutate the destination',async()=>{
 await withMock({sourceTruncated:true},async m=>{await assert.rejects(prepareGithubClone('token','https://github.com/author/source',existing),/too large/);assert.ok(m.calls.every(x=>x.method==='GET'));});
 await withMock({},async m=>{await assert.rejects(prepareGithubClone('token','https://evil.example/author/source',existing),/GitHub/);assert.equal(m.calls.length,0);});
 await withMock({},async m=>{await assert.rejects(prepareGithubClone('token','https://github.com/author/source',{mode:'existing',url:'https://github.com/someone/target'}),/owned/);assert.ok(m.calls.every(x=>x.method==='GET'));});
 await withMock({lfs:true},async m=>{const plan=await prepareGithubClone('token','https://github.com/author/source',{mode:'new'});await assert.rejects(executeGithubClone('token',plan,{name:'new-repo'}),/LFS/);assert.equal(m.created,false);});
 assert.equal(validateCloneName('../unsafe'),false);assert.equal(validateCloneName('my.repo'),true);
});

test('preserves pinned submodule gitlinks and writes UTF-8 files in one tree request',()=>withMock({submodule:true,text:true},async m=>{
 const plan=await prepareGithubClone('token','https://github.com/author/source',{mode:'new'});assert.deepEqual(plan.submodules,['wpfui']);await executeGithubClone('token',plan,{name:'new-repo'});assert.equal(m.calls.filter(x=>x.path.endsWith('/git/blobs')&&x.method==='POST').length,0);assert.equal(m.head,C);
}));
test('refuses to update a branch if GitHub created a tree with different contents',()=>withMock({submodule:true,text:true,corrupt:true},async m=>{
 const plan=await prepareGithubClone('token','https://github.com/author/source',existing);await assert.rejects(executeGithubClone('token',plan),/differs from the source/);assert.ok(!m.calls.some(x=>x.method==='PATCH'));
}));
