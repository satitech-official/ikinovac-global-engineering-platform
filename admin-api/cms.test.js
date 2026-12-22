const test=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,scryptSync}=require('node:crypto');
const handler=require('./api/cms.js');
const origin='https://www.ikinovac.com';
const password=randomBytes(18).toString('hex'), salt=randomBytes(16).toString('hex');
Object.assign(process.env,{CMS_EMAIL:'editor@example.org',CMS_GITHUB_TOKEN:'mock',CMS_SESSION_SECRET:randomBytes(40).toString('hex'),
  CMS_PASSWORD_HASH:salt+':'+scryptSync(password,salt,64,{N:131072,r:8,p:1,maxmem:256<<20}).toString('hex')});
const creds={action:'login',email:process.env.CMS_EMAIL,password};
const empty={pages:{},products:{}};
const encode=data=>Buffer.from(JSON.stringify(data,null,2)+'\n').toString('base64');
let current={sha:'v1',content:encode(empty)},tree,proposed;
global.fetch=async (url,options)=>{
  const path=new URL(url).pathname.split('platform/')[1];
  const body=options.body && JSON.parse(options.body);
  let value;
  if(path==='contents/data/site-cms.json') value=url.endsWith('ref=commit')?proposed:current;
  else if(path==='git/ref/heads/main') value={object:{sha:'head'}};
  else if(path==='git/commits/head') value={tree:{sha:'base'}};
  else if(path==='git/blobs') value={sha:'a'.repeat(40)};
  else if(path==='git/trees'){tree=body.tree;proposed={sha:'v2',content:encode(JSON.parse(tree[0].content))};value={sha:'updated'}}
  else if(path==='git/commits') value={sha:'commit'};
  else if(path==='git/refs/heads/main' && options.method==='PATCH' && body.force===false) value=current=proposed;
  else throw Error('Unexpected request');
  return Response.json(value);
};
async function call(body,session='',source=origin){
  const res={code:200,setHeader(){},status(code){this.code=code;return this},end(){return this},json(value){this.value=value;return this}};
  return handler({body,method:'POST',headers:{'content-type':'application/json',origin:source,authorization:'Bearer '+session}},res);
}
test('reject cross-origin, unauthenticated and invalid password requests',async()=>{
  assert.equal((await call(creds,'','https://example.org')).code,403);
  assert.equal((await call({action:'publish'})).code,401);
  assert.equal((await call({...creds,password:'wrong'})).code,401);
});
test('login, gallery upload, SEO, content save, read-back and stale edit protection with mock GitHub',async()=>{
  const {session,data,revision}=(await call(creds)).value;
  assert.deepEqual(data,empty);
  assert.equal((await call({action:'upload',image:'data:image/png;base64,YQ=='},session)).code,400);
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const file=(await call({action:'upload',image},session)).value;
  data.pages['/']={title:'Test',keywords:'One, Two',description:'Testing',heading:'Heading',intro:'Introduction',socialTitle:'Share',socialDescription:'Preview',socialImage:'/og.png'};
  data.products['valves-ball-valves']={name:'Ball valves',description:'Sample',gallery:[{src:file.src,alt:'Test'}]};
  const body={action:'publish',revision,data,uploads:[file]};
  assert.equal((await call(body,session+'x')).code,401);
  assert.equal((await call({...body,uploads:[{...file,src:'/other.js'}]},session)).code,400);
  assert.equal((await call({...body,data:{pages:{'/':{title:'<script>'}},products:{}}},session)).code,400);
  assert.equal((await call(body,session)).value.commit,'commit');
  assert.equal(tree[1].path,'public'+file.src);
  assert.deepEqual((await call(creds)).value.data,data);
  assert.equal((await call(body,session)).code,409);
  assert.equal((await call({...body,revision:'v2',uploads:[]},session)).value.unchanged,true);
});
test('repeated failures are throttled on this instance',async()=>{
  for(let i=0;i<5;i++)await call({...creds,password:'wrong'});
  assert.equal((await call(creds)).code,429);
});
