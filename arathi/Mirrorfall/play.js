'use strict'
const el=id=>document.getElementById(id)
const ctx=el('canvas').getContext('2d')
const art=cards.map((c,i)=>{const img=new Image();img.src='mini-'+i+'.webp';img.onload=()=>paint();return img})
const pads=lanes.map((name,lane)=>{
 const btn=document.createElement('button')
 btn.setAttribute('aria-label','部署到'+name);btn.textContent='＋';btn.title=name
 el('pads').append(btn);return btn
})
const arrows=forks.map((f,i)=>{
 const btn=document.createElement('button'),[x,y]=vertex(f.from,f.row,0)
 btn.style.left=x/7.5+'%';btn.style.top=y/10+'%'
 btn.style.setProperty('--angle',f.to>f.from?'90deg':'-90deg')
 btn.innerHTML='<svg viewBox="0 0 38 38" aria-hidden="true"><path d="M19 2 35 18 26 18 26 34 12 34 12 18 3 18Z"/></svg>'
 el('switches').append(btn);return btn
})
let preview=-1
const pathLabels=lanes.map((name,i)=>{
 const btn=document.createElement('button')
 btn.onclick=()=>{preview=preview===i?-1:i;render();paint()}
 el('paths').append(btn);return btn
})
const badge=document.createElement('div')
badge.id='prediction';el('board').append(badge)
const teamColor=['#33c6ff','#ff6157']
let game,paused,selected,last,lag,fx,latest,cache
const turnLabel=(i,state)=>forks[i].name+' '+(state?(forks[i].to>forks[i].from?'向右':'向左'):'直行')
const getLabel=e=>e.kind==='turn'?turnLabel(e.value,e.turn):(lanes[e.lane]+' · '+cards[e.value].name)
function notify(kind,p){
 if(kind==='echo'){
  if(p.team){
   latest=p.e
   if(latest.kind==='turn'){
    const f=forks[latest.value],[x,y]=vertex(f.from,f.row,1)
    fx.push({kind:'turn',x,y,start:game.time,color:teamColor[1],label:latest.turn?(f.to>f.from?'→':'←'):'↓'})
   }
  }
  return
 }
 if(kind==='finish'||kind==='route')return
 const {u,target,healing,damage}=p
 const color=healing?'#7dff92':teamColor[u.team]
 const x=target?target.x:u.x,y=target?target.y-28:u.y
 const label=kind==='strike'?(healing?'+':'−')+damage:''
 fx.push({kind,x,y,from:[u.x,u.y-36],start:game.time,color,label,range:u.c.range,lightning:u.type===5})
}
function reset(){
 game=new MirrorGame(notify);paused=false;preview=-1;selected=0;fx=[];latest=null;cache={}
 lag=0;last=performance.now();render();paint()
}
function setText(id,v){
 const n=el(id);if(n.textContent!==String(v))n.textContent=v
}
function portrait(i){
 const img=art[i].cloneNode();img.alt='';img.title=cards[i].name;return img
}
function render(){
 const [a,b]=game.sides,done=!!game.over,lock=done||paused
 const secs=Math.ceil(rules.limit-game.time)
 setText('time',Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'))
 for(const [i,side]of game.sides.entries()){
  const key=i?'red':'blue'
  if(cache[key]!==side.hp){setText(key+'Hp',side.hp);el(key+'Bar').style.width=side.hp/rules.health*100+'%';cache[key]=side.hp}
 }
 const signature=[...a.deck,a.gold,selected,preview,...a.switches,...b.switches,...b.deck,lock,game.started,game.over].join('/')
 if(signature!==cache.signature){
  cache.signature=signature
  setText('gold',a.gold)
  Array.from(el('meter').children).forEach((m,i)=>m.classList.toggle('on',i<a.gold))
  if(cache.hand!==a.deck.join()){
   cache.hand=a.deck.join()
   el('deck').replaceChildren(...a.deck.slice(0,4).map(i=>{
    const c=cards[i],btn=document.createElement('button'),coin=document.createElement('i')
    btn.className='card';coin.className='cost';coin.textContent=c.cost
    btn.append(portrait(i),coin,c.name);btn.title=c.desc
    btn.setAttribute('aria-label',c.name+'，'+c.cost+' 费')
    btn.onclick=()=>{selected=i;render()};return btn
   }))
  }
  Array.from(el('deck').children).forEach((btn,j)=>{
   btn.disabled=lock;btn.setAttribute('aria-pressed',a.deck[j]===selected)
   btn.classList.toggle('poor',cards[a.deck[j]].cost>a.gold)
  })
  if(cache.foe!==b.deck.join()){
   cache.foe=b.deck.join()
   el('foe').replaceChildren(...b.deck.slice(0,4).map(i=>{const img=portrait(i);img.alt=cards[i].name;return img}))
  }
  const c=cards[selected],need=c.cost-a.gold
  setText('hint',c.name+' · '+(need>0?'还差 '+need+' 金，等待恢复或换一张牌':'点地图上的蓝色 ＋ 部署'))
  setText('detail',c.tag+' · '+c.desc+'　下一张 · '+cards[a.deck[4]].name)
  pads.forEach(p=>p.disabled=lock||need>0)
  arrows.forEach((p,i)=>{
   const state=a.switches[i],f=forks[i]
   p.disabled=lock;p.setAttribute('aria-pressed',state)
   p.setAttribute('aria-label',f.name+'，'+lanes[f.from]+'切换至'+lanes[f.to])
   p.title=turnLabel(i,state)+'，点击切换为'+(state?'直行':lanes[f.to])
  })
  pathLabels.forEach((p,i)=>{
   const list=trace(i,a.switches).visits
   p.disabled=lock;p.setAttribute('aria-pressed',preview===i)
   p.title=list.map(j=>lanes[j]).join(' → ')+'，点击查看路线'
   const name=document.createElement('span'),route=document.createElement('small')
   name.textContent=lanes[i];route.textContent=list.length===1?'直行':list.map(j=>j+1).join('→')
   p.replaceChildren(name,route)
  })
  setText('redWay',b.switches.some(Boolean)?'已转向 '+b.switches.filter(Boolean).length+' 处':'各路直行')
  el('pause').disabled=done||!game.started;setText('pause',paused?'继续':'暂停')
  el('mask').hidden=!lock
  if(lock){
   setText('result',game.over||'已暂停')
   setText('score','我方 '+a.hp+'　·　千面镜 '+b.hp)
   setText('resume',done?'再来一局':'继续游戏')
  }
 }
 const q=game.queue,e=q[0],echo=el('echo')
 if(cache.pending!==e||cache.length!==q.length||cache.end!==done){
  cache.pending=e;cache.length=q.length;cache.end=done;badge.hidden=!e||done
  if(!e||done)echo.textContent=done?'对战结束':latest?'刚刚模仿了'+getLabel(latest):'等待你出牌或转向'
  else{
   const bar=document.createElement('i'),label=document.createElement('span'),time=document.createElement('b')
   label.textContent=getLabel(e)+(q.length>1?'　另有 '+(q.length-1)+' 条':'')
   echo.replaceChildren(bar,...(e.kind==='card'?[portrait(e.value)]:[]),label,time)
  }
 }
 if(e&&!done){
  const remaining=(e.due-game.frame)/rules.tick
  const clock=(Math.ceil(remaining*10)/10).toFixed(1)+' 秒'
  echo.firstChild.style.transform='scaleX('+(remaining/rules.delay)+')'
  if(echo.lastChild.textContent!==clock){echo.lastChild.textContent=clock;badge.textContent=getLabel(e)+'　'+clock}
 }
}
function ellipse(x,y,rx,ry,color,line=0){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2)
 if(line){ctx.lineWidth=line;ctx.strokeStyle=color;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}
}
function paint(){
 if(!game)return
 const t=game.time
 ctx.setTransform(1.5,0,0,1.5,0,0);ctx.clearRect(0,0,750,1000)
 if(!game.over){
  const lines=preview>=0?[trace(preview,game.sides[0].switches).points]:[]
  if(preview<0)forks.forEach((f,i)=>{
   if(!game.sides[0].switches[i])return
   lines.push([vertex(f.from,f.row,0),vertex(f.to,f.row,0)])
  })
  for(const pts of lines){
   ctx.save();ctx.beginPath()
   for(const [x,y]of pts)ctx.lineTo(x,y)
   ctx.setLineDash([7,16]);ctx.lineDashOffset=-t*48;ctx.lineCap='round'
   ctx.lineWidth=7;ctx.strokeStyle='#154678bc';ctx.stroke();ctx.lineWidth=3.5;ctx.strokeStyle='#95e1ff';ctx.stroke();ctx.restore()
  }
 }
 const drawn=[]
 for(const u of [...game.units].sort((a,b)=>a.y-b.y)){
  let x=u.x,y=u.y
  for(const offset of [0,-32,32,-53,53]){
   x=u.x+offset
   if(!drawn.some(v=>Math.abs(x-v.x)<31&&Math.abs(y-v.y)<50))break
  }
  drawn.push({x,y})
  const color=teamColor[u.team],sz=[76,89,78,91,75,86][u.type]
  const bob=u.walking?Math.abs(Math.sin(t*9+u.id))*5:0
  const jump=Math.max(0,1-(t-u.hitTime)*6)*8
  ellipse(x,y+3,35,13,'#27163685')
  ellipse(x,y,32,12,'#182035');ellipse(x,y-3,31,11,color);ellipse(x,y-4,26,8,'#344160')

  const img=art[u.type]
  if(img.naturalWidth)ctx.drawImage(img,x-sz/2,y-sz+3-bob-jump,sz,sz)
  const top=y-sz-7-bob-jump
  ctx.fillStyle='#0d1325';ctx.fillRect(x-28,top-2,56,11)
  ctx.fillStyle=t-u.blink<.12?'white':color;ctx.fillRect(x-26,top,52*u.hp/u.c.hp,7)
 }
 fx=fx.filter(f=>t-f.start<.7)
 for(const f of fx){
  const age=t-f.start,{color,x,y}=f
  ctx.save();ctx.globalAlpha=Math.min(1,(.7-age)*2.4)
  if(f.kind==='strike'&&age<.16&&f.range>65){
   ctx.beginPath();ctx.moveTo(...f.from)
   if(f.lightning)ctx.lineTo((x+f.from[0])/2+12,(y+f.from[1])/2)
   ctx.lineTo(x,y);ctx.strokeStyle=color;ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#fffbcf';ctx.lineWidth=3;ctx.stroke()
  }
  if(age<.36)ellipse(x,y,14+age*104,8+age*62,color,4-age*10)
  if(f.label){ctx.font='bold 25px system-ui';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle='#1c1632';ctx.fillStyle=color;ctx.strokeText(f.label,x,y-47-age*63);ctx.fillText(f.label,x,y-47-age*63)}
  ctx.restore()
 }
}
pads.forEach((p,lane)=>{
 p.style.left=spawn[lane][0]/7.5+'%';p.style.top=spawn[lane][1]/10+'%'
 p.onclick=()=>{
  if(!paused&&game.issue('card',selected,lane)){
   preview=-1
   const a=game.sides[0]
   selected=a.deck.slice(0,4).find(i=>cards[i].cost<=a.gold)??a.deck[0]
   render();paint()
  }
 }
})
arrows.forEach((p,i)=>p.onclick=()=>{if(!paused&&game.issue('turn',i)){render();paint()}})
for(let i=0;i<10;i++)el('meter').append(document.createElement('i'))
el('again').onclick=reset
el('resume').onclick=()=>game.over?reset():el('pause').click()
el('pause').onclick=()=>{paused=!paused;last=performance.now();render()}
el('guide').onclick=()=>el('help').showModal()
el('close').onclick=()=>el('help').close()
el('help').onclose=()=>last=performance.now()
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&game.started&&!game.over){paused=true;render()}
 last=performance.now()
})
function loop(now){
 if(game.started&&!paused&&!game.over&&!el('help').open&&!document.hidden){
  lag+=Math.min(500,Math.max(0,now-last))*rules.tick/1000
  if(lag>=1){
   while(lag>=1){game.step();lag--}
   render();paint()
  }
 }
 last=now;requestAnimationFrame(loop)
}
reset();requestAnimationFrame(loop)
