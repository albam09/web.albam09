import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const directory=JSON.parse(read('data/venue-directory.json')).venues;
assert.ok(directory.length>=65);
assert.equal(new Set(directory.map(v=>v.slug)).size,directory.length);
assert.equal(directory.find(v=>v.slug==='garaoke-sangmu')?.board,'karaoke1');
const counts=Object.fromEntries(Array.from({length:8},(_,i)=>[`karaoke${i+1}`,directory.filter(v=>v.board===`karaoke${i+1}`).length]));
const scriptData=(p,key)=>{const context={window:{}};vm.runInNewContext(read(p),context);return context.window[key];};
const globalData=scriptData('data/public-venues.js','PUBLIC_VENUES');
const savedPins=JSON.parse(read('data/map-pin-addresses.json')).points;
const bundle=read('js/map-view.js').match(/\/\* PIN_ADDRESS_DATA_START \*\/([\s\S]*?)\/\* PIN_ADDRESS_DATA_END \*\//);
assert.ok(bundle,'Map engine must include saved addresses even when an older page has no pinAddress');
assert.deepEqual(JSON.parse(bundle[1]),savedPins,'Embedded addresses must match their source file');
assert.equal(globalData.length,directory.length);
assert.equal(JSON.stringify(globalData),JSON.stringify(JSON.parse(read('data/public-venues.json'))));
const seen=new Set();
for(const [board,count] of Object.entries(counts)){
 const rows=directory.filter(v=>v.board===board);
 const html=read(`page/${board}/index.html`);
 assert.equal(rows.length,count);
 assert.equal((html.match(/class="venue-list-a11y-item"/g)||[]).length,count,'Visible cards must match browser data');
 assert.equal((html.match(/class="business-desc-card"/g)||[]).length,count,'Detailed facts must match cards');
 assert.equal((html.match(/class="directory-map-pin"/g)||[]).length,count,'Every card retains a directions button');
 const js=scriptData(`data/pages/${board}.js`,'PUBLIC_PAGE_VENUES');
 const callableRows=rows.filter(v=>!v.secondaryDetailUrl||String(v.phone||'').replace(/\D/g,'').length>=8);
 assert.equal(js.length,callableRows.length,'Telephone-only page data must exclude new entries without public phone numbers');
 assert.deepEqual(js.map(v=>v.slug).sort(),callableRows.map(v=>v.slug).sort());
 assert.equal(JSON.stringify(js),JSON.stringify(JSON.parse(read(`data/pages/${board}.json`))));
 assert.ok(js.every(v=>v.board===board));
 assert.ok(html.includes(`href="https://albam09.com/page/${board}/" rel="canonical"`));
 assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.doesNotMatch(html,/<meta[^>]*content="noindex/);
 const graph=JSON.parse(html.match(/<script id="search-directory-schema" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
 const list=graph.find(o=>o['@type']==='ItemList');
 assert.equal(list.numberOfItems,count);
 assert.deepEqual(list.itemListElement.map(v=>v.name).sort(),rows.map(v=>v.name).sort());
 assert.ok(!graph.some(o=>String(o['@type']).includes('LocalBusiness')),'Do not assert unverified LocalBusiness facts');
 for(const v of rows){assert.ok(html.includes(`id="venue-${v.slug}"`));assert.ok(!seen.has(v.slug));seen.add(v.slug);}
 const map=read(`map/${board}/index.html`);
 if(board==='karaoke1')assert.match(map,/치평동 1211-1번지/,'7seven must show a detailed address in the map HTML');
 if(board==='karaoke3')assert.match(map,/중흥로 86, 2층/,'Preserve the registered floor on the map');
 const initial=JSON.parse(map.match(/const initialRegionSlugs=(\[[\s\S]*?\]);/)[1]);
 assert.deepEqual(initial.sort(),rows.map(v=>v.slug).sort());
 const staticList=map.match(/id="placeList"[^>]*>([\s\S]*?)<\/aside>/)[1];
 assert.equal((staticList.match(/class="place-item"/g)||[]).length,count,'Map HTML must contain only its own region');
 assert.doesNotMatch(map,/nominatim\.openstreetmap\.org/,'Do not turn reverse geocoding into a business address');
 assert.match(read('js/map-data.js'),/label:'길 안내'/,'Directions actions use the requested label');
 assert.doesNotMatch(read('js/map-data.js'),/핀 위치 지도/);
 assert.doesNotMatch(map,/핀 좌표로 주소 검색/,'Customer actions must not expose coordinate lookup');
 assert.match(map,/js\/map-view\.js/,'All regions use the shared map engine');
 assert.doesNotMatch(map,/reverseSelectedVenue\(p\)/,'Do not invoke missing reverse-geocode handler');
 for(const [,attrs,body] of map.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
  if(/\bsrc=|application\/ld\+json|type=["']module/.test(attrs)||!body.trim())continue;
  new vm.Script(body,{filename:`map/${board}/inline.js`});
 }
}
for(const v of directory.filter(v=>v.board==='room')){
 assert.ok(read('page/room/index.html').includes('/map/room/?venue='+v.slug));
 seen.add(v.slug);
}
assert.equal(seen.size,directory.length);
assert.equal(directory.find(v=>v.slug==='boss').board,'karaoke3');
assert.equal(directory.find(v=>v.slug==='padam-padam').board,'karaoke4');
const mapRows=JSON.parse(read('map/room/index.html').match(/const places=(\[[\s\S]*?\]);/)[1]);
for(const v of directory){
 const mapped=mapRows.find(p=>p.slug===v.slug);
 assert.ok(mapped,'Missing map entry '+v.slug);
 assert.deepEqual([mapped.lat,mapped.lng],[v.lat,v.lng]);
 if(v.coordinateStatus==='building-address-reference'){
  assert.ok(Number.isFinite(v.lat)&&Number.isFinite(v.lng)&&v.buildingAddressCrosschecked);
  assert.match(v.coordinateEvidenceUrl||v.addressEvidenceUrl,/^https:\/\//);
 }
}
assert.ok(directory.filter(v=>v.coordinateStatus==='address-coordinate-conflict').every(v=>v.lat===null&&v.lng===null));
const home=read('index.html');
assert.match(home.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1],/상무지구/,'The restored November 7 home heading remains in place');
assert.equal((home.match(/data-preview-item/g)||[]).length,6);
assert.doesNotMatch(home,/class="business-desc-card"/,'Do not repeat all regional descriptions on home');
const nearest=read('js/nearest.js');
const start=nearest.indexOf('function listPagePlaces('),end=nearest.indexOf('function renderDistanceResults(',start);
const rows=vm.runInNewContext(nearest.slice(start,end)+';listPagePlaces("ALL");',{
 PAGE_REGION_MAP:{room:"룸소주방"},normalizeRegion:s=>s,
 getPlaces:()=>[{name:'null',lat:null,lng:null},{name:'empty',lat:'',lng:''},{name:'bad',lat:NaN,lng:126},{name:'valid',lat:35.1,lng:126.8}]
});
assert.equal(rows.length,1);assert.equal(rows[0].name,'valid');
const place=read('place/garaoke-sangmu/index.html');
assert.match(place,/<link rel="canonical" href="https:\/\/albam09\.com\/place\/garaoke-sangmu\/"/);
assert.match(place,/tel:01080953087/);
assert.match(place,/\/map\/karaoke1\/\?venue=garaoke-sangmu/);
for(let i=1;i<=4;i++)assert.ok(fs.existsSync(path.join(root,`img/place/garaoke-sangmu/0${i}.jpg`)));
console.log(`PASS: ${directory.length} venues preserved; region pages, map data and the new place agree; unknown pins excluded`);
