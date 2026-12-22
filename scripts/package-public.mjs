/* Build output hardening: Netlify receives public pages/assets only.
   SQL, admin docs, secrets, and build scripts remain in GitHub but outside published dist. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const editorial=createRequire(import.meta.url)('../js/public-editorial.js');
const root=process.cwd(),out=path.join(root,'dist');
const dirs=['admin','auth','bbs','bubble-alba','css','explore','fonts','img','js','login','map','member','messages','page','place','system','thumbs'];
const publicRoot=['index.html','favicon.ico','robots.txt','sitemap.xml','site.webmanifest','llms.txt','geo-catalog.json','geo-catalog.txt','BingSiteAuth.xml','_redirects','_headers'];
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(out,{recursive:true});
for(const d of dirs){await fs.cp(path.join(root,d),path.join(out,d),{recursive:true,force:true});}
for(const f of publicRoot){await fs.copyFile(path.join(root,f),path.join(out,f));}
const files=await fs.readdir(root);
for(const f of files){if(/^(?:google[a-z0-9]+|naver[a-z0-9]+)\.(?:html|txt)$/i.test(f)){await fs.copyFile(path.join(root,f),path.join(out,f));}}
await fs.mkdir(path.join(out,'data','pages'),{recursive:true});
for(const f of ['public-venues.json','public-venues.js','geo-catalog.json','geo-catalog.txt']){
 await fs.copyFile(path.join(root,'data',f),path.join(out,'data',f));
}
for(const f of await fs.readdir(path.join(root,'data','pages'))){if(/^(?:index|karaoke[1-8]|room)\.(?:js|json)$/.test(f))await fs.copyFile(path.join(root,'data','pages',f),path.join(out,'data','pages',f));}
// Refresh map-only script URLs in every published map page.
for(const folder of ['', 'karaoke1','karaoke2','karaoke3','karaoke4','karaoke5','karaoke6','karaoke7','karaoke8','room']){
 const file=path.join(out,'map',folder,'index.html');
 const html=await fs.readFile(file,'utf8');
 await fs.writeFile(file,html.replace(/(js\/map-(?:data|view)\.js)(?:\?v=[^"']*)?(?=["'])/g,'$1?v=20261210-global-search-2'));
}
// Refresh only the mobile map stylesheet cache.
for(const folder of ['', 'karaoke1','karaoke2','karaoke3','karaoke4','karaoke5','karaoke6','karaoke7','karaoke8','room']){
 const file=path.join(out,'map',folder,'index.html');
 const html=await fs.readFile(file,'utf8');
 await fs.writeFile(file,html.replace(/(css\/map-view\.css)(?:\?v=[^"']*)?(?=["'])/g,'$1?v=20261210-popup-actions-80e97d8').replace(/(js\/map-view\.js)(?:\?v=[^"']*)?(?=["'])/g,'$1?v=20261210-contact-first-d7fca4e-sangmu-contact-20261222'));
}
// Rewrite only the deployed public HTML, not routes or original member data.
const publicReaders='index-explorer-latest|explorer-archive|explorer-author|explorer-board|explorer-post|bubble-alba';
const readerTag=new RegExp(`<script\\b[^>]*src=["']((?:\\.\\.\\/|\\/)*js\\/(?:${publicReaders})\\.js)(?:\\?[^"']*)?["'][^>]*>`,'gi');
const publicWordingVersion='20261217-public-wording2';
const publicWordingModified='2026-12-17T08:23:39Z';
const editorialChanges=new Set();
// Restore titles from the verified 7 November snapshot after public wording
// transforms, without changing page bodies or the site's visual components.
const titleRestore=JSON.parse(await fs.readFile(path.join(root,'data/title-restore-20261107.json'),'utf8')).titles;
const restoredTitles=new Set();
const htmlEscape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
async function cleanHtml(dir){
 for(const entry of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()){await cleanHtml(file);continue;}
  if(!entry.name.endsWith('.html'))continue;
  const html=await fs.readFile(file,'utf8');
  const relative=path.relative(out,file).split(path.sep).join('/');
  const member=relative.startsWith('explore/');
  let next=editorial.text(html,member);
  if(Object.hasOwn(titleRestore,relative)){
   const title=htmlEscape(titleRestore[relative]);
   let titleCount=0;
   const socialCounts={'og:title':0,'twitter:title':0};
   next=next.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi,tag=>{
    titleCount++;
    return tag.replace(/>[\s\S]*?<\//,'>'+title+'</');
   });
   next=next.replace(/<meta\b[^>]*>/gi,tag=>{
    const match=tag.match(/\b(?:property|name)\s*=\s*["'](og:title|twitter:title)["']/i);
    if(!match)return tag;
    const kind=match[1].toLowerCase();
    socialCounts[kind]++;
    return tag.replace(/\bcontent\s*=\s*(["'])[\s\S]*?\1/i,(_all,q)=>'content='+q+title+q);
   });
   if(titleCount!==1||socialCounts['og:title']!==1||socialCounts['twitter:title']!==1)
    throw new Error('[package-public] Cannot safely restore title metadata for '+relative);
   restoredTitles.add(relative);
  }
  if(next!==html)editorialChanges.add('https://albam09.com/'+relative.replace(/index\.html$/,''));
  let hasHelper=false;
  next=next.replace(readerTag,(tag,src)=>{
   const stamped=tag.replace(/src=(["'])[^"']+\1/i,(_match,q)=>'src='+q+src+'?v='+publicWordingVersion+q);
   if(hasHelper)return stamped;
   hasHelper=true;
   return '<script src="/js/public-editorial.js?v='+publicWordingVersion+'"></script>'+stamped;
  });
  if(next!==html)await fs.writeFile(file,next);
 }
}
await cleanHtml(out);
for(const relative of Object.keys(titleRestore)){
 if(!restoredTitles.has(relative))throw new Error('[package-public] Missing title restoration target: '+relative);
}
console.log(`[package-public] PASS: restored verified titles and social metadata for ${restoredTitles.size} pages`);
const sitemapPath=path.join(out,'sitemap.xml');
const sitemap=await fs.readFile(sitemapPath,'utf8');
await fs.writeFile(sitemapPath,sitemap.replace(/<url>[\s\S]*?<\/url>/g,entry=>{
 const url=entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
 return editorialChanges.has(url)?entry.replace(/<lastmod>([^<]+)<\/lastmod>/,(_tag,old)=>
  `<lastmod>${Date.parse(old)>Date.parse(publicWordingModified)?old:publicWordingModified}</lastmod>`):entry;
}));
// Owner-approved GA4 measurement: homepage and the eight karaoke region
// directories only. Retain the existing loader, config and historical stream.
const gaId='G-VCT3PGZY5T';
const gaConfig=`gtag('config', '${gaId}', {allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+location.pathname,page_referrer:document.referrer?new URL(document.referrer).origin:''});`;
const gaPages=['index.html',...Array.from({length:8},(_,i)=>`page/karaoke${i+1}/index.html`)];
const oldGaConfig="gtag('config', 'G-KG9Z9ZBBGD');";
for(const relative of gaPages){
 const file=path.join(out,relative),html=await fs.readFile(file,'utf8');
 if(html.includes(gaId)||html.split(oldGaConfig).length!==2||!html.includes('analytics-lazy.js'))throw new Error('[analytics] Unexpected existing tag on '+relative);
 await fs.writeFile(file,html.replace(oldGaConfig,oldGaConfig+'\n  '+gaConfig));
}
console.log(`[analytics] PASS: existing loader and old measurement retained; new measurement on ${gaPages.length} approved pages only`);

const checks=['index.html','sitemap.xml','robots.txt','_redirects','css/master.css','js/home-region-preview.js','explore/post/index.html','data/public-venues.js'];
for(const f of checks){const ok=await fs.stat(path.join(out,f)).catch(()=>null);if(!ok)throw new Error('Missing public file: '+f);}
for(const f of ['SUPABASE09.sql','SUPABASE09_SAFE_FINAL.sql','netlify.toml','scripts/build-site.mjs','data/build/public-content-snapshot.json','data/venue-directory.json','data/region-guide-content.json']){
 if(await fs.stat(path.join(out,f)).catch(()=>null))throw new Error('Restricted build input leaked into dist: '+f);
}
// Verify the published region names and the user's directory-linked counts.
const publishedHome=await fs.readFile(path.join(out,'index.html'),'utf8');
const regionLabels=[...publishedHome.matchAll(/<li class="rotating-list-heading"[^>]*>\s*<h3>\s*<a href="\/page\/(karaoke[1-8])\/">([^<]+)<\/a>/g)]
 .map(m=>[m[1],m[2].trim()]);
const venueDirectory=JSON.parse(await fs.readFile(path.join(root,'data/venue-directory.json'),'utf8')).venues;
const expectedLabels=[['karaoke1','상무지구'],['karaoke2','광천동'],['karaoke3','신안동'],['karaoke4','용봉동'],['karaoke5','첨단지구'],['karaoke6','목포'],['karaoke7','동구'],['karaoke8','남구']]
 .map(([board,label])=>[board,`${label} (${venueDirectory.filter(v=>v.board===board).length}개)`]);
if(JSON.stringify(regionLabels)!==JSON.stringify(expectedLabels)){
 throw new Error('[package-public] Published homepage region headings changed unexpectedly: '+JSON.stringify(regionLabels));
}
console.log('[package-public] PASS: all eight deployed region names and venue counts match the directory');
console.log(`[package-public] PASS: public-only dist with ${dirs.length} asset/page directories; build source/SQL excluded`);

const snapshot=JSON.parse(await fs.readFile(path.join(root,'data/build/public-content-snapshot.json'),'utf8'));
await fs.writeFile(path.join(out,'site-version.json'),JSON.stringify({version:'20261118-venue-exteriors',builtAt:new Date().toISOString(),publicContentVerifiedAt:snapshot.fetchedAt,venueCount:venueDirectory.length,mapRegions:10,commitRef:process.env.COMMIT_REF||null},null,2)+'\n');
