'use strict'
const cards=[
 {name:'奥术镜像',key:'mirror',cost:3,radius:128,tag:'法术',desc:'范围内每个我方生物生成一个镜像，持续 6 秒，生命为 1，伤害为本体的 30%。'},
 {name:'恶魔卫士',key:'felguard',cost:5,hp:1120,hit:150,cd:1.5,speed:58,range:54,tag:'护甲',desc:'受到的物理伤害降低 50%。每第三次攻击改为前方 140° 顺劈。'},
 {name:'地狱火',key:'infernal',cost:6,hp:1450,hit:180,cd:2,speed:43.5,range:55,radius:80,tag:'空投',desc:'2 秒后落地，火圈对附近地面敌人造成 100 点元素伤害，不伤建筑。'},
 {name:'狗头人矿工',key:'kobold',cost:1,hp:120,hit:25,cd:1,speed:73,range:48,tag:'采矿',desc:'经过外路边的金矿时停下采金。每挖到一块矿，获得 1 金。'}
]
const rules={delay:5,tick:30,goldSeconds:2,maxGold:10,health:2200,limit:120,wingHealth:850,wingHit:66,mainHit:95,towerRange:175,towerInterval:1.25}
const lanes=['左外路','左内路','右内路','右外路']
const gate=team=>[375,team?98:882]
const wingIndex=lane=>lane<2?1:2
function buildTowers(team){
 return [gate(team),[190,team?238:742],[560,team?238:742]].map(([x,y],index)=>{
  const hp=index?rules.wingHealth:rules.health
  return {x,y,team,index,base:true,hp,maxHp:hp,cd:0,blink:-1,c:{range:rules.towerRange,hit:index?rules.wingHit:rules.mainHit,cd:rules.towerInterval}}
 })
}
const wingTotal=side=>side.towers[1].hp+side.towers[2].hp
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// Each row runs west to east. The two sides traverse the very same roads in opposite order.
const rows=[
 [742,190,190,560,560],[674,183,197,553,567],[627,127,245,505,623],
 [585,100,259,491,650],[540,93,262,488,657],[490,95,261,489,655],
 [440,93,262,488,657],[395,100,259,491,650],[353,127,245,505,623],
 [306,183,197,553,567],[238,190,190,560,560]
]
const roads=lanes.map((_,lane)=>rows.map(row=>[row[lane+1],row[0]]))
const spawn=roads.map(path=>path[2])
const forks=[1,2,1,2].map((to,from)=>({row:5,from,to,name:['西桥外端','中桥西端','中桥东端','东桥外端'][from]}))
const roadside={
 mines:[{x:76,y:419},{x:674,y:561}],chests:[{x:277,y:561},{x:473,y:419}],
 refillSeconds:15,orePerMine:2,chestGold:2,chestSeconds:30
}
const vertex=(lane,step,team)=>roads[lane][team?rows.length-1-step:step]
const forkAt=(lane,step)=>forks.findIndex(f=>f.from===lane&&f.row===step)
const approach=(lane,team)=>[...rearPath(lane,1-team).reverse(),gate(1-team)]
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
const rearPath=(lane,team)=>[[lane<2?190:560,team?98:882]]
const fromMain=(side,lane)=>side.towers[wingIndex(lane)].hp<=0
const rearPad=(lane,team)=>[[195,280,470,555][lane],team?98:882]
const reflect=(p,team)=>({x:p.x,y:team?Math.max(0,980-p.y):p.y})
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
  this.mines=roadside.mines.map(m=>({...m,ore:roadside.orePerMine,next:0}))
  this.chests=roadside.chests.map(c=>({...c,next:0,opened:-100}))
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
  for(const m of this.mines)if(m.ore<roadside.orePerMine&&this.frame>=m.next){m.ore++;m.next=this.frame+rules.tick*roadside.refillSeconds}
  // A chest can be claimed once. Wait if both armies are standing beside it.
  for(const chest of this.chests){
   if(chest.next>this.frame)continue
   const near=this.units.filter(u=>!u.illusion&&u.hp>0&&dist(u,chest)<51)
   if(!near.length||near.some(u=>u.team!==near[0].team))continue
   const u=near[0],owner=this.sides[u.team],before=owner.gold
   owner.gold=Math.min(rules.maxGold,before+roadside.chestGold)
   chest.next=this.frame+rules.tick*roadside.chestSeconds;chest.opened=this.time
   this.notify('gold',{u,amount:owner.gold-before,chest})
  }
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
    const mine=this.mines.find(m=>m.ore>0&&dist(u,m)<53)
    if(mine){
     u.walking=false;u.mining=(u.mining||0)+1
     if(u.mining>=rules.tick){
      const owner=this.sides[u.team]
      if(mine.ore===roadside.orePerMine)mine.next=this.frame+rules.tick*roadside.refillSeconds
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
if(typeof module!=='undefined')module.exports={MirrorGame,rules,cards,roads,forks,trace,vertex,gate,lanes,buildTowers,wingIndex,fromMain,nearestRoad,spawn,reflect,roadside}
