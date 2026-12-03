(() => {
  const $ = (id) => document.getElementById(id);
  const STORE = 'axak.puter.chat.v1';
  let chats = loadChats(), activeId = chats[0]?.id || null, busy = false, signedIn = false;
  const model = () => $('modelSelect').value;
  function loadChats(){try{return JSON.parse(localStorage.getItem(STORE))||[]}catch{return []}}
  function save(){localStorage.setItem(STORE,JSON.stringify(chats))}
  function active(){return chats.find(c=>c.id===activeId)}
  function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2300)}
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function renderMarkdown(s){const html=window.marked?marked.parse(s):`<p>${escapeHtml(s).replace(/\n/g,'<br>')}</p>`;return window.DOMPurify?DOMPurify.sanitize(html):html}
  function render(){
    $('chatList').innerHTML=chats.length?chats.map(c=>`<div class="history-item ${c.id===activeId?'active':''}" data-id="${c.id}"><span>▤ &nbsp;${escapeHtml(c.title||'New chat')}</span><button data-delete="${c.id}" title="Delete chat">×</button></div>`).join(''):'<div class="empty-history">Your conversations will appear here.</div>';
    const c=active();$('welcome').style.display=c&&c.messages.length?'none':'block';
    $('messages').innerHTML=c?c.messages.map((m,i)=>messageHtml(m,i)).join(''):'';
    $('conversation').scrollTop=$('conversation').scrollHeight;
  }
  function messageHtml(m,i){const isUser=m.role==='user';return `<article class="message ${isUser?'user':''}"><div class="message-avatar">${isUser?'Y':'A'}</div><div class="message-body">${isUser?`<p>${escapeHtml(m.content).replace(/\n/g,'<br>')}</p>`:renderMarkdown(m.content)}${!isUser?`<div class="message-tools"><button data-copy="${i}">Copy response</button></div>`:''}</div></article>`}
  function newChat(){const c={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),title:'New chat',messages:[]};chats.unshift(c);activeId=c.id;save();render();$('promptInput').focus()}
  function setBusy(v){busy=v;$('sendBtn').disabled=v;$('sendBtn').textContent=v?'…':'↑'}
  async function checkAuth(){try{signedIn=!!(window.puter&&await puter.auth.isSignedIn());if(signedIn){const u=await puter.auth.getUser();$('accountName').textContent=u?.username||'Puter user';$('accountStatus').textContent='Connected'}else{$('accountName').textContent='Guest';$('accountStatus').textContent='Not signed in'}}catch{signedIn=false}}
  async function send(text){text=text.trim();if(!text||busy)return;if(!window.puter){toast('Puter.js could not load. Check your connection.');return}if(!signedIn){$('modal').classList.add('show');return}
    if(!activeId)newChat();let c=active();c.messages.push({role:'user',content:text});if(c.messages.length===1)c.title=text.slice(0,34)+(text.length>34?'…':'');save();render();$('promptInput').value='';$('promptInput').style.height='auto';setBusy(true);
    const placeholder=document.createElement('article');placeholder.className='message';placeholder.innerHTML='<div class="message-avatar">A</div><div class="message-body typing">Thinking…</div>';$('messages').appendChild(placeholder);$('conversation').scrollTop=$('conversation').scrollHeight;
    try{
      const history=c.messages.slice(-20).map(m=>({role:m.role,content:m.content}));
      const result=await puter.ai.chat(history,{model:model()});
      let answer='';if(typeof result==='string')answer=result;else if(result?.message?.content)answer=Array.isArray(result.message.content)?result.message.content.map(x=>x.text||'').join('\n'):result.message.content;else if(result?.text)answer=result.text;else answer=JSON.stringify(result);
      c.messages.push({role:'assistant',content:String(answer)});save();
    }catch(e){c.messages.push({role:'assistant',content:`I couldn't complete that request. ${e?.message||'Please try again.'}\n\nCheck that your Puter account is signed in and the selected model is available.`});save()}
    finally{setBusy(false);render()}
  }
  $('chatForm').addEventListener('submit',e=>{e.preventDefault();send($('promptInput').value)});
  $('promptInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('chatForm').requestSubmit()}});
  $('promptInput').addEventListener('input',()=>{const t=$('promptInput');t.style.height='auto';t.style.height=Math.min(t.scrollHeight,170)+'px'});
  $('newChat').onclick=newChat;$('clearChat').onclick=()=>{const c=active();if(c){c.messages=[];c.title='New chat';save();render()}};
  $('chatList').addEventListener('click',e=>{const del=e.target.closest('[data-delete]');if(del){e.stopPropagation();const id=del.dataset.delete;chats=chats.filter(c=>c.id!==id);if(activeId===id)activeId=chats[0]?.id||null;save();render();return}const item=e.target.closest('[data-id]');if(item){activeId=item.dataset.id;render()}});
  $('messages').addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;const msg=active()?.messages[Number(b.dataset.copy)];if(msg){try{await navigator.clipboard.writeText(msg.content);toast('Copied to clipboard')}catch{toast('Clipboard permission unavailable')}}});
  document.querySelectorAll('.suggestion').forEach(b=>b.addEventListener('click',()=>send(b.dataset.prompt)));
  $('accountBtn').onclick=()=>{$('modal').classList.add('show')};$('modalClose').onclick=()=>$('modal').classList.remove('show');$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').classList.remove('show')});
  $('signInBtn').onclick=async()=>{try{await puter.auth.signIn();$('modal').classList.remove('show');await checkAuth();toast('Puter account connected')}catch(e){toast(e?.message||'Sign in was cancelled')}};
  $('openSidebar').onclick=()=>$('sidebar').classList.add('open');$('closeSidebar').onclick=()=>$('sidebar').classList.remove('open');
  checkAuth();render();
})();
