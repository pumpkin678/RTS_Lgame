const {test}=require('node:test');
const assert=require('node:assert/strict');
const rules=require('./game.js');

function tick(game,seconds,ai=false) {
  for(let i=0;i<Math.round(seconds*10)&&!game.winner;i++) rules.step(game,.1,{ai});
}
function setup(type='artisan',count=100) {
  const game=rules.createGame(123,{startingSupplies:10000});
  const squad=game.squads[0];
  squad.heroes=[{id:1,type,timer:10}];
  squad.people=Array(count).fill(rules.TROOP_HP);
  const tile=game.land.find(t=>!t.owner&&!game.forage.preserved.has(t.id));
  Object.assign(tile,{terrain:'meadow',elevation:1,reserves:0,building:null});
  squad.tile=tile.id;
  return {game,squad,tile};
}

test('both sides start with a warrior and a protected base garrison',()=>{
  const game=rules.createGame(1);
  for(const squad of game.squads) {
    assert.equal(squad.heroes[0].type,'warrior');
    assert.equal(squad.people.length,200);
    const base=game.tiles[squad.tile];
    assert.equal(base.reserves,rules.minimumGarrison(game,base));
  }
});

test('a leaderless squad cannot move, capture, or deal combat damage',()=>{
  const {game,squad,tile}=setup();
  squad.heroes=[];
  assert.equal(rules.command(game,'player',{type:'move',id:squad.id,to:game.starts.player}),false);
  tick(game,12);
  assert.equal(tile.owner,null);
  assert.equal(tile.reserves,0);
  const enemy=game.squads[1];
  enemy.tile=tile.id;
  const health=enemy.people.reduce((a,b)=>a+b,0);
  tick(game,1);
  assert.equal(enemy.people.reduce((a,b)=>a+b,0),health);
  assert.ok(squad.people.length<100);
});

test('capture transfers soldiers into a permanent garrison without creating population',()=>{
  const {game,squad,tile}=setup('artisan',60);
  tick(game,5);
  assert.equal(tile.owner,'player');
  assert.equal(tile.reserves,20);
  assert.equal(squad.people.length,40);
  tile.reserves+=7;
  tick(game,.1);
  assert.equal(tile.reserves,20);
  assert.equal(squad.people.length,47);
  squad.path=[tile.neighbors[0]];
  tick(game,.1);
  assert.equal(tile.reserves,20);
});

test('insufficient expedition population leaves land neutral and unproductive',()=>{
  const {game,squad,tile}=setup('artisan',20);
  tick(game,30);
  assert.equal(tile.owner,null);
  assert.equal(tile.reserves,0);
  assert.equal(squad.people.length,20);
});

test('land below its garrison minimum loses ownership and cannot produce population',()=>{
  const {game,squad,tile}=setup();
  tile.owner='player';tile.reserves=19;
  squad.tile=game.starts.player;
  tick(game,30);
  assert.equal(tile.owner,null);
  assert.equal(tile.reserves,19);
});

test('split soldiers stay leaderless while every hero army remains independent on the same hex',()=>{
  const {game,squad}=setup();
  const id=rules.command(game,'player',{type:'split',id:squad.id});
  const child=game.squads.find(s=>s.id===id);
  assert.equal(child.heroes.length,0);
  tick(game,.1);
  assert.ok(game.squads.includes(child));
  child.heroes.push({id:99,type:'mage',timer:10});
  assert.equal(rules.command(game,'player',{type:'merge',id:squad.id}),false);
  assert.equal(rules.command(game,'player',{type:'move',id:squad.id,joinId:child.id}),false);
  assert.ok(rules.command(game,'player',{type:'move',id:squad.id,to:child.tile}));
  tick(game,.1);
  assert.ok(game.squads.includes(squad));
  assert.ok(game.squads.includes(child));
  assert.deepEqual(squad.heroes.map(h=>h.type),['artisan']);
  assert.deepEqual(child.heroes.map(h=>h.type),['mage']);
  assert.equal(squad.people.length,50);
  assert.equal(child.people.length,50);
});

test('warriors add soldiers and their reinforcement scales with army size',()=>{
  const small=setup('warrior',20),large=setup('warrior',180);
  small.squad.tile=small.game.starts.player;
  large.squad.tile=large.game.starts.player;
  // Remove base recruitment to isolate the hero ability.
  small.game.tiles[small.squad.tile].building=null;
  large.game.tiles[large.squad.tile].building=null;
  tick(small.game,10);tick(large.game,10);
  assert.equal(small.squad.people.length,24);
  assert.equal(large.squad.people.length,192);
});

