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
const publicWordingVersion='20261230-venue-name1';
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
   const readerVersion=src.endsWith('/explorer-post.js')?'20261230-comment-menu1':publicWordingVersion;
   const stamped=tag.replace(/src=(["'])[^"']+\1/i,(_match,q)=>'src='+q+src+'?v='+readerVersion+q);
   if(hasHelper)return stamped;
   hasHelper=true;
   return '<script src="/js/public-editorial.js?v='+publicWordingVersion+'"></script>'+stamped;
  });
  next=next.replace(/(js\/explorer-preview\.js)(?:\?v=[^\"']*)?(?=[\"'])/g,'$1?v=20261230-venue-name1');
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

// Owner-requested shared introductory panel. Use the existing Bubble Alba
// template's shape, gradient, spacing, typography, gold action and footer.
// Keep original heading/description nodes and surrounding page functionality.
const heroStyle = String.raw`
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero{
 --ba-champagne:#e4cda7;position:relative!important;isolation:isolate!important;overflow:hidden!important;
 display:block!important;box-sizing:border-box!important;height:auto!important;min-height:0!important;
 padding:34px clamp(26px,4vw,55px) 0!important;border-radius:25px!important;
 background:#291d2b!important;color:#fff!important;text-align:left!important;
 outline:1px solid rgba(255,255,255,.8)!important;border:0!important;
 box-shadow:inset 0 2px 1px rgba(255,255,255,.50),inset 0 -7px 15px rgba(72,7,83,.22),0 7px 0 rgba(94,43,103,.44),0 17px 22px rgba(54,15,74,.26),0 33px 44px rgba(67,17,84,.13)!important;
}
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero:before{position:absolute!important;inset:0!important;content:''!important;z-index:-2!important;background:linear-gradient(112deg,#221726 4%,#3c2342 59%,#593152 100%)!important;border:0!important;box-shadow:none!important;border-radius:inherit!important;pointer-events:none!important;transform:none!important;opacity:1!important}
html body .ab09-shared-hero.ab09-shared-hero:after{content:none!important;display:none!important}
html body .ab09-shared-hero *{box-sizing:border-box}
html body .ab09-shared-hero .balba-hero__shine{position:absolute!important;z-index:-1!important;width:370px;height:370px;right:-90px;top:-110px;border-radius:50%;background:radial-gradient(circle,rgba(224,160,215,.25) 0,rgba(186,112,180,.11) 40%,transparent 69%);pointer-events:none}
html body .ab09-shared-hero .balba-hero__top{display:flex!important;justify-content:space-between!important;align-items:center!important;gap:16px!important;flex-wrap:wrap!important;width:100%!important}
html body .ab09-shared-hero .balba-eyebrow{color:#e4cda7!important;display:inline-flex!important;align-items:center!important;gap:9px!important;font-size:inherit!important;letter-spacing:0!important}
html body .ab09-shared-hero .balba-eyebrow__dot{width:6px;height:6px;background:#e3be88;border-radius:50%;box-shadow:0 0 0 4px #e3be8820;flex:none}
html body .ab09-shared-hero .balba-hero__edition{font-size:inherit!important;color:#e6d1dcaa!important}
html body .ab09-shared-hero .balba-hero__main{display:flex!important;gap:30px!important;justify-content:space-between!important;align-items:center!important;padding:35px 0!important;width:100%!important}
html body .ab09-shared-hero .balba-hero__copy{display:block!important;min-width:0!important;max-width:740px!important;flex:1!important;text-align:left!important}
html body .ab09-shared-hero.ab09-shared-hero .balba-hero__copy h1{display:block!important;max-width:100%!important;width:auto!important;padding:0!important;margin:0 0 21px!important;font-size:clamp(2.1rem,4.4vw,3.45rem)!important;line-height:1.13!important;letter-spacing:-.055em!important;text-align:left!important;color:#fff!important;word-break:keep-all!important;overflow-wrap:anywhere!important;text-shadow:none!important;background:none!important}
html body .ab09-shared-hero .balba-hero__copy h1:before,html body .ab09-shared-hero .balba-hero__copy h1:after{content:none!important;display:none!important}
html body .ab09-shared-hero .balba-hero__copy h1 em{font-style:normal!important;color:#e6c88e!important;line-height:inherit!important}
html body .ab09-shared-hero .balba-h1-tail{display:block!important;color:#f1e9f3!important;font-size:.75em!important;line-height:1.16!important;margin-top:7px!important}
html body .ab09-shared-hero.ab09-shared-hero .balba-hero__copy p{display:block!important;width:auto!important;max-width:100%!important;margin:0 0 8px!important;padding:0!important;text-align:left!important;color:#e3d8e5!important;font-size:clamp(1rem,1.48vw,1.35rem)!important;line-height:1.58!important;word-break:keep-all!important;overflow-wrap:anywhere!important;background:none!important;text-shadow:none!important}
html body .ab09-shared-hero .balba-hero__copy :is(.hero-keyline,.bbs-kicker,.explorer-eyebrow,.place-profile-eyebrow,.detail-kicker){display:block!important;color:#e4cda7!important;text-align:left!important;justify-content:flex-start!important;background:none!important;margin:0 0 14px!important;max-width:100%!important}
html body .ab09-shared-hero .balba-hero__copy .hero-keyline span{background:transparent!important;color:inherit!important;border:0!important;box-shadow:none!important;padding:0!important;margin-right:8px!important}
html body .ab09-shared-hero .hero-intro-details{width:100%!important;max-width:100%!important;margin:8px 0 0!important;text-align:left!important;color:#e3d8e5!important}
html body .ab09-shared-hero .hero-intro-details summary{color:#e4cda7!important;text-align:left!important}
html body .ab09-shared-hero .balba-hero__actions{display:flex!important;align-items:center!important;gap:22px!important;flex-wrap:wrap!important;margin-top:30px!important}
html body .ab09-shared-hero .balba-button--hero{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:12px!important;min-height:44px!important;min-width:170px!important;padding:13px 18px!important;background:#e4cba0!important;color:#241b27!important;border:1px solid transparent!important;border-radius:10px!important;box-shadow:inset 0 1px 1px rgba(255,255,255,.38),0 3px 0 rgba(79,34,105,.28),0 8px 16px rgba(63,22,91,.17)!important;text-decoration:none!important;font-weight:inherit!important;line-height:1.58!important;max-width:100%!important}
html body .ab09-shared-hero .balba-button--hero:focus-visible,html body .ab09-shared-hero .balba-hero__foot a:focus-visible{outline:3px solid #ddbb8e!important;outline-offset:3px!important}
html body .ab09-shared-hero .balba-hero__index{display:flex!important;align-self:stretch!important;flex-direction:column!important;align-items:flex-end!important;justify-content:space-between!important;min-width:175px!important;opacity:.7!important;text-align:right!important;color:#e0c8d9!important}
html body .ab09-shared-hero .balba-hero__index>span{font-size:10px!important;line-height:1.65!important;letter-spacing:.08em!important}
html body .ab09-shared-hero .balba-hero__index strong{font-size:104px!important;line-height:1!important;font-weight:300!important;letter-spacing:-.12em!important;color:#ebc89b2e!important}
html body .ab09-shared-hero .balba-hero__index small{font-size:10px!important;letter-spacing:.14em!important}
html body .ab09-shared-hero .balba-hero__foot{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;border-top:1px solid #ffffff30!important;min-height:65px!important;align-items:center!important;width:100%!important;padding:0!important}
html body .ab09-shared-hero .balba-hero__foot :is(a,span){display:flex!important;align-items:center!important;gap:13px!important;color:#f0e5ed!important;font-size:12px!important;word-break:keep-all!important;overflow-wrap:anywhere!important;text-decoration:none!important}
html body .ab09-shared-hero .balba-hero__foot b{color:#d6b584!important;font-size:11px!important;letter-spacing:.08em!important;font-weight:600!important}
html body .ab09-shared-hero .detail-hero__inner{max-width:100%!important;margin:0!important;text-align:left!important;background:none!important;border:0!important;padding:0!important;box-shadow:none!important;backdrop-filter:none!important}
html body .detail-hero.ab09-shared-hero.ab09-shared-hero{width:calc(100% - 38px)!important;max-width:1144px!important;margin:30px auto 24px!important}
html body .ab09-shared-hero .detail-brand{display:none!important}
html body .ab09-shared-hero .detail-cta{justify-content:flex-start!important}
html body .ab09-shared-hero .detail-cta .primary{background:#e4cba0!important;color:#241b27!important}
html body .ab09-shared-hero .detail-down{display:none!important}
html body .ab09-shared-hero .detail-badges{justify-content:flex-start!important}
html body .ab09-shared-hero .bbs-article-meta{color:#e3d8e5!important}
html body .ab09-shared-hero .explorer-meta{color:#e3d8e5!important}
html body .ab09-shared-hero .explorer-meta a{color:#e4cda7!important}
html body .bbs-hero .ab09-shared-hero,html body article .ab09-shared-hero,html body .wrap .ab09-shared-hero{margin:0 0 28px!important}
@media(max-width:1020px){html body .ab09-shared-hero .balba-hero__index{min-width:120px!important}html body .ab09-shared-hero .balba-hero__index strong{font-size:74px!important}}
@media(max-width:820px){html body .ab09-shared-hero .balba-hero__index{display:none!important}}
@media(max-width:560px){
 html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero{border-radius:17px!important;padding:23px 20px 0!important}
 html body .ab09-shared-hero .balba-hero__edition{display:none!important}
 html body .ab09-shared-hero .balba-hero__main{padding:25px 0 24px!important;gap:0!important}
 html body .ab09-shared-hero.ab09-shared-hero .balba-hero__copy h1{font-size:clamp(1.85rem,8.8vw,2.25rem)!important;line-height:1.12!important;margin-bottom:16px!important}
 html body .ab09-shared-hero.ab09-shared-hero .balba-hero__copy p{font-size:clamp(.95rem,4.6vw,1.125rem)!important;line-height:1.58!important}
 html body .ab09-shared-hero .balba-hero__actions{margin-top:23px!important;gap:12px!important}
 html body .ab09-shared-hero .balba-button--hero{width:100%!important;min-width:0!important}
 html body .ab09-shared-hero .balba-hero__foot{min-height:56px!important;gap:5px!important}
 html body .ab09-shared-hero .balba-hero__foot :is(a,span){font-size:10px!important;line-height:1.45!important;gap:5px!important;flex-direction:column!important;align-items:flex-start!important}
}
`;
await fs.writeFile(path.join(out,'css/ab09-shared-hero-20261223.css'),heroStyle);
const regionNames=['상무지구','광천동','신안동','용봉동','첨단지구','목포','광주 동구','광주 남구'];
const heroLink=(label,href)=>({label,href});
const heroInfo=(relative)=>{
 const region=relative.match(/(?:page|explore|bbs\/region)\/karaoke([1-8])\//);
 const n=region?Number(region[1]):0,label=n?regionNames[n-1]:'';
 if(relative==='index.html')return ['GWANGJU · CITY GUIDE','REGIONAL DIRECTORY','01',heroLink('지역별 업소 탐색','#karaoke1-list'),[heroLink('광주 지역 지도','/map/'),heroLink('목포 업소 안내','/page/karaoke6/'),heroLink('방문 탐험기','/explore/')]];
 if(relative.startsWith('page/karaoke'))return ['GWANGJU · REGION GUIDE','LOCAL DIRECTORY',String(n+1).padStart(2,'0'),heroLink(label+' 업소 확인','#spots'),[heroLink(label+' 업소 목록','#spots'),heroLink(label+' 지도','/map/karaoke'+n+'/'),heroLink(label+' 탐험기','/explore/karaoke'+n+'/')]];
 if(relative==='page/room/index.html')return ['GWANGJU · ROOM GUIDE','LOCAL DIRECTORY','10',heroLink('룸소주방 업소 확인','#spots'),[heroLink('룸소주방 목록','#spots'),heroLink('룸소주방 지도','/map/room/'),heroLink('지역 기사','/bbs/region/room/')]];
 if(relative.startsWith('explore/'))return ['GWANGJU · LOCAL EXPLORER','VISITOR STORIES','11',heroLink(n?label+' 탐험기 보기':'공개 탐험기 확인',n?'#karaoke'+n+'-explore-title':relative==='explore/index.html'?'#explore-region-title':relative==='explore/archive/index.html'?'#explorerArchiveList':'/explore/archive/'),[heroLink('탐험기 지역 선택','/explore/'),heroLink('전체 공개 탐험기','/explore/archive/'),heroLink('탐험기 작성','/explore/write/')]];
 if(relative.startsWith('bbs/'))return ['GWANGJU · LOCAL GUIDE','EDITORIAL BOARD','12',heroLink('기사 목록 확인',relative.match(/^bbs\/\d+\//)?'/bbs/':'#ab09-article-list'),[heroLink('지역 기사 전체','/bbs/'),heroLink('업소 지도','/map/'),heroLink('방문 기록','/explore/')]];
 if(relative.startsWith('place/'))return ['GWANGJU · PLACE GUIDE','VENUE INFORMATION','13',heroLink('업소 정보 확인','#venue-info-title'),[heroLink('지역 업소 탐색','/'),heroLink('전체 지역 지도','/map/'),heroLink('지역 기사','/bbs/')]];
 return ['GWANGJU · SITE GUIDE','MEMBER INFORMATION','14',heroLink('홈페이지로 이동','/'),[heroLink('홈페이지','/'),heroLink('이용약관','/page/terms/'),heroLink('운영정보','/page/operator/')]];
};
const heroMarkup=(content,info,opts={})=>{
 const [eyebrow,edition,number,action,links]=info;
 // Keep the H1 content verbatim; emphasize one existing phrase only.
 content=content.replace(/(<h1\b[^>]*>)([^<]+)(<\/h1>)/i,(_all,open,caption,close)=>{
  const pipe=caption.indexOf(' | ');
  const main=pipe>=0?caption.slice(0,pipe):caption;
  const first=main.indexOf(' · '),split=first>=0?first+3:main.lastIndexOf(' ')+1;
  const emphasized=split>0&&split<main.length?main.substring(0,split)+'<em>'+main.substring(split)+'</em>':'<em>'+main+'</em>';
  return open+emphasized+(pipe>=0?'<span class="balba-h1-tail">'+caption.slice(pipe)+'</span>':'')+close;
 });
 const button=opts.noAction?'':`<div class="balba-hero__actions"><a class="balba-button balba-button--hero" href="${action.href}">${action.label} <span aria-hidden="true">↗</span></a></div>`;
 return `<div class="balba-hero__shine" aria-hidden="true"></div><div class="balba-hero__top"><span class="balba-eyebrow"><span class="balba-eyebrow__dot" aria-hidden="true"></span>${eyebrow}</span><span class="balba-hero__edition">${edition}</span></div><div class="balba-hero__main"><div class="balba-hero__copy">${content}${button}</div><div class="balba-hero__index" aria-hidden="true"><span>LOCAL<br>INFORMATION</span><strong>GJ</strong><small>${number} / BUBBLE</small></div></div><div class="balba-hero__foot" aria-label="페이지 바로가기">${links.map((l,i)=>`<a href="${l.href}"><b>0${i+1}</b> ${l.label}</a>`).join('')}</div>`;
};
const heroClass='ab09-shared-hero balba-hero';
function addHeroClass(tag){return /\bclass="/.test(tag)?tag.replace(/\bclass="([^"]*)"/,(_m,c)=>'class="'+c+' '+heroClass+'"'):tag.replace(/>$/,' class="'+heroClass+'">');}
let heroCount=0;
async function sharedHeroes(dir){
 for(const entry of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()){await sharedHeroes(file);continue;}
  if(entry.name!=='index.html')continue;
  const relative=path.relative(out,file).split(path.sep).join('/');
  if(relative.startsWith('map/')||relative.startsWith('bubble-alba/'))continue;
  let html=await fs.readFile(file,'utf8'),next=html;
  const info=heroInfo(relative);
  // Existing standalone introduction sections.
  const selector=/<section\b(?=[^>]*(?:\btitle=""|class="[^"]*(?:explorer-hero|place-profile-hero)[^"]*"))[^>]*>[\s\S]*?<\/section>/i;
  const section=next.match(selector);
  if(section&&/<h1\b/i.test(section[0])){
   next=next.replace(selector,whole=>whole.replace(/^(<section\b[^>]*>)([\s\S]*)(<\/section>)$/i,(_m,open,content,close)=>addHeroClass(open)+heroMarkup(content,info)+close));
  }else if(relative.startsWith('bbs/')){
   const list=/(<div class="bbs-wrap">\s*)(<span class="bbs-kicker">[\s\S]*?<\/span>\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*<p\b[^>]*>[\s\S]*?<\/p>)/;
   const article=/(<article class="bbs-article-card">\s*)(<div class="bbs-article-meta">[\s\S]*?<\/div>\s*<h1\b[^>]*>[\s\S]*?<\/h1>)/;
   if(list.test(next))next=next.replace(list,(_m,pre,content)=>pre+'<div class="'+heroClass+'">'+heroMarkup(content,info)+'</div>').replace('<div class="bbs-table">','<div class="bbs-table" id="ab09-article-list">');
   else if(article.test(next))next=next.replace(article,(_m,pre,content)=>pre+'<div class="'+heroClass+'">'+heroMarkup(content,info)+'</div>');
  }else if(relative.startsWith('place/')){
   const profile=/(<header class="place-profile-hero"[^>]*>)([\s\S]*?)(<\/header>)/;
   const detail=/(<header class="detail-hero"[^>]*>)([\s\S]*?)(<\/header>)/;
   if(profile.test(next))next=next.replace(profile,(_m,open,content,close)=>addHeroClass(open)+heroMarkup(content,info)+close);
   else if(detail.test(next))next=next.replace(detail,(_m,open,content,close)=>addHeroClass(open)+heroMarkup(content,info,{noAction:true})+close);
  }else if(relative.startsWith('explore/post/')){
   const post=/(<article class="explorer-post"[^>]*>\s*)(<div>[\s\S]*?<\/div>\s*<h1\b[^>]*>[\s\S]*?<\/h1>)/;
   if(post.test(next))next=next.replace(post,(_m,pre,content)=>pre+'<div class="'+heroClass+'">'+heroMarkup(content,info)+'</div>');
  }else if(relative.startsWith('explore/author/')||relative==='auth/callback/index.html'){
   next=next.replace(/(<section class="explorer-panel"[^>]*>)([\s\S]*?<h1\b[^>]*>[\s\S]*?<\/h1>[\s\S]*?)(<\/section>)/i,(_m,open,content,close)=>addHeroClass(open)+heroMarkup(content,info,{noAction:true})+close);
  }else if(/^page\/(operator|privacy|terms)\//.test(relative)){
   next=next.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/i,content=>'<div class="'+heroClass+'">'+heroMarkup(content,info,{noAction:true})+'</div>');
  }
  if(relative.startsWith('explore/post/'))next=next.replace('</head>','<script defer src="/js/ab09-post-hero-20261223.js"></script>\n</head>');
  if(next!==html){
   next=next.replace('</head>','<link rel="stylesheet" href="/css/ab09-shared-hero-20261223.css">\n</head>');
   await fs.writeFile(file,next);heroCount++;
  }
 }
}
// Posts can be refreshed by the existing authenticated reader; reapply only
// the presentation wrapper, preserving the live DOM nodes and handlers.
const dynamicPostShell='<div class="'+heroClass+'">'+heroMarkup('',heroInfo('explore/post/index.html'))+'</div>';
await fs.writeFile(path.join(out,'js/ab09-post-hero-20261223.js'),`(()=>{const shell=${JSON.stringify(dynamicPostShell)};function apply(){document.querySelectorAll('article.explorer-post').forEach(article=>{if(article.querySelector(':scope > .ab09-shared-hero'))return;const heading=article.querySelector(':scope > h1');if(!heading)return;const meta=heading.previousElementSibling;const tmp=document.createElement('template');tmp.innerHTML=shell;const panel=tmp.content.firstElementChild,copy=panel.querySelector('.balba-hero__copy');article.insertBefore(panel,meta||heading);if(meta)copy.prepend(meta);copy.insertBefore(heading,copy.querySelector('.balba-hero__actions'));const caption=heading.textContent;if(!heading.children.length){const emphasis=document.createElement('em');emphasis.textContent=caption;heading.replaceChildren(emphasis)}})}apply();new MutationObserver(apply).observe(document.querySelector('main')||document.body,{childList:true,subtree:true})})();`);
await sharedHeroes(out);
console.log('[shared-hero] Applied Bubble Alba layout to '+heroCount+' existing introduction headers');

// Owner requested the simple ivory/gold ad-placement inquiry design.
// Only the existing two recruitment placeholders are restyled; the inquiry
// destination is the site's existing "광고 신청" Telegram link.
const adStyle=String.raw`
html body .top-ad-zone .top-ad-slot[data-ad-type$="-recruit"].top-ad-slot.top-ad-slot{
 border:1px solid #cba853!important;border-radius:7px!important;background:#fbfaf6!important;
 box-shadow:0 6px 15px rgba(57,45,25,.13)!important;overflow:hidden!important
}
html body .top-ad-zone .top-ad-slot[data-ad-type$="-recruit"]:before,html body .top-ad-zone .top-ad-slot[data-ad-type$="-recruit"]:after{content:none!important;display:none!important}
html body .top-ad-zone .top-ad-slot .ab09-ad-inquiry.ab09-ad-inquiry{
 display:grid!important;grid-template-columns:auto minmax(0,1fr) auto!important;
 align-items:center!important;justify-content:initial!important;gap:clamp(10px,1.6vw,22px)!important;
 box-sizing:border-box!important;width:100%!important;height:100%!important;
 padding:12px clamp(14px,2vw,23px)!important;border:0!important;border-radius:6px!important;
 background:linear-gradient(105deg,#fff 0%,#faf9f6 72%,#f9f6eb 100%)!important;
 color:#151a20!important;text-decoration:none!important;box-shadow:none!important;isolation:isolate!important;
 font-family:Arial,"Noto Sans KR","Malgun Gothic",sans-serif!important;cursor:pointer!important;
}
html body .top-ad-zone .ab09-ad-inquiry:before,html body .top-ad-zone .ab09-ad-inquiry:after{content:none!important;display:none!important}
html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-label{display:inline-flex!important;justify-content:center!important;align-items:center!important;min-width:35px!important;padding:5px 7px!important;border:1px solid #c4a14e!important;border-radius:4px!important;background:linear-gradient(#fff0be,#dbb65c)!important;color:#181a19!important;box-shadow:inset 0 1px 0 #fff!important;font-family:Arial,sans-serif!important;font-size:12px!important;letter-spacing:.06em!important;font-weight:800!important;line-height:1!important}
html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__left{min-width:0!important;display:block!important;text-align:left!important}
html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__title{font-family:Arial,"Noto Sans KR","Malgun Gothic",sans-serif!important;color:#151a20!important;font-size:clamp(17px,1.55vw,22px)!important;line-height:1.25!important;font-weight:800!important;letter-spacing:-.04em!important;margin:0!important;white-space:normal!important}
html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__sub{font-family:Arial,"Noto Sans KR","Malgun Gothic",sans-serif!important;color:#666b73!important;font-weight:500!important;font-size:clamp(10px,.95vw,13px)!important;line-height:1.4!important;margin:5px 0 0!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-arrow{display:grid!important;place-items:center!important;flex:none!important;width:36px!important;height:36px!important;border-radius:50%!important;border:1px solid #b99a54!important;background:#191c21!important;color:white!important;font-family:Arial,sans-serif!important;font-size:22px!important;line-height:1!important;box-shadow:0 2px 5px #0003!important}
html body .top-ad-zone .ab09-ad-inquiry:focus-visible{outline:3px solid #aa8638!important;outline-offset:-3px!important}
html body .top-ad-zone .ab09-ad-inquiry:hover .ab09-ad-arrow{background:#b18a3b!important}
@media(max-width:760px){html body .top-ad-zone .top-ad-slot .ab09-ad-inquiry.ab09-ad-inquiry{padding:8px 12px!important;gap:10px!important}html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__title{font-size:15px!important}html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__sub{font-size:10px!important;margin-top:3px!important}html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-arrow{width:30px!important;height:30px!important;font-size:18px!important}}
`;
await fs.writeFile(path.join(out,'css/ab09-ad-inquiry-20261223.css'),adStyle);
const inquiryUrl='https://t.me/medic0111';
let adPageCount=0;
async function restyleAdSlots(dir){
 for(const entry of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()){await restyleAdSlots(file);continue;}
  if(!entry.name.endsWith('.html'))continue;
  const html=await fs.readFile(file,'utf8');
  let count=0;
  const next=html.replace(/<div class="top-ad-recruit top-ad-recruit--(liquor|fruit)"><div class="top-ad-recruit__left"><div class="top-ad-recruit__eyebrow">[^<]*<\/div>(<div class="top-ad-recruit__title">[^<]*<\/div><div class="top-ad-recruit__sub">[^<]*<\/div>)<\/div><div aria-hidden="true" class="top-ad-recruit__icon">[^<]*<\/div><\/div>/g,(_all,kind,copy)=>{
   count++;
   return `<a class="top-ad-recruit top-ad-recruit--${kind} ab09-ad-inquiry" href="${inquiryUrl}" target="_blank" rel="noopener noreferrer" aria-label="${kind==='liquor'?'주류회사':'과일 제휴'} 광고 문의"><span class="ab09-ad-label" aria-hidden="true">AD</span><div class="top-ad-recruit__left">${copy}</div><span class="ab09-ad-arrow" aria-hidden="true">→</span></a>`;
  });
  if(count){
   if(count!==2)throw Error('Unexpected recruitment placeholder count '+file);
   await fs.writeFile(file,next.replace('</head>','<link rel="stylesheet" href="/css/ab09-ad-inquiry-20261223.css">\n</head>'));
   adPageCount++;
  }
 }
}
await restyleAdSlots(out);
console.log('[ad-inquiry] Updated both advertisement inquiry panels on '+adPageCount+' pages');

// Owner-approved palette-only update. Recolor legacy saturated violet/pink
// theme values without changing CSS geometry, font metrics or functional
// red/green/blue states. Preserve the new Bubble Alba hero and ad references.
const themeKey='20261223-plum-champagne';
const excludedCss=new Set(['ab09-shared-hero-20261223.css','ab09-ad-inquiry-20261223.css','bubble-alba.css','map-view.css','leaflet.css']);
function rgbToHsl(r,g,b){
 r/=255;g/=255;b/=255;
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
 if(!d)return [0,0,l];
 const s=d/(1-Math.abs(2*l-1));
 let h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
 return [(h*60+360)%360,s,l];
}
function hslToRgb(h,s,l){
 const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
 const v=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
 return v.map(a=>Math.round((a+m)*255));
}
function paletteRgb(r,g,b){
 const [h,s,l]=rgbToHsl(r,g,b);
 // No recoloring company photos, map pins, grayscale, semantic red or green.
 if(h<254||h>348||s<.20||l<.13)return null;
 if(l>=.84)return hslToRgb(39,.23,Math.min(.995,l+.005));
 if(l>=.72)return hslToRgb(37,.30,.75+(l-.72)*.60);
 const hue=h<290?309:318;
 const light=l<.27?l:.255+(l-.27)*.40;
 return hslToRgb(hue,Math.min(.37,.21+s*.15),Math.max(.13,light));
}
const hex2=x=>x.toString(16).padStart(2,'0');
function mapColor(token){
 if(token[0]==='#'){
  const raw=token.slice(1),full=raw.length<=4?[...raw].map(x=>x+x).join(''):raw;
  const rgb=paletteRgb(...[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)));
  return rgb?'#'+rgb.map(hex2).join('')+full.slice(6):token;
 }
 const m=token.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(\s*,\s*(?:\d*\.?\d+))?\s*\)$/i);
 if(!m)return token;
 const rgb=paletteRgb(+m[1],+m[2],+m[3]);
 return rgb?(m[4]?'rgba(':'rgb(')+rgb.join(',')+(m[4]||'')+')':token;
}
// Keep URLs, quoted strings, comments and non-color tokens intact.
function recolorCss(css){
 return css.replace(/\/\*[\s\S]*?\*\/|url\((?:[^)'"]|"[^"]*"|'[^']*')*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[\da-f]{8}(?![\da-f\w-])|#[\da-f]{6}(?![\da-f\w-])|#[\da-f]{4}(?![\da-f\w-])|#[\da-f]{3}(?![\da-f\w-])|rgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*\d*\.?\d+)?\s*\)/gi,token=>/^#|^rgba?\(/i.test(token)?mapColor(token):token);
}
const paletteOverrides=String.raw`
:root{--ab09-plum:#3c2342;--ab09-plum-light:#593152;--ab09-champagne:#e4cba0;--ab09-ivory:#fbfaf6;--ab09-warm-ink:#302733}
html body header.site-menu-host [logo] [title],html body header.site-menu-host [logo] [data-title]{
 color:#54344f!important;background-image:linear-gradient(105deg,#493047 0%,#754e68 63%,#9a743b 100%)!important;
 background-clip:text!important;-webkit-background-clip:text!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important
}
html body header.site-menu-host [logo] svg path{fill:#75506d!important}
html body .ab09-official-map-icon,html body .site-drawer__brand-mark--official{color:#75506d!important}
html body .ab09-official-map-icon path,html body .site-drawer__brand-mark--official svg path{fill:#75506d!important}
html body .site-account-standalone__brand,html body .site-drawer__brand{color:#51344d!important}
html body.ui-unified-page > .area-wrap nav.area-list > ul > li > a,html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li > a{
 background:linear-gradient(160deg,#fff,#fbf9f4)!important;border-color:#ddd1bd!important;color:#302733!important
}
html body.ui-unified-page > .area-wrap nav.area-list > ul > li.current > a,html body.ui-unified-page > .area-wrap nav.area-list > ul > li[aria-current="page"] > a,
html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li.current > a,html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li[aria-current="page"] > a{
 background:linear-gradient(117deg,#3c2342,#593152)!important;border-color:#bfa471!important;color:#f7e7c8!important;text-shadow:none!important
}
html body .site-member-login,html body .site-menu-trigger{border-color:#ddd1bd!important;color:#51344d!important;background-color:#fffdfa!important}
html body .site-menu-trigger span{background:#51344d!important}
html body #ab09-memberbar .site-member-login,html body #ab09-memberbar a.site-member-login{color:#634764!important;border-color:#ddd1bd!important;background-color:#fffdfa!important}
html body #floating-top12-btn{background:linear-gradient(120deg,#3c2342,#593152)!important;color:#f8ead0!important;border-color:#bfa471!important;box-shadow:0 10px 26px rgba(60,35,66,.32)!important}
html body #top12-panel{background:#251c2a!important;color:#fff!important}
html body #top12-header{background:linear-gradient(180deg,rgba(228,203,160,.14),rgba(37,28,42,0))!important}
html body #top12-header .top12-title span,html body .top12-call{color:#e4cba0!important}
html body .top12-rank,html body .top12-location-btn{background:#e4cba0!important;color:#302733!important}
html body .top12-call{border-color:#c7ad7d!important}
html body .nearest-action-btn:not(.secondary){background:linear-gradient(120deg,#3c2342,#593152)!important;color:#f8ead0!important;border-color:#bfa471!important}
html body .site-drawer__link:hover,html body .site-drawer__link:focus-visible{background-color:#f4eee5!important;border-color:#cdb58b!important}
html body .global-place-search__button,html body .business-desc-card__button,html body .balba-button:not(.balba-button--hero),html body .explorer-btn:not(.danger):not(.secondary),html body #nearest-open-button{
 background:linear-gradient(125deg,#3c2342,#593152)!important;border-color:#bfa471!important;color:#f8ead0!important
}
html body .global-place-search__icon,html body .ab09-partner-card__brand{color:#75506d!important}
html body #nearest-open-button:focus-visible,html body .global-place-search__button:focus-visible,html body .area-list a:focus-visible{outline-color:#bfa471!important}
html body .balba-hero:not(.ab09-shared-hero){background-color:#291d2b!important}
`;
// A restrained cyber-luxury motion layer. Animate only decorative light and
// backgrounds, never the content, layout, map pins or input controls.
const paletteMotion=String.raw`
@property --ab09-glow-position{syntax:"<percentage>";inherits:false;initial-value:0%}
@keyframes ab09-plum-flow{0%{--ab09-glow-position:0%}50%{--ab09-glow-position:100%}100%{--ab09-glow-position:0%}}
@keyframes ab09-champagne-sweep{0%,15%{transform:translateX(-120%) skewX(-15deg);opacity:0}28%{opacity:.65}65%{transform:translateX(120%) skewX(-15deg);opacity:0}100%{transform:translateX(120%) skewX(-15deg);opacity:0}}
@keyframes ab09-edge-breathe{0%,100%{outline-color:rgba(191,164,113,.28)}50%{outline-color:rgba(229,202,153,.76)}}
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::after,
html body .balba-hero:not(.ab09-shared-hero)::after{
 content:""!important;display:block!important;position:absolute!important;inset:0!important;border:0!important;
 border-radius:inherit!important;pointer-events:none!important;z-index:-1!important;box-shadow:none!important;
 background:linear-gradient(103deg,transparent 24%,rgba(226,195,144,.05) 38%,rgba(238,204,153,.17) 49%,rgba(185,136,188,.10) 56%,transparent 72%)!important;
 animation:ab09-champagne-sweep 12s ease-in-out infinite!important
}
html body header.site-menu-host [logo] [title],html body header.site-menu-host [logo] [data-title]{
 background-size:220% 100%!important;background-position:var(--ab09-glow-position) 50%!important;animation:ab09-plum-flow 9s ease-in-out infinite!important
}
html body.ui-unified-page > .area-wrap nav.area-list > ul > li.current > a,
html body.ui-unified-page > .area-wrap nav.area-list > ul > li[aria-current="page"] > a,
html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li.current > a,
html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li[aria-current="page"] > a{
 background-image:linear-gradient(120deg,#342237 12%,#593152 40%,#815b62 50%,#593152 60%,#342237 90%)!important;
 background-size:240% 100%!important;background-position:var(--ab09-glow-position) 50%!important;animation:ab09-plum-flow 8s ease-in-out infinite!important
}
html body .global-place-search__button,html body #nearest-open-button,html body .balba-button--hero{
 background-size:220% 100%!important;transition:filter .25s ease!important
}
html body .balba-button--hero{background-image:linear-gradient(115deg,#e4cba0 15%,#f5e3ba 46%,#d3b17d 55%,#e4cba0 86%)!important;background-position:var(--ab09-glow-position) 50%!important;animation:ab09-plum-flow 8s ease-in-out infinite!important}
html body #floating-top12-btn,html body #nearest-open-button{background-image:linear-gradient(115deg,#3c2342 10%,#593152 43%,#876364 52%,#593152 62%,#3c2342 90%)!important;background-size:230% 100%!important;background-position:var(--ab09-glow-position) 50%!important;animation:ab09-plum-flow 9s ease-in-out infinite!important}
html body .global-place-search__button:hover,html body #nearest-open-button:hover,html body .business-desc-card__button:hover{filter:brightness(1.12)!important}
html body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry::after{
 content:""!important;display:block!important;position:absolute!important;inset:0!important;z-index:0!important;
 background:linear-gradient(103deg,transparent 30%,rgba(214,180,100,.12) 48%,transparent 67%)!important;
 pointer-events:none!important;animation:ab09-champagne-sweep 14s ease-in-out infinite!important
}
html body .top-ad-zone .ab09-ad-inquiry.top-ad-recruit--fruit::after{animation-delay:2s!important}
html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-label,html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-arrow{position:relative!important;z-index:1!important}
html body .info-fold-card:hover,html body .business-desc-card:hover,html body .explore-index-card:hover,
html body .balba-section:hover,html body .bbs-article-card:hover{
 outline:1px solid rgba(191,164,113,.55)!important;animation:ab09-edge-breathe 3.6s ease-in-out infinite!important
}
@media(prefers-reduced-motion:reduce){
 html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::after,html body .balba-hero:not(.ab09-shared-hero)::after,html body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry::after{animation:none!important;opacity:0!important}
 html body header.site-menu-host [logo] [title],html body header.site-menu-host [logo] [data-title],
 html body.ui-unified-page > .area-wrap nav.area-list > ul > li.current > a,html body.ui-unified-page > .area-wrap nav.area-list > ul > li[aria-current="page"] > a,
 html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li.current > a,html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li[aria-current="page"] > a,
 html body #floating-top12-btn,html body #nearest-open-button,html body .balba-button--hero,html body .info-fold-card:hover,html body .business-desc-card:hover,html body .explore-index-card:hover,html body .balba-section:hover,html body .bbs-article-card:hover{animation:none!important}
}
`;
await fs.writeFile(path.join(out,'css/ab09-plum-palette-20261223.css'),paletteOverrides+'\n'+paletteMotion);
const modifiedCss=new Set();
for(const entry of await fs.readdir(path.join(out,'css'),{withFileTypes:true})){
 if(!entry.isFile()||!entry.name.endsWith('.css')||excludedCss.has(entry.name)||entry.name==='ab09-plum-palette-20261223.css')continue;
 const file=path.join(out,'css',entry.name),css=await fs.readFile(file,'utf8'),next=recolorCss(css);
 if(next!==css){await fs.writeFile(file,next);modifiedCss.add(entry.name);}
}
let palettePages=0;
async function paletteHtml(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,ent.name);
  if(ent.isDirectory()){await paletteHtml(file);continue;}
  if(ent.name!=='index.html')continue;
  const rel=path.relative(out,file).split(path.sep).join('/');
  const html=await fs.readFile(file,'utf8');
  if(!/<\/head>/i.test(html))continue;
  let next=html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi,tag=>tag.replace(/href=(["'])([^"']+)\1/i,(_all,q,href)=>{
   const name=href.split('?')[0].split('/').pop();
   return 'href='+q+(modifiedCss.has(name)?href+(href.includes('?')?'&':'?')+'theme='+themeKey:href)+q;
  }));
  // Map-specific inline UI and map pin colours must retain their existing semantics.
  if(!rel.startsWith('map/'))next=next.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_m,open,css,close)=>open+recolorCss(css)+close);
  if(!rel.startsWith('map/'))next=next.replace('</head>','<link rel="stylesheet" href="/css/ab09-plum-palette-20261223.css">\n</head>');
  if(next!==html){await fs.writeFile(file,next);palettePages++;}
 }
}
await paletteHtml(out);
console.log('[palette] Applied coordinated plum/champagne colour only: '+modifiedCss.size+' legacy stylesheets, '+palettePages+' pages');

// Owner requested the actual Albam08 palette rather than plum. The reference's
// body #050808, surface #0c2624, line #245b56, mint #24d5b5, lime #b7ff48,
// brand #f4d77b are used here, without importing Albam08 content or layout.
const night08Key='20261223-night08';
function night08Rgb(r,g,b,kind){
 const [h,s,l]=rgbToHsl(r,g,b);
 if(kind==='shadow')return l>.78?[46,129,120]:[0,10,10];
 if(kind==='border')return l>.72?[36,91,86]:l<.28?[22,48,46]:[46,129,120];
 if(kind==='bg'){
  // Keep near-black dark; move large light surfaces into the reference's
  // dark-green range, leaving opacity and existing gradients intact.
  if(l<.13)return [5,13,13];
  if(l<.33)return [10,25,24];
  if(l<.67)return [12,38,36];
  if(l<.88)return [17,48,45];
  return [7,18,17];
 }
 if(kind==='text'){
  if(l>.85&&s<.28)return [233,243,240];
  if(h<18||h>350){if(s>.65)return l<.45?[255,132,132]:[r,g,b];}
  if(h>=30&&h<=65&&s>.26&&l>.55)return [244,215,123];
  if(h>=65&&h<=105&&s>.4&&l>.45)return [183,255,72];
  if(h>=115&&h<=240&&s>.25)return [36,213,181];
  if(h>=250&&h<=348&&s>.16)return [45,220,187];
  return l<.36?[233,243,240]:[185,200,196];
 }
 return null;
}
function night08Color(token,kind){
 if(token[0]==='#'){
  const raw=token.slice(1),full=raw.length<=4?[...raw].map(x=>x+x).join(''):raw;
  const rgb=night08Rgb(...[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)),kind);
  return rgb?'#'+rgb.map(hex2).join('')+full.slice(6):token;
 }
 const m=token.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(\s*,\s*(?:\d*\.?\d+))?\s*\)$/i);
 if(!m)return token;
 const rgb=night08Rgb(+m[1],+m[2],+m[3],kind);
 return rgb?(m[4]?'rgba(':'rgb(')+rgb.join(',')+(m[4]||'')+')':token;
}
function night08DeclarationKind(prop){
 prop=prop.toLowerCase();
 if(/^(background|background-color|background-image)$/.test(prop))return 'bg';
 if(/^(color|caret-color|-webkit-text-fill-color|text-decoration-color)$/.test(prop))return 'text';
 if(/^(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?)$/.test(prop))return 'border';
 if(/^(?:box-shadow|text-shadow)$/.test(prop))return 'shadow';
 if(prop.startsWith('--')){
  if(/(?:bg|background|surface|paper|panel|card)-?\d*$/.test(prop))return 'bg';
  if(/(?:line|border|stroke)-?\d*$/.test(prop))return 'border';
  if(/(?:ink|text|muted|accent|primary|brand|violet|pink|gold|champagne)-?\d*$/.test(prop))return 'text';
 }
 return null;
}
function night08Css(css){
 // Work only on declaration values; strings, url() and selectors stay intact.
 return css.replace(/(^|[;{])(\s*(?:--)?[\w-]+\s*:\s*)([^{};]+)(?=[;}])/g,(all,pre,decl,value)=>{
  const kind=night08DeclarationKind(decl.slice(0,decl.indexOf(':')).trim());
  if(!kind)return all;
  const tokens=/\/\*[\s\S]*?\*\/|url\((?:[^)'"]|"[^"]*"|'[^']*')*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[\da-f]{8}(?![\da-f\w-])|#[\da-f]{6}(?![\da-f\w-])|#[\da-f]{4}(?![\da-f\w-])|#[\da-f]{3}(?![\da-f\w-])|rgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*\d*\.?\d+)?\s*\)/gi;
  return pre+decl+value.replace(tokens,token=>/^#|^rgba?\(/i.test(token)?night08Color(token,kind):token);
 });
}
const night08Overrides=String.raw`
:root{color-scheme:dark;--ab09-plum:#0c2624;--ab09-plum-light:#11302d;--ab09-champagne:#24d5b5;--ab09-ivory:#071211;--ab09-warm-ink:#e9f3f0;--ba-black:#050808;--ba-champagne:#24d5b5;--ba-ink:#e9f3f0;--ba-sub:#b9c8c4;--ba-line:#245b56;--ba-surface:#071211}
html{background:#050808!important}
html body:not(.map-page):not(:has(#map-view)){
 color:#e9f3f0!important;background-color:#050808!important;
 background-image:radial-gradient(circle at 15% 20%,rgba(36,35,88,.28),transparent 32%),radial-gradient(circle at 88% 12%,rgba(99,16,31,.25),transparent 35%),linear-gradient(rgba(255,255,255,.018) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.018) 1px,transparent 1px)!important;
 background-size:auto,auto,54px 54px,54px 54px!important
}
html body.ui-unified-page{border-color:#245b56!important;box-shadow:0 10px 40px rgba(0,0,0,.45)!important}
html body header.site-menu-host,html body .site-account-standalone,html body .area-wrap{background-color:rgba(3,7,7,.86)!important;border-color:#16302e!important}
html body header.site-menu-host [logo] [title],html body header.site-menu-host [logo] [data-title]{
 color:#f4d77b!important;background-image:linear-gradient(105deg,#d8b850 0%,#fff2be 47%,#f4d77b 100%)!important;
 background-clip:text!important;-webkit-background-clip:text!important;-webkit-text-fill-color:transparent!important
}
html body header.site-menu-host [logo] svg path,html body .ab09-official-map-icon path,html body .site-drawer__brand-mark--official svg path{fill:#f4d77b!important}
html body .ab09-official-map-icon,html body .site-account-standalone__brand,html body .site-drawer__brand{color:#f4d77b!important}
html body.ui-unified-page > .area-wrap nav.area-list > ul > li > a,html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li > a{
 color:#b3bdb9!important;background:linear-gradient(145deg,#0b1716,#050808)!important;border-color:#245b56!important;
 box-shadow:inset 0 1px 1px rgba(36,213,181,.09),0 4px 0 rgba(12,38,36,.75),0 11px 19px rgba(0,0,0,.3)!important
}
html body.ui-unified-page > .area-wrap nav.area-list > ul > li.current > a,html body.ui-unified-page > .area-wrap nav.area-list > ul > li[aria-current="page"] > a,
html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li.current > a,html body:not(.detail-renew) > .area-wrap nav.area-list > ul > li[aria-current="page"] > a{
 background-image:linear-gradient(120deg,#0b1716 10%,#11302d 40%,#17514c 50%,#11302d 60%,#0b1716 90%)!important;
 background-size:240% 100%!important;background-position:var(--ab09-glow-position) 50%!important;
 border-color:#2e8178!important;color:#b7ff48!important;box-shadow:inset 0 1px 1px rgba(45,220,187,.23),0 4px 0 #0b1716,0 13px 21px rgba(0,0,0,.40)!important
}
html body #ab09-memberbar .site-member-login,html body #ab09-memberbar a.site-member-login,html body .site-menu-trigger{
 color:#dffbf5!important;background-color:#0c2624!important;border-color:#245b56!important
}
html body .site-menu-trigger span{background:#dffbf5!important}
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero,html body .balba-hero:not(.ab09-shared-hero){
 background-color:#081817!important;border-color:#1d4d48!important;outline-color:#245b56!important;
 box-shadow:inset 0 2px 1px rgba(36,213,181,.12),inset 0 -7px 15px rgba(0,0,0,.25),0 7px 0 #06100f,0 17px 22px rgba(0,0,0,.32),0 33px 44px rgba(0,0,0,.15)!important
}
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::before,html body .balba-hero:not(.ab09-shared-hero)::before{
 background:linear-gradient(120deg,#030f0f 0%,#0d161e 55%,#0c2624 100%)!important
}
html body .ab09-shared-hero .balba-hero__shine,html body .balba-hero .balba-hero__shine{
 background:radial-gradient(circle,rgba(36,213,181,.19) 0,rgba(36,91,86,.11) 40%,transparent 69%)!important
}
html body .ab09-shared-hero .balba-hero__copy h1,html body .balba-hero h1{color:#fff!important}
html body .ab09-shared-hero .balba-hero__copy h1 em,html body .balba-hero h1 em{color:#24d5b5!important}
html body .ab09-shared-hero .balba-h1-tail,html body .balba-hero .balba-h1-tail{color:#e9f3f0!important}
html body .ab09-shared-hero .balba-hero__copy p,html body .balba-hero .balba-lead{color:#b9c8c4!important}
html body .ab09-shared-hero .balba-hero__copy :is(.hero-keyline,.bbs-kicker,.explorer-eyebrow,.place-profile-eyebrow,.detail-kicker),html body .balba-hero .balba-eyebrow{color:#a8ff3c!important}
html body .balba-hero .balba-eyebrow__dot{background:#a8ff3c!important;box-shadow:0 0 0 4px rgba(168,255,60,.12)!important}
html body .balba-hero .balba-hero__edition,html body .balba-hero .balba-hero__index,html body .balba-hero .balba-hero__index small{color:#aabbb7!important}
html body .balba-hero .balba-hero__index strong{color:rgba(36,213,181,.14)!important}
html body .balba-hero .balba-hero__foot{border-color:#245b56!important}
html body .balba-hero .balba-hero__foot :is(a,span){color:#b9c8c4!important}
html body .balba-hero .balba-hero__foot b{color:#2ddcbb!important}
html body .balba-hero .hero-intro-details summary{color:#2ddcbb!important}
html body .balba-hero .balba-button--hero,html body .global-place-search__button,html body .business-desc-card__button,html body .balba-button:not(.balba-button--hero),html body .explorer-btn:not(.danger):not(.secondary),
html body #floating-top12-btn,html body #nearest-open-button,html body .detail-cta .primary{
 color:#dffbf5!important;border-color:#2e8178!important;background-color:#0c2624!important;
 background-image:linear-gradient(115deg,#0c2624 0%,#11302d 38%,#17514c 52%,#11302d 64%,#0c2624 100%)!important;
 background-size:230% 100%!important
}
html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::after,html body .balba-hero:not(.ab09-shared-hero)::after{
 background:linear-gradient(103deg,transparent 24%,rgba(36,213,181,.04) 38%,rgba(36,213,181,.18) 49%,rgba(168,255,60,.07) 56%,transparent 72%)!important
}
html body .top-ad-zone .top-ad-slot[data-ad-type$="-recruit"].top-ad-slot.top-ad-slot{background:#071211!important;border-color:#245b56!important;box-shadow:0 6px 15px rgba(0,0,0,.32)!important}
html body .top-ad-zone .top-ad-slot .ab09-ad-inquiry.ab09-ad-inquiry{background:linear-gradient(145deg,#11302d,#060f0f)!important;color:#e9f3f0!important}
html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-label{background:linear-gradient(#f4d77b,#d8b850)!important;color:#060f0f!important;border-color:#d8b850!important;box-shadow:none!important}
html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__title{color:#e9f3f0!important}
html body .top-ad-zone .ab09-ad-inquiry .top-ad-recruit__sub{color:#aabbb7!important}
html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-arrow{background:#0c2624!important;color:#24d5b5!important;border-color:#2e8178!important}
html body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry::after{background:linear-gradient(103deg,transparent 30%,rgba(36,213,181,.14) 48%,transparent 67%)!important}
html body .site-drawer__link:hover,html body .site-drawer__link:focus-visible{background-color:#11302d!important;border-color:#2e8178!important}
html body .global-place-search__icon,html body .ab09-partner-card__brand{color:#2ddcbb!important}
html body #top12-panel{background:#060f0f!important;color:#e9f3f0!important}
html body #top12-header{background:linear-gradient(180deg,rgba(36,213,181,.15),rgba(6,15,15,0))!important}
html body #top12-header .top12-title span,html body .top12-call{color:#24d5b5!important}
html body .top12-rank,html body .top12-location-btn{background:#24d5b5!important;color:#050808!important}
html body .top12-call{border-color:#245b56!important}
html body .nearest-action-btn:not(.secondary){background:#0c2624!important;color:#dffbf5!important;border-color:#2e8178!important}
html body :is(.info-fold-card,.global-place-search,.business-desc-card,.ab09-index-intro-card,.ab09-partner-card,.partner-contact-card,.info-map-card,.balba-section,.balba-sidecard,.balba-item,.balba-home-promo,.explore-index-card,.explorer-card,.explorer-panel,.bbs-article-card,.bbs-intent-hub,.bbs-table,.detail-info-card,.detail-section,.detail-titlebar){
 color:#e9f3f0!important;background-color:#071211!important;border-color:#245b56!important;
 background-image:linear-gradient(145deg,rgba(17,48,45,.92),rgba(6,15,15,.96))!important
}
html body :is(.info-fold-card,.business-desc-card,.ab09-index-intro-card,.ab09-partner-card,.balba-section,.balba-sidecard,.explorer-panel,.bbs-article-card,.detail-section) :is(h2,h3,strong){color:#e9f3f0!important}
html body :is(.info-fold-card,.business-desc-card,.ab09-index-intro-card,.ab09-partner-card,.balba-section,.balba-sidecard,.explorer-panel,.bbs-article-card,.detail-section) p{color:#b9c8c4!important}
html body :is(.global-place-search__input,.bbs-search,.explorer-input,.balba-input,.balba-textarea,.balba-select){background:#071211!important;color:#e9f3f0!important;border-color:#245b56!important}
html body :is(.global-place-search__input,.bbs-search,.explorer-input,.balba-input,.balba-textarea)::placeholder{color:#aabbb7!important}
html body section[list] ul:not(.rotating-list-container){background-color:#071211!important;border-color:#245b56!important}
html body section[list] ul.rotating-list-container{background-color:#071211!important;border-color:#245b56!important}
html body section[list] h2,html body section[list] h3,html body section[list] h3 a{color:#e9f3f0!important}
html body .global-place-search__button:focus-visible,html body #nearest-open-button:focus-visible,html body .area-list a:focus-visible{outline-color:#b7ff48!important}
html body:not(.detail-renew)>header.site-menu-host .site-menu-trigger>span,html body.ui-unified-page>header.site-menu-host .site-menu-trigger>span,html body header.site-menu-host .site-menu-trigger span{background:#dffbf5!important}
html body[data-current-page="index"] main section[list]>div[wrapper]>ul.rotating-list-container[data-region-preview]>li.rotating-list-heading[empty] h3 a,html body .rotating-list-heading h3 a,html body .index-partner-contact-card__title,html body .bbs-intent-hub h2{
 color:#2ddcbb!important;-webkit-text-fill-color:#2ddcbb!important;background-image:none!important
}
html body .ab09-partner-card__media img{filter:grayscale(1) sepia(1) saturate(2.2) brightness(1.5) drop-shadow(0 8px 12px rgba(36,213,181,.12))!important}
html body .bbs-cat,html body .bbs-count,html body .bbs-row .bbs-cat{
 background:#0c2624!important;color:#b7ff48!important;-webkit-text-fill-color:#b7ff48!important;border-color:#245b56!important
}
@keyframes ab09-edge-breathe{0%,100%{outline-color:rgba(36,91,86,.28)}50%{outline-color:rgba(36,213,181,.76)}}
`;
const nightChanged=new Set();
for(const ent of await fs.readdir(path.join(out,'css'),{withFileTypes:true})){
 if(!ent.isFile()||!ent.name.endsWith('.css')||['map-view.css','leaflet.css'].includes(ent.name))continue;
 const file=path.join(out,'css',ent.name),css=await fs.readFile(file,'utf8'),next=night08Css(css);
 if(next!==css){await fs.writeFile(file,next);nightChanged.add(ent.name)}
}
await fs.writeFile(path.join(out,'css/ab09-night08-20261223.css'),night08Overrides);
async function night08Html(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const f=path.join(dir,ent.name);
  if(ent.isDirectory()){await night08Html(f);continue;}
  if(ent.name!=='index.html')continue;
  const rel=path.relative(out,f).split(path.sep).join('/');
  const h=await fs.readFile(f,'utf8');
  if(!/<\/head>/i.test(h))continue;
  let next=h.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi,tag=>tag.replace(/href=(["'])([^"']+)\1/i,(_all,q,href)=>{
   const name=href.split('?')[0].split('/').pop();
   return 'href='+q+(nightChanged.has(name)?href+(href.includes('?')?'&':'?')+'night='+night08Key:href)+q;
  }));
  if(!rel.startsWith('map/')){
   next=next.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_m,open,css,close)=>open+night08Css(css)+close);
   next=next.replace('</head>','<link rel="stylesheet" href="/css/ab09-night08-20261223.css">\n</head>');
  }
  if(next!==h)await fs.writeFile(f,next);
 }
}
await night08Html(out);
console.log('[night08] Preserved layouts and site content; reference dark jade/teal color theme applied');

