import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/local-editorial-20261225.json','utf8'));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modified='2026-12-25T12:20:00Z';
function metadata(html,copy,article=false){
 for(const [kind,key] of [['name','description'],['property','og:description'],['name','twitter:description']]){
  const re=new RegExp('<meta\\b(?=[^>]*'+kind+'=["\']'+key+'["\'])[^>]*>','gi');
  if(re.test(html))html=html.replace(re,'<meta '+kind+'="'+key+'" content="'+esc(copy)+'">');
 }
 if(article)html=html.replace(/(<script\b(?=[^>]*type=["']application\/ld\+json["'])[^>]*>)([\s\S]*?)(<\/script>)/gi,(all,a,body,z)=>{
  try{const doc=JSON.parse(body);let changed=false;for(const obj of doc['@graph']||[doc]){
   if(/Article|BlogPosting/.test(String(obj['@type']))){obj.description=copy;obj.dateModified=modified;changed=true}
  }return changed?a+JSON.stringify(doc).replace(/</g,'\\u003c')+z:all}catch{return all}
 });
 return html;
}
function replace(file,pattern,copy,{article=false,meta=true}={}){
 let html=fs.readFileSync(file,'utf8');if(!pattern.test(html))throw Error('Editorial target missing: '+file);
 html=html.replace(pattern,(_m,a,z)=>a+esc(copy)+z);
 if(meta)html=metadata(html,copy,article);
 if(file==='bbs/361/index.html')html=html.replace('상세 주소와 운영시간은 공개 등록 정보만으로 확정할 수 없으며, 공개된 확정 요금표도 확인되지 않습니다.','주소는 광주 서구 상무연하로 8 지하 1층으로 등록되어 있으며, 현재 운영시간과 확정 요금표는 직접 확인이 필요합니다.');
 fs.writeFileSync(file,html);
}
for(const [id,copy] of Object.entries(data.articles)){
 replace('bbs/'+id+'/index.html',/(<p>)[\s\S]*?(<\/p>)/,copy,{article:true});
}
for(const [slug,copy] of Object.entries(data.details)){
 replace('place/'+slug+'/index.html',/(<p class="detail-copy">)[\s\S]*?(<\/p>)/,copy);
}
replace('place/garaoke-sangmu/index.html',/(<p>)광주 서구 치평동에서 위치와 실내 사진을 확인할 수 있는 상무지구 업소입니다\.(<\/p>)/,'상무지구 노래방·가라오케를 찾는 분은 치평동 1250-3번지 가라오케상무지구노래방의 등록 주소와 실내 사진을 확인할 수 있습니다. 상무연하로의 인접 업소와 건물 번호를 구별해 방문하세요.');
for(const [file,copy] of Object.entries(data.landing)){
 const pattern=file==='explore/archive/index.html'?/(<p(?:\s[^>]*)?>)[\s\S]*?(<\/p>)/:file.startsWith('bbs/')?/(<p(?:\s[^>]*)?>)[\s\S]*?(<\/p>)/:/(<p class="(?:daum-wm-content )?hero-desc">)[\s\S]*?(<\/p>)/;
 replace(file,pattern,copy);
}
for(const [board,copy] of Object.entries(data.maps)){
 const file=board==='index'?'map/index.html':'map/'+board+'/index.html';
 fs.writeFileSync(file,metadata(fs.readFileSync(file,'utf8'),copy));
}
console.log('[local-editorial] '+Object.keys(data.articles).length+' article leads, '+(Object.keys(data.details).length+1)+' venue details, '+Object.keys(data.landing).length+' page descriptions, '+Object.keys(data.maps).length+' map descriptions');
// Real content edit dates only. Do not refresh unchanged pages or add noindex URLs.
const edited=new Set(['index.html',...Array.from({length:8},(_,i)=>'page/karaoke'+(i+1)+'/index.html'),...Object.keys(data.articles).map(id=>'bbs/'+id+'/index.html'),...Object.keys(data.details).map(slug=>'place/'+slug+'/index.html'),'place/garaoke-sangmu/index.html',...Object.keys(data.landing),...Object.keys(data.maps).map(board=>board==='index'?'map/index.html':'map/'+board+'/index.html')].map(file=>'https://albam09.com/'+file.replace(/index\.html$/,'')));
const sitemap='sitemap.xml';
fs.writeFileSync(sitemap,fs.readFileSync(sitemap,'utf8').replace(/<url>[\s\S]*?<\/url>/g,entry=>{
 const loc=entry.match(/<loc>([^<]+)<\/loc>/)?.[1];if(!edited.has(loc))return entry;
 if(/<lastmod>[^<]+<\/lastmod>/.test(entry))return entry.replace(/<lastmod>([^<]+)<\/lastmod>/,(_m,old)=>'<lastmod>'+(Date.parse(old)>Date.parse(modified)?old:modified)+'</lastmod>');
 return entry.replace('</loc>','</loc>\n    <lastmod>'+modified+'</lastmod>');
}));
