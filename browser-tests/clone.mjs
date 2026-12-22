import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40),D='d'.repeat(40),E='e'.repeat(40),F='f'.repeat(40);
const browser=await chromium.launch({executablePath:process.env.WGit_CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:390,height:844}});
await context.addInitScript(()=>{const exp=Math.floor(Date.now()/1000)+3600;const jwt=`${btoa('{}')}.${btoa(JSON.stringify({exp,sub:'00000000-0000-4000-8000-000000000001'}))}.sig`;sessionStorage.setItem('sb-jjkuljatqsjndqwrqtxe-auth-token',JSON.stringify({access_token:jwt,provider_token:'test-oauth-token',refresh_token:'test',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated'}}));});
await context.route('**/functions/v1/community**',r=>r.fulfill({json:[]}));
let requests=[],head=B, sourcePrivate=false, destPrivate=true, targetOther=true, submodule=true;await context.route('https://api.github.com/**',r=>{
 const req=r.request(),u=new URL(req.url()),p=u.pathname,method=req.method(),body=req.postDataJSON();requests.push({p,method,body});assert.equal(req.headers().authorization,'Bearer test-oauth-token');
 const respond=(json,status=200)=>r.fulfill({status,json,headers:{'access-control-allow-origin':'*','x-oauth-scopes':'repo, read:user','access-control-expose-headers':'x-oauth-scopes'}});
 if(p==='/user/repos'&&method==='GET')return respond([{full_name:'me/existing',html_url:'https://github.com/me/existing',private:true}]);
 if(p==='/user')return respond({login:'me'});
 if(p==='/repos/author/source')return respond({owner:{login:'author'},name:'source',default_branch:'main',private:sourcePrivate});
 if(p==='/repos/me/existing'||p==='/repos/me/new-repo')return respond({owner:{login:'me'},name:p.split('/').at(-1),default_branch:'main',private:destPrivate,permissions:{push:true},archived:false});
 if(p==='/repos/author/source/git/ref/heads/main')return respond({object:{sha:A,type:'commit'}});
 if(p==='/repos/author/source/git/commits/'+A)return respond({tree:{sha:C},parents:[]});
 if(p==='/repos/author/source/git/trees/'+C)return respond({truncated:false,tree:[{path:'src/file.bin',mode:'100644',type:'blob',sha:D,size:3},...(submodule?[{path:'wpfui',mode:'160000',type:'commit',sha:F}]:[])]});
 if(p==='/repos/author/source/git/blobs/'+D)return respond({sha:D,encoding:'base64',size:3,content:'AAH/'});
 if(p==='/user/repos'&&method==='POST'){head=B;return respond({owner:{login:'me'},name:'new-repo',default_branch:'main'});}
 if(p.startsWith('/repos/me/')&&p.endsWith('/commits')&&method==='GET')return respond([{sha:head}]);
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/ref/heads/main'))return respond({object:{sha:head,type:'commit'}});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/commits/'+B))return respond({tree:{sha:E},parents:[]});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/trees/'+E))return respond({truncated:false,tree:targetOther?[{type:'blob',path:'README.md'},{type:'blob',path:'old.txt'}]:[{type:'blob',path:'README.md'}]});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/trees/'+C))return respond({truncated:false,tree:[{path:'src/file.bin',mode:'100644',type:'blob',sha:D},...(submodule?[{path:'wpfui',mode:'160000',type:'commit',sha:F}]:[])]});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/blobs')&&method==='POST')return respond({sha:D});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/trees')&&method==='POST'){assert.ok(body.tree.some(e=>e.path==='wpfui'&&e.type==='commit'&&e.sha===F));return respond({sha:C});}
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/commits')&&method==='POST')return respond({sha:C});
 if(p.startsWith('/repos/me/')&&p.endsWith('/git/refs/heads/main')&&method==='PATCH'){head=C;return respond({object:{sha:C}});}
 throw new Error(`Unexpected ${method} ${p}`);
});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function command(){await page.locator('#command-input').fill('wgit clone https://github.com/author/source');await page.locator('#command-input').press('Enter');}
try {
 await page.goto('http://localhost:4173');await page.locator('#select-github-repo').click();await page.getByRole('button',{name:'New empty repository'}).click();assert.equal(await page.locator('#selected-repo-label').textContent(),'New empty repository');await command();await page.getByRole('heading',{name:'New repository'}).waitFor();assert.equal(await page.locator('#clone-name').isVisible(),true);assert.match(await page.locator('dialog[open] p').first().textContent(),/preserves 1 submodule pointer.*wpfui.*not the contents/);assert.equal(await page.getByLabel('Private repository').isChecked(),true);await page.locator('#clone-name').fill('new-repo');await page.getByRole('button',{name:'Create and copy'}).click();await page.getByText(/Copied author\/source/).waitFor();assert.equal(requests.find(x=>x.p==='/user/repos'&&x.method==='POST').body.private,true);assert.deepEqual(requests.find(x=>x.method==='PATCH').body,{sha:C,force:false});assert.match(await page.locator('#terminal-output [role=status]').last().textContent(),/Creating and verifying/);
 // Choose an existing repo without opening a local folder. Cancel or mistype without mutations.
 head=B;requests=[];await page.locator('#select-github-repo').click();await page.getByRole('button',{name:'me/existing · private'}).click();await command();await page.getByRole('heading',{name:'Replace repository files?'}).waitFor();assert.match(await page.locator('dialog[open] p').first().textContent(),/replace every file/);await page.locator('#clone-confirm').fill('no');await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText('Type CONTINUE exactly to proceed.').waitFor();assert.ok(requests.every(x=>x.method==='GET'));await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.ok(requests.every(x=>x.method==='GET'));
 await command();await page.locator('#clone-confirm').waitFor();await page.locator('#clone-confirm').fill('CONTINUE');await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText(/Copied author\/source .*github.com\/me\/existing/).waitFor();assert.deepEqual(requests.find(x=>x.method==='PATCH').body,{sha:C,force:false});// A README-only target does not require typed confirmation, but a private-to-public copy does.
 head=B;requests=[];targetOther=false;await command();await page.getByRole('heading',{name:'Copy repository files?'}).waitFor();assert.equal(await page.locator('#clone-confirm').count(),0);await page.getByRole('button',{name:'Cancel',exact:true}).click();
 sourcePrivate=true;destPrivate=false;await command();await page.locator('#clone-confirm').waitFor();assert.match(await page.locator('dialog[open] p').first().textContent(),/publishes private source files/);await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.ok(requests.every(x=>x.method==='GET'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('GitHub copy browser checks passed.');
} finally {await browser.close();}
