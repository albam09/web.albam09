(()=>{
'use strict';
let peer=null,profiles=new Map(),allMessages=[],activeUser=null,channel=null,refreshTimer=null,refreshBusy=false,refreshPending=false,threadSeq=0,sendBusy=false;
const $=id=>document.getElementById(id);
const memberId=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id||'');
const uid=A=>A?.session?.user.id;
async function hydrateProfiles(A,ids){ids=[...new Set(ids.filter(memberId))];if(!ids.length)return;const {data}=await A.sb.from('profiles').select('id,nickname,avatar_url').in('id',ids);if(uid(A)!==activeUser)return;(data||[]).forEach(x=>profiles.set(x.id,x))}
function who(id,A){return id===uid(A)?'나':(profiles.get(id)?.nickname||'회원')}
async function loadMailbox(A){const me=uid(A);if(!me)return;const {data,error}=await A.sb.from('albam09_messages').select('id,sender_id,receiver_id,content,created_at,read_at').or(`sender_id.eq.${me},receiver_id.eq.${me}`).order('created_at',{ascending:false}).limit(500);if(uid(A)!==me||activeUser!==me)return;if(error){A.toast('쪽지함을 불러오지 못했습니다.');return}allMessages=(data||[]).filter(x=>x.sender_id===me||x.receiver_id===me);await hydrateProfiles(A,allMessages.flatMap(x=>[x.sender_id,x.receiver_id]));if(uid(A)===me&&activeUser===me)renderLists(A)}
function row(x,A,type){const other=type==='in'?x.sender_id:x.receiver_id;const unread=type==='in'&&!x.read_at;return `<button type="button" class="message-list-row${unread?' is-unread':''}" data-peer="${A.esc(other)}"><span class="message-list-row__top"><strong>${A.esc(who(other,A))}</strong><time>${A.esc(A.fmt(x.created_at))}</time></span><span class="message-list-row__text">${A.esc(x.content)}</span></button>`}
function renderLists(A){const me=uid(A);const incoming=allMessages.filter(x=>x.receiver_id===me),outgoing=allMessages.filter(x=>x.sender_id===me);$('inboxList').innerHTML=incoming.length?incoming.map(x=>row(x,A,'in')).join(''):'<div class="explorer-empty">받은 쪽지가 없습니다.</div>';$('sentList').innerHTML=outgoing.length?outgoing.map(x=>row(x,A,'out')).join(''):'<div class="explorer-empty">보낸 쪽지가 없습니다.</div>';$('inboxCount').textContent=incoming.filter(x=>!x.read_at).length;document.querySelectorAll('[data-peer]').forEach(b=>b.onclick=()=>selectPeer(A,b.dataset.peer))}
async function selectPeer(A,id,scroll=false){
 const me=uid(A);if(!memberId(id)||id===me||!me)return;
 const seq=++threadSeq;peer=id;$('messageForm').hidden=true;$('threadTitle').textContent='대화 상대 확인 중';$('messageThread').textContent='대화를 불러오는 중입니다.';
 if(!profiles.has(id))await hydrateProfiles(A,[id]);
 if(seq!==threadSeq||uid(A)!==me||peer!==id)return;
 if(!profiles.has(id)){peer=null;$('threadTitle').textContent='쪽지 대화';$('messageThread').textContent='대화할 회원을 확인할 수 없습니다.';return}
 await openThread(A,true);
 if(scroll&&peer===id&&uid(A)===me){$('threadTitle').scrollIntoView({block:'start',behavior:'auto'});$('messageText').focus({preventScroll:true})}
}
async function openThread(A,force=false){
 const me=uid(A),other=peer,seq=threadSeq;
 if(!me||!memberId(other)||other===me)return;
 const {data,error}=await A.sb.from('albam09_messages').select('id,sender_id,receiver_id,content,created_at,read_at').or(`and(sender_id.eq.${me},receiver_id.eq.${other}),and(sender_id.eq.${other},receiver_id.eq.${me})`).order('created_at',{ascending:false}).limit(500);
 if(uid(A)!==me||activeUser!==me||peer!==other||threadSeq!==seq)return;
 if(error){if(force)$('messageThread').textContent='대화를 불러오지 못했습니다. 다시 선택해 주세요.';return}
 const rows=(data||[]).filter(x=>(x.sender_id===me&&x.receiver_id===other)||(x.sender_id===other&&x.receiver_id===me)).reverse();
 $('threadTitle').textContent=who(other,A)+' 님과의 대화';
 $('messageThread').innerHTML=rows.length?rows.map(x=>`<div class="explorer-comment ${x.sender_id===me?'is-mine':''}"><strong>${x.sender_id===me?'나':A.esc(who(other,A))}</strong><span class="explorer-meta"> · ${A.esc(A.fmt(x.created_at))}</span><p>${A.esc(x.content)}</p></div>`).join(''):'<div class="explorer-empty">아직 대화가 없습니다.</div>';
 $('messageForm').hidden=false;
 if(document.visibilityState==='visible'&&rows.some(x=>x.sender_id===other&&!x.read_at)){
  await A.sb.from('albam09_messages').update({read_at:new Date().toISOString()}).eq('sender_id',other).eq('receiver_id',me).is('read_at',null);
  if(uid(A)===me&&activeUser===me){await loadMailbox(A);A.renderBar()}
 }
}
function renderPresence(A,detail){const rows=detail?.rows||A.presenceSummary().rows||[];const members=[];const seen=new Set();rows.filter(x=>x.member&&memberId(x.user_id)).forEach(x=>{if(!seen.has(x.user_id)){seen.add(x.user_id);members.push(x)}});$('onlineSummary').textContent=`현재 접속 ${rows.length}명 · 로그인 회원 ${members.length}명`;$('onlineMembers').innerHTML=members.length?members.map(x=>`<button type="button" class="online-member" data-online-peer="${A.esc(x.user_id)}">${A.esc(x.nickname||'회원')}</button>`).join(''):'<span class="explorer-meta">현재 접속 중인 로그인 회원이 없습니다.</span>';document.querySelectorAll('[data-online-peer]').forEach(b=>b.onclick=()=>selectPeer(A,b.dataset.onlinePeer))}
async function refresh(A){if(!uid(A)||activeUser!==uid(A)||document.visibilityState!=='visible')return;if(refreshBusy){refreshPending=true;return}refreshBusy=true;try{await loadMailbox(A);if(peer)await openThread(A)}catch(_e){}finally{refreshBusy=false;if(refreshPending){refreshPending=false;refresh(A)}}}
function cleanup(A){threadSeq++;peer=null;activeUser=null;profiles.clear();allMessages=[];if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null}if(channel){try{A?.sb?.removeChannel(channel)}catch(_e){}channel=null}}
function subscribe(A,me){
 try{channel=A.sb.channel('albam09-chat-thread-'+me).on('postgres_changes',{event:'INSERT',schema:'public',table:'albam09_messages',filter:'receiver_id=eq.'+me},()=>refresh(A)).on('postgres_changes',{event:'INSERT',schema:'public',table:'albam09_messages',filter:'sender_id=eq.'+me},()=>refresh(A)).subscribe()}catch(_e){}
 refreshTimer=setInterval(()=>refresh(A),12000);
}
window.addEventListener('ab09-presence',e=>{const A=window.ALBAM09;if(uid(A)&&activeUser===uid(A))renderPresence(A,e.detail)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh(window.ALBAM09)});
window.addEventListener('pagehide',()=>cleanup(window.ALBAM09));
window.addEventListener('pageshow',e=>{if(e.persisted)initMessages()});
async function initMessages(){
 const A=window.ALBAM09,me=uid(A||{});if(!me){cleanup(A);$('messagesGate').hidden=false;$('messagesApp').hidden=true;return}if(activeUser===me)return;
 cleanup(A);activeUser=me;$('messagesGate').hidden=true;$('messagesApp').hidden=false;$('messageForm').hidden=true;await loadMailbox(A);if(uid(A)!==me||activeUser!==me)return;renderPresence(A,A.presenceSummary());
 $('memberSearch').onsubmit=async e=>{e.preventDefault();const q=$('memberSearchQ').value.trim();if(!q)return;const {data}=await A.sb.from('profiles').select('id,nickname').ilike('nickname',`%${q}%`).neq('id',me).limit(30);if(uid(A)!==me)return;$('memberSearchResult').innerHTML=(data||[]).filter(x=>memberId(x.id)).map(x=>`<button type="button" class="online-member" data-search-peer="${A.esc(x.id)}">${A.esc(x.nickname)}</button>`).join('')||'<div class="explorer-empty">검색 결과가 없습니다.</div>';document.querySelectorAll('[data-search-peer]').forEach(b=>b.onclick=()=>selectPeer(A,b.dataset.searchPeer))};
 $('messageForm').onsubmit=async e=>{e.preventDefault();const other=peer;if(sendBusy||uid(A)!==me||!memberId(other)||other===me)return;const input=$('messageText'),v=input.value.trim();if(!v||v.length>2000)return;sendBusy=true;const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const {error}=await A.sb.from('albam09_messages').insert({sender_id:me,receiver_id:other,content:v});if(error){A.toast('쪽지 전송 실패: '+error.message);return}if(input.value.trim()===v)input.value='';await refresh(A)}catch(_e){A.toast('쪽지를 전송하지 못했습니다.')}finally{btn.disabled=false;sendBusy=false}};
 subscribe(A,me);
 const requested=new URLSearchParams(location.search).get('peer');if(requested&&memberId(requested)&&requested!==me)await selectPeer(A,requested,true);
}
if(window.ALBAM09_READY||window.ALBAM09)initMessages();else window.addEventListener('ab09-ready',initMessages,{once:true});
window.addEventListener('ab09-auth',initMessages);
})();
