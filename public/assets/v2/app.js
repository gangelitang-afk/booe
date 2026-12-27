const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s))
const paths={
search:'<circle cx="10.8" cy="10.8" r="7.7"/><path d="m16.6 16.6 5 5"/>',
mail:'<rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>',
menu:'<path d="M2 8h20M2 16h20"/>',
folio:'<path fill="currentColor" stroke="none" d="M2 5.5 10.5 3v15.5L2 21zm11.5-2.4L22 5.6V21l-8.5-2.5z"/>' ,
bookmark:'<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5z"/>',
left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
arrow:'<path d="M3 12h17M13 5l7 7-7 7"/>',out:'<path d="M5 19 19 5M6 5h13v13"/>',
grid:[2.5,13.5].flatMap(x=>[2.5,13.5].map(y=>'<rect x="'+x+'" y="'+y+'" width="7.8" height="7.8" rx="1.3" fill="currentColor" stroke="none"/>')).join(''),
list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6" stroke-width="2"/>',
close:'<path d="m5 5 14 14M19 5 5 19"/>',down:'<path d="m5 9 7 7 7-7"/>',
art:'<path d="M2 19 10 4l8 15zM14 11l3-5 6 13h-5"/>',
read:'<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>',
tool:'<path d="m7 6-6 6 6 6M17 6l6 6-6 6M14 4l-4 16"/>',
game:'<path d="M7 5h10q4 0 5 12 0 5-6-1H8q-6 6-6 1Q3 5 7 5ZM6 11h4m-2-2v4m7-1h.4m2-2h.4"/>'
}
const icon=name=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'
all('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const escBtn='<button class="round close" aria-label="关闭" data-close>'+icon('close')+'</button>'
const pic=w=>'<img loading="lazy" src="'+w.image+'" alt="">'
const press=(el,v)=>el.setAttribute('aria-pressed',v)
const home = !!$('.hero')
const catalog = !!$('#cards') && !home
let featuredIndex=0,filter=0,expanded=false,list=false,savedOnly=false,ids=[],toast
try{ids=JSON.parse(localStorage.getItem('booe.saved'))||[];if(!Array.isArray(ids))ids=[]}catch{}
function notify(t){clearTimeout(toast);$('#notice').textContent=t;toast=setTimeout(()=>$('#notice').textContent='',2000)}
function book(w){
 const on=ids.includes(w.id)
 return [on,on?'取消收藏':'收藏作品']
}
function mark(){
 if(!home)return
 const [on,t]=book(featured[featuredIndex]);press($('#save'),on);$('#save').title=t;$('#save').setAttribute('aria-label',t)
}
function setCaption(el,w){
 el.textContent=w.sub
 if(!w.breakAfter || !w.sub.includes(w.breakAfter))return
 const split=w.sub.indexOf(w.breakAfter)+w.breakAfter.length
 const end=document.createElement('span')
 end.textContent=w.sub.slice(split)
 el.textContent=w.sub.slice(0,split)
 el.append(end)
}
function change(step){
 featuredIndex=(featuredIndex+step+4)%4
 const w=featured[featuredIndex],img=$('#still')
 img.className=w.id;img.src=w.image;img.alt=w.title+' · '+w.meta
 $('h1').textContent=w.title;$('h1').className=w.title.length>5?'long':''
 $('#medium').textContent=w.category;const subtitle=$('#subtitle')
 subtitle.textContent=w.sub
 if(w.breakAfter){
   const end=document.createElement('span')
   const split=w.sub.indexOf(w.breakAfter)+w.breakAfter.length
   end.textContent=w.sub.slice(split)
   subtitle.textContent=w.sub.slice(0,split)
   subtitle.append(end)
 }
 $('#enter').href=w.link
 $('#enter').innerHTML=['','进入作品','阅读长文','查看工具','开始游戏'][w.type]+icon('arrow')
 $('.counter b').textContent='0'+(featuredIndex+1)
 $('.meter').style.setProperty('--progress',(featuredIndex+1)*25+'%')
 mark()
}
if(home){
$('#next').onclick=()=>change(1);$('#prev').onclick=()=>change(-1)
$('#save').onclick=()=>toggle(featured[featuredIndex])
}
function toggle(w){
 const has=ids.includes(w.id);ids=has?ids.filter(x=>x!==w.id):ids.concat(w.id)
 let msg=has?'已取消收藏':'已加入本机收藏'
 try{localStorage.setItem('booe.saved',JSON.stringify(ids))}catch{if(!has)msg='已收藏到本次浏览'}
 mark();render()
 if(panel.open&&$('#book')){press($('#book'),!has);$('#book').innerHTML=icon('bookmark')+(has?'收藏':'已收藏');$('#book').title=book(w)[1]}
 else notify(msg)
}
let start
$('.hero')?.addEventListener('touchstart',e=>{start=e.touches[0]},{passive:true})
$('.hero')?.addEventListener('touchend',e=>{if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.clientX;if(Math.abs(dx)>60&&Math.abs(dx)>1.5*Math.abs(t.clientY-start.clientY))change(dx>0?-1:1);start=null})
if($('#cards'))$('.filters').innerHTML=categories.map((c,i)=>'<button data-filter="'+i+'">'+c+'</button>').join('')
function render(){
 if(!$("#cards"))return
 const matches=works.filter(w=>(!filter||w.type==filter)&&(!savedOnly||ids.includes(w.id)))
 const shown=matches.slice(0,catalog||expanded||list||filter||savedOnly?100:8)
 $('.library sup').textContent=matches.length
 all('[data-filter]').forEach((e,i)=>press(e,filter===i))
 press($('#list'),list);press($('#grid'),!list);press($('#saved'),savedOnly)
 $('#cards').className='projects '+(list?'rows':'grid')
 $('#cards').innerHTML=shown.map(w=>{
   const cover=pic(w)+(book(w)[0]?icon('bookmark'):'')
   const label='<strong>'+w.title+'</strong><small>'+icon(['','art','read','tool','game'][w.type])+w.category+'<em>·</em>'+w.meta+'</small>'
   const extra='<span class="intro">'+w.sub+'</span>'+icon('right')
   if(catalog) return `<article class="card"><button class="cover" data-work="${w.id}" aria-label="预览 · ${w.title}">${cover}</button><a class="caption" href="${w.link}">${label}</a>${extra}</article>`
   return `<a class="card" data-work="${w.id}" href="${w.link}" aria-haspopup="dialog"><span class="cover">${cover}</span><span class="caption">${label}</span>${extra}</a>`
 }).join('')||'<div class="empty">这里还没有收藏的作品。<button data-reset>浏览全部</button></div>'
 $('#more').hidden=!!(filter||list||savedOnly)
 $('#more').innerHTML=(expanded?'收起作品':'浏览全部 '+works.length+' 件作品')+icon('down');$('#more').setAttribute('aria-expanded',expanded)
}
if($('#cards')){
$('#more').onclick=()=>{expanded=!expanded;render();if(!expanded)$('#works').scrollIntoView()}
$('#list').onclick=()=>{list=true;render()};$('#grid').onclick=()=>{list=false;render()};$('#saved').onclick=()=>{savedOnly=!savedOnly;render()}
}
if(home)$('#dates').innerHTML=log.slice(0,3).map(([date,line,id])=>
 '<a href="'+id+'.html"><time>2026.'+date+'</time><span>'+line+'</span>'+icon('right')+'</a>'
).join('')
const panel=$('#panel')
function show(cls,html,label){
 panel.className=cls;panel.innerHTML=escBtn+html;panel.setAttribute('aria-label',label)
 if(!panel.open)panel.showModal()
 panel.scrollTop=0;panel.querySelector('input, .close').focus({preventScroll:true})
}
const direct=(link,s)=>'<a class="primary" href="'+link+'">'+s+icon('out')+'</a>'
function detail(w){
 const next=work(w.related),[on,t]=book(w),read=w.type===2
 let extract={
 axioms:'<h3>A05　文档即长期记忆</h3><p>当项目和 agent 团队扩张时，上下文窗口的限制成为最大的瓶颈。文档不仅是交付物，更是 AI 和人类共同的长期记忆系统。它让意图在多轮迭代中保持稳定，防止上下文失忆导致的重复踩坑、自我推翻和全局设计遗忘。</p>',
 'agent-memory':'<h3>选读目录</h3><p>上篇　认知科学路线的 Agent 记忆分类体系<br>下篇　记忆的三条数据流 · RAG 与 Agent Memory</p>',
 'job-radar':'<pre>git clone https://github.com/gangelitang-afk/job-radar.git</pre><button id="copy">复制命令</button>'
 }[w.id]||''
 show('detail '+(read?'reader':'')+(w.type===1?' gallery':''),`<div class="frame"><img src="${w.id==="axioms"?"assets/v2/media/axioms-wide.svg":w.image}" alt="${w.title}"></div><div class="body"><div class="by">${w.category}　/　${w.credit||w.meta}</div><h2>${w.title}</h2><p class="lead">${w.sub}</p>${extract}<p>${w.id==="axioms"?"导读　":""}${w.note}</p><div class="links">${w.id==="axioms"?direct('axioms.html#a05','阅读 A05 全章')+'<a href="axioms.html">查看全集</a>':direct(w.link,['','进入作品','阅读全文','打开工具','开始游戏'][w.type])}<button id="book" aria-pressed="${on}" title="${t}">${icon('bookmark')}${on?'已收藏':'收藏'}</button></div><div class="related"><button data-work="${next.id}">${pic(next)}<span>接着看<strong>${next.title}</strong></span>${icon('right')}</button><a href="about.html">认识止一 ${icon('right')}</a></div></div>`,w.title)
 setCaption($('.lead'),w)
 $('#book').onclick=()=>toggle(w)
 if($('#copy'))$('#copy').onclick=async e=>{const btn=e.currentTarget;try{await navigator.clipboard.writeText($('pre').textContent);btn.textContent='已复制'}catch{window.getSelection().selectAllChildren($('pre'));btn.textContent='已选中，请手动复制'}}
}
function search(){
 show('search','<label>'+icon('search')+'<input type="search" aria-label="搜索作品" placeholder="搜索标题、作者、主题…" autocomplete="off"></label><small id="hits"></small><div id="results"></div>','搜索作品')
 const input=$('input');input.focus()
 const norm=v=>v.toLowerCase().replace(/[\s-]/g,'')
 input.oninput=()=>{
 const q=norm(input.value),res=works.filter(w=>norm([w.title,w.meta,w.category,w.credit,w.sub,w.note,w.id,w.id==='gomoku'?'联机棋局':w.id==='axioms'?'文档即长期记忆':''].join(' ')).includes(q))
 $('#hits').textContent=q?'找到 '+res.length+' 件作品':'精选作品'
 $('#results').innerHTML=(q?res:featured).map(w=>`<button data-work="${w.id}">${pic(w)}<span>${w.title}<small>${w.category} · ${w.meta}</small></span>${icon('right')}</button>`).join('')||'<p>没有匹配的作品。试试「AI」或「联机」。</p>'
 };input.oninput()
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#results button')?.click()}}
}
$('#find').onclick=search
$('#menu').onclick=()=>show('info mobilemenu','<h2>导航</h2><a href="./">首页</a><a href="lab.html">作品库</a><a href="play.html">游戏大厅</a><a href="booe.html">建造日志</a><a href="about.html">关于我</a><a href="gate.html">拆封暗号</a><a href="talk.html">写信</a>','导航')
document.addEventListener('click',e=>{
 const b=e.target.closest('button,a')
 if(!b)return
 const d=b.dataset
 if('close' in d)panel.close()
 if(d.work && !e.ctrlKey && !e.metaKey && !e.shiftKey){e.preventDefault();detail(work(d.work))}
 if('reset' in d){filter=0;savedOnly=false;render()}
 if('filter' in d){filter=+d.filter;expanded=false;render()}
})
panel.onclick=e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
if(home)document.addEventListener('scroll',()=>{const home=$('#works').getBoundingClientRect().top>window.innerHeight/2;const items=all('nav a');items[0].classList.toggle('here',home);items[1].classList.toggle('here',!home)},{passive:true})
document.addEventListener('keydown',e=>{
 if(e.key.toLowerCase()==='k'&&(e.metaKey||e.ctrlKey)){e.preventDefault();search()}
 if(panel.open&&panel.classList.contains('search')&&['ArrowDown','ArrowUp'].includes(e.key)){
 e.preventDefault();const els=all('.search input,#results button');els[(els.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+els.length)%els.length].focus()}
 if(home&&!panel.open&&scrollY<200&&['ArrowRight','ArrowLeft'].includes(e.key))change(e.key==='ArrowRight'?1:-1)
})
if(!/Mac|iPhone|iPad/.test(navigator.platform))$('kbd').textContent='Ctrl K'
if(home)change(0)
render()
let activeHash=""
function landing(){
 activeHash=location.hash
 const id=location.hash.slice(1)
 if(work(id))detail(work(id))
 else if(catalog && id==='search')search()
}
panel.addEventListener('close',()=>{if(!panel.open&&activeHash===location.hash&&location.hash&&!['#home','#works'].includes(location.hash))history.replaceState(null,'',location.href.split('#')[0])})
window.addEventListener('hashchange',landing);landing()