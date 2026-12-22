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
