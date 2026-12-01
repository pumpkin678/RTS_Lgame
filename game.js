(function (root) {
  "use strict";

  const SIDES = ["player", "enemy"];
  const DIRECTIONS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const TROOP_HP = 4;
  const TOWER_IMPACT_SECONDS = .6;
  const BASE_MORALE = 100;
  const FOREST_GUARD_BONUS = 15;
  const HIGH_GROUND_BONUS = 10;
  const HEROES = {
    warrior:{name:"战士",icon:"战",color:"#efbb78",detail:"每 10 秒为部队增援，带兵越多增援越多"},
    mage:{name:"法师",icon:"法",color:"#c6a5ff",detail:"攻击 2 格内已发现的敌军，法术伤害随带兵人数提高"},
    artisan:{name:"匠人",icon:"匠",color:"#f4db82",detail:"提高占领速度，带兵越多加速越强"},
    ranger:{name:"游侠",icon:"游",color:"#8fe0c3",detail:"提高行军速度，带兵越多加速越强"}
  };
  const SETTINGS = {
    map: [
      ["radius","地图半径",7,5,9], ["startingTroops","开局兵力",200,1,1000],
      ["startingSupplies","开局物资",800,0,100000], ["captureSeconds","草地基准占领时间（秒）",6,1,60],
      ["captureTroops","草地基准兵力",20,1,1000], ["tileThroughput","单格通行上限（人/秒）",60,10,500,5]
    ],
    economy: [
      ["recruitBatch","快速补兵人数",20,1,200], ["recruitInterval","快速补兵间隔（秒）",10,1,120],
      ["landInterval","普通领地繁衍间隔（秒）",20,2,120],
      ["mineYield","矿区每轮产出",80,1,2000], ["mineInterval","矿区产出间隔（秒）",20,2,120]
    ],
    defense: [
      ["towerDamage","哨塔单次伤害",120,0,10000], ["towerInterval","哨塔攻击间隔（秒）",6,1,60],
      ["towerRange","哨塔射程（格）",2,1,3], ["towerCost","哨塔每次开火消耗",20,1,1000]
    ],
    forage: [
      ["forageCount","每批地点数",6,2,10,2], ["forageInterval","刷新间隔（秒）",35,5,180],
      ["forageYield","每处可装物资",800,100,20000], ["cargoCapacity","每人运力",8,1,10000]
    ]
  };
  const BUILDINGS = {
    base: { name: "基地" },
    recruit: { name: "兵营", cost: 200, seconds: 10, upgradable:true },
    heroHall: { name: "英雄殿", cost: 400, seconds: 20 },
    tower: { name: "哨塔", cost: 300, seconds: 12 }
  };
  const UPGRADE_STEPS = {1:{cost:300,seconds:12},2:{cost:500,seconds:18}};
  const TERRAIN = {
    meadow: { name:"草地", time:3.8, troops:20, hold:6, population:2, detail:"行军最快，适合调兵和运货" },
    forest: { name:"丛林", time:4.4, troops:35, hold:9, population:3,
      detail:`距离 1 格才会暴露林中小队；林边交火忽略高低差，丛林守军迎敌时士气 +${FOREST_GUARD_BONUS}` },
    ridge: { name:"高地", time:4.6, troops:50, hold:12, population:1,
      detail:`驻军看 2 格；相邻坡地交火时，高处队伍士气 +${HIGH_GROUND_BONUS}` },
    pond: { name:"浅塘", time:4.1, troops:25, hold:8, population:2, detail:"沿岸可走，浅塘和丛林优先刷新公开物资点" },
    swamp: { name:"沼泽", time:7, troops:30, hold:9, population:1, detail:"行军较慢，适合堵截正在绕行的队伍" },
    mine: { name:"矿区", time:4.5, troops:40, hold:10, population:1, detail:"占领后定期产出物资，小队经过时装货" },
    mountain: { name:"山体", detail:"无法穿越或占领，会遮挡山后的远处视野" }
  };
  const key = (q, r) => `${q},${r}`;
  const mirror = t => key(-t.q,-t.r);
  const distance = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q - b.q + a.r - b.r));

  function normalizeSettings(values = {}) {
    return Object.fromEntries(Object.values(SETTINGS).flat().map(([id,,fallback,min,max,step=1]) => {
      const input = values[id];
      const number = input==="" || input===undefined ? fallback : Number(input);
      const nearest = Math.round((Number.isFinite(number)?number:fallback)/step)*step;
      return [id,Math.max(min,Math.min(max,nearest))];
    }));
  }

  function seedRandom(seed) {
    let state = seed;
    return () => {
      state = (state+0x6D2B79F5)>>>0;
      let mix = Math.imul(state^(state>>>15),state|1);
      mix ^= mix+Math.imul(mix^(mix>>>7),mix|61);
      return ((mix^(mix>>>14))>>>0)/2**32;
    };
  }

  function shuffle(items, random) {
    for(let i=items.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }

  function generateMap(radius, random) {
    const left = {q:1-radius,r:1+Math.floor(random()*2)};
    const right = {q:-left.q,r:-left.r};
    const north = {q:Math.floor(random()*2),r:1-radius};
    const starts = {player:key(left.q,left.r),enemy:key(right.q,right.r)};
    const highlands = [key(north.q,north.r),"0,0",mirror(north)];
    const tiles = {};
    for (let r = -radius; r <= radius; r++) {
      for (let q = -radius; q <= radius; q++) {
        if (distance({q,r},{q:0,r:0})>radius) continue;
        const id = key(q,r);
        const partner=tiles[key(-q,-r)];
        const roll=random();
        const nearStart=Math.min(distance({q,r},left),distance({q,r},right))<=1;
        const elevation=partner?.elevation??(roll<.19&&!nearStart?3:roll<.44?2:1);
        const cover=random();
        const terrain=partner?.terrain??(elevation===3?"ridge":cover<.34?"forest":cover<.49?"pond":cover<.62?"swamp":"meadow");
        tiles[id] = {id,q,r,terrain,elevation,owner:null,capturedAt:null,progress:0,claimant:null,contested:false,
          building:null,drop:0,mineStock:0,mineTimer:0,lootUntil:0,reserves:0,popTimer:0};
      }
    }
    for (const id of highlands) Object.assign(tiles[id],{elevation:3,terrain:"ridge"});
    for (const id of Object.values(starts)) Object.assign(tiles[id],{elevation:1,terrain:"meadow"});

    for (const t of Object.values(tiles)) {
      t.neighbors = DIRECTIONS.map(([q,r]) => key(t.q+q,t.r+r)).filter(id => tiles[id]);
    }

    function makeSlope(tile) {
      for(const id of new Set([tile.id,mirror(tile)])) {
        const t=tiles[id];
        t.elevation=2;
        if(t.terrain==="ridge") t.terrain="meadow";
      }
    }
    for(const t of Object.values(tiles)) {
      if(t.elevation!==3 || t.neighbors.some(id=>tiles[id].elevation===2)) continue;
      const choices=t.neighbors.map(id=>tiles[id]).filter(n=>!highlands.includes(n.id));
      makeSlope(choices.find(n=>n.elevation===1)??choices[0]);
    }
    const connected=new Set([starts.player]);
    const frontier=[starts.player];
    while(connected.size<Object.keys(tiles).length) {
      while(frontier.length) {
        const t=tiles[frontier.pop()];
        for(const id of t.neighbors) {
          if(connected.has(id)||Math.abs(tiles[id].elevation-t.elevation)>1) continue;
          connected.add(id);
          frontier.push(id);
        }
      }
      if(connected.size===Object.keys(tiles).length) break;
      const edge=[...connected].map(id=>tiles[id]).find(t=>t.neighbors.some(id=>!connected.has(id)));
      const other=tiles[edge.neighbors.find(id=>!connected.has(id))];
      makeSlope(edge.elevation===1?edge:other);
      frontier.push(edge.id);
    }
    const all=Object.values(tiles);
    const mountainCandidates=shuffle(all.filter(t=>(t.q<0||t.q===0&&t.r<0)
      &&Math.min(distance(t,left),distance(t,right))>2),random);
    let mountains=0;
    for(const t of mountainCandidates) {
      if(mountains>=Math.round(all.length*.08)) break;
      const other=tiles[mirror(t)];
      const terrain=t.terrain;
      t.terrain=other.terrain="mountain";
      const walkable=all.filter(tile=>tile.terrain!=="mountain");
      const reached=new Set([starts.player]);
      const queue=[starts.player];
      for(const id of queue) {
        for(const next of tiles[id].neighbors) {
          if(reached.has(next)||tiles[next].terrain==="mountain"||Math.abs(tiles[id].elevation-tiles[next].elevation)>1) continue;
          reached.add(next);
          queue.push(next);
        }
      }
      if(reached.size!==walkable.length || walkable.some(tile=>tile.elevation===3 &&
        !tile.neighbors.some(id=>tiles[id].elevation===2&&tiles[id].terrain!=="mountain"))) {
        t.terrain=other.terrain=terrain;
        continue;
      }
      t.elevation=other.elevation=3;
      mountains+=2;
    }
    const land=all.filter(t=>t.terrain!=="mountain");
    for (const t of all) {
      const open=t.neighbors.filter(id=>tiles[id].terrain!=="mountain");
      t.slopes=t.terrain==="mountain"?[]:open.filter(id=>Math.abs(t.elevation-tiles[id].elevation)===1);
      t.cliffs=t.terrain==="mountain"?[]:open.filter(id=>Math.abs(t.elevation-tiles[id].elevation)>1);
    }
    const wildCandidates=land.filter(t=>t.q<0||(t.q===0&&t.r<0)).filter(t=>
      Math.min(distance(t,left),distance(t,right))>1
    );
    shuffle(wildCandidates,random);
    const mineCandidates=wildCandidates.filter(t=>t.terrain==="meadow"||t.terrain==="forest"||t.terrain==="pond");
    const homeMine=mineCandidates.find(t=>Math.min(distance(t,left),distance(t,right))===2);
    const mines=[...new Set([...(homeMine?[homeMine]:[]),...mineCandidates])].slice(0,Math.round(all.length*.035));
    for(const t of mines) t.terrain=tiles[mirror(t)].terrain="mine";
    const forageCandidates=wildCandidates.filter(t=>t.terrain!=="mine");
    if(!land.some(t=>t.terrain==="swamp")) {
      const marsh=forageCandidates.find(t=>t.elevation<3);
      if(marsh) marsh.terrain=tiles[mirror(marsh)].terrain="swamp";
    }
    const homePairs=forageCandidates.filter(t=>Math.min(distance(t,left),distance(t,right))===2);
    const naturalPairs=forageCandidates.filter(t=>t.terrain==="forest"||t.terrain==="pond");
    const wild=[...new Set([...homePairs.slice(0,2),...naturalPairs,...forageCandidates])].slice(0,radius+5);
    return {tiles,land,starts,wild:wild.map(t=>[t.id,mirror(t)])};
  }

  function createGame(seed = Math.floor(Math.random()*2**32), values = {}) {
    seed=seed>>>0;
    const settings=normalizeSettings(values);
    const {tiles,land,starts,wild}=generateMap(settings.radius,seedRandom(seed));
    for (const side of SIDES) {
      const tile=tiles[starts[side]];
      tile.owner=side;
      tile.building = {
        type:"base", level:1, timer:0, construction:null, upgrade:null,
        training:{remaining:settings.recruitInterval,batch:settings.recruitBatch}
      };
    }
    const game = {
      seed, settings, tiles, land, starts, time:0, squads:[], towerShots:[], nextId:1, messages:[], winner:null,
      forage:{sites:new Map(),wild,preserved:new Set(wild.flat()),wave:0,nextRefresh:0},
      supplies:{player:settings.startingSupplies,enemy:settings.startingSupplies}, supplyFlow:{income:null,expense:null},
      visible:{player:new Set(),enemy:new Set()}, detected:{player:new Set(),enemy:new Set()}, explored:{player:new Set(),enemy:new Set()},
      knownOwners:{player:new Map(),enemy:new Map()}, heroShots:[], fallenHeroes:[], nextHeroId:1, nextFight:1, nextAI:3
    };
    for (const side of SIDES) {
      const tile=tiles[starts[side]];
      // The initial garrison is kept separate from the configured expedition force.
      tile.reserves=minimumGarrison(game,tile);
      const squad=addSquad(game,side,starts[side],Array(settings.startingTroops).fill(TROOP_HP));
      squad.heroes.push(makeHero(game,"warrior"));
    }
    refreshForage(game);
    updateVision(game);
    return game;
  }

  function report(game, text, tone = "") {
    game.messages.push({ t:game.time, text, tone });
    if (game.messages.length > 30) game.messages.shift();
  }

  function changeSupplies(game, side, amount) {
    game.supplies[side] += amount;
    if (side !== "player") return;
    const key = amount > 0 ? "income" : "expense";
    const previous = game.supplyFlow[key];
    const total = previous?.time === game.time ? previous.amount+amount : amount;
    game.supplyFlow[key] = { time:game.time, amount:total };
  }

  function addSquad(game, side, tile, people) {
    const squad = { id:game.nextId++, side, tile, people, cargo:0, path:[], pace:0, retreatingFrom:null, order:null,
      heroes:[], arrivedAt:game.time, fight:false, skirmish:false, ranged:false, morale:BASE_MORALE, moraleReason:"" };
    game.squads.push(squad);
    return squad;
  }

  function refreshForage(game) {
    const forage = game.forage;
    const {forageInterval,forageCount,forageYield}=game.settings;
    const reserved = new Set(game.squads.filter(s => s.order?.type === "move" && forage.sites.has(s.order.to)).map(s => s.order.to));
    const pairs=forage.wave===0?forage.wild:shuffle([...forage.wild],seedRandom(game.seed+forage.wave*701));
    const candidates=[...pairs].sort((a,b)=>Number(a.some(id=>forage.sites.has(id)))-Number(b.some(id=>forage.sites.has(id))));
    const preferred=candidates.filter(pair=>!pair.some(id=>reserved.has(id))).flat();
    const rest=candidates.flat().filter(id=>!reserved.has(id));
    const fresh=[...new Set([...preferred,...rest])].slice(0,forageCount);
    forage.sites = new Map([...reserved].map(id=>[id,forage.sites.get(id)]).concat(fresh.map(id=>[id,forageYield])));
    forage.wave++;
    forage.nextRefresh += forageInterval;
    if (fresh.length) report(game,`地图刷新了 ${fresh.length} 处公开物资点`,"good");
  }

  function ownerAt(game, tile) {
    return tile.owner;
  }

  function depots(game, side) {
    return Object.values(game.tiles).filter(t => isDepot(game,side,t));
  }

  function isDepot(game, side, tile) {
    return Boolean(tile.building && !tile.building.construction && ownerAt(game,tile) === side);
  }

  function isDeliveryPoint(game,side,tile) {
    return ["base","heroHall"].includes(tile.building?.type)&&isDepot(game,side,tile);
  }

  function canTrain(type) {
    return type === "base" || type === "recruit";
  }

  function scaleYield(base,level) {
    return base+Math.ceil(base/2)*(level-1);
  }

  function recruitSize(game, level=1) {
    return scaleYield(game.settings.recruitBatch,level);
  }

  function captureRule(game,tile) {
    const spec=TERRAIN[tile.terrain];
    if(!spec.troops) return null;
    return {
      troops:Math.ceil(spec.troops*game.settings.captureTroops/20),
      seconds:Math.ceil(spec.hold*game.settings.captureSeconds/6)
    };
  }

  function captureRate(rule, troops) {
    return Math.sqrt(troops / rule.troops);
  }

  function minimumGarrison(game,tile) {
    return captureRule(game,tile)?.troops??0;
  }

  function spareReserves(game,tile) {
    return Math.max(0,tile.reserves-minimumGarrison(game,tile));
  }

  function makeHero(game,type) {
    return {id:game.nextHeroId++,type,timer:10};
  }

  function heroPower(squad,type) {
    const count=squad.heroes.filter(h=>h.type===type).length;
    return count*Math.sqrt(squad.people.length/20);
  }

  function captureSpeed(game,tile,squads) {
    const troops=squads.reduce((n,s)=>n+s.people.length,0);
    const craft=squads.reduce((n,s)=>n+heroPower(s,"artisan"),0);
    return captureRate(captureRule(game,tile),troops)*(1+.5*craft);
  }

  function heroLabel(squad) {
    return squad.heroes.length?squad.heroes.map(h=>HEROES[h.type].name).join("、"):"驻地部队 · 无英雄";
  }

  function heroDetail(squad) {
    const notes=[];
    const warrior=heroPower(squad,"warrior"),mage=heroPower(squad,"mage");
    const artisan=heroPower(squad,"artisan"),ranger=heroPower(squad,"ranger");
    if(warrior) notes.push(`每 10 秒增援 ${Math.ceil(4*warrior)} 人`);
    if(mage) notes.push(`法术射程 2 格 · 每秒伤害 ${Math.ceil(10*mage)}`);
    if(artisan) notes.push(`占领速度 ×${(1+.5*artisan).toFixed(2)}`);
    if(ranger) notes.push(`行军速度 ×${(1+.25*ranger).toFixed(2)}`);
    return notes.join(" · ")||"留在当地等待，有英雄的己方队伍经过时自动收编";
  }

  function recruitHeroReason(game,side,id,type) {
    const tile=game.tiles[id];
    if(!Object.hasOwn(HEROES,type)) return "未知英雄";
    if(!tile||tile.owner!==side||tile.building?.type!=="heroHall"||tile.building.construction) return "需要已完工的己方英雄殿";
    if(tile.building.heroChoice) return "本殿的英雄名额已使用";
    if(game.squads.some(s=>s.side!==side&&s.tile===id)) return "英雄殿正在受袭";
    return "";
  }

  function assignHallHero(game,tile) {
    const building=tile.building;
    if(!building.pendingHero) return;
    const local=game.squads.filter(s=>s.side===tile.owner&&s.tile===tile.id&&!s.path.length);
    let host=local.find(s=>!s.heroes.length);
    const spare=spareReserves(game,tile);
    const teams=game.squads.filter(s=>s.side===tile.owner&&s.heroes.length).length;
    if(!host&&spare&&teams<squadLimit()) {
      host=addSquad(game,tile.owner,tile.id,Array(spare).fill(TROOP_HP));
      tile.reserves-=spare;
    }
    if(host&&teams>=squadLimit()) host=null;
    if(!host) return;
    host.heroes.push(building.pendingHero);
    building.pendingHero=null;
    if(tile.owner==="player") report(game,`${HEROES[building.heroChoice].name}已加入部队`,"good");
  }

  function buildingDetail(game,type,level=1) {
    if(type==="heroHall") return "可接收物资入库 · 每座可同时供养 1 名英雄，阵亡后可重新招募 · 建成后免费立即选择 · 优先带领本格无英雄队伍";
    if(canTrain(type)) return `每 ${game.settings.recruitInterval} 秒补充 ${recruitSize(game,level)} 人`;
    if(type==="tower") return `每 ${game.settings.towerInterval} 秒自动攻击 · 伤害 ${game.settings.towerDamage} · 射程 ${game.settings.towerRange} 格 · 每发 ${game.settings.towerCost} 物资`;
    return BUILDINGS[type].detail;
  }

  function upgradePlan(building) {
    if(!BUILDINGS[building?.type]?.upgradable) return null;
    const level=building.level??1;
    const step=UPGRADE_STEPS[level];
    return step?{level:level+1,...step}:null;
  }

  function upgradeReason(game,side,id) {
    const tile=game.tiles[id];
    if(!tile || !isDepot(game,side,tile)) return "需要已完工的己方设施";
    const building=tile.building;
    if(!BUILDINGS[building.type].upgradable) return "该设施无需升级";
    const plan=upgradePlan(building);
    if(!plan) return "该设施已达最高等级";
    if(building.upgrade) return "正在升级";
    if(game.squads.some(s=>s.side!==side&&s.tile===id)) return "设施正在受袭";
    if(game.supplies[side]<plan.cost) return "物资不足";
    return "";
  }

  function squadLimit() {
    return 4;
  }

  function splitReason(game, squad) {
    if (!squad.heroes.length) return "需要英雄才能分队";
    if (squad.people.length < 2) return "至少需要 2 人";
    if (opposingAt(game,squad)) return "交战中";
    return "";
  }

  function travelTime(game, id) {
    return TERRAIN[game.tiles[id].terrain].time;
  }

  function route(game, start, end) {
    if (!game.tiles[start] || !game.tiles[end]) return null;
    if(game.tiles[start].terrain==="mountain"||game.tiles[end].terrain==="mountain") return null;
    const open = new Set([start]);
    const cost = new Map([[start, 0]]);
    const from = new Map();
    while (open.size) {
      const id = [...open].reduce((best, next) => cost.get(next) < cost.get(best) ? next : best);
      if (id === end) {
        const path = [];
        for (let cursor = end; cursor !== start; cursor = from.get(cursor)) path.unshift(cursor);
        return { path, time:cost.get(end) };
      }
      open.delete(id);
      for (const next of game.tiles[id].neighbors) {
        if (game.tiles[next].terrain==="mountain"||game.tiles[id].cliffs.includes(next)) continue;
        const steps = cost.get(id) + travelTime(game,next);
        if (steps >= (cost.get(next) ?? Infinity)) continue;
        from.set(next,id);
        cost.set(next,steps);
        open.add(next);
      }
    }
    return null;
  }

  function closestDeliveryPoint(game, squad) {
    return Object.values(game.tiles).filter(t=>isDeliveryPoint(game,squad.side,t)).map(t => ({
      t, time: route(game,squad.tile,t.id)?.time ?? Infinity
    })).filter(d => Number.isFinite(d.time)).sort((a,b) => a.time-b.time)[0]?.t;
  }

  function cancelOrder(game, squad) {
    squad.order = null;
    squad.path = [];
    squad.pace = 0;
    squad.retreatingFrom = null;
  }

  function absorbDetachment(game, host, joining) {
    if(host===joining||host.heroes.length!==1||joining.heroes.length||host.side!==joining.side||host.tile!==joining.tile) return false;
    host.people=host.people.concat(joining.people);
    host.cargo+=joining.cargo;
    host.arrivedAt=Math.min(host.arrivedAt,joining.arrivedAt);
    game.squads=game.squads.filter(s=>s!==joining);
    for(const shot of game.towerShots) {
      if(shot.hitAt===null&&shot.targetId===joining.id) shot.targetId=host.id;
    }
    if(host.side==="player") report(game,`已带上驻地士兵，部队共 ${host.people.length} 人`,"good");
    return true;
  }

  function assign(game, squad, order) {
    const start = squad.tile;
    const viaStart = route(game,start,order.to);
    if (!viaStart) return false;
    const pace = squad.pace;
    const edge = squad.retreatingFrom ?? squad.path[0];
    let path = viaStart.path;
    let retreatingFrom = null;
    if (pace>0 && edge) {
      const viaEdge = route(game,edge,order.to);
      const seconds = travelTime(game,edge);
      if (viaEdge && viaEdge.time+(1-pace)*seconds <= viaStart.time+pace*seconds) {
        path = [edge,...viaEdge.path];
      } else {
        path = [start,...path];
        retreatingFrom = edge;
      }
    }
    cancelOrder(game,squad);
    squad.order = order;
    squad.path = path;
    squad.pace = pace;
    squad.retreatingFrom = retreatingFrom;
    return true;
  }

  function buildReason(game, side, id) {
    const t = game.tiles[id];
    if(t?.terrain==="mountain") return "山体无法建造";
    if (!t || ownerAt(game,t) !== side) return "请选择己方领地";
    if (t.building) return "这格已有设施或工地";
    if (game.forage.preserved.has(id)) return "渔猎用地不可建造";
    if (game.squads.some(s => s.side !== side && s.tile === id)) return "敌队占据这格";
    if (!game.squads.some(s => s.side === side && s.heroes.length && distance(game.tiles[s.tile],t)<=1 && !t.cliffs.includes(s.tile))) {
      return "需要英雄带队在这格或可通行的相邻格";
    }
    return "";
  }

  function command(game, side, data) {
    if (game.winner || !SIDES.includes(side)) return false;
    if(data.type==="recruitHero") {
      if(recruitHeroReason(game,side,data.to,data.hero)) return false;
      const tile=game.tiles[data.to];
      tile.building.heroChoice=data.hero;
      const hero=makeHero(game,data.hero);
      hero.hallId=tile.id;
      tile.building.heroId=hero.id;
      tile.building.pendingHero=hero;
      if(side==="player") report(game,`英雄殿已选择${HEROES[data.hero].name}，本殿名额已使用`,"good");
      assignHallHero(game,tile);
      return true;
    }
    if (data.type === "build") {
      if (!Object.hasOwn(BUILDINGS,data.kind) || data.kind === "base" || buildReason(game,side,data.to)) return false;
      const building = BUILDINGS[data.kind];
      if(game.supplies[side]<building.cost) return false;
      if (game.supplies[side] < building.cost) return false;
      const total = building.seconds;
      changeSupplies(game,side,-building.cost);
      game.tiles[data.to].building = {
        type:data.kind, level:1, timer:0, construction:{total,remaining:total}, upgrade:null,
        training:null
      };
      if (side === "player") report(game, `${building.name}开工，预计 ${total} 秒`);
      return true;
    }
    if (data.type === "upgrade") {
      if (upgradeReason(game,side,data.to)) return false;
      const building=game.tiles[data.to].building;
      const plan=upgradePlan(building);
      changeSupplies(game,side,-plan.cost);
      building.upgrade={level:plan.level,total:plan.seconds,remaining:plan.seconds};
      if(side==="player") report(game,`${BUILDINGS[building.type].name}开始升到 ${plan.level} 级`);
      return true;
    }
    const squad = game.squads.find(s => s.id === data.id && s.side === side);
    if (!squad) return false;
    switch (data.type) {
      case "move": {
        if(!squad.heroes.length||data.joinId!==undefined) return false;
        return assign(game,squad,{type:"move",to:data.to,forage:game.forage.sites.has(data.to)});
      }
      case "split": {
        if (splitReason(game,squad)) return false;
        const pivot = Math.floor(squad.people.length/2);
        const people = squad.people.splice(pivot);
        const newSquad = addSquad(game,side,squad.tile,people);
        // The leader continues with the original army; the detachment stays here.
        newSquad.pickupBlockedBy=squad.id;
        newSquad.arrivedAt=squad.arrivedAt;
        const overflow = Math.max(0,squad.cargo-squad.people.length*game.settings.cargoCapacity);
        squad.cargo -= overflow;
        newSquad.cargo = overflow;
        return newSquad.id;
      }
      default:
        return false;
    }
  }

  function returnWithCargo(game, squad) {
    const destination = closestDeliveryPoint(game,squad);
    if (destination&&assign(game,squad,{type:"return",to:destination.id})) return destination;
    cancelOrder(game,squad);
    return null;
  }

  function arrive(game, squad) {
    const { order, side } = squad;
    if (!order || squad.fight) return;
    const tile=game.tiles[squad.tile];
    if(order.type==="move") {
      if(order.forage) return;
    }
    if (order.type === "return" && squad.cargo && !isDeliveryPoint(game,side,tile)) {
      returnWithCargo(game,squad);
      return;
    }
    cancelOrder(game,squad);
  }

  function opposingAt(game, squad) {
    return game.squads.some(other => other.side !== squad.side && other.tile === squad.tile && other.people.length);
  }

  function enteringLoads(game) {
    const loads = new Map();
    for (const s of game.squads) {
      if (!s.path.length) continue;
      const next = s.retreatingFrom ?? s.path[0];
      loads.set(next, (loads.get(next) ?? 0) + s.people.length);
    }
    return loads;
  }

  function legDuration(game, squad, loads) {
    const next = squad.retreatingFrom ?? squad.path[0];
    const base = travelTime(game,next)*(squad.fight?1.7:1)/(1+.25*heroPower(squad,"ranger"));
    const incoming = loads ? (loads.get(next) ?? 0) : 0;
    return Math.max(base, incoming/game.settings.tileThroughput);
  }

  function remainingTravelTime(game, squad) {
    return legDuration(game,squad,enteringLoads(game))*(squad.retreatingFrom?squad.pace:1-squad.pace);
  }

  function updateSquads(game,time) {
    for (const s of game.squads) s.fight = opposingAt(game,s);
    const stationary = [];
    const loads = enteringLoads(game);
    for (const s of game.squads) {
      if (!s.path.length) {
        if (s.order) stationary.push(s);
        continue;
      }
      const retreating = Boolean(s.retreatingFrom);
      s.pace += (retreating?-1:1)*time/legDuration(game,s,loads);
      if (retreating?s.pace>1e-6:s.pace<1-1e-6) continue;
      const tile=s.path.shift();
      if(tile!==s.tile) s.arrivedAt=game.time;
      s.tile=tile;
      s.pace = 0;
      s.retreatingFrom = null;
      if(!s.path.length&&s.order?.type==="move") stationary.push(s);
    }
    collectDetachments(game);
    for (const s of stationary) {
      if(!game.squads.includes(s)) continue;
      s.fight = opposingAt(game,s);
      arrive(game,s);
    }
  }

  function collectDetachments(game) {
    for(const detached of game.squads.filter(s=>!s.heroes.length)) {
      const origin=game.squads.find(s=>s.id===detached.pickupBlockedBy);
      if(!origin||origin.tile!==detached.tile) detached.pickupBlockedBy=null;
    }
    for(const leader of [...game.squads]) {
      if(!leader.heroes.length||leader.pace!==0||opposingAt(game,leader)) continue;
      const waiting=game.squads.filter(s=>s!==leader&&s.side===leader.side&&!s.heroes.length
        &&s.tile===leader.tile&&!s.path.length&&s.pickupBlockedBy!==leader.id);
      for(const detached of waiting) absorbDetachment(game,leader,detached);
    }
  }

  function applyDamage(squad, amount) {
    let losses=0;
    while (losses<squad.people.length && amount>=squad.people[losses]) {
      amount-=squad.people[losses++];
    }
    if(losses) squad.people.splice(0,losses);
    if(squad.people.length) squad.people[0]-=amount;
    return losses;
  }

  function squadPosition(squad) {
    return {tile:squad.tile, next:squad.retreatingFrom??squad.path[0]??squad.tile, pace:squad.pace};
  }

  function fireTowers(game) {
    const {towerDamage,towerRange,towerInterval,towerCost}=game.settings;
    if(!towerDamage) return;
    for(const tile of Object.values(game.tiles)) {
      const side=ownerAt(game,tile);
      if(!side || tile.building?.type!=="tower" || tile.building.construction || game.time<tile.building.timer-1e-6
        || game.supplies[side]<towerCost) continue;
      const rival=game.squads.map(s=>({s,range:distance(tile,game.tiles[s.tile])}))
        .filter(({s,range})=>s.side!==side && range<=towerRange && game.detected[side].has(s.tile))
        .sort((a,b)=>a.range-b.range)[0];
      if(!rival) continue;
      changeSupplies(game,side,-towerCost);
      tile.building.timer=game.time+towerInterval;
      game.towerShots.push({
        from:tile.id, targetId:rival.s.id, aim:squadPosition(rival.s), side,
        launchedAt:game.time, arrivesAt:game.time+.45, hitAt:null, losses:0
      });
    }
  }

  function updateTowerShots(game) {
    let damage=false;
    for(const shot of game.towerShots) {
      if(shot.hitAt!==null || game.time<shot.arrivesAt-1e-6) continue;
      const target=game.squads.find(s=>s.id===shot.targetId && s.people.length);
      shot.hitAt=game.time;
      if(!target) continue;
      shot.aim=squadPosition(target);
      game.tiles[target.tile].lootUntil=game.time+TOWER_IMPACT_SECONDS;
      dropCargo(game,target);
      shot.losses=applyDamage(target,game.settings.towerDamage);
      if(shot.losses && (target.side==="player" || game.detected.player.has(target.tile))) {
        report(game,`哨塔命中，${target.side==="player"?"己方":"敌方"}损失 ${shot.losses} 人`,target.side==="player"?"danger":"good");
      }
      damage=true;
    }
    if(damage) settleCasualties(game);
    game.towerShots=game.towerShots.filter(shot=>shot.hitAt===null || game.time-shot.hitAt<TOWER_IMPACT_SECONDS);
  }

  function updateCombat(game) {
    for(const s of game.squads) s.fight=opposingAt(game,s);
    const attacks=[];
    for(const s of game.squads) {
      s.skirmish=false;
      s.ranged=false;
      s.morale=BASE_MORALE;
      s.moraleReason="";
      if(!s.heroes.length) continue;
      const tile=game.tiles[s.tile];
      const enemies=game.squads.filter(other=>other.side!==s.side);
      const rival=s.fight?enemies.find(other=>other.tile===s.tile):
        enemies.find(other=>!other.fight&&tile.slopes.includes(other.tile))??
        (heroPower(s,"mage")?enemies.find(other=>distance(tile,game.tiles[other.tile])<=2&&game.detected[s.side].has(other.tile)):null);
      s.skirmish=Boolean(rival&&!s.fight);
      s.ranged=Boolean(rival&&!s.fight&&!tile.slopes.includes(rival.tile));
      if(!rival) continue;
      if(s.fight&&tile.terrain==="forest"&&enemies.every(other=>other.tile!==s.tile||other.arrivedAt>s.arrivedAt)) {
        s.morale+=FOREST_GUARD_BONUS;
        s.moraleReason="丛林迎敌";
      }
      const rivalTile=game.tiles[rival.tile];
      if(s.skirmish&&tile.terrain!=="forest"&&rivalTile.terrain!=="forest"&&tile.elevation>rivalTile.elevation) {
        s.morale+=HIGH_GROUND_BONUS;
        s.moraleReason="居高交火";
      }
      dropCargo(game,s);
      attacks.push({s,rival});
    }
    // A ranged target is under fire even when it cannot retaliate.
    for(const {rival} of attacks) {
      if(!rival.fight) rival.skirmish=true;
      dropCargo(game,rival);
    }
    return attacks;
  }

  function fight(game,attacks) {
    const damage=new Map();
    for(const {s,rival} of attacks) {
      const power=s.people.length*s.morale/rival.morale;
      const magic=10*heroPower(s,"mage");
      s.lastStrike={at:game.time,target:rival.tile};
      const hit=(s.ranged?0:power*(s.fight ? .5 : .18))+magic;
      if(magic) game.heroShots.push({from:squadPosition(s),to:squadPosition(rival),side:s.side,at:game.time});
      damage.set(rival,(damage.get(rival)??0)+hit);
    }
    for(const [s,amount] of damage) {
      applyDamage(s,s.fight?Math.ceil(amount):Math.max(1,Math.round(amount)));
    }
    if(damage.size) {
      const squadCount=game.squads.length;
      settleCasualties(game);
      if(game.squads.length!==squadCount) updateCombat(game);
    }
    fireTowers(game);
  }

  function dropCargo(game,s,amount=s.cargo) {
    if(!amount) return;
    game.tiles[s.tile].drop+=amount;
    s.cargo-=amount;
    if (s.side === "player") report(game,`遭遇战斗，掉落 ${amount} 物资`,"danger");
    else if (game.detected.player.has(s.tile)) report(game,`发现对手掉落 ${amount} 物资`,"good");
  }

  function releaseHeroSlot(game,hero) {
    const hall=game.tiles[hero.hallId]?.building;
    if(hall?.type!=="heroHall" || hall.heroId!==hero.id) return;
    hall.heroChoice=null;
    hall.heroId=null;
    hall.pendingHero=null;
    if(game.tiles[hero.hallId].owner==="player") {
      report(game,`英雄殿（${hero.hallId}）名额空出，可重新招募`,"good");
    }
  }

  function settleCasualties(game) {
    for (const s of game.squads) {
      if (!s.people.length) {
        for(const hero of s.heroes) {
          if(s.side==="player"||game.detected.player.has(s.tile)) {
            game.fallenHeroes.push({type:hero.type,side:s.side,pose:squadPosition(s),at:game.time});
          }
          if(s.side==="player") report(game,`${HEROES[hero.type].name}阵亡`,"danger");
          releaseHeroSlot(game,hero);
        }
        cancelOrder(game,s);
        if (!s.heroes.length && s.side==="player") report(game,"一支驻地部队失去战力","danger");
      }
    }
    game.squads = game.squads.filter(s => s.people.length);
  }

  function groundSupplies(tile) {
    return tile.drop+tile.mineStock;
  }

  function collectAtTile(game) {
    for (const s of game.squads) {
      if(!s.heroes.length) continue;
      const tile = game.tiles[s.tile];
      if (s.fight || s.skirmish || s.pace!==0 || game.time<tile.lootUntil) continue;
      const passing=s.path.length>0;
      if (tile.owner===s.side && tile.reserves) {
        const count = spareReserves(game,tile);
        s.people = s.people.concat(Array(count).fill(TROOP_HP));
        tile.reserves -= count;
        if (s.side === "player" && count>=game.settings.recruitBatch) report(game,`${count} 人已加入小队`,"good");
      }
      const capacity=s.people.length*game.settings.cargoCapacity;
      const picked = Math.min(tile.drop,capacity-s.cargo);
      tile.drop -= picked;
      s.cargo += picked;
      const mined=Math.min(tile.mineStock,capacity-s.cargo);
      tile.mineStock-=mined;
      s.cargo+=mined;
      const stock=game.forage.sites.get(s.tile)??0;
      const loaded=Math.min(stock,capacity-s.cargo);
      if(loaded) {
        if(stock>loaded) game.forage.sites.set(s.tile,stock-loaded);
        else game.forage.sites.delete(s.tile);
        s.cargo+=loaded;
      }
      const reachedForage=!passing&&s.order?.forage;
      let delivery="";
      if(reachedForage) {
        if(s.cargo&&(!tile.owner||tile.owner===s.side)) {
          const destination=returnWithCargo(game,s);
          if(destination) delivery=`，运往${BUILDINGS[destination.building.type].name}`;
        } else {
          cancelOrder(game,s);
        }
      }
      const carried=picked+mined+loaded;
      if(carried&&s.side==="player") {
        const goal=passing?game.tiles[s.order?.to]:null;
        const action=goal&&isDeliveryPoint(game,s.side,goal)?"返程装载":passing?"途经装载":"装载";
        report(game,`${action} ${carried} 物资${delivery}`,"good");
      }
      if (!s.cargo || !isDeliveryPoint(game,s.side,tile)) continue;
      changeSupplies(game,s.side,s.cargo);
      if (s.side === "player") report(game,`+${s.cargo} 物资入库 · ${BUILDINGS[tile.building.type].name}`,"good");
      s.cargo = 0;
      if (s.order?.type === "return") cancelOrder(game,s);
    }
  }

  function updateTerritory(game,time) {
    for(const tile of game.land) {
      if(tile.owner && tile.reserves<minimumGarrison(game,tile)) {
        tile.owner=null;
        tile.progress=0;
        tile.claimant=null;
        tile.popTimer=0;
        tile.mineTimer=0;
      }
      const present=game.squads.filter(s=>s.tile===tile.id);
      tile.contested=new Set(present.map(s=>s.side)).size>1;
      if(tile.contested) continue;
      const stationed=present.filter(s=>!s.path.length&&s.heroes.length);
      const side=stationed[0]?.side;
      if(!side || side===tile.owner) {
        tile.progress=0;
        tile.claimant=null;
        continue;
      }
      const rule=captureRule(game,tile);
      if(tile.claimant!==side) tile.progress=0;
      tile.claimant=side;
      const garrison=minimumGarrison(game,tile);
      // A leader keeps at least one soldier; the rest can become permanent guards.
      const available=stationed.reduce((sum,s)=>sum+Math.max(0,s.people.length-1),0);
      if(available<garrison) {
        tile.progress=0;
        tile.claimant=null;
        continue;
      }
      tile.progress+=time*captureSpeed(game,tile,stationed);
      if(tile.progress<rule.seconds-1e-6) continue;
      const previous=tile.owner;
      tile.owner=side;
      tile.capturedAt=game.time;
      tile.claimant=null;
      tile.progress=0;
      let remaining=garrison;
      for(const s of stationed) {
        const count=Math.min(remaining,s.people.length-1);
        s.people.splice(s.people.length-count,count);
        remaining-=count;
        const overflow=Math.max(0,s.cargo-s.people.length*game.settings.cargoCapacity);
        if(overflow) { tile.drop+=overflow;s.cargo-=overflow; }
      }
      tile.reserves=garrison;
      tile.popTimer=0;
      tile.mineTimer=0;
      const building=tile.building;
      if(building?.construction) tile.building=null;
      else if(building) {
        building.upgrade=null;
        building.training=null;
        if(building.pendingHero) releaseHeroSlot(game,building.pendingHero);
        building.pendingHero=null;
      }
      const name=building?.type==="base"?"基地":TERRAIN[tile.terrain].name;
      if(side==="player") report(game,`占领${name}（${tile.q}, ${tile.r}），留下 ${garrison} 人驻守`,"good");
      else if(previous==="player") report(game,`失去${name}（${tile.q}, ${tile.r}）`,"danger");
    }
    const playerHasLand=game.land.some(tile=>tile.owner==="player");
    const enemyHasLand=game.land.some(tile=>tile.owner==="enemy");
    if(!playerHasLand||!enemyHasLand) {
      game.winner=playerHasLand?"player":enemyHasLand?"enemy":"draw";
    }
  }

  function updateBuildings(game, time) {
    const camps = [];
    for (const tile of game.land) {
      const b = tile.building;
      const side = tile.owner;
      if (!side) continue;
      const safe=!game.squads.some(s=>s.side!==side&&s.tile===tile.id);
      if(safe&&tile.terrain==="mine") {
        tile.mineTimer+=time;
        if(tile.mineTimer>=game.settings.mineInterval-1e-6) {
          tile.mineTimer-=game.settings.mineInterval;
          tile.mineStock+=game.settings.mineYield;
        }
      }
      if(safe && (!canTrain(b?.type)||b.construction)) {
        tile.popTimer+=time;
        if(tile.popTimer>=game.settings.landInterval-1e-6) {
          tile.popTimer-=game.settings.landInterval;
          tile.reserves+=TERRAIN[tile.terrain].population;
        }
      }
      if(!b) continue;
      if (b.construction) {
        b.construction.remaining -= time;
        if (b.construction.remaining > 1e-6) continue;
        b.construction = null;
        if (side === "player") report(game,`${BUILDINGS[b.type].name}已完工`,"good");
        if (safe&&canTrain(b.type)) camps.push(tile);
        continue;
      }
      if(b.upgrade) {
        b.upgrade.remaining-=time;
        if(b.upgrade.remaining<=1e-6) {
          b.level=b.upgrade.level;
          b.upgrade=null;
          if(side==="player") report(game,`${BUILDINGS[b.type].name}已升到 ${b.level} 级`,"good");
        }
      }
      if(safe&&b.type==="heroHall") assignHallHero(game,tile);
      if(!safe||!canTrain(b.type)) continue;
      camps.push(tile);
      if (b.training) {
        b.training.remaining -= time;
        if (b.training.remaining <= 1e-6) {
          const batch=b.training.batch??recruitSize(game,b.level);
          b.training = null;
          tile.reserves+=batch;
        }
      }
    }
    for (const tile of camps) {
      const b = tile.building;
      if (!b.training) {
        b.training = { remaining:game.settings.recruitInterval,batch:recruitSize(game,b.level) };
      }
    }
  }

  function updateHeroes(game,time) {
    game.fallenHeroes=game.fallenHeroes.filter(hero=>game.time-hero.at<1.2);
    game.heroShots=game.heroShots.filter(shot=>game.time-shot.at<.65);
    for(const s of game.squads) {
      for(const hero of s.heroes) {
        if(hero.type!=="warrior") continue;
        hero.timer-=time;
        if(hero.timer>1e-6) continue;
        hero.timer+=10;
        const count=Math.ceil(4*Math.sqrt(s.people.length/20));
        s.people.push(...Array(count).fill(TROOP_HP));
      }
    }
  }

  function updateVision(game) {
    const tiles = Object.values(game.tiles);
    for (const side of SIDES) {
      const seen = new Set();
      const detected = new Set();
      const sources = depots(game,side).map(t => ({tile:t,radius:1}));
      for (const s of game.squads.filter(s => s.side === side)) {
        const tile = game.tiles[s.tile];
        sources.push({tile,radius:tile.terrain === "ridge" ? 2 : 1});
      }
      for (const {tile:src,radius} of sources) {
        for (const tile of tiles) {
          const range = distance(src,tile);
          if (range > radius) continue;
          if(range===2&&!src.neighbors.some(id=>game.tiles[id].terrain!=="mountain"&&tile.neighbors.includes(id))) continue;
          seen.add(tile.id);
          if (range<=1 || tile.terrain!=="forest") detected.add(tile.id);
        }
      }
      game.visible[side] = seen;
      game.detected[side] = detected;
      seen.forEach(id => game.explored[side].add(id));
      for(const tile of game.land) {
        if(tile.owner===side||game.knownOwners[side].get(tile.id)===side||seen.has(tile.id)) {
          game.knownOwners[side].set(tile.id,tile.owner);
        }
      }
    }
  }

  function attackLastTile(game,side,teams,goal) {
    const idle=teams.filter(s=>!s.order&&!s.fight);
    const facilities=depots(game,side);
    const trainers=facilities.filter(t=>canTrain(t.building.type));
    const rally=trainers.find(t=>t.building.type==="base")??trainers[0];
    const minimum=minimumGarrison(game,goal)+1;
    const stationed=teams.filter(s=>s.tile===goal.id&&!s.path.length);
    const attacking=teams.some(s=>s.order?.to===goal.id)||stationed.some(s=>s.fight)
      ||stationed.reduce((total,s)=>total+s.people.length,0)>=minimum;
    if(!rally||attacking) {
      for(const s of idle.filter(s=>s.tile!==goal.id)) {
        command(game,side,{type:"move",id:s.id,to:goal.id});
      }
      return;
    }
    for(const s of idle.filter(s=>s.tile!==rally.id)) {
      command(game,side,{type:"move",id:s.id,to:rally.id});
    }
    const leader=idle.find(s=>s.tile===rally.id);
    if(!leader||teams.some(s=>s.tile!==rally.id||s.fight)) return;
    const {startingTroops,recruitBatch,recruitInterval}=game.settings;
    const defenders=game.squads.filter(s=>s.side!==side&&game.detected[side].has(s.tile)
      && distance(game.tiles[s.tile],goal)<=1).reduce((total,s)=>total+s.people.length,0);
    const estimate=game.visible[side].has(goal.id)?defenders:goal.building?.type==="base"?
      startingTroops+recruitBatch*Math.floor(game.time/recruitInterval):startingTroops;
    const travel=route(game,rally.id,goal.id).time;
    const reinforcements=goal.building?.type==="base"?recruitBatch*Math.ceil(travel/recruitInterval):0;
    const strength=teams.reduce((n,s)=>n+s.people.length,0);
    if(strength>=Math.max(minimum,Math.ceil((estimate+reinforcements)*1.1)+minimum+teams.length-1)) {
      for(const s of teams) command(game,side,{type:"move",id:s.id,to:goal.id});
      return;
    }
    const reserves=trainers.find(t=>t!==rally&&t.reserves>=recruitBatch*2);
    if(reserves) command(game,side,{type:"move",id:leader.id,to:reserves.id});
  }

  function runAI(game) {
    const side = "enemy";
    const objectives = game.land.filter(t=>t.owner!==side);
    const playerTerritory=objectives.filter(t=>t.owner==="player");
    const knownOwners=game.knownOwners[side];
    const lastOutpost=playerTerritory.length===1&&knownOwners.get(playerTerritory[0].id)==="player"?playerTerritory[0]:null;
    let teams = game.squads.filter(s => s.side === side && s.heroes.length);
    const home=game.tiles[game.starts[side]];
    const halls=game.land.filter(t=>t.owner===side&&t.building?.type==="heroHall");
    const heroCount=teams.reduce((n,s)=>n+s.heroes.length,0)+halls.filter(t=>t.building.pendingHero).length;
    if(heroCount<squadLimit()&&!halls.some(t=>!t.building.heroChoice)&&game.supplies[side]>=BUILDINGS.heroHall.cost) {
      const slot=game.land.find(t=>!buildReason(game,side,t.id));
      if(slot) command(game,side,{type:"build",kind:"heroHall",to:slot.id});
    }
    if(teams.length<squadLimit()) {
      for(const hall of halls) {
        const type=heroCount===0?"warrior":["mage","artisan","ranger"][Math.max(0,heroCount-1)%3];
        if(!recruitHeroReason(game,side,hall.id,type)) command(game,side,{type:"recruitHero",to:hall.id,hero:type});
      }
    }
    const hasCamp=game.land.some(t=>t.owner===side&&t.building?.type==="recruit");
    if(game.supplies[side]>=BUILDINGS.recruit.cost&&!hasCamp) {
      const slot=game.land.filter(t=>!buildReason(game,side,t.id))
        .sort((a,b)=>distance(a,home)-distance(b,home))[0]?.id;
      if (slot) command(game,side,{type:"build",kind:"recruit",to:slot});
    }
    if(lastOutpost) {
      attackLastTile(game,side,teams,lastOutpost);
      return;
    }
    const securing=new Set(objectives.filter(t=>t.claimant===side).map(t=>t.id));
    const free = teams.filter(s => !s.order && !s.fight && !securing.has(s.tile));
    if (game.supplies[side]<BUILDINGS.tower.cost+BUILDINGS.recruit.cost &&
      teams.length>1 && !teams.some(s=>s.cargo||game.forage.sites.has(s.order?.to))) {
      const hunter = [...free].sort((a,b)=>a.people.length-b.people.length)[0];
      if (hunter) {
        const visibleCargo=game.land.filter(t=>game.visible[side].has(t.id)&&groundSupplies(t)>=game.settings.mineYield).map(t=>t.id);
        const target = [...new Set([...visibleCargo,...game.forage.sites.keys()])].map(id => ({id,time:route(game,hunter.tile,id)?.time??Infinity}))
          .sort((a,b) => a.time-b.time)[0];
        if (target) command(game,side,{type:"move",id:hunter.id,to:target.id});
      }
    }
    const captured = new Set(teams.map(s => s.order?.to));
    const reserves=game.land.find(t=>t.owner===side&&spareReserves(game,t)>=game.settings.recruitBatch&&!captured.has(t.id));
    const collector = reserves && free.find(s => !s.order && !s.cargo);
    if (collector) command(game,side,{type:"move",id:collector.id,to:reserves.id});
    for (const s of free) {
      if (s.order) continue;
      if (s.cargo && returnWithCargo(game,s)) continue;
      const cargo = game.squads.find(rival => rival.side === "player" && rival.cargo >= game.settings.forageYield*.5 && game.detected.enemy.has(rival.tile)
        && s.people.length >= rival.people.length && distance(game.tiles[s.tile],game.tiles[rival.tile]) <= 2);
      const candidates=objectives.filter(t=>!captured.has(t.id)&&!game.forage.sites.has(t.id)&&s.people.length>minimumGarrison(game,t));
      const guess=candidates.map(t=>{
        const known=knownOwners.get(t.id);
        const defenders=game.detected[side].has(t.id)?game.squads.filter(rival=>rival.side!==side&&rival.tile===t.id)
          .reduce((n,rival)=>n+rival.people.length,0):0;
        const mining=game.explored[side].has(t.id)&&t.terrain==="mine"?1:0;
        const score=distance(game.tiles[s.tile],t)-(known==="player"?2:0)+(defenders>s.people.length?20:0)-mining;
        return {t,score};
      }).sort((a,b)=>a.score-b.score)[0]?.t;
      const fallback=depots(game,side).find(t=>canTrain(t.building.type))?.id;
      const next = cargo?.path[0] ?? cargo?.tile ?? guess?.id ?? fallback;
      if (next) {
        command(game,side,{type:"move",id:s.id,to:next});
        captured.add(next);
      }
    }
  }

  function step(game, time, { ai = true } = {}) {
    if (game.winner) return;
    game.time += time;
    updateHeroes(game,time);
    if (game.time >= game.forage.nextRefresh-1e-6) refreshForage(game);
    updateSquads(game,time);
    if(game.towerShots.length) updateTowerShots(game);
    const attacks=updateCombat(game);
    if (game.time >= game.nextFight-1e-6) {
      updateVision(game);
      fight(game,attacks);
      game.nextFight++;
    }
    updateTerritory(game,time);
    updateBuildings(game,time);
    collectAtTile(game);
    updateVision(game);
    if (ai && !game.winner && game.time >= game.nextAI) {
      runAI(game);
      game.nextAI = game.time+3.5;
    }
  }

  const api = { HEROES, heroPower, heroLabel, heroDetail, recruitHeroReason, minimumGarrison, spareReserves, captureSpeed,
    SETTINGS, BUILDINGS, TERRAIN, TROOP_HP, TOWER_IMPACT_SECONDS, normalizeSettings, createGame, command, step,
    ownerAt, captureRule, captureRate, squadLimit, splitReason, buildReason, buildingDetail, canTrain, recruitSize, upgradePlan, upgradeReason,
    squadPosition, distance, route, travelTime, remainingTravelTime, groundSupplies };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Frontier = api;
})(globalThis);
