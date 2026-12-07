/* Build output hardening: Netlify receives public pages/assets only.
   SQL, admin docs, secrets, and build scripts remain in GitHub but outside published dist. */
import fs from 'node:fs/promises';
import path from 'node:path';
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

// Final image discovery gate: inspect the actual output, not just the source sitemap.
const imageSitemap=await fs.readFile(path.join(out,'sitemap.xml'),'utf8');
const imageEntries=[...imageSitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map(m=>m[0]);
const imageOrigin='https://albam09.com';
const imagePageCache=new Map();
const xmlEscape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
for(const v of venueDirectory){
 const landing=imageOrigin+'/page/'+v.board+'/';
 const entry=imageEntries.find(e=>e.includes('<loc>'+landing+'</loc>'));
 const expectedImage=xmlEscape(new URL(v.image,imageOrigin).href);
 if(!entry||!entry.includes('<image:loc>'+expectedImage+'</image:loc>'))throw new Error('[package-public] Missing regional sitemap image: '+v.slug);
 const asset=await fs.stat(path.join(out,v.image.replace(/^\//,''))).catch(()=>null);
 if(!asset||!asset.isFile()||!asset.size)throw new Error('[package-public] Missing or empty published image: '+v.slug);
 if(!imagePageCache.has(v.board))imagePageCache.set(v.board,await fs.readFile(path.join(out,'page',v.board,'index.html'),'utf8'));
 const page=imagePageCache.get(v.board);
 const imageTags=[...page.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]);
 const matching=imageTags.filter(tag=>{const src=tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];return src&&new URL(src,landing).href===new URL(v.image,imageOrigin).href;});
 if(!matching.some(tag=>{const alt=tag.match(/\balt=["']([^"']+)["']/i)?.[1];return alt&&alt.trim()&&alt.includes(xmlEscape(v.name))&&(v.imageKind!=='illustration'||alt.includes('AI 제작 예시 이미지'));}))throw new Error('[package-public] Missing descriptive image ALT: '+v.slug);
}
console.log('[package-public] PASS: all '+venueDirectory.length+' venue images exist in dist, have descriptive ALT, and are in their regional sitemap entry');

const snapshot=JSON.parse(await fs.readFile(path.join(root,'data/build/public-content-snapshot.json'),'utf8'));
await fs.writeFile(path.join(out,'site-version.json'),JSON.stringify({version:'20261118-venue-exteriors',builtAt:new Date().toISOString(),publicContentVerifiedAt:snapshot.fetchedAt,venueCount:venueDirectory.length,mapRegions:10,commitRef:process.env.COMMIT_REF||null},null,2)+'\n');
