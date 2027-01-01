'use strict'
const el=id=>document.getElementById(id)
const ctx=el('canvas').getContext('2d')
function asset(file){
 const img=new Image();img.onload=()=>paint();img.src=file+'.webp';return img
}
const art=cards.map(c=>asset(c.key+'-card'))
const actors=cards.map(c=>c.key==='mirror'?null:asset(c.key+'-motion'))
const treasure=asset('chest'),seal=asset('seal'),ore=asset('mine-motion'),meteor=asset('meteor-motion')
let aim=null,notice=''
const cast=el('target')
const towerArt=['keep-blue','keep-red','guard-blue','guard-red'].map(name=>{
 const img=new Image();img.onload=()=>paint();img.src=name+'.webp';return img
})
const pads=lanes.map((name,lane)=>{
 const btn=document.createElement('button')
 btn.setAttribute('aria-label','部署到'+name);btn.textContent='＋';btn.title=name
 el('pads').append(btn);return btn
})
const arrows=forks.map((f,i)=>{
 const btn=document.createElement('button'),[x,y]=vertex(f.from,f.row,0)
 btn.style.left=x/7.5+'%';btn.style.top=y/10+'%'
 btn.dataset.turn=f.to>f.from?'right':'left'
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
const getLabel=e=>e.kind==='turn'?turnLabel(e.value,e.turn):((e.origin==='main'?'主塔出兵':e.value===0?'选区':lanes[e.lane])+' · '+cards[e.value].name)
function notify(kind,p){
 if(kind==='echo'){
  if(p.team){
   latest={...p.e,origin:p.origin}
   if(latest.kind==='turn'){
    const f=forks[latest.value],[x,y]=vertex(f.from,f.row,1)
    fx.push({kind:'turn',x,y,start:game.time,color:teamColor[1],label:latest.turn?(f.to>f.from?'→':'←'):'↓'})
   }
  }
  return
 }
 if(kind==='finish'||kind==='route')return
 if(['ring','mirror','cleave','fallback','gold'].includes(kind)){
  const a=p.chest||p.u||p
  fx.push({kind,x:a.x,y:a.y,start:game.time,angle:p.angle,color:kind==='gold'?'#ffe363':'#fee2a8',label:kind==='gold'?(p.amount===0?'金币已满':'+'+(p.amount??1)+' 金'):kind==='fallback'?'主塔出兵':''})
  return
 }
 const {u,target,damage}=p
 if(u.base&&kind==='strike')u.shotAt=game.time
 if(kind==='death'&&u.base){
  u.fellAt=game.time
  fx.push({kind:'ruin',x:u.x,y:u.y,start:game.time,color:'#ffdc9e',label:['主塔摧毁','左塔摧毁','右塔摧毁'][u.index]})
  return
 }
 const color=teamColor[u.team]
 const x=target?target.x:u.x,y=target?target.y-28:u.y
 const label=kind==='strike'?'−'+damage:''
 fx.push({kind,x,y,from:[u.x,u.y-36],start:game.time,color,label,range:u.c.range,lightning:false})
}
function reset(){
 game=new MirrorGame(notify);paused=false;preview=-1;selected=1;aim=null;notice='';fx=[];latest=null;cache={}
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
  const summary=side.towers.map((t,j)=>['主塔','左塔','右塔'][j]+' '+(t.hp||'已摧毁')).join('，')
  if(cache[key+'Towers']!==summary){
   el(key+'Hp').parentElement.setAttribute('aria-label',(i?'千面镜':'我方')+'，'+summary)
   el(key+'Hp').parentElement.title=summary;cache[key+'Towers']=summary
  }
  if(cache[key]!==side.hp){setText(key+'Hp',side.hp);el(key+'Bar').style.width=side.hp/rules.health*100+'%';cache[key]=side.hp}
 }
 const signature=[...a.deck,a.gold,selected,preview,notice,...a.towers.map(t=>!!t.hp),...a.switches,...b.switches,...b.deck,lock,game.started,game.over].join('/')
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
    btn.onclick=()=>{selected=i;aim=null;notice='';preview=-1;render();paint()};return btn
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
  const special=selected===0||selected===2
  const prompt=selected===0?'点战场选区，复制范围内的友军':selected===2?'点战场选择空投位置':'点蓝色 ＋ 出兵'
  setText('hint',c.name+' · '+(need>0?'还差 '+need+' 金':notice||prompt))
  setText('detail',c.tag+' · '+c.desc)
  cast.hidden=lock||!special||need>0
  cast.setAttribute('aria-label',selected===0?'选择镜像区域':'选择地狱火落点')
  el('pads').hidden=special
  pads.forEach((p,lane)=>{
   const home=fromMain(a,lane),[x,y]=home?rearPad(lane,0):spawn[lane]
   p.disabled=lock||need>0
   p.style.left=x/7.5+'%';p.style.top=y/10+'%'
   p.title=(home?'主塔':'前塔')+'出兵 · '+lanes[lane]
   p.setAttribute('aria-label','部署到'+lanes[lane]+(home?'（主塔）':''))
  })
  arrows.forEach((p,i)=>{
   const state=a.switches[i],f=forks[i]
   p.disabled=lock;p.setAttribute('aria-pressed',state)
   p.setAttribute('aria-label',f.name+'，'+lanes[f.from]+'切换至'+lanes[f.to])
   p.title=turnLabel(i,state)+'，点击切换为'+(state?'直行':lanes[f.to])
  })
  pathLabels.forEach((p,i)=>{
   const list=trace(i,a.switches,0,fromMain(a,i)).visits
   p.disabled=lock;p.setAttribute('aria-pressed',preview===i)
   p.title=list.map(j=>lanes[j]).join(' → ')+'，点击查看路线'
   const name=document.createElement('span'),route=document.createElement('small')
   name.textContent=lanes[i];route.textContent=list.length===1?'直行':list.map(j=>j+1).join('→')
   p.replaceChildren(name,route)
  })
  setText('redWay',b.switches.some(Boolean)?'已转向 '+b.switches.filter(Boolean).length+' 处':'各路直行')
  el('pause').disabled=done||!game.started;setText('pause',paused?'继续':'暂停')
  el('mask').hidden=!lock||(done&&(!a.hp||!b.hp))
  if(lock){
   setText('result',game.over||'已暂停')
   setText('score','主塔　'+a.hp+' 对 '+b.hp+'\n前塔合计　'+wingTotal(a)+' 对 '+wingTotal(b))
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
function drawTower(t,now){
 const {x,hp,maxHp,team,index}=t
 const y=t.y-(index?19:22)
 const width=index?65:87

 const img=towerArt[(index?2:0)+team],size=index?105:135
 const elapsed=now-(t.shotAt??-10)
 const step=hp?(elapsed<.72?Math.min(15,Math.floor(elapsed*10)+1):0):
  Math.min(31,16+Math.floor((now-t.fellAt)*(index?16:8)))
 ellipse(x,y+size*.23,size*.30,size*.15,'#29170765')
 if(img.naturalWidth){
  ctx.save()
  ctx.shadowColor='#0b142883';ctx.shadowBlur=4;ctx.shadowOffsetX=2;ctx.shadowOffsetY=4
  ctx.drawImage(img,step%8*192,Math.floor(step/8)*192,192,192,x-size/2,y-size/2,size,size)
  ctx.restore()
 }
 if(!hp)return
 const top=y-(index?50:62)
 ctx.fillStyle='#261b1a';ctx.fillRect(x-width/2-3,top-3,width+6,14)
 ctx.fillStyle=now-t.blink<.13?'#fff':teamColor[team];ctx.fillRect(x-width/2,top,width*hp/maxHp,8)
 ctx.fillStyle='#ffffff4d';ctx.fillRect(x-width/2,top,width*hp/maxHp,2)
}
function lakeLight(t){
 // Narrow bands of moonlight and two intermittent rings stay inside the lake surface.
 ctx.save()
 for(let i=0;i<8;i++){
  const phase=t*1.08+i*1.72
  const x=374+Math.sin(phase)*10,y=350+i*4+Math.sin(phase*.7)*1.4
  ctx.globalAlpha=.18+.15*Math.sin(phase)
  ellipse(x,y,7+6*Math.cos(phase),.9,'#ffdfae')
 }
 for(const [x,y,offset] of [[565,416,0],[182,562,2.5],[375,606,5]]){
  const k=(t+offset)%7
  if(k>=3)continue
  ctx.globalAlpha=.3*Math.sin(Math.PI*k/3)
  ellipse(x,y,3+k*10,1.6+k*4.4,'#aeddf7',1.5)
 }
 ctx.restore()
}
function paint(){
 if(!game)return
 const t=game.time+(game.fade||0)
 ctx.setTransform(1.5,0,0,1.5,0,0);ctx.clearRect(0,0,750,1000)
 lakeLight(t)
 if(!game.over){
  const lines=preview>=0?[trace(preview,game.sides[0].switches,0,fromMain(game.sides[0],preview)).points]:[]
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
 for(const side of game.sides)for(const tower of side.towers)drawTower(tower,t)
 for(const m of game.mines){
  ellipse(m.x,m.y+4,24,8,"#29170755")
  if(ore.naturalWidth&&m.ore){
   const sz=m.ore===1?45:59;ctx.drawImage(ore,m.x-sz/2,m.y-sz+10,sz,sz)
  }
 }
 for(const c of game.chests){
  const age=t-c.opened,ready=game.frame>=c.next
  if(!ready&&age>1.4)continue
  const frame=ready?0:Math.min(7,Math.floor(age*16))
  ctx.save()
  if(!ready)ctx.globalAlpha=Math.min(1,(1.4-age)*2.5)
  ellipse(c.x,c.y+4,20,7,'#2917077d')
  if(treasure.naturalWidth)ctx.drawImage(treasure,frame*144,0,144,144,c.x-41,c.y-69,82,82)
  ctx.restore()
 }
 if(aim&&!cast.hidden){
  const r=cards[selected].radius,color=selected===0?'#71dfff':'#a5ff58'
  ellipse(aim.x,aim.y,r,r,color+'35');ellipse(aim.x,aim.y,r,r,color,3)
  if(selected===0)for(const u of game.eligible(0,aim))ellipse(u.x,u.y,37,15,color,4)
 }
 for(const d of game.drops){
  const k=Math.max(0,(d.due-game.frame)/rules.tick/2)
  ellipse(d.x,d.y,80,80,'#85ff2838');ellipse(d.x,d.y,80,80,'#affc54',3)
  ellipse(d.x,d.y,80*k,80*k,teamColor[d.team],4)
  if(meteor.naturalWidth)ctx.drawImage(meteor,d.x-55,d.y-58-Math.min(d.y,360)*k*k,110,110)
 }
 arrows.forEach((btn,i)=>{
  const [x,y]=vertex(i,5,0)
  btn.classList.toggle('occupied',game.units.some(u=>Math.hypot(x-u.x,y+29-u.y)<54))
 })
 const drawn=[]
 for(const u of [...game.units].sort((a,b)=>a.y-b.y)){
  let x=u.x,y=u.y
  for(const offset of [0,-32,32,-53,53]){
   x=u.x+offset
   if(!drawn.some(v=>Math.abs(x-v.x)<31&&Math.abs(y-v.y)<50))break
  }
  drawn.push({x,y})
  const color=teamColor[u.team],sz=[0,119,107,103][u.type]
  const bob=0
  const jump=Math.max(0,1-(t-u.hitTime)*6)*8
  ellipse(x,y+3,35,13,'#27163685')
  ellipse(x,y,32,12,'#182035');ellipse(x,y-3,31,11,color);ellipse(x,y-4,26,8,'#344160')

  const img=actors[u.type]
  const attacking=t-u.hitTime<u.c.cd&&!u.walking&&!u.mining
  const cycle=u.type===2?2.4:u.type===1?1:1.33
  const frame=attacking?8+Math.floor((t-u.hitTime)/u.c.cd*8):u.mining?8+Math.floor(u.mining/30*8):Math.floor(t/cycle*8)%8
  if(img.naturalWidth){
   ctx.save()
   if(u.illusion){ctx.globalAlpha=.68;ctx.filter='sepia(1) hue-rotate(155deg) saturate(3) brightness(1.55)'}
   ctx.drawImage(img,frame%8*144,frame>=8?144:0,144,144,x-sz/2,y-sz+8-jump,sz,sz)
   ctx.restore()
  }
  const top=y-[0,84,93,67][u.type]-jump
  ctx.fillStyle='#0d1325';ctx.fillRect(x-28,top-2,56,11)
  ctx.fillStyle=t-u.blink<.12?'white':color;ctx.fillRect(x-26,top,52*(u.illusion?1:u.hp/u.c.hp),7)
 }
 fx=fx.filter(f=>t-f.start<.7)
 for(const f of fx){
  const age=t-f.start,{color,x,y}=f
  ctx.save();ctx.globalAlpha=Math.min(1,(.7-age)*2.4)
  if(f.kind==='mirror'){
   if(seal.naturalWidth){ctx.globalAlpha*=.72;ctx.drawImage(seal,x-128,y-128,256,256)}
   ellipse(x,y,128,128,'#97dfff',3)
  }
  if(f.kind==='ring')ellipse(x,y,Math.min(80,age*245),Math.min(80,age*245),'#b3ff46',9)
  if(f.kind==='cleave'){
   ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,80,f.angle-1.222,f.angle+1.222)
   ctx.closePath();ctx.fillStyle='#ffae434f';ctx.fill();ctx.strokeStyle='#ffd87b';ctx.lineWidth=3;ctx.stroke()
  }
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
function playCard(lane,point){
 if(paused||game.over)return
 if(game.issue('card',selected,lane,point)){
  preview=-1;aim=null;notice=''
  const side=game.sides[0]
  selected=side.gold>=cards[1].cost?1:3
 }else if(selected===0)notice='范围内没有可复制的我方生物，未扣金'
 render();paint()
}
pads.forEach((p,lane)=>{p.onclick=()=>playCard(lane,null)})
function at(ev){
 const b=cast.getBoundingClientRect()
 return {x:(ev.clientX-b.left)*750/b.width,y:(ev.clientY-b.top)*1000/b.height}
}
cast.onpointermove=ev=>{aim=at(ev);paint()}
cast.onpointerleave=()=>{aim=null;paint()}
cast.onclick=ev=>{const point=ev.detail?at(ev):aim||{x:375,y:490};playCard(1,point)}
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
 if(game.over&&el('mask').hidden&&!el('help').open&&!document.hidden){
  game.fade=(game.fade||0)+Math.min(.12,Math.max(0,now-last)/1000)
  paint()
  if(game.fade>=2.05)el('mask').hidden=false
 }
 last=now;requestAnimationFrame(loop)
}
reset();requestAnimationFrame(loop)
