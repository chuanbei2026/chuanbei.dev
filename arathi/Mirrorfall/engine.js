'use strict'
const cards=[
 {name:'赤尾斥候',cost:2,hp:290,hit:66,cd:.76,speed:104,range:47,tag:'快攻',desc:'移动最快，适合抢在镜像出现前冲过路口。'},
 {name:'星盾卫士',cost:3,hp:940,hit:85,cd:1.28,speed:53,range:50,tag:'前排',desc:'高生命值，在前排拦截敌人，保护后方射手。'},
 {name:'暮色游侠',cost:3,hp:335,hit:96,cd:1.04,speed:65,range:166,tag:'远程',desc:'远距离射击，可以隔着水面支援另一条路。'},
 {name:'破门山羊',cost:4,hp:870,hit:128,cd:1.4,speed:71,range:50,tag:'攻城',desc:'只攻击建筑，撞击敌方城门造成双倍伤害。'},
 {name:'花芽医师',cost:2,hp:375,hit:44,cd:1.1,speed:63,range:124,tag:'治疗',desc:'优先为附近受伤的同伴恢复 95 生命，否则远程攻击。'},
 {name:'雷光术士',cost:4,hp:460,hit:148,cd:1.62,speed:57,range:133,tag:'群攻',desc:'雷击目标，同时伤害其周围 85 范围内的敌人。'}
]
const rules={delay:5,tick:30,goldSeconds:2,maxGold:10,health:2200,limit:120}
const lanes=['左外路','左内路','右内路','右外路']
const gate=team=>[375,team?100:884]
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// Each row runs west to east. The two sides traverse the very same roads in opposite order.
const rows=[
 [803,107,273,477,643],[740,100,280,470,650],[664,78,254,496,672],
 [586,80,273,477,670],[535,92,262,488,658],[480,96,253,497,654],
 [425,77,258,492,673],[367,80,273,477,670],[292,96,262,488,654],
 [218,106,263,487,644],[156,112,282,468,638]
]
const roads=lanes.map((_,lane)=>rows.map(row=>[row[lane+1],row[0]]))
const spawn=roads.map(path=>path[0])
const forks=[
 {row:3,from:0,to:1,name:'左侧入口'},{row:3,from:3,to:2,name:'右侧入口'},
 {row:5,from:1,to:2,name:'木桥西端'},{row:5,from:2,to:1,name:'木桥东端'},
 {row:7,from:1,to:0,name:'左侧出口'},{row:7,from:2,to:3,name:'右侧出口'}
]
const vertex=(lane,step,team)=>roads[lane][team?rows.length-1-step:step]
const forkAt=(lane,step)=>forks.findIndex(f=>f.from===lane&&f.row===step)
const approach=(lane,team)=>{
 const y=team?803:156,sign=lane<2?-1:1,finish=[]
 if(lane===0||lane===3)finish.push([375+sign*100,y])
 return [...finish,[375+sign*45,y+(team?19:-14)],gate(1-team)]
}
// Read each junction exactly once. Crossing a connector never triggers its reverse arrow.
function trace(lane,settings,team=0){
 const points=[],visits=[lane]
 for(let row=0;row<rows.length;row++){
  points.push(vertex(lane,row,team))
  const i=forkAt(lane,row)
  if(i>=0&&settings[i]){lane=forks[i].to;visits.push(lane);points.push(vertex(lane,row,team))}
 }
 return {points:points.concat(approach(lane,team)),visits}
}
class MirrorGame{
 constructor(notify=()=>{}){
  this.notify=notify;this.frame=0;this.time=0;this.started=false;this.over='';this.id=0
  this.queue=[];this.history=[];this.units=[];this.sides=[0,1].map(()=>({gold:rules.maxGold,hp:rules.health,switches:forks.map(()=>false),deck:[0,1,2,3,4,5],played:0}))
 }
 issue(kind,value,lane=1){
  const side=this.sides[0]
  if(this.over||!Number.isInteger(value))return false
  if(kind==='card'){
   if(!side.deck.slice(0,4).includes(value)||!Number.isInteger(lane)||!roads[lane]||cards[value].cost>side.gold)return false
  }else if(kind!=='turn'||value<0||value>=forks.length)return false
  this.started=true
  const e={kind,value,lane,turn:kind==='turn'?!side.switches[value]:null,at:this.frame,due:this.frame+rules.delay*rules.tick}
  this.do(0,e);this.queue.push(e);return true
 }
 do(team,e){
  const side=this.sides[team],{kind,value,lane}=e
  if(kind==='turn'){
   side.switches[value]=e.turn
  }else{
   const c=cards[value],pos=side.deck.indexOf(value)
   if(pos<0||pos>3||side.gold<c.cost)throw Error('Mirror hand out of sync')
   side.gold-=c.cost;side.deck.splice(pos,1);side.deck.push(value);side.played++
   const [x,y]=vertex(lane,0,team),path=[vertex(lane,1,team)]
   const u={id:++this.id,team,type:value,lane,x,y,hp:c.hp,c,cd:.23,phase:'road',row:1,path,hitTime:-1,blink:-1}
   this.units.push(u);this.notify('deploy',{u})
  }
  this.history.push({...e,team,frame:this.frame});this.notify('echo',{e,team})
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
  const changes=new Map(),base=[0,0],moving=[]
  const change=(u,d)=>changes.set(u,(changes.get(u)||0)+d)
  for(const u of this.units){
   const side=1-u.team,[x,y]=gate(side),keep={x,y,base:true,team:side},c=u.c
   u.cd-=dt
   let target=null,best=c.range+.1,healing=false
   if(u.type===4){
    for(const v of this.units)if(v!==u&&v.team===u.team&&v.hp<v.c.hp&&dist(u,v)<=c.range&&(!target||v.hp/v.c.hp<target.hp/target.c.hp))target=v
    healing=!!target
   }
   if(!healing&&u.type!==3){
    for(const v of this.units)if(v.team!==u.team){
     let d=dist(u,v)
     if(d<best){target=v;best=d}
    }
   }
   if(!target&&u.phase!=='road'&&dist(u,keep)<=c.range)target=keep
   u.walking=!target
   if(!target){moving.push(u);continue}
   if(u.cd>0)continue
   u.cd=c.cd;u.hitTime=this.time;const hit=c.hit
   if(healing)change(target,95)
   else if(target.base)base[side]+=hit*(u.type===3?2:1)
   else{change(target,-hit);if(u.type===5)for(const v of this.units)if(v!==target&&v.team===side&&dist(target,v)<85)change(v,-hit)}
   this.notify('strike',{u,target,healing,damage:healing?95:hit*(target.base&&u.type===3?2:1)})
  }
  for(const [u,d]of changes){u.hp=Math.min(u.c.hp,u.hp+d);u.blink=this.time;if(u.hp<=0)this.notify('death',{u})}
  for(const u of moving)if(u.hp>0)this.move(u,dt)
  this.units=this.units.filter(u=>u.hp>0)
  for(let i=0;i<2;i++)this.sides[i].hp=Math.max(0,this.sides[i].hp-base[i])
  let [a,b]=this.sides
  if(!a.hp||!b.hp||this.frame>=rules.limit*rules.tick){
   this.over=a.hp===b.hp?'平局':a.hp>b.hp?'胜利':'落败';this.notify('finish',{})
  }
 }
}
if(typeof module!=='undefined')module.exports={MirrorGame,rules,cards,roads,forks,trace,vertex,gate,lanes}
