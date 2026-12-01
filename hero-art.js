// Shared cut-paper figures. Coordinates run from the plume (y=0) to the boots (y=100).
(() => {
  "use strict";
  const ink="#192e32", brass="#cba774", light="#f2deb5", steel="#b4cdc3";
  const palettes={
    player:{dark:"#1a4748",cloth:"#30736d",fold:"#68a496",edge:"#a4d0b3"},
    enemy:{dark:"#582e32",cloth:"#99554c",fold:"#be7c67",edge:"#e3ab84"}
  };
  const paths=new Map();
  function shape(ctx,d,fill,line=ink,width=1.7) {
    if(!paths.has(d)) paths.set(d,new Path2D(d));
    const path=paths.get(d);
    if(fill){ctx.fillStyle=fill;ctx.fill(path);}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke(path);}
  }
  function warrior(c,p) {
    shape(c,"M25 48 Q14 45 11 59 L16 69 30 65 36 52Z",steel);
    shape(c,"M25 42 Q18 18 36 16 Q53 10 60 29 L57 46 49 53 46 37 31 38 30 49Z",p.fold);
    shape(c,"M21 29 Q30 14 49 21 L59 31 58 35 23 35Z",steel);
    shape(c,"M39 21 Q39 9 24 8 Q36 -1 48 9 L47 20Z",p.cloth);
    shape(c,"M23 32 L61 30 60 36 49 38 48 48 44 48 41 38 27 40Z",brass);
    shape(c,"M26 50 L36 54 50 52 56 69 44 76 28 70Z",steel);
    shape(c,"M35 56 L42 58 50 55 47 66 42 70 37 66Z",p.cloth);
    shape(c,"M10 54 L20 49 34 53 32 68 Q28 79 21 82 Q11 76 10 68Z",brass);
    shape(c,"M14 56 L21 53 30 56 28 68 21 76 15 68Z",p.dark);
    shape(c,"M21 55 L24 64 21 72 18 64Z",light,null);
  }
  function mage(c,p) {
    shape(c,"M23 44 Q21 28 32 23 L48 24 Q57 29 55 49 L49 55 47 41 29 40 28 52Z","#d9d4bc");
    shape(c,"M12 33 Q28 28 36 9 L49 3 46 13 52 27 66 33 Q45 41 14 37Z",p.dark);
    shape(c,"M29 29 L38 11 45 7 41 18 45 27Z",p.fold,null);
    shape(c,"M21 34 Q40 27 55 29 L62 33 Q44 36 21 36Z",brass);
    shape(c,"M33 45 Q40 49 48 43 L50 49 40 62 36 55 30 54Z","#ddd9c0");
    shape(c,"M24 54 L38 61 51 53 54 65 60 88 Q39 96 17 88Z",p.cloth);
    shape(c,"M25 54 L38 63 48 55 45 80 38 90 33 77Z",p.dark);
    shape(c,"M38 63 L42 67 38 73 34 68Z",light);
    shape(c,"M20 86 Q37 94 56 86",null,brass,2.3);
  }
  function ranger(c,p) {
    shape(c,"M20 64 L12 29 20 25 30 59Z","#875f45");
    shape(c,"M12 36 L8 15 M16 34 L12 12 M21 33 L17 17",null,brass,2.2);
    shape(c,"M23 48 Q17 31 28 19 L48 9 53 14 57 32 54 45 50 34 41 31 29 41 31 53Z",p.cloth);
    shape(c,"M21 37 Q25 23 41 17 L49 14 40 23Z",p.fold,null);
    shape(c,"M26 48 L40 43 52 44 54 52 43 60 28 56Z",p.dark);
    shape(c,"M26 51 L39 59 50 53 46 67 31 75 12 80 20 58Z",p.fold);
    shape(c,"M22 77 L28 61 32 65Z",p.cloth,null);
    shape(c,"M29 79 L48 56",null,brass,3);
    shape(c,"M12 30 Q2 18 5 9 Q14 14 16 26Z",p.edge);
  }
  function artisan(c,p) {
    shape(c,"M17 52 L9 49 7 69 19 75 26 62Z","#80654f");
    shape(c,"M25 35 Q21 19 38 17 Q51 16 55 29 L57 36Z",p.cloth);
    shape(c,"M22 32 Q38 25 55 29 L58 35 25 39Z",brass);
    shape(c,"M27 31 Q31 27 36 30 L37 36 Q31 40 27 36Z M40 30 Q47 26 51 30 L51 35 Q44 39 40 35Z",p.dark);
    shape(c,"M29 32 L34 31 M43 32 L48 30",null,steel,2);
    shape(c,"M27 45 Q32 49 37 46 Q44 49 52 43 L50 56 43 61 36 56 30 57Z","#855e48");
    shape(c,"M24 56 L29 52 32 65 46 65 48 53 53 55 52 81 46 87 24 83Z","#9f7751");
    shape(c,"M29 68 L46 68 45 76 31 76Z",p.dark);
    shape(c,"M26 80 L50 78",null,brass,3);
    shape(c,"M33 69 L33 61 M40 68 L42 61",null,steel,2);
  }
  const roles={
    warrior:{name:"盾墙",draw:warrior,ground:"M-27 -7 L27 -7 24 3 0 12 -24 3Z",spots:[[-18,-3],[18,-3],[-10,-3],[10,-3],[-23,2],[23,2]]},
    mage:{name:"环阵",draw:mage,ground:"M0 -10 C31 -10 31 11 0 11 C-31 11 -31 -10 0 -10Z",spots:[[-17,-4],[14,-6],[-22,2],[21,3],[-10,8],[9,8]]},
    ranger:{name:"箭阵",draw:ranger,ground:"M27 0 L-19 12 -10 0 -19 -12Z",spots:[[20,0],[10,-3],[9,4],[-4,-7],[-4,8],[-15,-9]]},
    artisan:{name:"方阵",draw:artisan,ground:"M-18 -8 L20 -8 24 9 -14 9Z",spots:[[-15,-5],[0,-5],[16,-5],[-13,6],[2,6],[18,6]]}
  };
  function gear(c,type,p,strike) {
    c.save();c.translate(56,62);
    c.rotate(strike*(type==="ranger"?-.13:type==="mage"?-.48:1.2));
    if(type==="warrior"){
      shape(c,"M1 6 L6 -24 13 -35 14 -23 5 7Z",steel);
      shape(c,"M6 -1 L11 -25",null,light,1.5);
      shape(c,"M-3 2 L11 4 M2 4 L0 11",null,brass,3.5);
    } else if(type==="mage"){
      shape(c,"M3 22 L11 -33",null,"#a88662",4);
      shape(c,"M3 -40 L10 -52 18 -42 11 -31Z",p.edge);
      shape(c,"M10 -51 L11 -33 6 -40Z",light,null);
      shape(c,"M4 -39 Q4 -28 12 -30 L17 -36",null,brass,2);
    } else if(type==="ranger"){
      shape(c,"M2 -28 Q32 -8 5 23",null,brass,3.8);
      shape(c,"M2 -28 L-3 -2 5 23",null,light,1);
      shape(c,"M-7 -2 L24 -3 M21 -5 L26 -3 21 0",null,steel,2);
    } else {
      shape(c,"M-3 15 L12 -21",null,brass,5);
      shape(c,"M2 -27 L10 -29 23 -23 23 -15 17 -12 1 -19Z",steel);
      shape(c,"M2 -26 L17 -20 23 -23",null,light,2);
    }
    shape(c,"M-6 -2 Q-8 -7 -2 -8 L3 -7 6 -4 4 1 -2 3Z","#dfb58c");
    c.restore();
  }
  function figure(c,type,side,strike=0) {
    const p=palettes[side];
    c.lineJoin="round";c.lineCap="round";
    shape(c,"M23 53 Q16 59 11 85 L25 83 31 87 42 73 53 79 55 57Z",p.dark);
    shape(c,"M27 77 L38 78 36 94 25 96 24 92Z M42 76 L51 77 54 92 53 96 42 96Z","#424e49");
    shape(c,"M24 91 L37 91 37 97 19 97 Q18 94 24 91Z M42 91 L52 89 59 94 58 97 42 97Z","#624b3c");
    shape(c,"M24 51 L33 48 45 47 54 52 58 69 51 72 51 81 27 83 22 73 17 70Z",p.cloth);
    shape(c,"M32 27 Q42 19 51 28 L54 37 57 41 53 44 Q52 52 42 54 Q32 54 27 43 L27 33Z","#deb38c");
    shape(c,"M29 37 L32 43 36 46 39 51 Q31 50 27 43Z","#b48165",null);
    shape(c,"M39 37 L44 36 M49 36 L52 36",null,ink,2.2);
    shape(c,"M43 38 L43 40 M51 37 L51 39",null,ink,1.7);
    roles[type].draw(c,p);
    gear(c,type,p,strike);
  }
  const portraits=new Map();
  function portrait(type) {
    if(!portraits.has(type)){
      const canvas=document.createElement("canvas");canvas.width=160;canvas.height=160;
      const c=canvas.getContext("2d");
      c.fillStyle="#193b3c";c.fillRect(0,0,160,160);
      c.fillStyle="#365b54";c.beginPath();c.arc(77,76,64,0,2*Math.PI);c.fill();
      c.strokeStyle="#86a58a";c.lineWidth=1;c.stroke();
      c.translate(-7,2);c.scale(2.12,2.12);
      figure(c,type,"player");
      portraits.set(type,canvas);
    }
    const copy=portraits.get(type).cloneNode();copy.getContext("2d").drawImage(portraits.get(type),0,0);
    copy.className="hero-portrait";copy.setAttribute("aria-hidden","true");return copy;
  }
  window.HeroArt={figure,portrait,roles,palettes};
})();
