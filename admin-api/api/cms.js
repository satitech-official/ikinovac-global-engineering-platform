const {createHmac, randomBytes, scrypt, timingSafeEqual} = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const origin = 'https://www.ikinovac.com';
const repo = 'https://api.github.com/repos/satitech-official/ikinovac-global-engineering-platform/';
const file = 'data/site-cms.json';
const attempts = new Map();
const fail = (status,message) => {throw Object.assign(new Error(message),{publicStatus:status})};
const check = ok => {if(!ok) fail(400,'Invalid content or image.')};
const same = (a,b) => a.length === b.length && timingSafeEqual(a,b);
function sign(value) {
  return createHmac('sha256',process.env.CMS_SESSION_SECRET).update(value).digest('hex');
}
function verify(token) {
  const [expiry,nonce,mac,extra] = String(token || '').split('.');
  if(extra !== undefined || !mac || !/^\d+$/.test(expiry) || Number(expiry)<=Date.now() ||
     !same(Buffer.from(mac),Buffer.from(sign(expiry+'.'+nonce)))) fail(401,'Session expired. Sign in again.');
}
async function login(req,body) {
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  for(const [key,value] of attempts) if(value.until<=now) attempts.delete(key);
  const record = attempts.get(ip) || {count:0,until:now+600000};
  if(++record.count>5 || attempts.size>5000) fail(429,'Try again in 10 minutes.');
  attempts.set(ip,record);
  const [salt,hash] = process.env.CMS_PASSWORD_HASH.split(':');
  check(typeof body.password==='string' && body.password.length<=256);
  const actual = await derive(body.password,salt,64,{N:131072,r:8,p:1,maxmem:256<<20});
  if(!same(actual,Buffer.from(hash,'hex')) || String(body.email).trim().toLowerCase()!==process.env.CMS_EMAIL.toLowerCase()) fail(401,'Incorrect email or password.');
  attempts.delete(ip);
  const value = (now+3600000)+'.'+randomBytes(24).toString('hex');
  return value+'.'+sign(value);
}
async function git(path,method='GET',body) {
  const result = await fetch(repo+path,{method,headers:{Authorization:'Bearer '+process.env.CMS_GITHUB_TOKEN,
    Accept:'application/vnd.github+json','Content-Type':'application/json'},body:body && JSON.stringify(body),redirect:'error'});
  if([409,422].includes(result.status)) fail(409,'Website changed. Reload before publishing.');
  if(!result.ok) fail(502,'Repository access failed. Check publishing permissions.');
  return result.json();
}
function image(src) {
  check(typeof src==='string' && src.length<=600 && /^(?:\/(?!\/)|https:\/\/[a-z0-9])/i.test(src) && !/[\s"'<>\\()]/.test(src));
  const url = new URL(src,origin);
  check(url.protocol==='https:' && !url.username && !url.password);
}
function validate(data) {
  const limits = {title:160,description:500,keywords:600,socialTitle:160,socialDescription:500,socialImage:600,heading:100,intro:550};
  const object = v => v && typeof v==='object' && !Array.isArray(v);
  check(object(data) && Object.keys(data).length===2 && object(data.pages) && object(data.products));
  for(const [group,entries] of Object.entries(data)) for(const [id,item] of Object.entries(entries)) {
    const page = group==='pages';
    check(object(item) && id.length<=200 && (page ? /^\/(?:[a-z0-9_-]+\/)*$/i.test(id) : /^[a-z0-9][a-z0-9_-]*$/i.test(id) && !Object.hasOwn(Object.prototype,id)));
    for(const [key,value] of Object.entries(item)) {
      if(!page && key==='gallery') {
        check(Array.isArray(value) && value.length<=8 && new Set(value.map(v=>v?.src)).size===value.length);
        for(const v of value){
          check(object(v) && Object.keys(v).length===2 && typeof v.alt==='string' && v.alt.trim() && v.alt.length<=180);
          image(v.src);
        }
      } else {
        const fields=page?limits:{name:120,description:550};
        check(Object.hasOwn(fields,key) && typeof value==='string' && value.length<=fields[key] && !/[<>]/.test(value));
        if(key==='socialImage' && value) image(value);
      }
    }
  }
}
async function upload(body) {
  const formats={jpeg:'ffd8ff',png:'89504e470d0a1a0a',webp:'52494646'};
  const match = /^data:image\/(jpeg|webp|png);base64,([a-zA-Z0-9+/]+=*)$/.exec(body.image);
  check(match);
  const bytes=Buffer.from(match[2],'base64');
  check(bytes.length<=2097152 && bytes.subarray(0,8).toString('hex').startsWith(formats[match[1]]) && (match[1]!=='webp'||bytes.toString('ascii',8,12)==='WEBP'));
  const {sha}=await git('git/blobs','POST',{content:match[2],encoding:'base64'});
  const src='/assets/cms/'+sha+'.'+(match[1]==='jpeg'?'jpg':match[1]);
  return {src,sha,proof:sign('upload:'+src+':'+sha)};
}
async function publish(body) {
  validate(body.data);
  const content=JSON.stringify(body.data,null,2)+'\n';
  check(Buffer.byteLength(content)<900000 && Array.isArray(body.uploads) && body.uploads.length<=100);
  const tree=[{path:file,mode:'100644',type:'blob',content}];
  for(const {src,sha,proof} of body.uploads) {
    check(/^\/assets\/cms\/[a-f0-9]{40}\.(jpg|png|webp)$/.test(src) && proof===sign('upload:'+src+':'+sha) &&
      Object.values(body.data.products).some(item=>item.gallery?.some(v=>v.src===src)));
    tree.push({path:'public'+src,mode:'100644',type:'blob',sha});
  }
  const head=(await git('git/ref/heads/main')).object.sha;
  const previous=await git('contents/'+file+'?ref='+head);
  if(previous.sha!==body.revision) fail(409,'Another editor published changes. Reload to get the latest version.');
  if(Buffer.from(previous.content,'base64').toString()===content && tree.length===1) return {revision:previous.sha,unchanged:true};
  const base=(await git('git/commits/'+head)).tree.sha;
  const updated=await git('git/trees','POST',{base_tree:base,tree});
  const commit=await git('git/commits','POST',{message:'Publish Ikinovac website content',tree:updated.sha,parents:[head]});
  const revision=(await git('contents/'+file+'?ref='+commit.sha)).sha;
  await git('git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  return {revision,commit:commit.sha};
}
module.exports=async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  if(req.headers.origin!==origin) return res.status(403).end();
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  if(req.method==='OPTIONS') return res.status(204).end();
  try {
    if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json')) fail(405,'JSON POST required.');
    if(!process.env.CMS_EMAIL || !process.env.CMS_PASSWORD_HASH || !process.env.CMS_GITHUB_TOKEN || !(process.env.CMS_SESSION_SECRET?.length>=32)) fail(503,'Admin setup is incomplete.');
    const body=req.body;
    if(body.action==='login') {
      const session=await login(req,body);
      const result=await git('contents/'+file+'?ref=main');
      return res.json({session,revision:result.sha,data:JSON.parse(Buffer.from(result.content,'base64').toString())});
    }
    verify(req.headers.authorization?.replace(/^Bearer /,''));
    if(body.action==='upload') return res.json(await upload(body));
    if(body.action==='publish') return res.json(await publish(body));
    fail(400,'Unknown action.');
  } catch(e){return res.status(e.publicStatus || 500).json({error:e.publicStatus?e.message:'Unable to complete request.'});}
};