// Owner requested unmistakable flowing light on the whole UI, including
// inactive buttons. The animation is paint-only, preserves the 08 palette,
// only animates nearby visible components and never intercepts clicks.
const flowCss=String.raw`
/* Regional intent chips use the same dark teal control treatment. */
html body.ui-unified-page .ab09-region-intent{
 background:linear-gradient(145deg,#11302d,#060f0f)!important;border-color:#245b56!important;color:#e9f3f0!important
}
html body.ui-unified-page .ab09-region-intent h2{color:#2ddcbb!important;-webkit-text-fill-color:#2ddcbb!important}
html body.ui-unified-page .ab09-region-intent .ab09-region-intent__links a{
 background:#0c2624!important;color:#dffbf5!important;-webkit-text-fill-color:#dffbf5!important;border-color:#2e8178!important;box-shadow:none!important
}
html body.ui-unified-page .ab09-region-intent .ab09-region-intent__links a:hover,html body.ui-unified-page .ab09-region-intent .ab09-region-intent__links a:focus-visible{
 color:#b7ff48!important;-webkit-text-fill-color:#b7ff48!important;border-color:#24d5b5!important
}
/* Dimmer navigation glow and bevelled, non-moving button geometry. */
html body .ab09-flow-control:not(#ab09-flow-skip){
 box-shadow:inset 0 1px 1px rgba(210,255,245,.23),inset 0 -3px 7px rgba(0,0,0,.32),0 3px 0 rgba(3,13,12,.9),0 6px 11px rgba(0,0,0,.28)!important
}
html body .ab09-flow-control:active:not(#ab09-flow-skip){
 box-shadow:inset 0 2px 5px rgba(0,0,0,.35),inset 0 1px 1px rgba(210,255,245,.12),0 1px 0 rgba(3,13,12,.9)!important
}
/* Readable text on dark rotated/animated controls, including older
   detail-page and article buttons that used the former purple variable. */
html body .bbs-breadcrumb a,html body .bbs-related-links a,html body.detail-renew .seo-breadcrumb a,html body.detail-renew .detail-sticky-call a,
html body .bbs-related-links a:visited,html body.detail-renew .detail-sticky-call a:visited{
 color:#dffbf5!important;-webkit-text-fill-color:#dffbf5!important;text-shadow:none!important
}
html body .bbs-related-links a,html body.detail-renew .detail-sticky-call a:last-child{
 background:#0c2624!important;border-color:#2e8178!important
}
html body .bbs-breadcrumb a,html body.detail-renew .seo-breadcrumb a{color:#2ddcbb!important;-webkit-text-fill-color:#2ddcbb!important}
html body .ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip):not(.danger):not([disabled]),
html body .ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip) :is(span,strong,b,small,em):not(.ab09-ad-label){
 color:#edfff9!important;-webkit-text-fill-color:#edfff9!important;text-shadow:0 1px 2px rgba(0,0,0,.28)!important
}
html body .area-wrap .area-list li.current a.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip),
html body .area-wrap .area-list li[aria-current="page"] a.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip){
 color:#b7ff48!important;-webkit-text-fill-color:#b7ff48!important
}
html body .ab09-region-intent .ab09-region-intent__links a.ab09-flow-control.ab09-flow-live:hover:not(#ab09-flow-skip){
 color:#b7ff48!important;-webkit-text-fill-color:#b7ff48!important
}
/* Intentional light gold AD badges and yellow map warning keep dark ink. */
html body .ab09-ad-label{color:#060f0f!important;-webkit-text-fill-color:#060f0f!important;text-shadow:none!important}
html body .map-tile-retry{color:#211b00!important;-webkit-text-fill-color:#211b00!important}
@property --ab09-flow-pos {syntax:"<percentage>";inherits:false;initial-value:0%}
@property --ab09-orbit-angle {syntax:"<angle>";inherits:false;initial-value:0deg}
@property --ab09-frame-angle {syntax:"<angle>";inherits:true;initial-value:0deg}
@property --ab09-frame-step {syntax:"<length>";inherits:false;initial-value:0px}
@keyframes ab09-flow-slide{0%{--ab09-flow-pos:0%}100%{--ab09-flow-pos:100%}}
@keyframes ab09-flow-orbit{to{--ab09-orbit-angle:360deg}}
@keyframes ab09-frame-orbit{to{--ab09-frame-angle:360deg}}
@keyframes ab09-shell-stream{to{--ab09-frame-step:520px}}
@keyframes ab09-flow-gleam{0%,100%{outline-color:rgba(36,213,181,.18)}50%{outline-color:rgba(36,213,181,.83)}}
@keyframes ab09-hero-beam{0%{transform:translateX(-105%) skewX(-18deg);opacity:.10}30%{opacity:.80}65%{transform:translateX(105%) skewX(-18deg);opacity:.62}100%{transform:translateX(105%) skewX(-18deg);opacity:0}}
@media(prefers-reduced-motion:no-preference){
 /* An actual bright moving reflection in every introduction/hero. */
 html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::after,html body .balba-hero:not(.ab09-shared-hero)::after{
  background:linear-gradient(105deg,transparent 15%,rgba(36,213,181,.035) 30%,rgba(36,213,181,.10) 39%,rgba(36,213,181,.28) 48%,rgba(183,255,72,.18) 51%,rgba(36,213,181,.12) 57%,transparent 72%)!important;
  animation:ab09-hero-beam 7.2s linear infinite!important
 }
 html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero.ab09-flow-live,html body .balba-hero.ab09-flow-live{
  animation:ab09-flow-gleam 4.6s ease-in-out infinite!important
 }
 /* The outer chrome now has a thin rotating line, not a solid overlay. */
 @supports ((mask-composite:exclude) or (-webkit-mask-composite:xor)){
  /* Regular pages intentionally hide the fixed viewport frame; animate
     their original full-document shell instead of creating a second border. */
  html body.ui-unified-page::before{animation:ab09-shell-stream 5s linear infinite!important}
  html body.ui-unified-page::before{
   border-color:transparent!important;box-shadow:none!important;padding:2px!important;box-sizing:border-box!important;
   background:linear-gradient(180deg,#245b56 0%,#245b56 23%,#24d5b5 37%,#b7ff48 48%,#24d5b5 59%,#245b56 77%,#245b56 100%)!important;
   background-size:100% 520px!important;background-repeat:repeat-y!important;background-position:0 var(--ab09-frame-step)!important;
   -webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0)!important;-webkit-mask-composite:xor!important;
   mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0)!important;mask-composite:exclude!important;pointer-events:none!important
  }
  html body #bubble-viewport-frame{animation:ab09-frame-orbit 8s linear infinite!important}
  html body #bubble-viewport-frame::after{
   border-color:transparent!important;padding:2px!important;box-sizing:border-box!important;
   background:conic-gradient(from var(--ab09-frame-angle),#16302e 0deg,#245b56 215deg,#24d5b5 275deg,#b7ff48 300deg,#24d5b5 325deg,#16302e 360deg)!important;
   -webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0)!important;
   -webkit-mask-composite:xor!important;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0)!important;mask-composite:exclude!important;
   animation:none!important;pointer-events:none!important
  }
 }
 /* Light travels diagonally across each visible button and link. The
    existing text, border thickness, shape and click targets do not move. */
 html body .ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip){
  background-image:linear-gradient(116deg,#0b1b1a 0%,#0c2624 22%,#17514c 39%,#17564e 48%,#1b655c 52%,#17514c 57%,#0c2624 75%,#0b1b1a 100%)!important;
  background-size:320% 100%!important;background-position:var(--ab09-flow-pos) 50%!important;background-repeat:no-repeat!important;
  border-color:#2e8178!important;outline-color:rgba(36,213,181,.45)!important;
  animation:ab09-flow-slide 4.8s linear infinite alternate!important;
  animation-delay:var(--ab09-flow-delay,0s)!important
 }
 html body .ab09-flow-control.ab09-flow-live:is(.site-drawer__link,.directory-map-pin,.bbs-pagination a,.site-drawer__tab):not(#ab09-flow-skip){
  background-image:linear-gradient(116deg,#060f0f,#0c2624 35%,#17514c 50%,#0c2624 65%,#060f0f)!important
 }
 html body .area-wrap .area-list li>a.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip){
  background-image:linear-gradient(116deg,#091918 0%,#0c2421 28%,#10302d 43%,#1a4942 51%,#10302d 60%,#0c2421 73%,#091918 100%)!important;
  border-color:#245b56!important
 }
 html body .area-wrap .area-list li.current a.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip),
 html body .area-wrap .area-list li[aria-current="page"] a.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip){
  color:#b7ff48!important;background-image:linear-gradient(116deg,#091918 0%,#102c29 25%,#17413b 40%,#20554a 50%,#17413b 60%,#102c29 75%,#091918 100%)!important
 }
 /* Border light revolves around cards. Their existing dark fill is
    preserved, and photos / slider rails are not modified. */
 html body .ab09-flow-card.ab09-flow-live:not(#ab09-flow-skip):not(.ab09-shared-hero):not(.balba-hero):not(.top-ad-slot){
  background:linear-gradient(145deg,#0e2522,#060f0f) padding-box,
   conic-gradient(from var(--ab09-orbit-angle),#245b56 0deg,#245b56 235deg,#24d5b5 282deg,#b7ff48 302deg,#24d5b5 325deg,#245b56 360deg) border-box!important;
  border-color:transparent!important;outline:1px solid rgba(36,213,181,.22)!important;
  animation:ab09-flow-orbit 9s linear infinite,ab09-flow-gleam 5s ease-in-out infinite!important;
  animation-delay:var(--ab09-flow-delay,0s)!important
 }
 /* Ad light moves through the entire panel rather than only its arrow. */
 html body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry::after{
  background:linear-gradient(105deg,transparent 20%,rgba(36,213,181,.10) 37%,rgba(36,213,181,.29) 48%,rgba(183,255,72,.11) 51%,transparent 73%)!important;
  animation:ab09-hero-beam 6.7s linear infinite!important
 }
 html body .top-ad-zone .ab09-ad-inquiry.top-ad-recruit--fruit::after{animation-delay:-3.1s!important}
 html body .top-ad-zone .ab09-ad-inquiry .ab09-ad-arrow.ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip){
  border-color:#24d5b5!important;color:#dffbf5!important
 }
 html body .ab09-flow-control.ab09-flow-live:hover:not(#ab09-flow-skip){filter:brightness(1.12)!important}
}
@media(prefers-reduced-motion:reduce){
 html body.ui-unified-page,html body .ab09-flow-control,html body .ab09-flow-card,html body #bubble-viewport-frame,html body #bubble-viewport-frame::after{
  animation:none!important
 }
}
`;
const flowJs=String.raw`(()=>{
 "use strict";
 const mq=matchMedia("(prefers-reduced-motion: reduce)");
 const isMap=location.pathname.startsWith("/map/");
 const controls=isMap
  ? "#top button, #top a, #panel button:not(.place-item), #panel a[role=button], .map-personal-toolbar button, .map-list-toggle, #zoom button, .leaflet-control-zoom a, .pop-actions a, .pop-actions button"
  : "button:not([disabled]):not(.danger):not([aria-disabled='true']), input[type=button]:not([disabled]), input[type=submit]:not([disabled]), a[role=button], a[class*=btn], a[class*=button], a[class*=__cta], a[class*=__action], .area-list li > a, .site-member-login, .site-drawer__link, .global-place-search__button, .balba-button, .business-desc-card__button, .directory-map-pin, .explorer-btn:not(.danger), .detail-btn, .bbs-pagination a, .bbs-intent-links a, .ab09-region-intent__links a, .bbs-related-links a, .detail-sticky-call a, .ab09-ad-arrow, .balba-home-promo__button, .ab09-partner-card__button, .index-partner-contact-card__button, summary";
 const cards=isMap?"":".ab09-shared-hero,.balba-hero,.rotating-list-container,section[list]>div[wrapper]>ul,.business-desc-card,.ab09-index-intro-card,.info-fold-card,.info-map-card,.ab09-partner-card,.partner-contact-card,.explore-index-card,.explorer-card,.explorer-panel,.bbs-table,.bbs-article-card,.balba-section,.balba-sidecard,.balba-item,.detail-info-card,.detail-section,.top12-item,.nearest-card";
 const candidates=controls+(cards?","+cards:"");
 const tracked=new WeakSet();
 const passiveTracked=new WeakSet();
 const passiveSelector="header.site-menu-host,.balba-hero,.ab09-ad-inquiry,.top-ad-zone,.global-place-search,.explorer-preview,.map-preview-card,.balba-home-promo,.map-personal-toolbar,.info-fold-card,.explore-index-card,.business-desc-card,.balba-hero__foot a,.footer-sns-icons a,.map-preview-card__cta,.nearest-call,.top12-call,.place-thumb-link";
 const passiveObserver="IntersectionObserver" in window?new IntersectionObserver(entries=>{
   for(const entry of entries)entry.target.classList.toggle("ab09-fx-visible",entry.isIntersecting&&!mq.matches);
 },{rootMargin:"32px 0px",threshold:0}):null;
 document.documentElement.classList.add("ab09-motion-pending");
 function readyMotion(){
   requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>{
     document.documentElement.classList.remove("ab09-motion-pending");
   },180)));
 }
 function addPassive(node){
   if(!(node instanceof Element)||passiveTracked.has(node)||!node.matches(passiveSelector))return;
   passiveTracked.add(node);
   if(passiveObserver)passiveObserver.observe(node);
   else if(!mq.matches)node.classList.add("ab09-fx-visible");
 }
 let offset=0;
 const observer="IntersectionObserver" in window?new IntersectionObserver(entries=>{
   for(const entry of entries)entry.target.classList.toggle("ab09-flow-live",entry.isIntersecting&&!mq.matches);
 },{rootMargin:"32px 0px",threshold:0}):null;
 function add(node){
   if(!(node instanceof Element)||tracked.has(node)||!node.matches(candidates))return;
   if(node.closest(".leaflet-marker-pane,.leaflet-popup-pane")&&!node.matches(".pop-actions a,.pop-actions button"))return;
   if(node.matches("[disabled],[aria-disabled='true'],.danger,.explorer-btn.danger"))return;
   tracked.add(node);
   const isCard=!!cards&&node.matches(cards);
   node.classList.add(isCard?"ab09-flow-card":"ab09-flow-control");
   node.style.setProperty("--ab09-flow-delay",(-((offset++%12)*.37)).toFixed(2)+"s");
   if(observer)observer.observe(node);
   else if(!mq.matches)node.classList.add("ab09-flow-live");
 }
 function scan(node){
   if(!(node instanceof Element))return;
   add(node);node.querySelectorAll(candidates).forEach(add);
   addPassive(node);node.querySelectorAll(passiveSelector).forEach(addPassive);
 }
 function start(){
   scan(document.body);
   readyMotion();
   const pending=new Set();let frame=0;
   const changes=new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)if(node instanceof Element)pending.add(node);
    if(!pending.size||frame)return;
    frame=requestAnimationFrame(()=>{
     frame=0;const roots=new Set(pending);pending.clear();
     for(const node of roots){
      if(!node.isConnected)continue;
      let ancestor=node.parentElement,covered=false;
      while(ancestor){if(roots.has(ancestor)){covered=true;break}ancestor=ancestor.parentElement}
      if(!covered)scan(node);
     }
    });
   });
   changes.observe(document.body,{childList:true,subtree:true});
   mq.addEventListener?.("change",()=>document.querySelectorAll(".ab09-flow-control,.ab09-flow-card").forEach(e=>{
     if(mq.matches)e.classList.remove("ab09-flow-live");
     else if(observer){observer.unobserve(e);observer.observe(e)}
     else e.classList.add("ab09-flow-live");
   }));
   mq.addEventListener?.("change",()=>document.querySelectorAll(passiveSelector).forEach(e=>{
     if(mq.matches)e.classList.remove("ab09-fx-visible");
     else if(passiveObserver){passiveObserver.unobserve(e);passiveObserver.observe(e)}
     else e.classList.add("ab09-fx-visible");
   }));
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();`;
// Package the highlights with the existing observer's stylesheet. Keep one
// request per asset and give changed CSS a fresh browser cache key.
const {createHash}=await import('node:crypto');
const motionPerformanceCss=String.raw`
/* Limit paint work to the current viewport. Keep the visible satin sweep
   and perimeter reflection, but don't run two full-face washes together. */
@media(prefers-reduced-motion:no-preference) {
  html body .ab09-flow-control.ab09-flow-live:not(#ab09-flow-skip):not(summary,input,.site-menu-trigger) {
    animation:none!important;background-position:50% 50%!important;
  }
  html body .ab09-flow-control.ab09-flow-live:is(summary,input,.site-menu-trigger):not(#ab09-flow-skip) {
    animation-timing-function:steps(108,end)!important;
  }
  html body.ui-unified-page::before {animation-timing-function:steps(100,end)!important}
  html body #bubble-viewport-frame {animation-timing-function:steps(160,end)!important}
  html body .ab09-flow-card.ab09-flow-live:not(#ab09-flow-skip):not(.ab09-shared-hero):not(.balba-hero):not(.top-ad-slot) {
    animation-timing-function:steps(200,end),ease-in-out!important;
  }
  /* Pause out-of-view decorations; observer resumes them on scrolling. */
  html body :is(.ab09-flow-control,.ab09-flow-card):not(.ab09-flow-live):not(#ab09-flow-skip) {
    animation-play-state:paused!important;
  }
  html body header.site-menu-host:not(.ab09-fx-visible)::after,
  html body header.site-menu-host:not(.ab09-fx-visible) [logo] :is([title],[data-title]),
  html body .balba-hero:not(.ab09-fx-visible)::after,
  html body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero:not(.ab09-fx-visible)::after,
  html body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry:not(.ab09-fx-visible)::after,
  html body .balba-hero:not(.ab09-fx-visible) .balba-hero__shine::before,
  html body .balba-hero:not(.ab09-fx-visible) .balba-hero__shine::after,
  html body .balba-hero:not(.ab09-fx-visible) .balba-eyebrow__dot::before,
  html body .balba-hero:not(.ab09-fx-visible) .balba-hero__index strong,
  html body .balba-hero:not(.ab09-fx-visible) .balba-hero__foot::before,
  html body .ab09-ad-inquiry:not(.ab09-fx-visible)::after,
  html body .ab09-ad-inquiry:not(.ab09-fx-visible) .ab09-ad-label::before,
  html body :is(.global-place-search,.explorer-preview,.map-preview-card,.balba-home-promo,.map-personal-toolbar,.info-fold-card,.explore-index-card,.business-desc-card,.balba-hero__foot a,.footer-sns-icons a,.map-preview-card__cta,.nearest-call,.top12-call,.place-thumb-link):not(.ab09-fx-visible)::after {
    animation-play-state:paused!important;
  }
  /* The first paint and input handlers settle before decorative motion
     begins. The original button surfaces and labels are visible from frame one. */
  html.ab09-motion-pending body.ui-unified-page::before,
  html.ab09-motion-pending body .ab09-shared-hero.ab09-shared-hero.ab09-shared-hero::after,
  html.ab09-motion-pending body .top-ad-zone .ab09-ad-inquiry.ab09-ad-inquiry::after,
  html.ab09-motion-pending body #bubble-viewport-frame,
  html.ab09-motion-pending body :is(.ab09-flow-control,.ab09-flow-card,.balba-hero__shine,.balba-hero__index strong,.site-menu-host [logo] [title],.site-menu-host [logo] [data-title]),
  html.ab09-motion-pending body :is(.ab09-flow-control,.ab09-flow-card,.balba-hero__shine,.balba-eyebrow__dot,.balba-hero__foot,.ab09-ad-inquiry,.ab09-ad-label,.site-menu-host,.global-place-search,.explorer-preview,.map-preview-card,.balba-home-promo,.map-personal-toolbar)::before,
  html.ab09-motion-pending body :is(.ab09-flow-control,.ab09-flow-card,.balba-hero__shine,.balba-eyebrow__dot,.balba-hero__foot,.ab09-ad-inquiry,.ab09-ad-label,.site-menu-host,.global-place-search,.explorer-preview,.map-preview-card,.balba-home-promo,.map-personal-toolbar)::after {
    animation-play-state:paused!important;
  }
}
`;
const lightSheet=flowCss+'\n'+await fs.readFile(path.join(root,'scripts/jade-light.css'),'utf8')+'\n'+motionPerformanceCss;
const lightKey=createHash('sha256').update(lightSheet).digest('hex').slice(0,12);
await fs.writeFile(path.join(out,'css/ab09-cyber-flow-20261223.css'),lightSheet);
await fs.writeFile(path.join(out,'js/ab09-cyber-flow-20261223.js'),flowJs);
let flowCount=0;
async function flowHtml(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const f=path.join(dir,ent.name);
  if(ent.isDirectory()){await flowHtml(f);continue;}
  if(ent.name!=='index.html')continue;
  const h=await fs.readFile(f,'utf8');if(!/<\/head>/i.test(h))continue;
  const next=h.replace('</head>','<link rel="stylesheet" href="/css/ab09-cyber-flow-20261223.css?v='+lightKey+'"><script defer src="/js/ab09-cyber-flow-20261223.js?v=20261223-0835-motion-perf"></script>\n</head>');
  if(next!==h){await fs.writeFile(f,next);flowCount++;}
 }
}
await flowHtml(out);
console.log('[cyber-flow] Visible control and card light motion on '+flowCount+' pages with reduced-motion and viewport guards');