test('artisans capture faster, rangers traverse the same route faster',()=>{
  const {game,squad,tile}=setup('artisan',100);
  const regular={...squad,heroes:[{type:'mage'}]};
  assert.ok(rules.captureSpeed(game,tile,[squad])>rules.captureSpeed(game,tile,[regular]));
  const base=rules.createGame(10),fast=rules.createGame(10);
  for(const g of [base,fast]) {
    const s=g.squads[0];s.heroes=[{type:g===fast?'ranger':'mage',timer:10}];
    const to=g.tiles[s.tile].neighbors.find(id=>rules.route(g,s.tile,id)?.path.length===1);
    assert.ok(rules.command(g,'player',{type:'move',id:s.id,to}));
  }
  assert.ok(rules.remainingTravelTime(fast,fast.squads[0])<rules.remainingTravelTime(base,base.squads[0]));
});

test('a shared hex throttles passing troops while a lone army keeps terrain speed',()=>{
  function traverse(second) {
    const game=rules.createGame(9,{tileThroughput:40});
    const home=game.tiles[game.squads[0].tile];
    const to=home.neighbors.find(id=>rules.route(game,home.id,id)?.path.length===1);
    game.tiles[to].terrain='meadow';
    for(const s of game.squads.slice(0,second?2:1)) {
      s.people=Array(100).fill(rules.TROOP_HP);
      s.tile=home.id;
      s.path=[to];s.pace=0;s.retreatingFrom=null;
    }
    if(second) game.squads[1].side='player';
    return rules.remainingTravelTime(game,game.squads[0]);
  }
  assert.equal(traverse(false),3.8);
  assert.equal(traverse(true),5);
});

test('mages attack detected enemies two hexes away but cannot shoot hidden forest units',()=>{
  for(const hidden of [false,true]) {
    const {game,squad,tile}=setup('mage',100);
    tile.terrain='ridge';
    const enemy=game.squads[1];
    const target=game.land.find(t=>rules.distance(tile,t)===2);
    target.terrain=hidden?'forest':'meadow';
    enemy.tile=target.id;enemy.heroes=[];
    enemy.cargo=80;
    tick(game,1.1);
    assert.equal(enemy.people.length<200,!hidden);
    assert.equal(game.heroShots.length>0,!hidden);
    assert.equal(enemy.cargo,hidden?80:0);
    if(!hidden) assert.equal(game.tiles[enemy.tile].drop,80);
  }
});

test('a completed hall offers exactly one immediate free hero choice',()=>{
  const {game,squad,tile}=setup();
  tile.owner='player';tile.reserves=20;
  assert.ok(rules.command(game,'player',{type:'build',kind:'heroHall',to:tile.id}));
  assert.equal(game.supplies.player,9600);
  assert.equal(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'mage'}),false);
  tick(game,20.1);
  tile.reserves+=10;
  assert.ok(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'mage'}));
  assert.ok(game.squads.some(s=>s.heroes.some(h=>h.type==='mage')));
  assert.equal(tile.building.heroChoice,'mage');
  assert.equal(tile.building.pendingHero,null);
  assert.equal(game.supplies.player,9600);
  assert.equal(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'ranger'}),false);
  assert.equal(tile.reserves,20);
  assert.equal(squad.heroes.length,1);
  assert.ok(game.squads.filter(s=>s.side==='player').every(s=>s.heroes.length<=1));
});

test('selected heroes stay in the hall until soldiers are available, consuming the choice immediately',()=>{
  const {game,squad,tile}=setup();
  tile.owner='player';tile.reserves=20;
  tile.building={type:'heroHall',level:1};
  squad.tile=game.starts.player;
  assert.ok(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'ranger'}));
  assert.equal(tile.building.pendingHero.type,'ranger');
  assert.equal(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'mage'}),false);
  tile.reserves+=12;
  tick(game,.1);
  const hero=game.squads.find(s=>s.tile===tile.id);
  assert.equal(hero.heroes[0].type,'ranger');
  assert.equal(hero.people.length,12);
  assert.equal(tile.reserves,20);
});

test('a full army keeps its selected hero pending without consuming its permanent guards',()=>{
  const {game,squad,tile}=setup();
  tile.owner='player';tile.reserves=32;
  tile.building={type:'heroHall',level:1};
  squad.tile=game.starts.player;
  for(let i=0;i<3;i++) game.squads.push({...squad,id:10+i,heroes:[{id:10+i,type:'artisan'}],people:Array(10).fill(4),path:[]});
  assert.ok(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'mage'}));
  tick(game,.2);
  assert.equal(game.squads.filter(s=>s.side==='player').length,4);
  assert.equal(tile.reserves,32);
  assert.equal(tile.building.pendingHero.type,'mage');
});

