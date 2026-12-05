import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=(n)=>fs.readFileSync(path.join(root,n),'utf8');
const must=(v,msg)=>{if(!v)throw new Error('[release-check] '+msg);};
const present=(p)=>fs.existsSync(path.join(root,p));
for(const p of ['index.html','sitemap.xml','robots.txt','_redirects','netlify.toml','llms.txt','data/geo-catalog.json','data/geo-catalog.txt','bubble-alba/index.html','js/bubble-alba.js','js/realtime09-config.js','js/realtime09-app.js','scripts/build-site.mjs','js/inline-media.js','explore/post/index.html','explore/archive/index.html'])must(present(p),'required source missing: '+p);
const sitemap=read('sitemap.xml');
const redirects=read('_redirects');
const llms=read('llms.txt');
const geo=read('data/geo-catalog.txt');
const structured=JSON.parse(read('data/geo-catalog.json'));
const locs=[...sitemap.matchAll(/<loc>(https:\/\/albam09\.com\/page\/karaoke\d+\/)\<\/loc>/g)].map(m=>m[1]);
for(let i=1;i<=8;i++){
 const url=`https://albam09.com/page/karaoke${i}/`;
 const p=`page/karaoke${i}/index.html`;
 must(present(p),'regional HTML missing: '+p);
 const html=read(p);
 must(html.includes(`href="${url}" rel="canonical"`) || html.includes(`rel="canonical" href="${url}"`),'canonical mismatch: '+p);
 must(html.includes('<title>') && html.includes('<h1'),'SEO title/H1 missing: '+p);
 must(locs.includes(url),'sitemap missing canonical: '+url);
 must(llms.includes(url)&&geo.includes(url),'AI/GEO text URL mismatch: '+url);
 must(structured.hasPart.some(x=>x.url===url),'GEO JSON URL mismatch: '+url);
 must(read('geo-catalog.json')===read('data/geo-catalog.json'),'public GEO JSON copies diverged');
 must(redirects.includes(`/page/karaoke0${i}/ /page/karaoke${i}/ 301!`),'legacy padded URL redirect missing: '+i);
 must(!redirects.includes(`/page/karaoke${i}/ / `),'invalid INDEX redirect: '+i);
}
for(const txt of [llms,geo])must(!/\/page\/karaoke0[1-8]\//.test(txt),'legacy public link found');
must(sitemap.includes('<loc>https://albam09.com/bubble-alba/</loc>'),'bubble-alba sitemap link missing');
must(read('bubble-alba/index.html').includes('ALBA_STATIC_START') && read('bubble-alba/index.html').includes('ALBA_STATIC_END'),'bubble static build markers missing');
must(read('netlify.toml').includes('pretty_urls = true'),'Netlify pretty URL setting missing');
must(redirects.includes('/explore/post/* /explore/post/index.html 200'),'dynamic explore rewrite missing');

// A fallback /explore/post/<slug>/ resolves ../../css as /explore/css: broken.
const explorerTemplate=read('explore/post/index.html');
for(const [,asset] of explorerTemplate.matchAll(/(?:href|src|poster)=["']([^"']+)["']/g)){
 if(/^(?:\.\.\/)+/.test(asset))throw new Error('[release-check] Explorer rewrite asset must be root absolute: '+asset);
 if(/^\/(?:css|js|img|fonts|data)\//.test(asset) || asset==='/favicon.ico' || asset==='/site.webmanifest'){
   const local=asset.replace(/^\//,'').split('?')[0];
   must(present(local),'Explorer asset missing: '+local);
 }
}
must(explorerTemplate.includes('src="/js/explorer-post.js'), 'Explorer runtime script root-absolute path missing');
must(explorerTemplate.includes('href="/css/master.css'), 'Explorer stylesheet root-absolute path missing');

must(!/\/\*\s+\/index\.html\s+200/.test(redirects),'homepage catchall would replace regional pages');
must(present('scripts/verify-url-variants.mjs'),'URL variant audit script missing');
// Follow-up QA: canonical UTM aliases share the same region page; link map is not duplicated.
// Keep short region labels and the registered venue count together.
const homeVenueDirectory = JSON.parse(read('data/venue-directory.json')).venues;
const expectedHomeLabels = [
 ['karaoke1','상무지구 노래방·가라오케 업소 지도'], ['karaoke2','광천동'], ['karaoke3','신안동'], ['karaoke4','용봉동'],
 ['karaoke5','첨단지구'], ['karaoke6','목포'], ['karaoke7','동구'], ['karaoke8','남구']
].map(([board,label])=>[board,`${label} (${homeVenueDirectory.filter(v=>v.board===board).length}개)`]);
const homeRegionHeadings = [...read('index.html').matchAll(/<li class="rotating-list-heading"[^>]*>\s*<h3>\s*<a href="\/page\/(karaoke[1-8])\/">([^<]+)<\/a>/g)]
 .map(m=>[m[1], m[2].trim()]);
must(JSON.stringify(homeRegionHeadings)===JSON.stringify(expectedHomeLabels),
 'home region labels must use approved names in fixed order with counts matching the venue directory');
console.log('[release-check] PASS: 8 homepage region labels with synchronized venue counts, canonical 8, sitemap, llms, GEO, 301 aliases, bubble-alba, explorer, Netlify');
