const vm = require('vm'),
  fs = require('fs'),
  assert = require('assert')
let el = {
  style: {},
  buttons: [],
  append(b) {
    this.buttons.push(b)
  },
  close() {
    this.buttons = []
  },
  set innerHTML(html) {
    this.buttons = []
  },
  showModal() {},
  getContext() {
    return new Proxy({}, { get: () => () => ({ data: [], addColorStop() {} }) })
  },
}
let env = {
  matchMedia: () => ({ matches: false }),
  document: {
    getElementById: () => el,
    querySelector: () => el,
    createElement: (tag) => (tag === 'button' ? {} : el),
  },
  performance,
  allBuilds: Boolean(process.env.ALL_BUILDS),
  requestAnimationFrame() {},
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  Image: class {
    decode() {}
  },
  console,
  assert,
}
for (let k of [
  'onkeydown',
  'onkeyup',
  'onblur',
  'onresize',
  'oncontextmenu',
  'onpointerup',
  'onpointercancel',
  'onpointermove',
  'onpointerdown',
])
  env[k] = null
vm.runInNewContext(
  fs.readFileSync('./energy.js', 'utf8') +
    '\n' +
    fs.readFileSync('./insignia.js', 'utf8') +
    '\n' +
    fs.readFileSync('./perks.js', 'utf8') +
    '\n' +
    fs.readFileSync('./game.js', 'utf8') +
    `
start();update(.02,[]);scene()
mode=0;enemies=[];solids=[];enemy(0,10,0);shoot();shoot();shoot();assert.equal(kills,0);shoot();assert.equal(kills,1)
start()
for(let j=0;j<635;j++){
  update(.02,[])
  if(j<627)assert.equal(enemies.length,0)
  if(j===550)assert(director.ports.some(h=>h.warn&&h.open>0))
}
assert.equal(enemies.length,1)
assert(enemies[0].depth>1)
const first=enemies[0]
let depth=first.depth
for(let i=0;i<300;i++){
  update(.02,[])
  assert(first.depth<=depth&&depth-first.depth<.019)
  depth=first.depth
  if(i<260)assert.equal(first.speed,0)
}
assert.equal(first.climb,1)
assert.equal(first.depth,0)
console.log('Checked quiet opening, seal release and continuous emergence')
start()
for(let j=0;j<2500;j++){
  p.hp=100
  update(.02,[])
}
assert.equal(count,0)
assert.equal(director.patrol,2)
assert(serial>=3)
assert.deepEqual(waves.map(w=>w.length),[3,6,9,12])
start()
time=13.1
for (let i of [2,1,0]){
  p.x=cores[i].x;p.z=cores[i].z-3
  update(.02,[])
  assert.equal(cores[i].duration,16+(2-i)*2)
  assert.equal(count,0)
}
assert.equal(director.linked.size,3)
assert.equal(director.queue.length,19)
console.log('Passed idle escalation and overlapping relay waves')
start()
for(let n of [2,0,1,3]){
p.x=cores[n].x;p.z=cores[n].z-3;enemies=[]
for(let j=0;j<1800&&state==='play';j++){
 update(.02,[])
 if(time>13.01)assert(director.linked.has(n))
 if(j<635&&n===2&&time<12.58)assert.equal(enemies.length,0)
 if(n===3&&j===116)assert(director.boss?.hp>0)
 // Test objective timing independently of player steering, and the extraction lock.
 for(let e of enemies)if(e.hp>0&&!e.boss)damage(e,50)
 if(n===3){
    p.hp=p.max
    if(j===1120){assert.equal(state,'play');assert(director.boss.hp>0);damage(director.boss,100)}
 }
}
if(n!==3){assert.equal(state,'upgrade');play()}
}
assert.equal(count,3);assert.equal(state,'end');assert(score>3000)
start();time=299.99;update(.02,[]);assert.equal(state,'end')
start();p.hp=0;update(.02,[]);assert.equal(state,'end')
start();assert.equal(score,0);assert.equal(p.hp,100)
for(let m=0;m<6;m++){
 start();mode=m;enemies=[];solids=[];director.queue=[];enemy(0,10,2);enemy(1.5,12,0)
 p.hp=70;shoot()
 assert(Number.isFinite(heat)&&Number.isFinite(cd)&&Number.isFinite(kick))
 assert(enemies[0].hp<enemies[0].max)
 if(m===3)assert(enemies[1].hp<enemies[1].max)
 if(m===4){for(let i=0;i<20;i++)update(.02,[]);assert(enemies[1].hp<=0)}
 if(m===5)assert(p.hp>70)
}
start();const script1=JSON.stringify(director.queue);start();assert.equal(JSON.stringify(director.queue),script1)
let audioTrace=[]
fx=new Proxy({},{get:(_,key)=>(...args)=>audioTrace.push({key,args,t:time})})
for(let k=0;k<3;k++){
  start();enemies=[];solids=[];director.queue=[];audioTrace=[]
  const e=enemy(0,6,k)
  let firstImpact
  for(let f=0;f<600;f++){
    update(1/60,[])
    if(p.hp<100){firstImpact=time;break}
  }
  const tell=audioTrace.find(c=>c.key==='attack')
  assert(tell&&tell.args[0]===k)
  assert(audioTrace.some(c=>c.key==='foe'&&c.args[2]===k))
  assert(firstImpact>tell.t)
  assert(Math.abs(firstImpact-tell.t-e.strike*.57)<.021)
  console.log('Warning before contact, seconds',k,(firstImpact-tell.t).toFixed(2))
}
start();enemies=[];director.queue=[];solids=[]
let heavy=enemy(0,3,2)
update(.02,[]);assert(heavy.windup>0)
shock();for(let f=0;f<52;f++)update(.02,[])
assert.equal(p.hp,100)
start()
for(let k=0;k<6;k++){
  onkeydown({code:'Digit'+(k+1),preventDefault(){}})
  assert.equal(mode,k)
  for(let f=0;f<24;f++)update(1/60,[])
  onkeyup({code:'Digit'+(k+1)})
}
assert.equal(mode,5)
cycle();assert.equal(mode,0)
let positions=[]
for(let i=0;i<2;i++){
  start();p.z=17
  for(let f=0;f<1416;f++)update(1/60,[])
  positions.push(enemies.map(e=>[e.x,e.z,e.step,e.s]))
}
assert(positions[0].length>=3);assert.deepEqual(...positions)
console.log('Passed cue timing, wave interruption, six slots, cycling, repeatable Ridge encounters')
console.log('Passed six equipment effects, deterministic events, extraction lock')
console.log('Passed elimination, free order, upgrades, extraction, timeout, death and restart')
// Drive the suit with ordinary movement inputs. No direct mission state changes.
let route=[0,1,2,3]; fx=null
function simulate(hz,picks=[0,0,0],swapAtEvac=false){
 start();let endMessage=''
 const endfn=end
 end=win=>{endMessage=win?'win':'loss';endfn(win)}
 let t=0
 while(t++ < hz*300 && state!=='end'){
  if(state==='upgrade'){
    dialog.buttons[picks[count-1]].onclick()
    if (swapAtEvac&&count===3)action('Digit4')
  }
  let core=cores[route[count]],d=distance(core)
  const candidates=enemies.filter(e=>e.hp>0&&e.emerge<.7&&distance(e)<13)
  candidates.sort((a,b)=>distance(a)-distance(b))
  const target=candidates[0]
  if(target){
    look(clamp(bearing(target),-3.8/hz,3.8/hz),0)
    fire=abs(bearing(target))<.08
    if(distance(target)<2.5&&wave<=0)action('KeyQ')
  }else fire=false
  if(d>3.4){
   let dir=bearing(core)
   let v=Math.min(1,(d-3.1)*1.5)
   update(1/hz,[v*sin(dir),-v*cos(dir)])
  }else update(1/hz,[])
 }
 assert.equal(endMessage,'win','Perk combination '+picks+' at '+hz+' Hz')
 assert.deepEqual(boost.perks.map(q=>q.id),picks.map((i,tier)=>perkBanks[tier][i].id))
 assert(director.boss.hp<=0)
 if(!swapAtEvac)console.log('Completed route at',hz,'steps/s in',time.toFixed(1),'seconds')
 end=endfn
 return time
}
assert(Math.abs(simulate(30)-simulate(60))<0.5)
if(allBuilds){
 // Use the same inputs and equipment choices for all builds at both rates.
 for(let hz of [24,60]){
  for(let j=0;j<27;j++)simulate(hz,[j%3,floor(j/3)%3,floor(j/9)],true)
  console.log('Passed full extraction with all 27 builds at',hz,'Hz')
 }

}
function equip(a,b,c){
  start()
  for(const i of [a,b,c]){
    count++
    upgrade()
    const pick=dialog.buttons[i]
    pick.onclick()
    pick.onclick()
    assert.equal(boost.perks.length,count)
    assert.equal(state,'play')
  }
  enemies=[];solids=[]
}
equip(0,0,0)
let sh=enemy(0,6,0),within=enemy(1,6,0),far=enemy(6,6,0)
damage(sh,10)
advanceEchoes(.08);assert.equal(within.hp,5)
advanceEchoes(.04);assert.equal(within.hp,3)
advanceEchoes(.04);assert.equal(within.hp,3);assert.equal(far.hp,5)
let giant=enemy(0,12,2);damage(giant,5);assert.equal(giant.hp,10)
assert.equal(boost.power,1.25)
equip(1,1,1)
assert.equal(p.max,140)
injure(20);assert.equal(p.hp,123)
injure(200);assert.equal(p.hp,60);assert(boost.spent&&pulse>0)
time+=2
injure(200);assert(p.hp<=0)
p.hp=90;mode=0
let chilled=enemy(0,7,1)
shoot();assert.equal(chilled.chilled,time+1.5)
equip(2,2,2)
assert.equal(boost.cool,1.5)
mode=0
shoot();assert(Math.abs(heat-.0469)<1e-5)
let swarm=enemy(0,8,0)
p.hp=70
shock()
assert.equal(wave,5);assert(swarm.hp<=0);assert.equal(p.hp,80)
start();assert.equal(boost.perks.length,0);assert.equal(p.max,100)
assert.deepEqual([0,1,2].map(i=>enemy(i,6,i).max),[4,4,16])
console.log('Passed each of nine perks, blast timing, spent revive, no duplicate grants and full reset')

start()
release()
onkeydown({code:'Space',preventDefault(){}})
onkeyup({code:'Space'})
update(.033,[])
assert.equal(fireIndex,1)
for(let i=0;i<40;i++)update(.033,[])
assert.equal(fireIndex,1)
assert.equal(discharges.length,0)
onkeydown({code:'Space',preventDefault(){}})
release()
update(.033,[])
assert.equal(fireIndex,1)
let secondaries=0
fx={setActive(){},shot(){},swap(){},burst(){secondaries++}}
start(true)
for(let n=0;n<6;n++){
 choose(n,true)
 const before=fireIndex
 for(let f=0;f<92;f++)showroom(1/30)
 assert.equal(fireIndex-before,[8,2,1,3,1,2][n])
 assert.equal(discharges.length,0)
 assert.equal(enemies.length,0)
 assert.equal(score,0)
 assert.equal(director.echoes.length,0)
 assert(!locked)
}
assert.equal(secondaries,1)
choose(5,false)
assert(!testing)
start()
assert.equal(fireIndex,0)
assert.equal(time,0)
assert.equal(mode,5)
assert.equal(heat,0)
console.log('Passed buffered tap, release, repeated Armory trials, Sunder echo and deployment reset')
let calls=[],live=false
creatures={setActive(b){live=b},event(type,kind,d,pan,e){
 assert(live&&e&&d>=0&&Math.abs(pan)<=1)
 calls.push([type,time,kind,e])
 return true
},update(t,dt,list){assert(list.every(x=>x.id.hp>0&&x.climb>=.34))}}
fx=null
start()
for(let j=0;j<940;j++)update(.02,[])
assert.equal(calls[0][0],'emerge')
assert(calls[0][1]>14&&calls[0][1]<16)
damage(calls[0][3],1)
damage(calls[0][3],80)
assert.deepEqual(calls.slice(-2).map(x=>x[0]),['wound','die'])
pause();assert(!live)
play();assert(live)
menu();assert(!live)
console.log('Passed voice timing, state transitions, living threat filter and pause')
creatures = null
for(let hz of [20,30,60,90,120]){
 start()
 mode=0;fire=true
 for(let j=0;j<hz;j++)update(1/hz,[])
 assert.equal(fireIndex,9)
 for(let j=0;j<hz;j++)update(1/hz,[])
 assert.equal(fireIndex,15)
 assert(locked)
 fire=false
 for(let j=0;j<hz*3;j++)update(1/hz,[])
 assert(!locked)
}
console.log('Passed sustained cadence and heat recovery at 20, 30, 60, 90 and 120 Hz')


`,
  env,
)