test('detached soldiers stay put, do no work, then automatically join a passing hero without changing its route',()=>{
  const game=rules.createGame(42),squad=game.squads[0];
  squad.heroes=[{id:1,type:'mage'}];
  const tile=game.tiles[squad.tile];tile.building=null;
  const id=rules.command(game,'player',{type:'split',id:squad.id});
  const detached=game.squads.find(s=>s.id===id);
  const guards=tile.reserves;
  detached.cargo=50;
  tick(game,.2);
  assert.ok(game.squads.includes(detached));
  assert.equal(detached.people.length,100);
  const neighbors=tile.neighbors.filter(id=>rules.route(game,tile.id,id)?.path.length===1);
  const start=neighbors[0],end=neighbors[1];
  assert.ok(end);
  assert.ok(rules.command(game,'player',{type:'move',id:squad.id,to:start}));
  while(squad.path.length) tick(game,.1);
  assert.ok(game.squads.includes(detached));
  // Traverse the detachment's hex as a waypoint, not the final destination.
  squad.order={type:'move',to:end};squad.path=[tile.id,end];squad.pace=0;
  for(let i=0;i<100&&game.squads.includes(detached);i++) tick(game,.1);
  assert.equal(game.squads.includes(detached),false);
  assert.equal(squad.tile,tile.id);
  assert.deepEqual(squad.path,[end]);
  assert.equal(squad.order.to,end);
  assert.equal(squad.people.length,200);
  assert.equal(squad.cargo,50);
  assert.equal(tile.reserves,guards);
});

test('leaderless detachments do not gather supplies or authorize construction',()=>{
  const {game,squad,tile}=setup();
  squad.heroes=[];tile.owner='player';tile.reserves=27;tile.drop=80;
  assert.ok(rules.buildReason(game,'player',tile.id));
  tick(game,1);
  assert.equal(tile.reserves,27);
  assert.equal(tile.drop,80);
  assert.equal(squad.cargo,0);
  assert.equal(squad.people.length,100);
});

test('an enemy detachment is never collected by a passing hero',()=>{
  const {game,squad,tile}=setup();
  const enemy=game.squads[1];enemy.tile=tile.id;enemy.heroes=[];
  tick(game,.1);
  assert.ok(game.squads.includes(enemy));
  assert.equal(squad.people.length,100);
});

test('capturing a hall removes its waiting hero and releases its slot',()=>{
  const {game,squad,tile}=setup('artisan',200);
  tile.owner='enemy';tile.reserves=20;
  tile.building={type:'heroHall',level:1,heroChoice:'mage',heroId:88,pendingHero:{id:88,type:'mage',hallId:tile.id}};
  tick(game,5);
  assert.equal(tile.owner,'player');
  assert.equal(tile.building.heroChoice,null);
  assert.equal(tile.building.pendingHero,null);
  assert.ok(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'warrior'}));
});

test('AI builds a hero hall and recruits leaders across several seeded matches',()=>{
  for(const seed of [1,22,123]) {
    const game=rules.createGame(seed);
    tick(game,240,true);
    assert.ok(game.land.some(t=>t.building?.type==='heroHall'));
    assert.ok(game.squads.filter(s=>s.side==='enemy').flatMap(s=>s.heroes).some(h=>h.type!=='warrior'));
    for(const tile of game.land.filter(t=>t.owner)) assert.ok(tile.reserves>=rules.minimumGarrison(game,tile));
    assert.ok(game.squads.filter(s=>s.side==='enemy').length<=4);
    assert.ok(game.squads.every(s=>s.heroes.length<=1));
  }
});

test('completed hero halls unload carried cargo into the owning side inventory',()=>{
  for(const side of ['player','enemy']) {
    const {game,squad,tile}=setup();
    squad.side=side;tile.owner=side;tile.reserves=20;
    tile.building={type:'heroHall',level:1,heroChoice:'mage'};
    squad.cargo=125;
    const before=game.supplies[side];
    tick(game,.1);
    assert.equal(squad.cargo,0);
    assert.equal(game.supplies[side],before+125);
    assert.equal(tile.reserves,20);
  }
});

test('unfinished or hostile hero halls cannot receive a squad cargo',()=>{
  for(const unfinished of [true,false]) {
    const {game,squad,tile}=setup();
    tile.owner=unfinished?'player':'enemy';tile.reserves=20;
    tile.building={type:'heroHall',level:1,construction:unfinished?{total:20,remaining:20}:null};
    squad.cargo=125;
    const before=game.supplies.player;
    tick(game,.1);
    assert.equal(squad.cargo,125);
    assert.equal(game.supplies.player,before);
  }
});

