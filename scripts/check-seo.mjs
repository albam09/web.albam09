import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),origin='https://albam09.com';
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1].toLowerCase(),m[2]]));
function metadata(html){
 const metas=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>attrs(m[0]));
 const canonicals=[...html.matchAll(/<link\b[^>]*>/gi)].map(m=>attrs(m[0])).filter(m=>m.rel==='canonical').map(m=>m.href);
 return {noindex:metas.some(m=>m.name==='robots'&&/\bnoindex\b/i.test(m.content||'')),canonicals,h1:(html.match(/<h1\b/gi)||[]).length};
}
// Account/authoring pages must remain excluded on every production build.
// Public regional pages, posts and public author profiles use separate routes.
const privatePages=[
 ['/login','login/index.html'],
 ['/auth','auth/callback/index.html'],
 ['/member','member/index.html'],
 ['/messages','messages/index.html'],
 ['/admin','admin/index.html'],
 ['/explore/write','explore/write/index.html'],
];
const headerRules=new Map();let currentRule;
for(const line of (await fs.readFile(path.join(root,'_headers'),'utf8')).split(/\r?\n/)){
 if(!line.trim()||line.trimStart().startsWith('#'))continue;
 if(!/^\s/.test(line)){currentRule=line.trim();continue;}
 if(currentRule&&/^\s*X-Robots-Tag\s*:/i.test(line)){
  headerRules.set(currentRule,(headerRules.get(currentRule)||'')+','+line.split(':').slice(1).join(':'));
 }
}
for(const [route,file] of privatePages){
 if(!metadata(await fs.readFile(path.join(root,file),'utf8')).noindex)throw Error('Account page missing HTML noindex: '+file);
 for(const pattern of [route,route+'/*']){
  if(!/\bnoindex\b/i.test(headerRules.get(pattern)||''))throw Error('Account route missing HTTP noindex: '+pattern);
 }
}
const sitemap=path.join(root,'sitemap.xml');let xml=await fs.readFile(sitemap,'utf8');
const fixes=process.argv.includes('--fix-sitemap'),seen=new Set();let count=0,removed=0;
for(const match of [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)]){
 const entry=match[0],url=entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
 if(!url?.startsWith(origin+'/'))throw Error('Invalid sitemap URL: '+url);
 const pathname=new URL(url).pathname;
 const file=path.join(root,pathname.slice(1),'index.html');
 const html=await fs.readFile(file,'utf8').catch(()=>{throw Error('Missing sitemap page: '+url);});
 const m=metadata(html);
 if(m.noindex){if(!fixes)throw Error('Noindex page in sitemap: '+url);xml=xml.replace(entry,'');removed++;continue;}
 if(seen.has(url))throw Error('Duplicate sitemap URL: '+url);seen.add(url);
 if(m.canonicals.length!==1||m.canonicals[0]!==url)throw Error('Sitemap canonical mismatch: '+url);
 if(m.h1!==1)throw Error(`Expected one main heading: ${url} (${m.h1})`);
 count++;
}
if(fixes&&removed)await fs.writeFile(sitemap,xml.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g,'\n\n'));
for(let i=1;i<=8;i++)if(!seen.has(`${origin}/page/karaoke${i}/`))throw Error('Missing regional URL: '+i);
const robots=await fs.readFile(path.join(root,'robots.txt'),'utf8');
if(!robots.includes(`Sitemap: ${origin}/sitemap.xml`)||/^Disallow:\s*\/\s*$/m.test(robots))throw Error('Crawl directive error');
// Shared Google/Naver diagnostics: preserve target titles, report editorial risks.
const regionalTitles=new Map();
for(const route of ['/',...Array.from({length:8},(_,i)=>'/page/karaoke'+(i+1)+'/')]){
 const html=await fs.readFile(path.join(root,route.slice(1),'index.html'),'utf8');
 const title=(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').trim();
 const description=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>attrs(m[0])).find(m=>m.name?.toLowerCase()==='description')?.content?.trim()||'';
 if(!title||!description)throw Error('Missing search metadata: '+route);
 if(regionalTitles.has(title))throw Error('Duplicate regional title: '+route+' and '+regionalTitles.get(title));
 regionalTitles.set(title,route);
 if([...title].length>40)console.warn('[seo-naver] Review title length: '+route);
 if([...description].length>80)console.warn('[seo-naver] Review description length: '+route);
 if(!/<html\b[^>]*\blang=["']ko(?:-KR)?["']/i.test(html))console.warn('[seo] Review Korean document language: '+route);
 if(!/<meta\b[^>]*\bname=["']viewport["']/i.test(html))console.warn('[seo] Review mobile viewport: '+route);
}
console.log('[seo] Homepage and eight regional titles are unique; descriptions present.');
console.log(`[seo-check] PASS: ${count} canonical, indexable sitemap pages; ${removed} noindex entries removed; ${privatePages.length} account/authoring screens excluded in HTML and HTTP headers; main headings and robots checked`);
