/* Apply the site's public wording policy without changing member submissions. */
(function(root,make){
 if(typeof module==='object'&&module.exports)module.exports=make();
 else root.ALBAM09_PUBLIC_EDITORIAL=make();
})(typeof window==='object'?window:globalThis,function(){
 const rules=[
  [/유흥[\s·-]*주점/giu,'주점'],
  [/유흥[\s·-]*사이트/giu,'지역 업소 안내'],
  [/셔츠[\s·-]*룸/giu,'룸 업소'],
  [/(?:룸|풀)[\s·-]*[살쌀싸사]롱(?:[·,][\s]*(?:룸|풀)[\s·-]*[살쌀싸사]롱)*/giu,'룸 업소'],
  [/회식[\s·-]*2차(?:[\s·-]*노래방)?/giu,'회식 후 모임'],
  [/노래방[\s·-]*2차/giu,'노래방 모임'],
  [/회식·2차/giu,'회식·모임'],
  [/2차(?=\s*(?:장소|선택|검색|코스|모임))/giu,'식사 후 모임'],
 ];
 function text(value,member=false){
  if(typeof value!=='string')return value;
  return rules.reduce((s,[pattern,replacement])=>s.replace(pattern,member?'[표현 생략]':replacement),value);
 }
 function venueName(value){return typeof value==='string'&&value.trim()==='유튜브가라오케'?'상무지구 노래방 유튜브':value;}
 function row(source){
  if(!source||typeof source!=='object')return source;
  const copy={...source};
  for(const key of ['title','summary','content','venue_name','location_text','guest_name']){
   if(typeof copy[key]==='string')copy[key]=text(copy[key],true);
  }
  if(typeof copy.venue_name==='string')copy.venue_name=venueName(copy.venue_name);
  if(Array.isArray(copy.images))copy.images=copy.images.map(im=>im&&typeof im==='object'?{...im,alt:text(im.alt,true),caption:text(im.caption,true)}:im);
  return copy;
 }
 return {text,row,venueName};
});
