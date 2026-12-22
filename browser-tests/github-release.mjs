import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const sha='a'.repeat(40); let tag='', mutations=[], uploads=0;
const browser=await chromium.launch({executablePath:process.env.WGit_CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:390,height:844}});
await context.addInitScript(()=>{const exp=Math.floor(Date.now()/1000)+3600;const jwt=`${btoa('{}')}.${btoa(JSON.stringify({exp,sub:'00000000-0000-4000-8000-000000000001'}))}.sig`;sessionStorage.setItem('sb-jjkuljatqsjndqwrqtxe-auth-token',JSON.stringify({access_token:jwt,provider_token:'test-token',refresh_token:'test',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated'}}));});
await context.route('**/functions/v1/community**',r=>r.fulfill({json:[]}));
await context.route('https://api.github.com/**',r=>{
 const req=r.request(),u=new URL(req.url()), p=u.pathname,method=req.method();if(method!=='GET')mutations.push({p,method});assert.equal(req.headers().authorization,'Bearer test-token');
 const reply=(json,status=200)=>r.fulfill({json,status,headers:{'access-control-allow-origin':'*','x-oauth-scopes':'repo, read:user','access-control-expose-headers':'x-oauth-scopes'}});
 if(p==='/user/repos')return reply([{full_name:'me/project',html_url:'https://github.com/me/project',private:false}]);
 if(p==='/repos/me/project')return reply({owner:{login:'me'},name:'project',private:false,default_branch:'main',permissions:{push:true},archived:false});
 if(p==='/repos/me/project/git/ref/heads/main')return reply({object:{type:'commit',sha}});
 if(p.startsWith('/repos/me/project/git/ref/tags/'))return reply({message:'Not Found'},404);
 if(p==='/repos/me/project/releases'&&method==='POST'){const b=req.postDataJSON();tag=b.tag_name;assert.equal(b.draft,true);assert.equal(b.name,'My release');assert.equal(b.body,'A description');assert.equal(b.target_commitish,sha);return reply({id:123,draft:true,tag_name:tag});}
 if(p==='/repos/me/project/releases/123'&&method==='PATCH'){assert.deepEqual(req.postDataJSON(),{draft:false});return reply({id:123,draft:false,tag_name:tag});}
 throw Error(`Unexpected request ${method} ${p}`);
});
await context.route('**/api/release/me/project/123?**',r=>{uploads++;assert.equal(r.request().headers().authorization,'Bearer test-token');assert.deepEqual(r.request().postDataBuffer(),Buffer.from([0,255,1]));assert.equal(new URL(r.request().url()).searchParams.get('name'),'asset.bin');return r.fulfill({json:{id:3,state:'uploaded',name:'asset.bin',size:3}});});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
async function command(value){await page.locator('#command-input').fill(value);await page.locator('#command-input').press('Enter');}
try{
 await page.goto('http://localhost:4173');
 await command('wgit release "My release" "A description"');await page.getByText(/Choose a file with Open file first/).waitFor();await page.waitForFunction(()=>document.querySelector('#terminal-form').dataset.busy==='false');
 // A file can be released without opening any folder.
 await page.locator('#release-file-input').setInputFiles({name:'asset.bin',mimeType:'application/octet-stream',buffer:Buffer.from([0,255,1])});
 await page.locator('#select-github-repo').click();await page.getByRole('button',{name:'me/project · public'}).click();await page.locator('.tool-dialog').waitFor({state:'hidden'});
 await command('wgit release "My release" "A description"');await page.getByRole('heading',{name:'Publish GitHub release?'}).waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#terminal-form').dataset.busy==='false');assert.equal(mutations.length,0);
 await page.locator('#try-demo').click();await page.getByText(/Opened demo workspace/).waitFor();await command('git init');await page.getByText(/Initialized empty Git repository/).waitFor();
 await command('git remote add origin https://github.com/me/original');await page.getByText(/Added remote origin/).waitFor();await page.waitForFunction(()=>document.querySelector('#terminal-form').dataset.busy==='false');
 await page.locator('#release-file-input').setInputFiles({name:'asset.bin',mimeType:'application/octet-stream',buffer:Buffer.from([0,255,1])});await page.getByText(/Selected release file: asset.bin/).last().waitFor();
 assert.match(await page.locator('#side-folder').textContent(),/demo/i);await page.locator('#select-github-repo').click();await page.getByRole('button',{name:'me/project · public'}).click();await page.locator('.tool-dialog').waitFor({state:'hidden'});
 await command('git remote -v');await page.getByText(/github.com\/me\/original.git/).first().waitFor();
 await command('wgit release "My release" "A description"');await page.getByRole('heading',{name:'Publish GitHub release?'}).waitFor();let text=await page.locator('dialog[open] p').first().textContent();assert.match(text,/asset.bin.*me\/project.*PUBLIC.*My release.*A description.*main commit/);await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(mutations.length,0);assert.equal(uploads,0);
 await command('wgit release "My release" "A description"');await page.getByRole('button',{name:'Publish release'}).click();await page.getByText(/Published asset.bin:/).waitFor();assert.equal(uploads,1);assert.equal(mutations.length,2);assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#clear-release-file').click();assert.match(await page.locator('#release-file-status').textContent(),/none selected/);
 await page.reload();assert.match(await page.locator('#release-file-status').textContent(),/none selected/);console.log('GitHub release browser checks passed.');
}finally{await browser.close();}
