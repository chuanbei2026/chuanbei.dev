'use strict'
const cards=[
 {name:'奥术镜像',key:'mirror',cost:3,radius:128,tag:'法术',desc:'范围内每个我方生物生成一个镜像，持续 6 秒，生命为 1，伤害为本体的 30%。'},
 {name:'恶魔卫士',key:'felguard',cost:5,hp:1120,hit:150,cd:1.5,speed:58,range:54,tag:'护甲',desc:'受到的物理伤害降低 50%。每第三次攻击改为前方 140° 顺劈。'},
 {name:'地狱火',key:'infernal',cost:6,hp:1450,hit:180,cd:2,speed:43.5,range:55,radius:80,tag:'空投',desc:'2 秒后落地，火圈对附近地面敌人造成 100 点元素伤害，不伤建筑。'},
 {name:'狗头人矿工',key:'kobold',cost:1,hp:120,hit:25,cd:1,speed:73,range:48,tag:'采矿',desc:'经过湖心两侧的金矿时停下采金。每挖到一块矿，获得 1 金。'}
]
const rules={delay:5,tick:30,goldSeconds:2,maxGold:10,health:2200,limit:120,wingHealth:850,wingHit:66,mainHit:95,towerRange:175,towerInterval:1.25}
const lanes=['左外路','左内路','右内路','右外路']
const gate=team=>[375,team?83:887]
const wingIndex=lane=>lane<2?1:2
function buildTowers(team){
 return [gate(team),[190,team?264:706],[560,team?264:706]].map(([x,y],index)=>{
  const hp=index?rules.wingHealth:rules.health
  return {x,y,team,index,base:true,hp,maxHp:hp,cd:0,blink:-1,c:{range:rules.towerRange,hit:index?rules.wingHit:rules.mainHit,cd:rules.towerInterval}}
 })
}
const wingTotal=side=>side.towers[1].hp+side.towers[2].hp
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// Each row runs west to east. The two sides traverse the very same roads in opposite order.
const rows=[
 [822,106,276,474,644],[742,99,277,473,651],[672,96,264,486,654],
 [592,86,270,480,664],[536,97,256,494,653],[485,94,255,495,656],
 [434,97,256,494,653],[378,86,270,480,664],[298,96,264,486,654],
 [228,99,277,473,651],[148,106,276,474,644]
]
const roads=lanes.map((_,lane)=>rows.map(row=>[row[lane+1],row[0]]))
const spawn=roads.map(path=>path[2])
const forks=[
 {row:3,from:0,to:1,name:'左侧入口'},{row:3,from:3,to:2,name:'右侧入口'},
 {row:5,from:1,to:2,name:'木桥西端'},{row:5,from:2,to:1,name:'木桥东端'},
 {row:7,from:1,to:0,name:'左侧出口'},{row:7,from:2,to:3,name:'右侧出口'}
]
const vertex=(lane,step,team)=>roads[lane][team?rows.length-1-step:step]
const forkAt=(lane,step)=>forks.findIndex(f=>f.from===lane&&f.row===step)
const approach=(lane,team)=>{
 const y=team?822:148,sign=lane<2?-1:1,finish=[]
 if(lane===0||lane===3)finish.push([375+sign*100,y])
 return [...finish,[375+sign*45,y+(team?16:-16)],gate(1-team)]
}
// Read each junction exactly once. Crossing a connector never triggers its reverse arrow.
function trace(lane,settings,team=0,fromMain=false){
 const points=fromMain?[gate(team),...rearPath(lane,team)]:[],visits=[lane]
 for(let row=fromMain?0:2;row<rows.length;row++){
  points.push(vertex(lane,row,team))
  const i=forkAt(lane,row)
  if(i>=0&&settings[i]){lane=forks[i].to;visits.push(lane);points.push(vertex(lane,row,team))}
 }
 return {points:points.concat(approach(lane,team)),visits}
}
const rearPath=(lane,team)=>[[lane<2?314:436,team?134:836]]
const fromMain=(side,lane)=>side.towers[wingIndex(lane)].hp<=0
const rearPad=(lane,team)=>[[200,286,464,550][lane],team?148:822]
const reflect=(p,team)=>({x:p.x,y:team?970-p.y:p.y})
function nearestRoad(x,y){
 let best=Infinity,result
 for(let lane=0;lane<4;lane++)for(let i=0;i<10;i++){
  const [a,b]=roads[lane][i],[c,d]=roads[lane][i+1],dx=c-a,dy=d-b
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
  const px=a+t*dx,py=b+t*dy,delta=Math.hypot(px-x,py-y)
  if(delta<best){best=delta;result={lane,x:px,y:py,segment:i}}
 }
 return result
}
class MirrorGame{
 constructor(notify=()=>{}){
  this.notify=notify;this.frame=0;this.time=0;this.started=false;this.over='';this.id=0
  this.queue=[];this.history=[];this.units=[];this.drops=[]
  this.mines=[180,570].map(x=>({x,y:485,ore:2,next:0}))
  this.sides=[0,1].map(team=>({gold:rules.maxGold,towers:buildTowers(team),get hp(){return this.towers[0].hp},switches:forks.map(()=>false),deck:[0,1,2,3],played:0}))
 }
 eligible(team,point){
  return this.units.filter(u=>u.team===team&&!u.illusion&&u.hp>0&&dist(u,point)<=cards[0].radius)
 }
 issue(kind,value,lane=1,point=null){
  const side=this.sides[0]
  if(this.over||!Number.isInteger(value))return false
  if(kind==='card'){
   if(!side.deck.includes(value)||!Number.isInteger(lane)||!roads[lane]||cards[value].cost>side.gold)return false
   if(value===0||value===2){
    if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<0||point.x>750||point.y<0||point.y>1000)return false
    point={x:point.x,y:point.y}
    if(value===0&&!this.eligible(0,point).length)return false
    lane=nearestRoad(point.x,point.y).lane
   }else point=null
  }else if(kind!=='turn'||value<0||value>=forks.length)return false
  this.started=true
  const e={kind,value,lane,point,turn:kind==='turn'?!side.switches[value]:null,at:this.frame,due:this.frame+rules.delay*rules.tick}
  this.do(0,e);this.queue.push(e);return true
 }
 spawn(team,type,lane,x,y,row,path){
  const c=cards[type],u={id:++this.id,team,type,lane,x,y,hp:c.hp,c,cd:.23,phase:'road',row,path,hits:0,hitTime:-1,blink:-1}
  this.units.push(u);this.notify('deploy',{u});return u
 }
 do(team,e){
  const side=this.sides[team],{kind,value,lane}=e
  let origin=null
  if(kind==='turn')side.switches[value]=e.turn
  else{
   const c=cards[value],pos=side.deck.indexOf(value)
   if(pos<0||(!team&&side.gold<c.cost))throw Error('Mirror hand out of sync')
   // Echoes are guaranteed even when a miner on the other side did not reach the ore.
   side.gold=Math.max(0,side.gold-c.cost);side.deck.splice(pos,1);side.deck.push(value);side.played++
   if(value===0){
    const p=reflect(e.point,team)
    for(const source of this.eligible(team,p)){
     const u={...source,id:++this.id,path:source.path.slice(),hp:1,illusion:true,expires:this.frame+6*rules.tick,blink:-1,mining:0}
     this.units.push(u);this.notify('deploy',{u})
    }
    this.notify('mirror',{...p,team})
   }else if(value===2){
    const p=reflect(e.point,team)
    this.drops.push({...p,team,due:this.frame+rules.tick*2})
   }else{
    origin=fromMain(side,lane)?'main':'forward'
    const home=origin==='main',row=home?0:3
    const [x,y]=home?gate(team):vertex(lane,2,team)
    const path=home?[...rearPath(lane,team),vertex(lane,0,team)]:[vertex(lane,3,team)]
    const u=this.spawn(team,value,lane,x,y,row,path)
    if(home)this.notify('fallback',{u})
   }
  }
  this.history.push({...e,team,frame:this.frame,origin});this.notify('echo',{e,team,origin})
 }
 land(drop){
  const {x,y,team}=drop,q=nearestRoad(x,y),row=team?10-q.segment:q.segment+1
  const u=this.spawn(team,2,q.lane,x,y,row,[[q.x,q.y],vertex(q.lane,row,team)])
  const tower=this.sides[1-team].towers[wingIndex(q.lane)]
  if(row>=8&&tower.hp&&dist(tower,drop)>108){
   u.row=8;u.path=[[q.x,q.y],vertex(q.lane,8,team)]
  }
  for(const v of this.units){
   if(v.team===team||dist(v,drop)>cards[2].radius)continue
   v.hp=Math.max(0,v.hp-100);v.blink=this.time
   if(!v.hp)this.notify('death',{u:v})
  }
  this.units=this.units.filter(v=>v.hp>0)
  this.notify('ring',drop)
 }
 arrive(u){
  if(u.phase==='approach'){u.phase='gate';return}
  if(u.row===rows.length-1){
   u.path=approach(u.lane,u.team);u.phase='approach';return
  }
  const i=forkAt(u.lane,u.row)
  if(i>=0){
   if(this.sides[u.team].switches[i]){
    u.lane=forks[i].to
    u.path.push(vertex(u.lane,u.row,u.team))
   }
   this.notify('route',{u,index:i})
  }
  u.path.push(vertex(u.lane,++u.row,u.team))
 }
 move(u,dt){
  if(u.phase==='gate')return
  let budget=u.c.speed*dt
  while(budget>0&&u.path.length){
   const [x,y]=u.path[0],dx=x-u.x,dy=y-u.y,len=Math.hypot(dx,dy)
   if(len>budget){u.x+=dx/len*budget;u.y+=dy/len*budget;break}
   u.x=x;u.y=y;budget-=len;u.path.shift()
   if(!u.path.length)this.arrive(u)
  }
 }
 step(){
  if(!this.started||this.over)return
  const dt=1/rules.tick
  this.frame++;this.time=this.frame*dt
  for(let i=0;i<2;i++){
   const tick=this.frame-i*rules.delay*rules.tick
   if(tick>0&&tick%(rules.goldSeconds*rules.tick)===0)this.sides[i].gold=Math.min(rules.maxGold,this.sides[i].gold+1)
  }
  while(this.queue.length&&this.queue[0].due<=this.frame)this.do(1,this.queue.shift())
  while(this.drops.length&&this.drops[0].due<=this.frame)this.land(this.drops.shift())
  this.units=this.units.filter(u=>!u.illusion||u.expires>this.frame)
  for(const m of this.mines)if(m.ore<2&&this.frame>=m.next){m.ore++;m.next=this.frame+450}
  const changes=new Map(),moving=[]
  const change=(u,d)=>{
   const damage=u.type===1?Math.round(-d*.5):-d
   changes.set(u,(changes.get(u)||0)-damage);return damage
  }
  // Resolve tower and troop volleys against the same start-of-tick positions.
  for(const side of this.sides)for(const tower of side.towers){
   if(!tower.hp)continue
   tower.cd-=dt
   if(tower.cd>0)continue
   let target=null,best=tower.c.range
   for(const unit of this.units){
    if(unit.team===tower.team)continue
    const distance=dist(unit,tower)
    if(distance<=best){target=unit;best=distance}
   }
   if(!target)continue
   tower.cd=tower.c.cd
   const damage=change(target,-tower.c.hit)
   this.notify('strike',{u:tower,target,damage})
  }
  for(const u of this.units){
   const side=1-u.team,towers=this.sides[side].towers,keep=towers[0],wing=towers[wingIndex(u.lane)],c=u.c
   u.cd-=dt
   let target=null,best=c.range+.1
   for(const v of this.units)if(v.team===side&&dist(u,v)<best){target=v;best=dist(u,v)}
   if(!target&&u.row>=8){
    if(wing.hp&&dist(u,wing)<=c.range+56)target=wing
    else if(!wing.hp&&dist(u,keep)<=c.range+26)target=keep
   }
   if(!target&&u.type===3&&!u.illusion){
    const mine=this.mines.find(m=>m.ore>0&&dist(u,m)<93)
    if(mine){
     u.walking=false;u.mining=(u.mining||0)+1
     if(u.mining>=rules.tick){
      const owner=this.sides[u.team]
      if(mine.ore===2)mine.next=this.frame+450
      mine.ore--;u.mining=0;owner.gold=Math.min(rules.maxGold,owner.gold+1)
      this.notify('gold',{u})
     }
     continue
    }
   }
   u.mining=0;u.walking=!target
   if(!target){moving.push(u);continue}
   if(u.cd>0)continue
   u.cd=c.cd;u.hitTime=this.time;u.hits++
   const hit=Math.round(c.hit*(u.illusion ? .3 : 1))
   const damage=change(target,-hit)
   if(u.type===1&&u.hits%3===0){
    const angle=Math.atan2(target.y-u.y,target.x-u.x)
    for(const v of this.units)if(v!==target&&v.team===side&&dist(u,v)<=80&&Math.cos(Math.atan2(v.y-u.y,v.x-u.x)-angle)>=Math.cos(70*Math.PI/180))change(v,-hit)
    this.notify('cleave',{u,angle})
   }
   this.notify('strike',{u,target,damage})
  }
  for(const [u,d]of changes){u.hp=Math.max(0,Math.min(u.base?u.maxHp:u.c.hp,u.hp+d));u.blink=this.time;if(u.hp<=0)this.notify('death',{u})}
  for(const u of moving)if(u.hp>0)this.move(u,dt)
  this.units=this.units.filter(u=>u.hp>0)
  let [a,b]=this.sides
  if(!a.hp||!b.hp||this.frame>=rules.limit*rules.tick){
   const lead=a.hp-b.hp||(a.hp?wingTotal(a)-wingTotal(b):0)
   this.over=!lead?'平局':lead>0?'胜利':'落败';this.notify('finish',{})
  }
 }
}
if(typeof module!=='undefined')module.exports={MirrorGame,rules,cards,roads,forks,trace,vertex,gate,lanes,buildTowers,wingIndex,fromMain,nearestRoad,spawn,reflect}
