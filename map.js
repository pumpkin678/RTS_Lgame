(function (root) {
  "use strict";

  const rules = root.Frontier;
  const size = 46;
  const tilt = .79;
  const palette = {
    meadow:["#b3b887","#86946d","#59664e"],
    forest:["#809b7b","#607d6c","#3d5d52"],
    ridge:["#a4aa7f","#79885f","#566247"],
    pond:["#9cb8a6","#628f88","#435f60"],
    swamp:["#7c8b5a","#657450","#465944"],
    mine:["#b09570","#917a5e","#65604b"],
    mountain:["#9ba4a0","#727f81","#424e54"]
  };
  const colors = { player:"#b6e2a3", enemy:"#eaa18b", neutral:"#ece2b0" };
  const territory = {
    player:{wash:"#23958c50",edge:"#72f4ee",shadedEdge:"#4a7378"},
    enemy:{wash:"#d950475a",edge:"#ff9e83",shadedEdge:"#795c56"}
  };
  const captureHighlightSeconds = 1.2;
  const angles = Array.from({length:6}, (_, i) => (60*i-90)*Math.PI/180);
  const offsets = angles.map(a => ({x:Math.cos(a)*size*.973,y:Math.sin(a)*size*tilt*.973}));
  const edges = [[1,-1],[1,0],[0,1],[-1,1],[-1,0],[0,-1]];
  function position(t) {
    return { x:(t.q+t.r/2)*size*Math.sqrt(3), y:t.r*size*1.5*tilt };
  }
  const heightOf = t => (t.elevation-1)*9;

  function randomFor(t) {
    let state = (t.q+8)*113 + (t.r+8)*509;
    return () => {
      state = (Math.imul(state,1664525)+1013904223) >>> 0;
      return state/4294967296;
    };
  }

  function polygon(ctx, points, fill, stroke) {
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function hex(ctx, index = 1, dy = 0, fill, stroke) {
    polygon(ctx,offsets.map(p => [p.x*index,p.y*index+dy]),fill,stroke);
  }

  function ellipse(ctx, x,y,rx,ry, color) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function stone(ctx,x,y,r) {
    ellipse(ctx,x+2,y+3,r*1.12,r*.45,"#274b385b");
    polygon(ctx,[[x-r,y],[x-r*.54,y-r*.68],[x+r*.28,y-r*.8],[x+r*.89,y-r*.35],[x+r,y+r*.12],[x+r*.3,y+r*.4],[x-r*.75,y+r*.34]],"#b5b99a");
    polygon(ctx,[[x+r*.28,y-r*.8],[x+r*.89,y-r*.35],[x+r,y+r*.12],[x+r*.3,y+r*.4],[x+r*.21,y-r*.2]],"#838f76");
  }

  function pine(ctx,x,y,r) {
    ellipse(ctx,x+5,y+2,r,r*.31,"#294e3966");
    ctx.fillStyle="#585644";
    ctx.fillRect(x-1.5,y-r,3,r);
    for(let layer=0;layer<3;layer++) {
      const w=r*(.68-layer*.14);
      const b=y-3-layer*r*.38;
      const apex=b-r*1.14;
      polygon(ctx,[[x,apex],[x-w*.49,b-r*.49],[x-w*.4,b-r*.46],[x-w,b-1],[x-w*.6,b],[x-w*.62,b+1],[x,b-r*.09],[x+w*.72,b+1],[x+w*.57,b-r*.13],[x+w,b-1]],layer===0?"#305447":"#527a62");
      polygon(ctx,[[x,apex],[x+w*.32,b-r*.45],[x+w*.24,b-r*.42],[x+w,b-1],[x+w*.54,b],[x,b-r*.09]],"#385c50");
      ctx.strokeStyle="#b6c09585";ctx.lineWidth=.65;
      ctx.beginPath();ctx.moveTo(x,apex+1);ctx.lineTo(x-w*.55,b-r*.31);ctx.lineTo(x-w*.35,b-r*.34);ctx.stroke();
    }
  }

  function drawPond(ctx,x,y) {
    ellipse(ctx,x,y+1,26,14,"#a0b493");
    ellipse(ctx,x,y,24,12,"#427e75");
    ellipse(ctx,x-3,y-2,19,8,"#73b1a2");
    ellipse(ctx,x+8,y+3,10,4,"#5b9b91");
    ellipse(ctx,x+6,y-3,5,1.1,"#c9dfc3");
    ellipse(ctx,x-7,y+1,3,1,"#dbe3c3");
    for(const [dx,dy] of [[-17,-1],[11,6],[16,3],[-11,-5]]) {
      ellipse(ctx,x+dx,y+dy,2.9,1.65,"#b9c87d");
    }
    stone(ctx,x+21,y-4,4);
    stone(ctx,x-19,y+6,3);
  }

  function drawSwamp(ctx) {
    ellipse(ctx,-7,1,25,13,"#515d45");
    ellipse(ctx,-9,0,19,8,"#3d6155");
    ellipse(ctx,11,8,17,7,"#4f7262");
    for(const [x,y] of [[-24,4],[-15,-4],[15,4],[21,-4],[4,14]]) {
      polygon(ctx,[[x-5,y],[x-6,y-8],[x-1,y-3],[x,y-12],[x+4,y-2],[x+6,y-7],[x+5,y]],"#a7a472");
    }
  }

  function drawMine(ctx) {
    stone(ctx,-13,-1,12);
    stone(ctx,3,3,16);
    stone(ctx,19,8,8);
    polygon(ctx,[[-9,10],[-9,-1],[-2,-9],[10,-9],[17,-1],[17,10]],"#4f4434");
    polygon(ctx,[[-4,10],[-4,0],[1,-5],[8,-5],[12,0],[12,10]],"#30392f");
    ctx.fillStyle="#bc9862";
    ctx.fillRect(-10,-8,28,4);
    ctx.fillRect(-9,-5,4,16);
    ctx.fillRect(13,-5,4,16);
    polygon(ctx,[[0,13],[2,10],[7,12],[8,16],[3,15]],"#e5bc6d");
  }

  function terrain(ctx,t) {
    const rand = randomFor(t);
    const [light,mid,side] = palette[t.terrain];
    ctx.save();
    ctx.lineWidth=1;
    const depth=5+heightOf(t);
    hex(ctx,1,depth+3,"#283f34");
    for(const i of [2,3]) {
      const a=offsets[i], b=offsets[i+1];
      polygon(ctx,[[a.x,a.y],[b.x,b.y],[b.x,b.y+depth],[a.x,a.y+depth]],i===2?side:"#415649","#334837");
    }
    const color = ctx.createLinearGradient(-20,-31,25,33);
    color.addColorStop(0,light);
    color.addColorStop(1,mid);
    hex(ctx,1,0,color,"#c9d0a250");
    ctx.save();
    ctx.clip();
    for(let i=0;i<24;i++) {
      const x=(rand()-.5)*80;
      const y=(rand()-.5)*65;
      const radius=1+rand()*3;
      ellipse(ctx,x,y,radius,radius*.34,i%3===0?"#e7dfa34f":"#42694b36");
    }
    // Fine flecks and short grass strokes give the relief a printed surface.
    for(let i=0;i<100;i++) {
      const x=rand()*80-40,y=rand()*68-34;
      ctx.fillStyle=i%3?"#233e4522":"#f6e8bc70";
      ctx.fillRect(x,y,.5+rand()*1.8,.55);
      if(i%7===0&&t.terrain==="meadow"){
        ctx.strokeStyle="#536c5090";ctx.lineWidth=.7;ctx.beginPath();
        ctx.moveTo(x-2,y-1);ctx.lineTo(x,y);ctx.lineTo(x+1,y-2.5);ctx.stroke();
      }
    }
    if(t.terrain==="pond") drawPond(ctx,-3,1);
    if(t.terrain==="swamp") drawSwamp(ctx);
    if(t.terrain==="mine") drawMine(ctx);
    if(t.terrain==="ridge") {
      stone(ctx,-11,-6,13); stone(ctx,3,-9,10); stone(ctx,13,-2,7);
      stone(ctx,-22,4,5); stone(ctx,22,10,5);
    }
    if(t.terrain==="mountain") {
      polygon(ctx,[[-32,14],[-9,-30],[19,14]],"#5c6c72");
      polygon(ctx,[[-9,-30],[0,14],[19,14]],"#414f59");
      polygon(ctx,[[-9,-30],[-18,-12],[-11,-15],[-6,-10],[-2,-18]],"#dedfd5");
      polygon(ctx,[[-10,17],[13,-25],[34,17]],"#697983");
      polygon(ctx,[[13,-25],[20,17],[34,17]],"#4d5c65");
      polygon(ctx,[[13,-25],[5,-10],[12,-13],[18,-8],[21,-11]],"#c5d0cf");
    }
    if(t.terrain==="forest") {
      const trees=[[-15,-10],[5,-13],[-22,2],[13,2],[-8,11],[21,11]];
      for(const [x,y] of trees) pine(ctx,x+rand()*5,y,8+rand()*5);
    } else if(t.terrain==="meadow") {
      for(let i=0;i<4;i++) {
        const x=rand()*58-29,y=rand()*37-18;
        if(i===0) stone(ctx,x,y,4+rand()*3);
        else {
          polygon(ctx,[[x-3,y],[x-5,y-5],[x,y-2],[x+2,y-6],[x+3,y]],"#bfd092");
          ellipse(ctx,x+2,y-5,1.3,1.1,"#ebd4ab");
        }
      }
    }
    ctx.restore();
    ctx.restore();
  }

  function markHeightEdges(ctx,game,t,focused) {
    const edgesToMark=focused?[...t.cliffs,...t.slopes]:t.cliffs;
    for(const id of edgesToMark) {
      const neighbor=game.tiles[id];
      if(!focused && t.elevation<neighbor.elevation) continue;
      const cliff=t.cliffs.includes(id);
      const i=edges.findIndex(([q,r])=>t.q+q===neighbor.q && t.r+r===neighbor.r);
      const a=offsets[i],b=offsets[(i+1)%6];
      ctx.beginPath();
      ctx.moveTo(a.x*.89,a.y*.89);
      ctx.lineTo(b.x*.89,b.y*.89);
      ctx.lineCap="round";
      ctx.lineWidth=5;
      ctx.strokeStyle=cliff?"#3e392e":"#273f3a";
      ctx.stroke();
      ctx.lineWidth=2;
      ctx.strokeStyle=cliff?"#dcaa76":"#9ad9c0";
      if(cliff) ctx.setLineDash([5,3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawTowerRange(ctx,tile,range,hostile) {
    const color=hostile?"#e8a68f":"#efcf80";
    ctx.save();
    hex(ctx,.99,0,hostile?"#e47d5528":"#e9b75a2b");
    ctx.lineWidth=2.7;
    ctx.lineCap="round";
    ctx.strokeStyle=color;
    edges.forEach(([q,r],i)=>{
      if(range.has(`${tile.q+q},${tile.r+r}`)) return;
      const a=offsets[i],b=offsets[(i+1)%6];
      ctx.beginPath();
      ctx.moveTo(a.x*.96,a.y*.96);
      ctx.lineTo(b.x*.96,b.y*.96);
      ctx.stroke();
    });
    ctx.restore();
  }

  function flightPoint(from,to,progress) {
    return {
      x:from.x+(to.x-from.x)*progress,
      y:from.y+(to.y-from.y)*progress-Math.sin(Math.PI*progress)*26
    };
  }

  function drawTowerFlight(ctx,from,to,progress,color) {
    const tail=flightPoint(from,to,Math.max(0,progress-.34));
    const head=flightPoint(from,to,progress);
    const angle=Math.atan2(head.y-tail.y,head.x-tail.x);
    ctx.save();
    ctx.lineCap="round";
    ctx.lineWidth=6;
    ctx.strokeStyle="#2a251caa";
    ctx.beginPath();
    ctx.moveTo(tail.x,tail.y);
    ctx.lineTo(head.x,head.y);
    ctx.stroke();
    ctx.lineWidth=2.8;
    ctx.strokeStyle=color;
    ctx.stroke();
    ctx.translate(head.x,head.y);
    ctx.rotate(angle);
    polygon(ctx,[[7,0],[-5,-4],[-2,0],[-5,4]],"#fff0be");
    ctx.restore();
    if(progress<.25) ellipse(ctx,from.x,from.y,7-progress*13,5-progress*9,color);
  }

  function drawTowerImpact(ctx,point,progress,losses,color) {
    if(progress>=1) return;
    ctx.save();
    ctx.globalAlpha=1-progress;
    const radius=7+progress*20;
    ellipse(ctx,point.x,point.y,radius,radius*.48,"#ffcd7649");
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.stroke();
    for(let i=0;i<5;i++) {
      const angle=(.3+i/5)*2*Math.PI;
      ellipse(ctx,point.x+Math.cos(angle)*radius,point.y+Math.sin(angle)*radius*.6,2.2,1.5,color);
    }
    if(losses) label(ctx,`−${losses}`,point.x+11,point.y-18-progress*15,"#ffe1a2");
    ctx.restore();
  }

  function label(ctx, text, x, y, color="#f9f1d1") {
    ctx.font="600 11px Microsoft YaHei, sans-serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    const width=ctx.measureText(text).width+13;
    ctx.fillStyle="#182a22e8";
    ctx.beginPath();
    ctx.roundRect(x-width/2,y-8,width,16,5);
    ctx.fill();
    ctx.fillStyle=color;
    ctx.fillText(text,x,y+.5);
  }

  function flag(ctx, region, owner, visible, captureSeconds) {
    const color=territory[region.claimant??owner]?.edge??colors.neutral;
    ellipse(ctx,0,-3,12,5,"#2d483d93");
    ctx.fillStyle="#efe1ab";
    ctx.fillRect(-1,-26,2,24);
    polygon(ctx,[[1,-25],[16,-25],[12,-19],[16,-14],[1,-14]],color);
    if (visible && region.progress > 0) {
      ctx.lineWidth=2.8;
      ctx.strokeStyle=region.contested ? "#eab188" : color;
      ctx.beginPath();
      ctx.arc(0,-4,16,-Math.PI/2,-Math.PI/2+Math.PI*2*region.progress/captureSeconds);
      ctx.stroke();
    }
  }

  function drawTerritoryEdge(ctx,owner,visible,highlight) {
    const paint=territory[owner];
    const edge=visible?paint.edge:paint.shadedEdge;
    ctx.lineJoin="round";
    ctx.lineWidth=7;
    hex(ctx,.94,0,null,"#143033d9");
    ctx.lineWidth=4;
    if(owner==="enemy") ctx.setLineDash([9,4]);
    hex(ctx,.94,0,null,edge);
    ctx.setLineDash([]);
    if(highlight>0) {
      ctx.save();
      ctx.globalAlpha=highlight*.75;
      ctx.lineWidth=5;
      hex(ctx,.94,0,"#fff5cb4d","#fff5cb");
      ctx.restore();
    }
  }

  function crate(ctx,x,y,r=5) {
    polygon(ctx,[[x-r,y-r],[x,y-r*1.5],[x+r,y-r],[x,y-r*.5]],"#e4bc73");
    polygon(ctx,[[x-r,y-r],[x,y-r*.5],[x,y+r*.5],[x-r,y]],"#b5874f");
    polygon(ctx,[[x,y-r*.5],[x+r,y-r],[x+r,y],[x,y+r*.5]],"#89623b");
  }

  function house(ctx, type, owner, x, y) {
    ctx.save();
    ctx.translate(x,y);
    const roof=owner==="enemy"?"#aa6650":"#727c47";
    ellipse(ctx,3,4,17,7,"#263e326b");
    if(type==="heroHall") {
      polygon(ctx,[[-17,1],[-17,-15],[16,-15],[16,1],[0,7]],"#c9bad6");
      polygon(ctx,[[-21,-15],[0,-32],[21,-15],[0,-9]],"#7b609a");
      for(const dx of [-11,0,11]) {
        ctx.fillStyle="#eddbac";
        ctx.fillRect(dx-2,-13,4,15);
      }
      label(ctx,"✦",0,-24,"#ffe7a4");
    } else if(type==="tower") {
      polygon(ctx,[[-7,1],[-6,-16],[6,-17],[8,0],[1,4]],"#d2bd90");
      polygon(ctx,[[2,4],[2,-15],[7,-17],[8,0]],"#a98c61");
      polygon(ctx,[[-11,-15],[0,-30],[11,-16],[2,-11]],roof);
      ctx.fillStyle="#efd890";
      ctx.fillRect(-3,-14,4,5);
    } else {
      const h=type==="base"?17:13;
      polygon(ctx,[[-14,-h],[2,-h+3],[13,-h-3],[13,0],[2,5],[-14,0]],"#ddc69a");
      polygon(ctx,[[2,-h+3],[13,-h-3],[13,0],[2,5]],"#aa9268");
      polygon(ctx,[[-16,-h],[-7,-h-12],[6,-h-10],[16,-h-5],[4,-h+3]],roof);
      polygon(ctx,[[-16,-h],[-7,-h-12],[6,-h-10],[-1,-h-3]],"#a7a371");
      if(type==="recruit"||type==="base") {
        ctx.fillStyle=colors[owner??"neutral"];
        ctx.fillRect(8,-h-8,7,6);
      }

    }
    ctx.restore();
  }

  function siteProgress(ctx, x, y, progress, text) {
    ctx.fillStyle="#253b2d";
    ctx.fillRect(x-16,y-1,32,4);
    ctx.fillStyle="#efcd7e";
    ctx.fillRect(x-16,y-1,32*progress,4);
    label(ctx,text,x,y+12,"#f4d38b");
  }

  function constructionSite(ctx, x, y) {
    ctx.save();
    ctx.translate(x,y);
    ellipse(ctx,0,1,16,5,"#233d2a77");
    polygon(ctx,[[-16,0],[-11,-17],[11,-17],[16,0],[0,5]],"#a68858");
    polygon(ctx,[[-12,-4],[-8,-14],[8,-14],[12,-5],[0,0]],"#d3bc85");
    for (const dx of [-13,0,13]) {
      ctx.fillStyle="#746343";
      ctx.fillRect(dx,-19,2,18);
    }
    ctx.restore();
  }

  // Engraved contour lines use map coordinates so they meet across hex edges.
  // The field is decorative and independent of the concealed terrain.
  function fogTile(ctx,t) {
    const p=position(t);
    const field=(x,y)=>Math.sin(x*.016+Math.sin(y*.012)*2.4)+Math.cos(y*.023+Math.sin(x*.008)*1.6)+.42*Math.sin((x+y)*.037);
    const tone=field(p.x,p.y);
    hex(ctx,1,3,"#10252c");
    hex(ctx,1,0,tone>.4?"#30484c":tone<-.6?"#294046":"#2c4349","#95a99f40");
    ctx.save();
    ctx.clip();
    ctx.strokeStyle="#aabfb034";
    ctx.lineWidth=.76;
    ctx.beginPath();
    const step=7;
    for(let y=-42;y<39;y+=step) for(let x=-42;x<42;x+=step) {
      const corners=[[x,y],[x+step,y],[x+step,y+step],[x,y+step]];
      const values=corners.map(([a,b])=>field(p.x+a,p.y+b));
      for(let level=Math.ceil(Math.min(...values)*3)/3;level<=Math.max(...values);level+=1/3) {
        let start=true;
        for(let i=0;i<4;i++) {
          const j=(i+1)%4;
          if((values[i]<level)===(values[j]<level)) continue;
          const k=(level-values[i])/(values[j]-values[i]);
          const a=corners[i],b=corners[j];
          const xx=a[0]+(b[0]-a[0])*k,yy=a[1]+(b[1]-a[1])*k;
          if(start) ctx.moveTo(xx,yy); else ctx.lineTo(xx,yy);
          start=!start;
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  const formations=Object.fromEntries(Object.entries(HeroArt.roles).map(([type,role])=>[type,new Path2D(role.ground)]));
  function standard(ctx,side,progress,time) {
    const top=2-progress*18;
    ctx.strokeStyle="#cba774";ctx.lineWidth=1.8;
    ctx.beginPath();ctx.moveTo(0,5);ctx.lineTo(0,-20);ctx.stroke();
    const flutter=Math.sin(time*6)*1.8;
    polygon(ctx,[[1,top-3],[12,top-2+flutter],[9,top+2],[13,top+5+flutter],[1,top+4]],HeroArt.palettes[side].fold,"#e3d3a5");
  }

  function unit(ctx,s,x,y,selected,time,facing,strike,capture) {
    ctx.save();
    ctx.translate(x,y);
    const hero=s.heroes[0];
    const role=hero&&HeroArt.roles[hero.type];
    const palette=HeroArt.palettes[s.side];
    ctx.save();
    ctx.scale(facing,1);
    if(role) {
      ctx.fillStyle=palette.dark+"bf";
      ctx.strokeStyle=selected?"#ffe4a0":palette.edge;
      ctx.lineWidth=selected?2:1.3;
      ctx.fill(formations[hero.type]);ctx.stroke(formations[hero.type]);
    } else {
      ellipse(ctx,0,2,16,6,"#344b48");
    }
    const spots=role?role.spots:[[-6,0],[4,0],[-2,4],[8,4]];
    const drawSoldier=([dx,dy],i)=>{
      const lift=s.path.length?Math.abs(Math.sin(time*9+i)):0;
      ellipse(ctx,dx,dy,3.2,1.5,"#13292385");
      polygon(ctx,[[dx-2,dy-6-lift],[dx+1.5,dy-6-lift],[dx+3,dy-lift],[dx-3,dy-lift]],palette.fold,"#223c3c");
      ellipse(ctx,dx,dy-7-lift,2.1,2.1,"#dccda5");
    };
    const occupied=spots.slice(0,Math.min(s.people.length,spots.length));
    occupied.forEach((spot,i)=>{if(spot[1]<=0) drawSoldier(spot,i);});
    if(hero) {
      ctx.save();
      ctx.translate(-13+strike*3,-30+(s.path.length?Math.sin(time*9)*.7:0));
      ctx.scale(.33,.33);
      HeroArt.figure(ctx,hero.type,s.side,strike);
      ctx.restore();
      if(strike>.05) {
        ctx.save();ctx.globalAlpha=strike;
        ctx.strokeStyle=palette.edge;ctx.lineWidth=1.7;ctx.beginPath();
        if(hero.type==="ranger"){ctx.moveTo(13,-14);ctx.lineTo(17+strike*8,-15);}
        else if(hero.type==="artisan"){ctx.moveTo(13,-6);ctx.lineTo(17,-9);ctx.moveTo(14,-4);ctx.lineTo(20,-4);}
        else if(hero.type==="warrior"){ctx.arc(3,-14,15,-1.4,.32);}
        else {ctx.arc(13,-23,3+strike*3,0,Math.PI*2);}
        ctx.stroke();ctx.restore();
      }
      if(capture!==null){ctx.save();ctx.translate(-18,0);standard(ctx,s.side,capture,time);ctx.restore();}
    }
    occupied.forEach((spot,i)=>{if(spot[1]>0) drawSoldier(spot,i);});
    ctx.restore();
    ctx.font="bold 10px system-ui";
    const count=String(s.people.length), badgeWidth=Math.max(14,ctx.measureText(count).width+7);
    const badgeX=12, badgeY=4;
    ctx.fillStyle=s.side==="enemy"?"#893f36":"#315d40";
    ctx.beginPath();
    ctx.roundRect(badgeX,badgeY-6,badgeWidth,13,4);
    ctx.fill();
    ctx.fillStyle="#fff4d1";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(count,badgeX+badgeWidth/2,badgeY+.5);
    if(s.cargo) {
      crate(ctx,-15,-2,4.5);
      label(ctx,`${s.cargo} 物资`,-12,-20,"#f4d38b");
    }
    if(selected||s.fight||s.skirmish) label(ctx,hero?`${rules.heroLabel(s)} · 士气 ${s.morale}`:"无英雄 · 驻地待命",0,20,s.fight||s.skirmish?"#f5ac91":"#f4dc94");
    ctx.restore();
  }

  function backdrop(width,height) {
    const layer=document.createElement("canvas");
    layer.width=width; layer.height=height;
    const c=layer.getContext("2d");
    const rand=randomFor({q:4,r:7});
    // Cut-paper mountain silhouettes along the southern edge of the chart.
    for(let band=0;band<3;band++) {
      const points=[];
      for(let x=-70;x<width+90;x+=12+rand()*27) {
        const rise=(.4+.6*Math.abs(2*x/width-1))*height;
        const y=height-rise*(.14+(.5+.5*Math.sin(x/94+band*1.9))*.095+rand()*.045)*(1-band*.27);
        points.push([x,y]);
      }
      const ink=c.createLinearGradient(0,height*.7,0,height);
      ink.addColorStop(0,["#61757165","#3e585be0","#293e44"][band]);
      ink.addColorStop(1,["#344d5080","#273e44","#142a30"][band]);
      polygon(c,[...points,[width+90,height],[-70,height]],ink);
      c.strokeStyle=["#a6b59a35","#91a79838","#82958b24"][band];
      for(let i=1;i<points.length-1;i++){
        const [x,y]=points[i];
        if(y>points[i-1][1]||y>points[i+1][1]) continue;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+6,y+14);c.lineTo(x-2,y+22);c.lineTo(x+18,y+43);c.stroke();
        for(let j=1;j<6;j++){
          c.beginPath();c.moveTo(x+j*2,y+j*3);c.lineTo(x+j*3+6,y+j*3+14);c.stroke();
        }
      }
    }
    for(let x=0;x<width;x+=4+rand()*10){
      const y=height-11-rand()*16, h=8+rand()*26;
      polygon(c,[[x,y-h],[x-3,y-h*.55],[x-1,y-h*.57],[x-6,y-4],[x-2,y-6],[x-8,y],[x+8,y],[x+3,y-6],[x+6,y-4],[x+1,y-h*.57],[x+3,y-h*.55]],"#11262b");
    }
    return layer;
  }

  function createRenderer(canvas) {
    const ctx=canvas.getContext("2d");
    const reducedMotion=root.matchMedia("(prefers-reduced-motion: reduce)");
    let layout, scenery;
    let renderGame, fraction=0;
    const surfaces=new Map();
    function tileSurface(tile,revealed,inSight) {
      const key=tile.id+(revealed?(inSight?"-land":"-memory"):"-fog");
      if(!surfaces.has(key)){
        const sprite=document.createElement("canvas");
        sprite.width=180; sprite.height=208;
        const brush=sprite.getContext("2d");
        brush.setTransform(2,0,0,2,90,82);
        if(revealed) terrain(brush,tile); else fogTile(brush,tile);
        if(revealed&&!inSight) {
          // Shade the whole terrain sprite, including trees and raised sides.
          brush.setTransform(1,0,0,1,0,0);
          brush.globalCompositeOperation="source-atop";
          brush.fillStyle="#0c1c2bad";
          brush.fillRect(0,0,sprite.width,sprite.height);
        }
        surfaces.set(key,sprite);
      }
      ctx.drawImage(surfaces.get(key),-45,-41,90,104);
    }
    const painted = new Map();
    let entities = [];
    function posePoint(pose) {
      const p=painted.get(pose.tile);
      const next=painted.get(pose.next)??p;
      return {x:p.x+(next.x-p.x)*pose.pace,y:p.y+(next.y-p.y)*pose.pace};
    }
    function squadPoint(s) {
      const pose=rules.squadPosition(s);
      if(s.path.length) {
        const remaining=rules.remainingTravelTime(renderGame,s);
        const portion=s.retreatingFrom?s.pace:1-s.pace;
        if(remaining>0) pose.pace+=(s.retreatingFrom?-1:1)*portion*Math.min(1,fraction/remaining);
      }
      return posePoint(pose);
    }
    function paintShots(game,time) {
      for(const shot of game.heroShots) {
        if(shot.side!=="player"&&!game.visible.player.has(shot.from.tile)&&!game.visible.player.has(shot.to.tile)) continue;
        if(shot.side==="player"&&!game.detected.player.has(shot.to.tile)) continue;
        const from=posePoint(shot.from),to=posePoint(shot.to);
        const progress=Math.max(0,Math.min(1,(time-shot.at)/.65));
        ctx.save();
        ctx.globalAlpha=1-progress;
        ctx.strokeStyle=HeroArt.palettes[shot.side].edge;
        ctx.lineWidth=2.5;
        ctx.beginPath();ctx.moveTo(from.x,from.y-14);ctx.lineTo(to.x,to.y-8);ctx.stroke();
        ellipse(ctx,to.x,to.y-8,4+progress*9,3+progress*6,HeroArt.palettes[shot.side].edge);
        ctx.restore();
      }
      for(const shot of game.towerShots) {
        const visibleSource=shot.side==="player"||game.visible.player.has(shot.from);
        const color=shot.side==="player"?"#ffcf71":"#f7a089";
        if(shot.hitAt!==null) {
          if(shot.side==="player"&&!game.detected.player.has(shot.aim.tile)) continue;
          const at=posePoint(shot.aim);
          drawTowerImpact(ctx,{x:at.x,y:at.y+8},(time-shot.hitAt)/rules.TOWER_IMPACT_SECONDS,shot.losses,color);
          continue;
        }
        if(!visibleSource) continue;
        const ground=painted.get(shot.from);
        const from={x:ground.x+3,y:ground.y-21};
        const target=game.squads.find(s=>s.id===shot.targetId);
        const showTarget=target&&(target.side==="player"||game.detected.player.has(target.tile));
        const at=showTarget?squadPoint(target):posePoint(shot.aim);
        const progress=Math.max(0,Math.min(1,(time-shot.launchedAt)/(shot.arrivesAt-shot.launchedAt)));
        drawTowerFlight(ctx,from,{x:at.x,y:at.y+6},progress,color);
      }
    }
    function draw(game,view) {
      if(renderGame!==game) { surfaces.clear(); renderGame=game; }
      fraction=Math.max(0,view.animationTime-game.time);
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w===0 || h===0) return;
      const ratio=Math.min(root.devicePixelRatio || 1,2);
      const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
      if(canvas.width!==bw || canvas.height!==bh) { canvas.width=bw; canvas.height=bh; }
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,w,h);
      if(!scenery||scenery.width!==w||scenery.height!==h) scenery=backdrop(w,h);
      ctx.drawImage(scenery,0,0);
      const radius=game.settings.radius;
      const extentX=size*Math.sqrt(3)*(2*radius+1)+12;
      const extentY=size*tilt*(3*radius+2)+26;
      const scale=Math.min((w-(w>700?168:18))/extentX,(h-(w>700?236:244))/extentY)*view.zoom;
      if(layout && !view.frameHome && view.zoom>1 && (w!==layout.w||h!==layout.h)){
        view.panX*=scale/layout.scale;
        view.panY*=scale/layout.scale;
      }
      if(view.frameHome) {
        const home=position(game.tiles[game.starts.player]);
        view.panX=-home.x*scale-w*.17;
        view.panY=-home.y*scale;
        view.frameHome=false;
      }
      layout={w,h,x:w/2+view.panX,y:h*.51+view.panY,scale};
      ctx.translate(layout.x,layout.y);
      ctx.scale(scale,scale);
      const tiles=Object.values(game.tiles).sort((a,b) => a.r-b.r || a.q-b.q);
      const known=game.knownOwners.player;
      const selected=game.squads.find(s => s.id===view.selectedId);
      const explored=game.explored.player;
      const visible=game.visible.player;
      const focusedTile=view.context==="facility"||view.context==="tile"?view.focus:null;
      const highlightedTower=[focusedTile,view.hover].map(id=>game.tiles[id]).find(t=>
        t?.building?.type==="tower"&&(rules.ownerAt(game,t)==="player"||visible.has(t.id))
      );
      const previewTile=view.context==="tile"&&view.rangePreview===view.focus?game.tiles[view.rangePreview]:null;
      const rangeCenter=previewTile??highlightedTower;
      const range=rangeCenter?new Set(tiles.filter(t=>rules.distance(t,rangeCenter)<=game.settings.towerRange).map(t=>t.id)):null;
      const hostileRange=rangeCenter&&rules.ownerAt(game,rangeCenter)==="enemy";
      painted.clear();
      entities=[];
      for(const t of tiles) {
        const revealed=explored.has(t.id);
        const inSight=visible.has(t.id);
        const p=position(t);
        if(revealed) p.y-=heightOf(t);
        painted.set(t.id,p);
        const owner=known.get(t.id);
        ctx.save();
        ctx.translate(p.x,p.y);
        tileSurface(t,revealed,inSight);
        if(revealed&&!inSight) ctx.globalAlpha=.5;
        if(owner&&revealed) hex(ctx,.99,0,territory[owner].wash);
        if(range?.has(t.id)) drawTowerRange(ctx,t,range,hostileRange);
        if(owner&&revealed) {
          const age=Math.max(game.time,view.animationTime)-(t.capturedAt??-Infinity);
          const highlight=inSight&&!reducedMotion.matches?Math.max(0,1-age/captureHighlightSeconds):0;
          drawTerritoryEdge(ctx,owner,inSight,highlight);
        }
        if(revealed && owner==="player" && !t.building && !rules.buildReason(game,"player",t.id)) {
          ellipse(ctx,24,9,6,6,"#253c2bcc");
          ctx.fillStyle="#eee0aa";
          ctx.font="bold 10px sans-serif";
          ctx.textAlign="center";
          ctx.fillText("+",24,12);
        }
        if(view.context==="tile" && view.focus===t.id) {
          ctx.lineWidth=1.8;
          hex(ctx,.87,0,"#ead68f1e","#e0cb8dbf");
        }
        if(t.id===view.hover || t.id===view.focus) {
          ctx.save();ctx.globalAlpha=1;
          ctx.lineWidth=t.id===view.hover?2:1.2;
          hex(ctx,.93,0,"#e9eabd14","#f0ddb6a8");
          ctx.restore();
        }
        if(revealed) {
          markHeightEdges(ctx,game,t,t.id===view.focus||t.id===view.hover);
          label(ctx,t.terrain==="mountain"?"山":String(t.elevation),-24,-12,"#e1ebcc");
        }
        const base=t.building?.type==="base";
        if(revealed&&(base||visible.has(t.id)&&(t.claimant||t.contested))) {
          flag(ctx,t,owner,visible.has(t.id),rules.captureRule(game,t).seconds);
        }
        if(t.building && visible.has(t.id)) {
          const x=base?-19:3;
          const y=6;
          const {type,level,construction,upgrade,training,heroChoice,pendingHero}=t.building;
          if(construction) {
            constructionSite(ctx,x,y);
            siteProgress(ctx,x,y+4,1-construction.remaining/construction.total,`${Math.ceil(construction.remaining)} 秒`);
          } else {
            house(ctx,type,owner,x,y);
            if(level>1) label(ctx,`${level} 级`,x+13,y-22,"#f4d38b");
            if(upgrade&&owner==="player") {
              siteProgress(ctx,x,y+4,1-upgrade.remaining/upgrade.total,`升级 ${Math.ceil(upgrade.remaining)} 秒`);
            } else if(type==="heroHall"&&owner==="player") {
              label(ctx,heroChoice?`${rules.HEROES[heroChoice].name} · ${pendingHero?"驻殿待命":"已领兵"}`:"可选择英雄",x,y+15,"#e3c4ff");
            } else if(rules.canTrain(type)&&owner==="player") {
              const waiting=` · 驻 ${rules.minimumGarrison(game,t)} / 余 ${rules.spareReserves(game,t)}`;
              if(training) {
                siteProgress(ctx,x,y+4,1-training.remaining/game.settings.recruitInterval,`${Math.ceil(training.remaining)} 秒${waiting}`);
              } else {
                label(ctx,`准备补兵${waiting}`,x,y+15,"#f4d38b");
              }
            }
          }
          if(owner==="player") entities.push({type:"facility",id:t.id,x:p.x+x,y:p.y+y,rx:16,top:construction?20:29,bottom:8});
        }
        if(owner==="player"&&revealed&&!t.building) label(ctx,`驻 ${rules.minimumGarrison(game,t)} · 余 ${rules.spareReserves(game,t)}`,0,25,"#d7e5c4");
        const stock=rules.groundSupplies(t);
        if(stock&&visible.has(t.id)) {
          crate(ctx,11,15,5);
          label(ctx,`物资 ${stock}`,14,24,"#f3d795");
        }
        if(game.forage.sites.has(t.id)) {
          ctx.globalAlpha=1;
          ctx.lineWidth=selected?2.1:1.5;
          ctx.setLineDash([3,3]);
          hex(ctx,.92,0,"#f4dda318","#f1d485d9");
          ctx.setLineDash([]);
          const pulse=reducedMotion.matches?0:(view.animationTime*.65+(t.q+t.r)*.17)%1;
          ellipse(ctx,0,-1,14+Math.abs(pulse)*4,14+Math.abs(pulse)*4,"#efd49728");
          ellipse(ctx,0,-1,12,12,"#303c39");
          ctx.strokeStyle="#ecd5a2";ctx.lineWidth=1;ctx.stroke();
          ellipse(ctx,0,-1,10,10,"#e5c978");
          ctx.fillStyle="#344538";
          ctx.font="bold 14px serif";
          ctx.textAlign="center";
          ctx.fillText("✦",0,4);
          entities.push({type:"forageSite",id:t.id,x:p.x,y:p.y,rx:13,top:12,bottom:11});
        }
        ctx.restore();
      }
      if(selected?.path.length) {
        const path=[squadPoint(selected),...selected.path.map(id => painted.get(id))];
        ctx.save();
        ctx.strokeStyle="#ffe2a0d6";
        ctx.lineWidth=1.7;
        ctx.setLineDash([4,5]);
        if(!reducedMotion.matches) ctx.lineDashOffset=-view.animationTime*10;
        ctx.beginPath();
        path.forEach((p,i) => i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
        ctx.stroke();
        ctx.restore();
        const end=path.at(-1);
        ellipse(ctx,end.x,end.y,4,3,"#f5d48c");
      }
      for(const [side,id] of Object.entries(game.starts)) {
        if(!explored.has(id)) continue;
        const p=painted.get(id);
        label(ctx,side==="player"?"绿谷基地":"赤松基地",p.x,p.y-32,visible.has(id)?colors[known.get(id)??"neutral"]:"#687d80");
      }
      const orderMark=view.orderMark;
      if(orderMark&&!reducedMotion.matches) {
        const age=(performance.now()-orderMark.at)/850;
        const point=painted.get(orderMark.tile);
        if(point&&age>=0&&age<1) {
          ctx.save();ctx.globalAlpha=1-age;ctx.lineWidth=2;
          ctx.strokeStyle="#ffe3a3";ctx.beginPath();
          ctx.ellipse(point.x,point.y,10+age*22,6+age*13,0,0,2*Math.PI);
          ctx.stroke();ctx.restore();
        }
      }
      const slots=new Map();
      for(const s of game.squads) {
        if(s.side==="enemy" && !game.detected.player.has(s.tile)) continue;
        const p=squadPoint(s);
        const at=slots.get(s.tile)??0;
        slots.set(s.tile,at+1);
        const x=p.x+((at+1)%2===0?1:-1)*Math.ceil(at/2)*16;
        const y=p.y+11+Math.floor(at/3)*8;
        const next=painted.get(s.retreatingFrom??s.path[0]);
        const direction=next?(next.x-painted.get(s.tile).x)*(s.retreatingFrom?-1:1):s.side==="player"?1:-1;
        const tile=game.tiles[s.tile];
        const capture=s.heroes.length&&!s.path.length&&!tile.contested&&tile.claimant===s.side?
          Math.min(1,tile.progress/rules.captureRule(game,tile).seconds):null;
        const attackAge=view.animationTime-(s.lastStrike?.at??-Infinity);
        const strike=!reducedMotion.matches && attackAge>=0 && attackAge<.5?Math.sin(attackAge*2*Math.PI):0;
        const target=strike&&painted.get(s.lastStrike.target);
        const facing=target&&Math.abs(target.x-p.x)>1?Math.sign(target.x-p.x):(direction<0?-1:1);
        unit(ctx,s,x,y,s.id===view.selectedId,reducedMotion.matches?0:view.animationTime,facing,strike,capture);
        if(s.side==="player") entities.push({type:"squad",id:s.id,x,y,rx:25,top:30,bottom:13});
      }
      for(const fallen of game.fallenHeroes) {
        if(fallen.side==="enemy"&&!game.detected.player.has(fallen.pose.tile)) continue;
        const progress=Math.min(1,Math.max(0,(view.animationTime-fallen.at)/1.2));
        const point=posePoint(fallen.pose);
        ctx.save();
        ctx.translate(point.x,point.y+11);
        ctx.globalAlpha=1-progress;
        if(!reducedMotion.matches) ctx.rotate(-progress*1.25);
        ctx.scale(.33,.33);ctx.translate(-40,-94);
        HeroArt.figure(ctx,fallen.type,fallen.side);
        ctx.restore();
      }
      paintShots(game,Math.max(game.time,view.animationTime));
    }
    function point(clientX,clientY) {
      if(!layout) return null;
      const bounds=canvas.getBoundingClientRect();
      return {x:(clientX-bounds.left-layout.x)/layout.scale,y:(clientY-bounds.top-layout.y)/layout.scale};
    }
    function hit(clientX,clientY) {
      const location=point(clientX,clientY);
      if(!location) return null;
      const {x,y}=location;
      for(const [id,p] of [...painted].reverse()) {
        const dx=Math.abs(x-p.x)/size,dy=Math.abs(y-p.y)/(size*tilt);
        if(dx<.866 && dy<1-dx/Math.sqrt(3)) return id;
      }
      return null;
    }
    function pick(clientX,clientY) {
      const p=point(clientX,clientY);
      if(!p) return null;
      const inside=entities.filter(e => Math.abs(p.x-e.x)<=e.rx && p.y>=e.y-e.top && p.y<=e.y+e.bottom);
      const distanceToSprite=e => (p.x-e.x)**2+(p.y-e.y+(e.top-e.bottom)/2)**2;
      return inside.reduce((best,e) => !best||distanceToSprite(e)<distanceToSprite(best)?e:best,null);
    }
    return {draw,hit,pick};
  }
  root.FrontierMap={createRenderer};
})(globalThis);