// Owner-approved concise visitor-oriented browser/search titles, 23 December.
// Keep page headings, bodies, structured entities, links and index policy intact.
// Existing generated article titles remain tied to their actual content.
const siteBrand='광주버블여지도';
const titleDate='2026-12-23';
const visitorRegionNames=['상무지구','광천동','신안동','용봉동','첨단지구','목포','광주 동구','광주 남구'];
const titleOverrides={
 'index.html':'광주 노래방·가라오케·유흥주점·룸빵 지역별 안내 지도',
 'page/room/index.html':'광주 룸소주방·파티룸 지역별 안내 지도',
 'map/index.html':'광주 노래방·가라오케 업소 위치 지도',
 'map/room/index.html':'광주 룸소주방·파티룸 위치 지도',
 'explore/index.html':'광주·목포 노래방·가라오케 방문 탐험기',
 'explore/archive/index.html':'광주·목포 노래방·가라오케 전체 탐험기',
 'bbs/index.html':'광주 노래방·가라오케 소식과 이용 안내',
 'bbs/region/room/index.html':'광주 룸소주방·파티룸 이용 안내 기사',
 'bubble-alba/index.html':'광주 버블알바·노래방알바 모집 및 근무 안내',
 'page/terms/index.html':'이용약관',
 'page/privacy/index.html':'개인정보처리방침',
 'page/operator/index.html':'사이트 운영정보',
 'bbs/001/index.html':'광주 노래방 지역별 가격·후기·예약 안내',
 'bbs/002/index.html':'상무지구 노래방 치평동 이동·예약 안내',
 'bbs/004/index.html':'광주 노래방 위치·인원·이용시간 확인 안내',
 'bbs/006/index.html':'상무지구 노래방 위치·인원·예상비용 안내',
 'bbs/008/index.html':'광주 가라오케 위치·인원·이용시간 안내',
 'bbs/010/index.html':'상무지구 노래방 방문 전 확인할 정보',
 'bbs/013/index.html':'광주 가라오케 예상비용·예약 확인 안내',
 'bbs/020/index.html':'신안동 노래방 위치·이용조건 안내',
 'bbs/023/index.html':'상무지구 룸카페 위치·이용조건 안내',
 'bbs/027/index.html':'상무지구 가라오케 위치·이용조건 안내',
};
visitorRegionNames.forEach((region,i)=>{
 const key='karaoke'+(i+1);
 titleOverrides['page/'+key+'/index.html']=region+' 노래방·가라오케 지역 안내 지도';
 titleOverrides['map/'+key+'/index.html']=region+' 노래방·가라오케 업소 위치 찾기';
 titleOverrides['explore/'+key+'/index.html']=region+' 노래방·가라오케 방문 탐험기';
 titleOverrides['bbs/region/'+key+'/index.html']=region+' 노래방·가라오케 이용 안내 기사';
});
for(let i=2;i<=7;i++)titleOverrides['bbs/page'+i+'/index.html']='광주 노래방·가라오케 이용 안내 기사 '+i+'페이지';
// Homepage description explicitly requested by the owner on 2 January.
const homeVisitorDescription='광주버블여지도(albam09.com)는 광주·목포의 노래방, 가라오케, 유흥주점과 룸빵 관련 업소 정보를 지역별 지도로 안내합니다. 업소 위치와 문의처, 지역 기사와 탐험기를 확인하세요.';
const changedSearchTitles=new Set();
async function applyVisitorTitles(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,ent.name);
  if(ent.isDirectory()){await applyVisitorTitles(file);continue;}
  if(ent.name!=='index.html')continue;
  const relative=path.relative(out,file).split(path.sep).join('/');
  const content=await fs.readFile(file,'utf8');
  const match=content.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  if(!match)continue;
  let nextTitle=titleOverrides[relative];
  if(nextTitle===undefined && /^place\//.test(relative)){
   // Preserve the venue's actual name and location label; avoid multiple bars.
   nextTitle=match[1].replace(/\s*\|\s*광주버블여지도\s*$/,'').replace(/\s*\|\s*/g,' · ');
  }else if(nextTitle===undefined && /^bbs\/\d+\/index\.html$/.test(relative)){
   // A single brand separator. Keep the article's specific topic and subtitle.
   nextTitle=match[1].replace(/\s*\|\s*광주버블여지도\s*$/,'').replace(/\s*｜\s*/g,' — ');
  }
  if(nextTitle===undefined)continue; // Account/redirect and user-authored titles are not rewritten.
  const title=nextTitle+' | '+siteBrand;
  if(title===match[1]&&relative!=='index.html')continue;
  let next=content.replace(match[0],()=>'<title>'+title+'</title>');
  const counts={'og:title':0,'twitter:title':0};
  next=next.replace(/<meta\b[^>]*>/gi,tag=>{
   const kind=tag.match(/\b(?:property|name)\s*=\s*["'](og:title|twitter:title)["']/i)?.[1]?.toLowerCase();
   if(!kind)return tag;
   counts[kind]++;
   return tag.replace(/\bcontent\s*=\s*(["'])[\s\S]*?\1/i,(_all,q)=>'content='+q+title.replace(/"/g,'&quot;').replace(/'/g,'&#39;')+q);
  });
  if(counts['og:title']!==1||counts['twitter:title']!==1)throw new Error('[visitor-titles] Missing social title: '+relative);
  if(relative==='index.html'){
   const descriptions={'description':0,'og:description':0,'twitter:description':0};
   next=next.replace(/<meta\b[^>]*>/gi,tag=>{
    const kind=tag.match(/\b(?:property|name)\s*=\s*["'](description|og:description|twitter:description)["']/i)?.[1]?.toLowerCase();
    if(!kind)return tag;
    descriptions[kind]++;
    return tag.replace(/\bcontent\s*=\s*(["'])[\s\S]*?\1/i,(_all,q)=>'content='+q+htmlEscape(homeVisitorDescription)+q);
   });
   if(Object.values(descriptions).some(n=>n!==1))throw new Error('[visitor-titles] Missing homepage meta description');
  }
  await fs.writeFile(file,next);
  changedSearchTitles.add('https://albam09.com/'+relative.replace(/index\.html$/,''));
 }
}
await applyVisitorTitles(out);
const titleSitemap=await fs.readFile(sitemapPath,'utf8');
await fs.writeFile(sitemapPath,titleSitemap.replace(/<url>[\s\S]*?<\/url>/g,entry=>{
 const url=entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
 if(!changedSearchTitles.has(url))return entry;
 return entry.replace(/<lastmod>([^<]+)<\/lastmod>/,(_tag,old)=>'<lastmod>'+(Date.parse(old)>Date.parse(url==='https://albam09.com/'?'2027-01-02':titleDate)?old:(url==='https://albam09.com/'?'2027-01-02':titleDate))+'</lastmod>');
}));
console.log('[visitor-titles] updated '+changedSearchTitles.size+' browser/search/social titles; unchanged routes and index policy');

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
