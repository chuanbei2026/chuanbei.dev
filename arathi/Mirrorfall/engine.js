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
const lanes=['左路','中路','右路'],routes=['直攻','续航','回防','强攻']
const desc=['沿中桥直攻，距离最短。','从右翼绕行，在绿晶处恢复 35% 生命。','返回己方城门驻守，再次转向即可出发。','从左翼绕行，在黄晶处提升 35% 攻击力。']
const spawn=[[171,773],[375,712],[579,773]]
const left=[[171,773],[125,715],[96,648],[88,571],[91,470]],middle=[[375,712],[375,470]],right=left.map(([x,y])=>[750-x,y])
const roads=[left,middle,right]
const pathIn=(lane,team)=>roads[lane].map(([x,y])=>[x,team?940-y:y])
const laneX=[91,375,659],gate=team=>[375,team?151:789]
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function roadOut(origin,dir,team){
 const lane=dir===3?0:dir===1?2:1,back=dir===2,dest=back?team:1-team
 const path=[]
 if(origin!==lane){if(Math.abs(origin-lane)===2)path.push([375,470]);path.push([laneX[lane],470])}
 if(lane!==1)path.push([laneX[lane],470,dir===3?'power':'heal'])
 path.push(...pathIn(lane,dest).reverse().slice(1))
 if(lane!==1){const x=lane===0?1:-1;path.push([375-x*142,dest?116:824],[375-x*70,dest?113:827])}
 path.push(gate(dest));return path
}
class MirrorGame{
 constructor(notify=()=>{}){
  this.notify=notify;this.frame=0;this.time=0;this.started=false;this.over='';this.id=0
  this.queue=[];this.history=[];this.units=[];this.sides=[0,1].map(()=>({gold:rules.maxGold,hp:rules.health,dir:0,deck:[0,1,2,3,4,5],played:0}))
 }
 issue(kind,value,lane=1){
  const side=this.sides[0]
  if(this.over||!Number.isInteger(value))return false
  if(kind==='card'){
   if(!side.deck.slice(0,4).includes(value)||!Number.isInteger(lane)||!roads[lane]||cards[value].cost>side.gold)return false
  }else if(kind!=='turn'||value<0||value>3||side.dir===value)return false
  this.started=true
  const e={kind,value,lane,at:this.frame,due:this.frame+rules.delay*rules.tick}
  this.do(0,e);this.queue.push(e);return true
 }
 do(team,e){
  const side=this.sides[team],{kind,value,lane}=e
  if(kind==='turn'){
   side.dir=value
   if(value!==2)for(const u of this.units)if(u.team===team&&u.guarding)this.release(u)
  }else{
   const c=cards[value],pos=side.deck.indexOf(value)
   if(pos<0||pos>3||side.gold<c.cost)throw Error('Mirror hand out of sync')
   side.gold-=c.cost;side.deck.splice(pos,1);side.deck.push(value);side.played++
   const path=pathIn(lane,team),[x,y]=path.shift()
   const u={id:++this.id,team,type:value,lane,x,y,hp:c.hp,c,cd:.23,phase:'in',path,power:1,used:false,dead:false,hitTime:-1,blink:-1}
   this.units.push(u);this.notify('deploy',{u})
  }
  this.history.push({...e,team,frame:this.frame});this.notify('echo',{e,team})
 }
 release(u){
  u.phase='in';u.guarding=false;u.returning=false;u.lane=1;u.path=[[375,470]]
 }
 arrive(u){
  if(u.phase==='in'){
   const dir=this.sides[u.team].dir
   u.returning=dir===2;u.phase='out';u.path=roadOut(u.lane,dir,u.team)
   this.notify('route',{u,dir})
  }else if(u.returning){
   u.guarding=true;u.phase='guard'
   if(this.sides[u.team].dir!==2)this.release(u)
  }else u.phase='gate'
 }
 move(u,dt){
  if(u.guarding||u.phase==='gate')return
  let budget=u.c.speed*dt
  while(budget>0&&u.path.length){
   const [x,y,special]=u.path[0],dx=x-u.x,dy=y-u.y,len=Math.hypot(dx,dy)
   if(len>budget){u.x+=dx/len*budget;u.y+=dy/len*budget;break}
   u.x=x;u.y=y;budget-=len;u.path.shift()
   if(special&&!u.used){
    u.used=true
    if(special==='power')u.power=1.35
    else u.hp=Math.min(u.c.hp,u.hp+Math.round(.35*u.c.hp))
    this.notify('buff',{u,special})
   }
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
   if(!target&&!u.guarding&&!u.returning&&u.phase!=='in'&&dist(u,keep)<=c.range)target=keep
   u.walking=!target&&!u.guarding
   if(!target){moving.push(u);continue}
   if(u.cd>0)continue
   u.cd=c.cd;u.hitTime=this.time;const hit=Math.round(c.hit*u.power)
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
if(typeof module!=='undefined')module.exports={MirrorGame,rules,cards,roads}