test('foraging squads automatically return to a nearer hero hall and unload there',()=>{
  const {game,squad,tile}=setup();
  const hall=tile.neighbors.map(id=>game.tiles[id]).find(t=>rules.route(game,tile.id,t.id)?.path.length===1);
  hall.owner='player';hall.reserves=rules.minimumGarrison(game,hall);
  hall.building={type:'heroHall',level:1};
  assert.ok(rules.route(game,tile.id,hall.id).time<rules.route(game,tile.id,game.starts.player).time);
  game.forage.sites=new Map([[tile.id,80]]);
  assert.ok(rules.command(game,'player',{type:'move',id:squad.id,to:tile.id}));
  tick(game,.1);
  assert.equal(squad.order.type,'return');
  assert.equal(squad.order.to,hall.id);
  const before=game.supplies.player;
  for(let i=0;i<100&&squad.cargo;i++) tick(game,.1);
  assert.equal(squad.tile,hall.id);
  assert.equal(squad.cargo,0);
  assert.equal(game.supplies.player,before+80);
});


test('a hero selected at a hall with an existing hero stays pending instead of joining that army',()=>{
  const {game,squad,tile}=setup();
  tile.owner='player';tile.reserves=20;
  tile.building={type:'heroHall',level:1};
  assert.ok(rules.command(game,'player',{type:'recruitHero',to:tile.id,hero:'mage'}));
  assert.equal(squad.heroes.length,1);
  assert.equal(tile.building.pendingHero.type,'mage');
  const id=rules.command(game,'player',{type:'split',id:squad.id});
  tick(game,.1);
  const second=game.squads.find(s=>s.id===id);
  assert.equal(second.heroes[0].type,'mage');
  assert.equal(squad.heroes[0].type,'artisan');
  assert.equal(tile.building.pendingHero,null);
  tick(game,.2);
  assert.ok(game.squads.includes(second));
  assert.ok(game.squads.includes(squad));
});

test('passing through another hero army never transfers its soldiers, hero, or cargo',()=>{
  const game=rules.createGame(42),leader=game.squads[0];
  leader.heroes=[{id:1,type:'mage'}];
  const tile=game.tiles[leader.tile];tile.building=null;
  const id=rules.command(game,'player',{type:'split',id:leader.id});
  const other=game.squads.find(s=>s.id===id);
  other.heroes=[{id:99,type:'artisan'}];other.cargo=50;
  const neighbors=tile.neighbors.filter(id=>rules.route(game,tile.id,id)?.path.length===1);
  assert.ok(rules.command(game,'player',{type:'move',id:leader.id,to:neighbors[0]}));
  while(leader.path.length) tick(game,.1);
  leader.order={type:'move',to:neighbors[1]};leader.path=[tile.id,neighbors[1]];
  for(let i=0;i<100&&leader.tile!==tile.id;i++) tick(game,.1);
  assert.ok(game.squads.includes(other));
  assert.equal(leader.people.length,100);
  assert.equal(other.people.length,100);
  assert.equal(leader.heroes.length,1);
  assert.equal(other.heroes.length,1);
  assert.equal(other.cargo,50);
  assert.equal(leader.cargo,0);
  assert.deepEqual(leader.path,[neighbors[1]]);
});

test('losing a hero releases only its sponsoring hall, even after the hall changes sides',()=>{
  const {game,squad}=setup('warrior');
  const halls=game.land.filter(t=>!t.owner&&t.id!==squad.tile).slice(0,2);
  for(const tile of halls) {
    tile.owner='player';
    tile.reserves=rules.minimumGarrison(game,tile)+4;
    tile.building={type:'heroHall',level:1};
    assert.ok(rules.command(game,'player',{type:'recruitHero',hero:'mage',to:tile.id}));
  }
  const [lost,other]=halls;
  const victim=game.squads.find(s=>s.heroes[0]?.hallId===lost.id);
  victim.tile=game.starts.player;
  victim.people=[1];
  lost.owner='enemy';
  game.towerShots.push({targetId:victim.id,arrivesAt:.1,hitAt:null});
  tick(game,.1);
  assert.equal(game.squads.includes(victim),false);
  assert.equal(lost.building.heroChoice,null);
  assert.equal(other.building.heroChoice,'mage');
  assert.ok(rules.command(game,'enemy',{type:'recruitHero',hero:'ranger',to:lost.id}));
  assert.equal(lost.building.heroChoice,'ranger');
});
