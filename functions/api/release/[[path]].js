// Same-origin, fixed-host GitHub release asset relay; never a general proxy.
const LIMIT = 20 * 1024 * 1024;
export async function onRequest({request}, upstreamFetch=fetch) {
  const url=new URL(request.url), origin=request.headers.get('origin'), site=request.headers.get('sec-fetch-site');
  if ((origin && origin!==url.origin) || (site && !['same-origin','none'].includes(site))) return new Response('Cross-origin requests are not allowed.',{status:403});
  const match=url.pathname.match(/^\/api\/release\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([1-9][0-9]*)$/);
  if (!match || ['.','..'].includes(match[1]) || ['.','..'].includes(match[2])) return new Response('Unsupported release endpoint.',{status:404});
  const names=url.searchParams.getAll('name');
  if (request.method!=='POST' || names.length!==1 || [...url.searchParams.keys()].some(x=>x!=='name') || !names[0] || names[0].length>255 || /[\x00-\x1f\x7f/\\]/.test(names[0])) return new Response('Invalid release upload.',{status:400});
  if (request.headers.get('content-type')!=='application/octet-stream') return new Response('Invalid content type.',{status:415});
  const auth=request.headers.get('authorization');
  if (!auth || !/^Bearer [\x21-\x7e]+$/.test(auth)) return new Response('GitHub authorization required.',{status:401});
  const length=request.headers.get('content-length');
  if (length!==null && (!/^\d+$/.test(length) || Number(length)>LIMIT)) return new Response('File exceeds the 20 MiB upload limit.',{status:413});
  let data;
  try {
    const chunks=[];let size=0;const reader=request.body?.getReader();
    if (reader) for (;;) { const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();return new Response('File exceeds the 20 MiB upload limit.',{status:413});}chunks.push(value); }
    data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}
  } catch { return new Response('Could not read the upload.',{status:400}); }
  try {
    const target=`https://uploads.github.com/repos/${match[1]}/${match[2]}/releases/${match[3]}/assets?name=${encodeURIComponent(names[0])}`;
    const response=await upstreamFetch(target,{method:'POST',redirect:'manual',headers:{Authorization:auth,Accept:'application/vnd.github+json','Content-Type':'application/octet-stream','X-GitHub-Api-Version':'2022-11-28'},body:data});
    if(response.status>=300 && response.status<400)return new Response('GitHub redirected the upload.',{status:502});
    return new Response(response.body,{status:response.status,headers:{'content-type':response.headers.get('content-type')||'application/json','cache-control':'no-store','x-content-type-options':'nosniff'}});
  } catch { return new Response('Could not connect to GitHub.',{status:502}); }
}
