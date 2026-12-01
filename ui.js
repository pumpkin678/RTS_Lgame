(function () {
  "use strict";

  const rules=window.Frontier;
  const byId=id => document.getElementById(id);
  const map=window.FrontierMap.createRenderer(byId("map"));
  const view={selectedId:null,hover:null,focus:null,context:null,rangePreview:null,animationTime:0,zoom:1,panX:0,panY:0};
  const tuning=byId("tuning");
  const terrainGuide=byId("terrain-guide");
  const word=n => ["零","一","二","三","四","五","六","七","八","九","十"][n]??n;
  const amount=new Intl.NumberFormat("zh-CN");
  let game;
  let settings=rules.normalizeSettings();
  let paused=true;
  let gameSpeed=1;
  let hint="";
  let last=performance.now();
  let updateAt=0;
  let accumulated=0;
  let visualAt=-100;
  let sequence={};

  function setText(id,value) {
    const element=byId(id);
    if(element.textContent===String(value)) return;
    const changed=element.textContent!=="";
    element.textContent=value;
    if(changed&&(id==="hud-pop"||id==="hud-supply")&&!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.animate([{color:"#fff7d8",transform:"translateY(-2px)"},{color:"#f2dcac",transform:"none"}],{duration:400});
    }
  }

  function timeLabel(t) {
    const pad=n => String(n).padStart(2,"0");
    const seconds=Math.floor(t);
    return `${pad(Math.floor(seconds/60))}:${pad(seconds%60)}`;
  }

  function setState(id, disabled, title) {
    const button=byId(id);
    button.disabled=Boolean(disabled);
    if(title!==undefined) button.title=title;
  }

  function squad() {
    return game.squads.find(s => s.id===view.selectedId);
  }

  function playerTeams() {
    return game.squads.filter(s => s.side==="player");
  }

  function nameFor(team) {
    return `第${word(sequence[team.id])}队`;
  }

  function syncTeams() {
    const teams=playerTeams();
    for(const team of teams) {
      if(!sequence[team.id]) sequence[team.id]=Object.keys(sequence).length+1;
    }
    if(view.selectedId!==null && !teams.some(s => s.id===view.selectedId)) {
      view.selectedId=null;
      if(view.context==="squad") {
        view.context=null;
        view.focus=null;
        clearMapFeedback();
      }
    }
  }

  function startNew(seed) {
    window.FrontierHUD.close();
    game=rules.createGame(seed,settings);
    paused=true;
    gameSpeed=1;
    hint="";
    sequence={};
    accumulated=0;
    Object.assign(view,{selectedId:null,hover:null,focus:null,context:null,
      rangePreview:null,animationTime:0,zoom:byId("map").clientWidth<700?2.7:1.65,panX:0,panY:0,orderMark:null,frameHome:true});
    byId("map").classList.add("map-zoomed");
    renderPanel();
    map.draw(game,view);
  }

  function teamStatus(team) {
    if(!team.heroes.length) return "无英雄 · 不能出征或作战";
    if(team.fight) return "交战";
    if(team.ranged) return "法术远攻";
    if(team.skirmish) return "坡地交火";
    if(team.order?.type==="return") return "带货返程";
    const tile=game.tiles[team.tile];
    if(!team.path.length&&tile.claimant===team.side) {
      const rule=rules.captureRule(game,tile);
      const stationed=game.squads.filter(s=>s.side===team.side&&s.tile===tile.id&&!s.path.length&&s.heroes.length);
      return tile.contested?"争夺中":`占领中 · 余 ${Math.ceil((rule.seconds-tile.progress)/rules.captureSpeed(game,tile,stationed))} 秒`;
    }
    if(!team.path.length&&tile.owner!==team.side&&team.people.length<=rules.minimumGarrison(game,tile)) return `兵力不足 · 需留下 ${rules.minimumGarrison(game,tile)} 人驻守并保留带队士兵`;
    return team.path.length ? "行军" : "待命";
  }

  function moraleLabel(team) {
    return `士气 ${team.morale}${team.moraleReason?`（${team.moraleReason}）`:""}`;
  }

  const teamButtons=new Map();
  let siteSignature="";
  let dockSignature="";

  function makeButton(text, callback, className="btn") {
    const button=document.createElement("button");
    button.type="button";
    button.className=className;
    button.textContent=text;
    button.addEventListener("click",callback);
    return button;
  }

  function renderTerritories() {
    const known=game.knownOwners.player;
    const owned=game.land.filter(t=>t.owner==="player").length;
    const enemy=game.land.filter(t=>known.get(t.id)==="enemy").length;
    setText("territory-count",`${owned} / ${game.land.length}`);
    setText("tile-enemy",enemy);
    setText("tile-unknown",game.land.length-known.size);
    setText("tile-claiming",game.land.filter(t=>t.claimant==="player").length);
    byId("tile-bar-owned").style.flexGrow=owned;
    byId("tile-bar-enemy").style.flexGrow=enemy;
    byId("tile-bar-rest").style.flexGrow=game.land.length-owned-enemy;
  }

  function chooseTeam(id,keepPanel=false) {
    if(!keepPanel) window.FrontierHUD.close();
    const team=playerTeams().find(s => s.id===id);
    if(!team) return;
    if(view.selectedId===id) return closeDock();
    view.selectedId=id;
    view.focus=team.tile;
    clearMapFeedback();
    view.context="squad";
    renderPanel();
  }

  function renderTeams() {
    const teams=playerTeams();
    for(const [id, button] of teamButtons) {
      if(teams.some(t => t.id===id)) continue;
      button.remove();
      teamButtons.delete(id);
    }
    for(const team of teams) {
      if(!teamButtons.has(team.id)) {
        const button=makeButton("",() => chooseTeam(team.id,true));
        byId("teams").append(button);
        teamButtons.set(team.id,button);
      }
      const btn=teamButtons.get(team.id);
      const hero=team.heroes[0];
      const type=hero?.type??"stationed";
      if(btn.dataset.role!==type) {
        btn.dataset.role=type;
        const title=document.createElement("strong");
        const detail=document.createElement("small");
        const copy=document.createElement("span");
        copy.className="hero-card-copy";
        copy.append(title,detail);
        btn.replaceChildren(copy);
        if(hero) btn.prepend(HeroArt.portrait(type));
      }
      const name=hero?rules.HEROES[type].name:"驻地士兵";
      const title=`${name} · ${amount.format(team.people.length)} 人`;
      const subtitle=hero?`${nameFor(team)} · ${HeroArt.roles[type].name}`:`${nameFor(team)} · 等待带兵`;
      if(btn.querySelector("strong").textContent!==title) btn.querySelector("strong").textContent=title;
      if(btn.querySelector("small").textContent!==subtitle) btn.querySelector("small").textContent=subtitle;
      btn.title=hero?`${rules.heroDetail(team)} · ${hero.hallId?"英雄殿 "+hero.hallId:"初始英雄"}`:"等待英雄带队";
      btn.setAttribute("aria-pressed",String(view.selectedId===team.id));
    }
    const team=squad();
    const tile=team?game.tiles[team.tile]:null;
    setText("team-name",team?`${nameFor(team)} · ${rules.heroLabel(team)} · ${amount.format(team.people.length)} 人`:teams.length?"未选中小队":"暂无可用队伍");
    setText("team-status",team?`${teamStatus(team)} · ${moraleLabel(team)}`:"");
    const moving=team?.path.length ? ` · 下一格约 ${Math.ceil(rules.remainingTravelTime(game,team))} 秒` : "";
    setText("team-location",team?`${rules.heroDetail(team)} · ${rules.TERRAIN[tile.terrain].name}（${tile.q}, ${tile.r}） · 随队 ${amount.format(team.cargo)} 物资${moving}`:
      teams.length?"点击地图上的小队或上方队伍按钮":"在英雄殿招募英雄，带领多余待命人口出征");
    const limit=rules.squadLimit(game,"player");
    const led=teams.filter(t=>t.heroes.length).length;
    setText("team-badge",`远征 ${led} / ${limit} · 驻地 ${teams.length-led}`);
    const reserves=game.land.reduce((n,t)=>n+(t.owner==="player"?t.reserves:0),0);
    const active=teams.reduce((sum,s) => sum+s.people.length,0);
    setText("population",amount.format(active+reserves));
    byId("population").classList.toggle("compact-value",amount.format(active+reserves).length>=6);
    setText("active-troops",`在队 ${amount.format(active)}`);
    const guards=game.land.filter(t=>t.owner==="player").reduce((n,t)=>n+rules.minimumGarrison(game,t),0);
    setText("reserve-troops",`驻守 ${amount.format(guards)} · 可补 ${amount.format(reserves-guards)}`);
    setText("carried",`随队 ${amount.format(teams.reduce((sum,s) => sum+s.cargo,0))}`);

  }

  function trainingStatus(building) {
    if(building.training) return `补兵 ${Math.ceil(building.training.remaining)} 秒`;
    return "准备补兵";
  }

  function facilityName(building) {
    const spec=rules.BUILDINGS[building.type];
    return spec.upgradable?`${spec.name} · ${building.level??1} 级`:spec.name;
  }

  function facilityStatus(building) {
    if(building.construction) return `建造 ${Math.ceil(building.construction.remaining)} 秒`;
    if(building.type==="heroHall") return building.heroChoice?
      `${rules.HEROES[building.heroChoice].name} · ${building.pendingHero?"已选择，驻殿等待部队或多余人口":"已领兵"}`:"可立即选择 1 名英雄";
    if(building.upgrade) return `升级 ${Math.ceil(building.upgrade.remaining)} 秒`;
    if(rules.canTrain(building.type)) return trainingStatus(building);
    if(building.type==="tower") {
      if(!game.settings.towerDamage) return "伤害设为 0";
      if(game.supplies.player<game.settings.towerCost) return "等待物资";
      const cooldown=Math.ceil(building.timer-game.time-1e-6);
      return cooldown>0?`冷却 ${cooldown} 秒`:"自动警戒";
    }
    return "已完工";
  }

  function showSite(id) {
    window.FrontierHUD.close();
    clearMapFeedback();
    view.selectedId=null;
    view.focus=id;
    view.context="facility";
    renderPanel();
  }

  let hallSignature="";
  function renderHeroHalls() {
    const halls=game.land.filter(t=>t.owner==="player"&&t.building?.type==="heroHall");
    const rows=halls.map(tile=>{
      const b=tile.building;
      const reason=rules.recruitHeroReason(game,"player",tile.id,"warrior");
      const status=b.construction?facilityStatus(b):b.heroChoice?facilityStatus(b):reason||"可招募";
      return {id:tile.id,status,available:!reason&&!game.winner};
    });
    const signature=JSON.stringify(rows);
    if(signature===hallSignature) return;
    hallSignature=signature;
    setText("hall-count",`${rows.filter(r=>r.available).length} 处可招募`);
    const roster=byId("hall-roster");
    if(!rows.length) {
      roster.textContent="在己方领地建造英雄殿，即可招募新英雄。";
      return;
    }
    roster.replaceChildren(...rows.map(row=>{
      const card=document.createElement("div");
      card.className="hall-card";
      const title=document.createElement("strong");
      title.textContent=`英雄殿（${row.id}）`;
      const status=document.createElement("small");
      status.textContent=row.status;
      card.append(title,status);
      if(row.available) {
        const choices=document.createElement("div");
        choices.className="hall-choices";
        for(const [type,hero] of Object.entries(rules.HEROES)) {
          const button=makeButton(hero.name,()=>send("recruitHero",{to:row.id,hero:type},undefined,true));
          button.title=hero.detail;
          button.setAttribute("aria-label",`在英雄殿（${row.id}）招募${hero.name}`);
          button.prepend(HeroArt.portrait(type));
          choices.append(button);
        }
        card.append(choices);
      }
      return card;
    }));
  }

  function renderSites() {
    const sites=Object.values(game.tiles).filter(t => t.building&&rules.ownerAt(game,t)==="player");
    setText("site-count",`${sites.length} 座`);
    const signature=sites.map(t => `${t.id}|${facilityName(t.building)}|${facilityStatus(t.building)}|${t.reserves}`).join("/");
    if(signature===siteSignature) return;
    siteSignature=signature;
    byId("sites").replaceChildren(...sites.map(t => {
      const button=makeButton(facilityName(t.building),() => showSite(t.id),"btn site-row");
      const info=document.createElement("small");
      info.textContent=facilityStatus(t.building)+` · 驻守 ${rules.minimumGarrison(game,t)} / 可补 ${rules.spareReserves(game,t)}`;
      button.append(info);
      return button;
    }));
  }

  function renderDock() {
    const team=squad();
    const tile=game.tiles[view.focus];
    const building=tile?.building;
    let title="";
    let detail="";
    let actions=[];
    if(view.context==="squad"&&team) {
      title=`${nameFor(team)} · ${rules.heroLabel(team)} · ${amount.format(team.people.length)} 人`;
      detail=`${teamStatus(team)} · ${rules.heroDetail(team)} · ${moraleLabel(team)} · 经过驻地部队自动带兵，英雄队伍各自独立`;
      const split=rules.splitReason(game,team);
      actions=[{label:"留下部队",meta:split||"留下半数士兵，全部英雄留在原队；友军英雄经过自动收编",disabled:split,run:()=>send("split")}];
      if(!team.heroes.length&&tile?.building?.type==="heroHall") actions.push({label:"英雄殿",run:()=>showSite(tile.id)});
    }
    if(view.context==="tile"&&tile) {
      title=`地块（${tile.q}, ${tile.r}）`;
      detail="尚未探明";
      if(game.explored.player.has(tile.id)) {
        const terrain=rules.TERRAIN[tile.terrain];
        const rule=rules.captureRule(game,tile);
        title=rule?`${terrain.name} · 高度 ${tile.elevation}`:terrain.name;
        const notes=[game.visible.player.has(tile.id)?"当前视野":"已探索 · 当前无视野",terrain.detail];
        if(rule) {
          notes.push(`需要英雄 · 最低驻守 ${rule.troops} 人，另保留至少 1 名带队士兵 · ${rule.troops} 人基准 ${rule.seconds} 秒`);
          notes.push(`领地每 ${game.settings.landInterval} 秒 +${terrain.population} 人`);
        }
        if(tile.terrain==="mine") notes.push(`占领后每 ${game.settings.mineInterval} 秒产出 ${game.settings.mineYield} 物资`);
        if(game.visible.player.has(tile.id)) {
          const stock=rules.groundSupplies(tile);
          if(stock||tile.terrain==="mine") notes.push(`地面物资 ${amount.format(stock)}${stock?"，途经自动装货":""}`);
        }
        if(tile.claimant==="player") notes.push(`占领进度 ${Math.floor(tile.progress/rule.seconds*100)}%${tile.contested?"（争夺中）":""}`);
        if(tile.slopes.length) notes.push(`${tile.slopes.length} 条可通行坡道`);
        if(tile.cliffs.length) notes.push(`${tile.cliffs.length} 条断崖边，行军自动绕行`);
        if(rules.ownerAt(game,tile)==="player") {
          const reason=rules.buildReason(game,"player",tile.id);
          notes.push(`固定驻守 ${rules.minimumGarrison(game,tile)} 人 · 可补员 ${rules.spareReserves(game,tile)} 人`);
          notes.push(reason||"可在这里建造");
          if(!reason) actions=Object.entries(rules.BUILDINGS).filter(([,b])=>b.cost!==undefined).map(([kind,b]) => ({
            label:b.name,meta:`−${amount.format(b.cost)} · ${b.seconds} 秒`,
            disabled:game.supplies.player<b.cost,title:rules.buildingDetail(game,kind),rangePreview:kind==="tower"?tile.id:null,
            run:()=>send("build",{kind,to:tile.id},"需要足够物资和有效的己方空地")
          }));
        }
        detail=notes.join(" · ");
      }
    }
    if(view.context==="forageSite"&&tile&&game.forage.sites.has(tile.id)) {
      title="公开物资点";
      detail=`余货 ${amount.format(game.forage.sites.get(tile.id))} · 去程和返程均可免费装货 · 运回基地或英雄殿入账`;
    }
    if(view.context==="facility"&&building&&rules.ownerAt(game,tile)==="player") {
      title=facilityName(building);
      detail=building.construction?facilityStatus(building):rules.buildingDetail(game,building.type,building.level);
      detail+=` · 固定驻守 ${rules.minimumGarrison(game,tile)} 人 · 可补员 ${rules.spareReserves(game,tile)} 人`;
      if(building.type==="heroHall"&&!building.construction) {
        detail+=` · ${facilityStatus(building)}`;
        actions=building.heroChoice?[]:Object.entries(rules.HEROES).map(([type,hero])=>{
          const reason=rules.recruitHeroReason(game,"player",tile.id,type);
          return {heroType:type,label:`选择${hero.name}`,meta:reason||"免费立即获得 · 阵亡后可再招募",title:hero.detail,disabled:reason,
            run:()=>send("recruitHero",{to:tile.id,hero:type})};
        });
      }
      if(tile.terrain==="mine") detail+=` · 地面物资 ${amount.format(rules.groundSupplies(tile))}`;
      if(building.type==="tower") {
        detail=building.construction?`${detail} · 完工后射程 ${game.settings.towerRange} 格`:
          `${detail} · ${facilityStatus(building)}`;
      }
      if(rules.canTrain(building.type)&&!building.construction) {
        const activeBatch=building.training?` · 本轮 ${building.training.batch??rules.recruitSize(game,building.level)} 人`:"";
        detail+=` · ${trainingStatus(building)}${activeBatch}`+(tile.reserves?` · ${tile.reserves} 人待命`:"");
      }
      if(!building.construction&&rules.BUILDINGS[building.type].upgradable) {
        const plan=rules.upgradePlan(building);
        if(building.upgrade) detail+=` · ${facilityStatus(building)}`;
        else if(plan) {
          const reason=rules.upgradeReason(game,"player",tile.id);
          const yieldAfter=rules.buildingDetail(game,building.type,plan.level);
          actions.unshift({
            label:`升到 ${plan.level} 级`,meta:`−${amount.format(plan.cost)} · ${plan.seconds} 秒`,
            title:reason||yieldAfter,disabled:reason,primary:true,
            run:()=>send("upgrade",{to:tile.id},rules.upgradeReason(game,"player",tile.id))
          });
          detail+=` · 升级后${yieldAfter}`;
        } else detail+=" · 已满级";
      }
    }
    byId("map-dock").hidden=!title||Boolean(game.winner);
    setText("dock-title",title);
    setText("dock-detail",detail);
    const signature=JSON.stringify([view.context,view.focus,view.selectedId,actions.map(a=>[a.label,a.meta,a.disabled])]);
    if(signature===dockSignature) return;
    dockSignature=signature;
    byId("dock-actions").replaceChildren(...actions.map(a => {
      const button=makeButton(a.label,a.run,a.primary?"btn accent":"btn");
      const art={"留下部队":"split","哨塔":"tower","兵营":"recruit"}[a.label]??"upgrade";
      window.FrontierHUD.mark(button,art,a.label);
      if(a.heroType) button.querySelector("i").replaceChildren(HeroArt.portrait(a.heroType));
      button.disabled=Boolean(a.disabled);
      if(a.title) button.title=a.title;
      if(a.rangePreview) {
        for(const event of ["pointerenter","focus"]) {
          button.addEventListener(event,()=>{view.rangePreview=a.rangePreview;});
        }
        for(const event of ["pointerleave","blur"]) {
          button.addEventListener(event,()=>{view.rangePreview=null;});
        }
      }
      if(a.meta) {
        const meta=document.createElement("small");
        meta.textContent=a.meta;
        button.append(meta);
      }
      return button;
    }));
  }

  let renderedMessages;
  function renderReports() {
    const messages=game.messages.slice(-4).reverse();
    const signature=messages.map(m => `${m.t}|${m.text}`).join("\n");
    if(renderedMessages===signature) return;
    renderedMessages=signature;
    byId("reports").replaceChildren(...messages.map(m => {
      const row=document.createElement("div");
      row.className=`report ${m.tone}`;
      const time=document.createElement("time");
      time.textContent=timeLabel(m.t);
      row.append(time,m.text);
      return row;
    }));
  }

  function renderPanel() {
    syncTeams();
    const stock=amount.format(game.supplies.player);
    setText("supply",stock);
    byId("supply").classList.toggle("compact-value",stock.length>=6);
    for(const flow of ["income","expense"]) {
      const event=game.supplyFlow[flow];
      const element=byId(`supply-${flow}`);
      element.hidden=!event||game.time-event.time>2.5;
      if(event) setText(element.id,`${event.amount>0?"+":"−"}${amount.format(Math.abs(event.amount))}`);
    }
    setText("time",timeLabel(game.time));
    setText("match-state",game.winner?"已结束":paused?game.time?"已暂停":"待命":"进行中");
    const pauseButton=byId("pause");
    const caption=paused?game.time?"继续":"开始对局":"暂停";
    if(pauseButton.textContent!==caption) window.FrontierHUD.mark(pauseButton,paused?"play":"pause",caption);
    const speedButton=byId("speed");
    if(speedButton.textContent!==`${gameSpeed}×`) window.FrontierHUD.mark(speedButton,"speed",`${gameSpeed}×`);
    speedButton.setAttribute("aria-pressed",String(gameSpeed===2));
    speedButton.setAttribute("aria-label",gameSpeed===2?"当前二倍速，点击恢复正常速度":"当前正常速度，点击切换二倍速");
    speedButton.title=gameSpeed===2?"恢复正常速度":"开启二倍速";
    setState("speed",game.winner);
    setText("hud-supply",stock);
    setState("pause",game.winner);
    renderTerritories();
    renderTeams();
    setText("hud-pop",byId("population").textContent);
    renderReports();
    renderSites();
    renderHeroHalls();
    renderDock();
    setText("map-meta",`${Object.keys(game.tiles).length} 格 · 种子 ${game.seed}`);
    setState("zoom-out",view.zoom<=1);
    setState("zoom-in",view.zoom>=2.8);
    setState("zoom-fit",view.zoom===1);
    setText("target-name",`${game.forage.sites.size} 处地点`);
    setText("target-detail",`途经自动装货 · 下轮刷新 ${Math.ceil(game.forage.nextRefresh-game.time-1e-6)} 秒`);
    setText("map-hint",hint || (squad()?"点地块下达移动指令":"点小队，再点目的地 · 点空地可建造"));
    byId("result").hidden=!game.winner;
    if(game.winner) {
      const [title,detail]={
        player:["胜利","已占领对手最后一块领地"],
        enemy:["战败","对手已占领我方最后一块领地"],
        draw:["平局","双方都已失去领地"]
      }[game.winner];
      setText("result-title",title);
      setText("result-copy",`${detail} · 用时 ${timeLabel(game.time)}`);
    }
  }

  function clearMapFeedback() {
    view.rangePreview=null;
    hint="";
  }

  function send(type,extra={},failure="当前无法执行此指令",keepSelection=false) {
    const result=rules.command(game,"player",{type,id:view.selectedId,...extra});
    if(!result) {
      hint=failure;
      renderPanel();
      return false;
    }
    if(type==="move") view.orderMark={tile:extra.to,at:performance.now()};
    if(!game.time) paused=false;
    clearMapFeedback();
    if(keepSelection) { renderPanel(); return true; }
    if(type==="build"||type==="upgrade"||type==="recruitHero") {
      view.focus=extra.to;
      view.context="facility";
    } else {
      view.selectedId=null;
      view.focus=null;
      view.context=null;
    }
    renderPanel();
    return true;
  }

  function describeTile(tile) {
    const name=`地块（${tile.q}, ${tile.r}）`;
    const explored=game.explored.player.has(tile.id);
    if(!explored) {
      hint=`${name} · 尚未探明`;
      return;
    }
    const building=tile.building && game.visible.player.has(tile.id)?` · ${rules.BUILDINGS[tile.building.type].name}`:"";
    hint=`${name} · ${rules.TERRAIN[tile.terrain].name} · 高度 ${tile.elevation}${building}`;
  }

  function activateTile(id,entity) {
    if(!id || game.winner) return;
    if(entity?.type==="squad") {
      if(squad()&&view.selectedId!==entity.id) {
        const target=playerTeams().find(s=>s.id===entity.id);
        if(target&&!target.heroes.length&&squad().heroes.length) {
          send("move",{to:target.tile});
          return;
        }
      }
      return chooseTeam(entity.id);
    }
    view.focus=id;
    if(squad()) {
      const mountain=game.explored.player.has(id)&&game.tiles[id].terrain==="mountain";
      send("move",{to:id},!squad().heroes.length?"没有英雄无法出征，请等待英雄队伍经过带走，或在英雄殿任命":mountain?"山体无法穿越":"无法抵达这个地块");
      return;
    }
    clearMapFeedback();
    if(entity?.type==="forageSite") {
      view.context="forageSite";
      renderPanel();
      return;
    }
    const tile=game.tiles[id];
    if(tile.building&&rules.ownerAt(game,tile)==="player") return showSite(id);
    view.context="tile";
    renderPanel();
  }

  function closeDock() {
    clearMapFeedback();
    view.selectedId=null;
    view.focus=null;
    view.context=null;
    renderPanel();
  }
  byId("dock-close").addEventListener("click",closeDock);
  byId("pause").addEventListener("click",() => {
    if(!game.winner) paused=!paused;
    renderPanel();
  });
  byId("speed").addEventListener("click",()=>{
    if(game.winner) return;
    gameSpeed=gameSpeed===1?2:1;
    last=performance.now();
    renderPanel();
  });
  byId("restart").addEventListener("click",()=>startNew());
  byId("replay").addEventListener("click",()=>startNew());
  const canvas=byId("map");
  let drag=null;
  let suppressClick=false;

  function changeZoom(value, clientX, clientY) {
    const zoom=Math.max(1,Math.min(2.8,value));
    const bounds=canvas.getBoundingClientRect();
    const x=clientX===undefined?0:clientX-bounds.left-bounds.width/2;
    const y=clientY===undefined?0:clientY-bounds.top-bounds.height*.51;
    const ratio=zoom/view.zoom;
    view.panX=zoom===1?0:x-(x-view.panX)*ratio;
    view.panY=zoom===1?0:y-(y-view.panY)*ratio;
    view.zoom=zoom;
    canvas.classList.toggle("map-zoomed",zoom>1);
    view.hover=null;
    map.draw(game,view);
    renderPanel();
  }
  byId("zoom-in").addEventListener("click",()=>changeZoom(view.zoom*1.35));
  byId("zoom-out").addEventListener("click",()=>changeZoom(view.zoom/1.35));
  byId("zoom-fit").addEventListener("click",()=>changeZoom(1));
  canvas.addEventListener("wheel",event=>{
    event.preventDefault();
    changeZoom(view.zoom*(event.deltaY<0?1.18:1/1.18),event.clientX,event.clientY);
  },{passive:false});
  canvas.addEventListener("pointerdown",event=>{
    suppressClick=false;
    if(event.button===0&&view.zoom>1) {
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,panX:view.panX,panY:view.panY};
    }
  });
  for(const name of ["pointerup","pointercancel","lostpointercapture"]) {
    canvas.addEventListener(name,event=>{if(drag?.id===event.pointerId) drag=null;});
  }
  canvas.addEventListener("click",event => {
    if(suppressClick) return;
    const entity=map.pick(event.clientX,event.clientY);
    const tileId=map.hit(event.clientX,event.clientY);
    const id=entity?.type==="squad"
      ? game.squads.find(s=>s.id===entity.id)?.tile
      : entity?.id??tileId;
    activateTile(id,entity);
  });
  canvas.addEventListener("contextmenu",event => {
    event.preventDefault();
    const id=map.hit(event.clientX,event.clientY);
    if(id&&squad()&&!game.winner) {
      view.focus=id;
      send("move",{to:id});
    }
  });
  canvas.addEventListener("pointermove",event => {
    if(drag?.id===event.pointerId) {
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(suppressClick||Math.hypot(dx,dy)>6) {
        if(!suppressClick) canvas.setPointerCapture(event.pointerId);
        suppressClick=true;
        const maxX=canvas.clientWidth*(view.zoom-1)*.65;
        const maxY=canvas.clientHeight*(view.zoom-1)*.65;
        view.panX=Math.max(-maxX,Math.min(maxX,drag.panX+dx));
        view.panY=Math.max(-maxY,Math.min(maxY,drag.panY+dy));
        view.hover=null;
        canvas.style.cursor="grabbing";
        map.draw(game,view);
        return;
      }
    }
    view.hover=map.hit(event.clientX,event.clientY);
    canvas.style.cursor=view.hover?"pointer":"default";
  });
  canvas.addEventListener("pointerleave",() => { view.hover=null;canvas.style.cursor="default"; });
  canvas.addEventListener("keydown",event => {
    const offsets={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(event.key==="Enter") {
      const id=view.focus??squad()?.tile;
      const tile=game.tiles[id];
      const entity=game.forage.sites.has(id)?{type:"forageSite",id}:
        tile?.building&&rules.ownerAt(game,tile)==="player"?{type:"facility",id}:null;
      activateTile(id,entity);
      event.preventDefault();
    } else if(event.key in offsets) {
      const t=game.tiles[view.focus??squad()?.tile??"0,0"];
      const [q,r]=offsets[event.key];
      const id=`${t.q+q},${t.r+r}`;
      if(game.tiles[id]) {
        view.focus=id;
        describeTile(game.tiles[id]);
        renderPanel();
      }
      event.preventDefault();
    }
  });
  document.addEventListener("keydown",event => {
    if(event.key==="Escape"&&!tuning.open&&!terrainGuide.open) closeDock();
  });

  const tuningForm=byId("tuning-form");
  const tuningGroups={map:"地图与占领",economy:"人口与矿区",defense:"哨塔",forage:"公开物资与运输"};
  function addTuningField(group,id,label,min,max,step=1) {
    const row=document.createElement("label");
    const name=document.createElement("span");
    name.textContent=label;
    const input=document.createElement("input");
    Object.assign(input,{type:"number",id:`tune-${id}`,name:id,min,max,step,required:id!=="seed"});
    if(id==="seed") input.placeholder="留空随机";
    row.append(name,input);
    group.append(row);
  }
  for(const [id,fields] of Object.entries(rules.SETTINGS)) {
    const group=document.createElement("fieldset");
    const legend=document.createElement("legend");
    legend.textContent=tuningGroups[id];
    group.append(legend);
    if(id==="map") addTuningField(group,"seed","地图种子",0,4294967295);
    for(const [key,label,,min,max,step] of fields) addTuningField(group,key,label,min,max,step);
    byId("tuning-fields").append(group);
  }
  function fillTuning(values) {
    for(const [id,value] of Object.entries(values)) tuningForm.elements.namedItem(id).value=value;
  }
  byId("tuning-open").addEventListener("click",()=>{
    fillTuning({...settings,seed:game.seed});
    tuning.showModal();
  });
  byId("tuning-close").addEventListener("click",()=>tuning.close());
  byId("tuning-defaults").addEventListener("click",()=>fillTuning(rules.normalizeSettings()));
  tuningForm.addEventListener("submit",event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(tuningForm));
    settings=rules.normalizeSettings(values);
    tuning.close();
    startNew(values.seed===""?undefined:Number(values.seed));
  });

  for(const [id,terrain] of Object.entries(rules.TERRAIN)) {
    const row=document.createElement("li");
    row.className="terrain-item";
    const mark=document.createElement("i");
    mark.className=`terrain-mark ${id}`;
    mark.setAttribute("aria-hidden","true");
    const description=document.createElement("div");
    const heading=document.createElement("div");
    heading.className="section-heading";
    const name=document.createElement("h3");
    name.textContent=terrain.name;
    const time=document.createElement("span");
    time.className="terrain-time";
    time.textContent=terrain.time?`${terrain.time} 秒 / 格`:"不可通行";
    const detail=document.createElement("p");
    detail.textContent=terrain.detail;
    const rule=document.createElement("p");
    rule.id=`terrain-rule-${id}`;
    rule.hidden=!terrain.troops;
    heading.append(name,time);
    description.append(heading,detail,rule);
    row.append(mark,description);
    byId("terrain-list").append(row);
  }
  byId("terrain-open").addEventListener("click",()=>{
    for(const [id,terrain] of Object.entries(rules.TERRAIN)) {
      const capture=rules.captureRule(game,{terrain:id});
      if(capture) {
        const mining=id==="mine"?` · 每 ${game.settings.mineInterval} 秒产出 ${game.settings.mineYield} 物资`:"";
        setText(`terrain-rule-${id}`,
          `最低固定驻守 ${capture.troops} 人，另需至少 1 名带队士兵 · 基准 ${capture.seconds} 秒 · 达标后每 ${game.settings.landInterval} 秒繁衍 ${terrain.population} 人${mining}`);
      }
    }
    terrainGuide.showModal();
  });
  byId("terrain-close").addEventListener("click",()=>terrainGuide.close());

  function frame(now) {
    const running=!paused&&!game.winner&&!tuning.open&&!terrainGuide.open;
    if(running) {
      accumulated+=Math.min((now-last)/1000,.25)*gameSpeed;
      while(accumulated>=.1) {
        rules.step(game,.1);
        accumulated-=.1;
      }
    }
    last=now;
    view.animationTime=game.time+(running?accumulated:0);
    if(now-updateAt>140) {
      renderPanel();
      updateAt=now;
    }
    if(now-visualAt>30) {
      map.draw(game,view);
      visualAt=now;
    }
    requestAnimationFrame(frame);
  }

  startNew();
  requestAnimationFrame(frame);
})();
