import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const venues=JSON.parse(read('data/venue-directory.json')).venues;
const promo=JSON.parse(read('data/venue-unique-intros-09.json')).introductions;
const publicVenues=JSON.parse(read('data/public-venues.json'));
const fail=s=>{throw new Error('[V19-venue-copy] '+s)};
const assert=(ok,s)=>{if(!ok)fail(s)};
assert(venues.length>=65&&venues.some(v=>v.slug==='garaoke-sangmu'),'Expected the existing venues and the new Sangmu venue');
assert(Object.keys(promo).length===venues.length,'One individual introduction per venue is required');
assert(new Set(Object.values(promo)).size===venues.length,'Duplicated venue intros detected');
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let found=0;
for(const board of ['room',...Array.from({length:8},(_,i)=>'karaoke'+(i+1))]){
 const file=`page/${board}/index.html`,html=read(file);
 assert(!html.includes('지도 핀 좌표를 역조회한 위치입니다'),'Old pin warning appears: '+file);
 assert(!html.includes('이 번지에 해당 업소가 실제로 입점했는지는 확인되지 않았습니다'),'Old generic disclaimer appears: '+file);
 assert(!html.includes('등록 연락처'),'Redundant phone label appears: '+file);
 assert(!html.includes('class="directory-phone"'),'Phone repeated inside directory intro: '+file);
 assert(!html.includes('venue-call-link')&&!html.includes('공통 문의전화')&&!html.includes('업소 문의전화'),'Redundant venue-card phone links are prohibited: '+file);
 assert(!html.includes('directory-location-kind'),'Legacy generic context appears: '+file);
 const inBoard=venues.filter(v=>v.board===board);
 const cards=(html.match(/class="business-desc-card"/g)||[]).length;
 const intros=(html.match(/class="business-desc-card__intro"/g)||[]).length;
 assert(cards===inBoard.length&&intros===inBoard.length,`Card/intro mismatch in ${file}: ${cards}/${intros}/${inBoard.length}`);
 assert(html.includes('ab09-v18-comprehensive.css'),'Card stylesheet not linked: '+file);
 for(const v of inBoard){
  assert((promo[v.slug]||'').length>=70,'Intro too short: '+v.slug);
  assert(html.includes(`<p class="business-desc-card__intro">${escape(promo[v.slug])}</p>`),'Missing original individual intro '+v.slug);
  assert(html.includes(`id="venue-${v.slug}"`),'Missing venue card '+v.slug);
  assert(html.includes(`/map/${v.board}/?venue=${v.slug}`),'Lost map detail link '+v.slug);
  found++;
 }
}
assert(found===venues.length,'Rendered intro count differs from the venue directory: '+found);
assert(publicVenues.length===venues.length,'Public venue dataset drift');
const originalBySlug=Object.fromEntries(venues.map(v=>[v.slug,v]));
for(const v of publicVenues)assert(v.phone===originalBySlug[v.slug]?.phone,'Phone dataset unexpectedly changed: '+v.slug);
const map=read('js/map-view.js');
assert(map.includes('PIN_ADDRESS_DATA_START'),'Map pin data missing');
console.log(`[V19-venue-copy] PASS: ${venues.length} unique introductions, 0 generic pin disclaimers, 0 directory phone repetitions, map/detail links and phone records preserved`);
