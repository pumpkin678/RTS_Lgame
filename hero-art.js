// 雾林边境 · 中古多面体英雄：低多边形体块、固定主光平涂、骨骼关键帧动作。
// 地图单位（map.js）、界面肖像（ui.js）与造型样稿页（hero-demo-medieval.html）共用这一份实现。
(function(root){
"use strict";
/* ================================================================
   1. 色板：阵营色 + 四类中性材质。所有明暗由光照从基色推导。
   ================================================================ */
const TEAM = {
  player:{team:"#2f7a70", teamD:"#1d4a47", edge:"#8fe6d2", wash:"#23958c", name:"我方"},
  enemy: {team:"#9b4a40", teamD:"#5a2a28", edge:"#ffb08a", wash:"#d95047", name:"敌方"}
};
const BASE = {
  linen:"#cdbf9c", leather:"#7b5a3e", dleather:"#4a3b2f", hose:"#4e4a3e",
  steel:"#aebcb6", blade:"#c9d6d0", mail:"#76837f", iron:"#5f6a69",
  brass:"#c9a35f", wood:"#8a6748", bow:"#6f4f34", skin:"#d6ae8a",
  beard:"#e3ddcb", felt:"#a07a45", stone:"#7f857c", helm:"#859089", string:"#e8dcc0"
};
const INK = [18,30,30], SHADOW = [20,36,42], WARM = [255,241,206];

const {sin, cos, PI, min, max, abs, hypot, atan2, acos, sqrt} = Math;
const TAU = PI*2, SQ2 = Math.SQRT2;
const clamp = (v,a=0,b=1)=>v<a?a:v>b?b:v;
const lerp = (a,b,u)=>a+(b-a)*u;
const hex2rgb = h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix3 = (a,b,u)=>[lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u)];
function hash(n){ n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n>>>13; n = Math.imul(n,0xc2b2ae35); return ((n ^ n>>>16)>>>0)/4294967296; }

/* ================================================================
   2. 3x4 仿射矩阵。y 向上，人物面朝 +z，左手在 +x。
      欧拉顺序 R = Ry·Rz·Rx：x 前后摆，z 侧抬，y 扭转。
      四肢下垂时 x 取负 = 向前抬；躯干 x 取正 = 前倾。
   ================================================================ */
const I3 = ()=>[1,0,0,0, 0,1,0,0, 0,0,1,0];
function mul(A,B){
  return [
    A[0]*B[0]+A[1]*B[4]+A[2]*B[8], A[0]*B[1]+A[1]*B[5]+A[2]*B[9], A[0]*B[2]+A[1]*B[6]+A[2]*B[10], A[0]*B[3]+A[1]*B[7]+A[2]*B[11]+A[3],
    A[4]*B[0]+A[5]*B[4]+A[6]*B[8], A[4]*B[1]+A[5]*B[5]+A[6]*B[9], A[4]*B[2]+A[5]*B[6]+A[6]*B[10], A[4]*B[3]+A[5]*B[7]+A[6]*B[11]+A[7],
    A[8]*B[0]+A[9]*B[4]+A[10]*B[8], A[8]*B[1]+A[9]*B[5]+A[10]*B[9], A[8]*B[2]+A[9]*B[6]+A[10]*B[10], A[8]*B[3]+A[9]*B[7]+A[10]*B[11]+A[11]
  ];
}
function rot(x=0,y=0,z=0){
  const cx=cos(x),sx=sin(x),cy=cos(y),sy=sin(y),cz=cos(z),sz=sin(z);
  return [cy*cz, -cy*sz*cx+sy*sx, cy*sz*sx+sy*cx, 0,
          sz,    cz*cx,           -cz*sx,         0,
          -sy*cz, sy*sz*cx+cy*sx, -sy*sz*sx+cy*cx, 0];
}
function trs(t,r,s){
  const m = r ? rot(r[0],r[1],r[2]) : I3();
  if(s!=null){
    const [a,b,c] = typeof s==="number"?[s,s,s]:s;
    m[0]*=a;m[4]*=a;m[8]*=a; m[1]*=b;m[5]*=b;m[9]*=b; m[2]*=c;m[6]*=c;m[10]*=c;
  }
  if(t){ m[3]=t[0]; m[7]=t[1]; m[11]=t[2]; }
  return m;
}
const xf = (m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2]+m[3], m[4]*v[0]+m[5]*v[1]+m[6]*v[2]+m[7], m[8]*v[0]+m[9]*v[1]+m[10]*v[2]+m[11]];
const xd = (m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2], m[4]*v[0]+m[5]*v[1]+m[6]*v[2], m[8]*v[0]+m[9]*v[1]+m[10]*v[2]];
const det = m=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8]);
const norm = v=>{const l=hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];};
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
/* 绕任意轴旋转（Rodrigues），用于掉落的兵器翻倒 */
function axisRot(k,a){
  const [x,y,z]=k, c=cos(a), s=sin(a), t=1-c;
  return [t*x*x+c, t*x*y-s*z, t*x*z+s*y, 0, t*x*y+s*z, t*y*y+c, t*y*z-s*x, 0, t*x*z-s*y, t*y*z+s*x, t*z*z+c, 0];
}
/* 让局部 +z 指向 f 的朝向矩阵（箭矢、飞弹） */
function aim(p,f){
  f = norm(f); let r = cross([0,1,0],f);
  if(hypot(...r)<1e-4) r=[1,0,0];
  r = norm(r); const u = cross(f,r);
  return [r[0],u[0],f[0],p[0], r[1],u[1],f[1],p[1], r[2],u[2],f[2],p[2]];
}

/* ================================================================
   3. 多面体生成器。面一律从外侧看逆时针，便于背面剔除。
   ================================================================ */
/* 车削体：profile 自上而下 [半径, 高度, z偏移, x偏移]，n 为棱数。
   arc 只转一段（风帽开口），mat(i,j) 可逐面指定材质（盾面分色）。 */
function lathe(prof,n,o={}){
  const sx=o.sx??1, sz=o.sz??1, ph=o.ph??0, arc=o.arc, v=[], rings=[];
  const cnt = arc ? n+1 : n;
  for(const [r,y,dz=0,dx=0] of prof){
    if(r===0){ v.push([dx,y,dz]); rings.push(Array(cnt).fill(v.length-1)); continue; }
    const ring=[];
    for(let j=0;j<cnt;j++){
      const a = arc ? arc[0]+(arc[1]-arc[0])*j/n : ph+j*TAU/n;
      v.push([r*cos(a)*sx+dx, y, r*sin(a)*sz+dz]); ring.push(v.length-1);
    }
    rings.push(ring);
  }
  const f=[], m=[];
  for(let i=0;i<rings.length-1;i++) for(let j=0;j<n;j++){
    const j2 = arc ? j+1 : (j+1)%n;
    const q=[rings[i][j],rings[i][j2],rings[i+1][j2],rings[i+1][j]].filter((x,k,a)=>x!==a[(k+3)%4]);
    if(q.length>=3){ f.push(q); m.push(o.mat?o.mat(i,j):null); }
  }
  if(!arc && !o.open){
    if(prof[0][0]>0){ f.push([...rings[0]].reverse()); m.push(o.mat?o.mat(-1,0):null); }
    if(prof.at(-1)[0]>0){ f.push([...rings.at(-1)]); m.push(o.mat?o.mat(-2,0):null); }
  }
  return {v,f,m};
}
/* 方台：宽 w、高 h、深 d，y 从 o.y 起，顶面缩放 o.t */
function box(w,h,d,o={}){
  const y0=o.y??0;
  return lathe([[o.t??1, y0+h], [1, y0]], 4, {ph:PI/4, sx:w/SQ2, sz:d/SQ2});
}
/* 放样：rings 由后到前，每环为同序的 [x,y,z]，首尾封面 */
function loft(rings){
  const n=rings[0].length, v=rings.flat(), f=[];
  f.push([...Array(n).keys()].reverse());
  for(let k=0;k<rings.length-1;k++) for(let i=0;i<n;i++){
    const j=(i+1)%n; f.push([(k+1)*n+i, k*n+i, k*n+j, (k+1)*n+j]);
  }
  const L=(rings.length-1)*n; f.push([...Array(n).keys()].map(i=>L+i));
  return {v,f,m:f.map(()=>null)};
}
/* 平板挤出（围裙、标志），pts 为 xy 平面逆时针轮廓，b 为正面倒角 */
function slab(pts,d,b=0){
  const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length, cy=pts.reduce((s,p)=>s+p[1],0)/pts.length;
  const at=(z,ins)=>pts.map(([x,y])=>{ if(!ins) return [x,y,z]; const dx=x-cx,dy=y-cy,l=hypot(dx,dy)||1; return [x-dx/l*ins,y-dy/l*ins,z]; });
  return loft(b ? [at(-d/2,0), at(d/2-b,0), at(d/2,b)] : [at(-d/2,0), at(d/2,0)]);
}
/* 把局部矩阵烘焙进顶点；镜像矩阵会翻转绕序，这里一并纠正 */
function bake(g,m){
  const v=g.v.map(p=>xf(m,p));
  const f = det(m)<0 ? g.f.map(q=>[...q].reverse()) : g.f;
  return {v,f,m:g.m};
}
/* 部件：挂在骨骼上的一块多面体 */
function P(bone,g,mat,m,opt={}){
  const b = m ? bake(g,m) : g;
  return {bone, v:b.v, f:b.f, fm:b.m, mat, ...opt};
}

/* ================================================================
   4. 骨骼与模型。约 4 头身：腰 19，肩 35.5，头顶 51，帽饰另计。
   ================================================================ */
const BONES = [
  ["root",null,[0,0,0]], ["hips","root",[0,19,0]], ["spine","hips",[0,.5,0]], ["head","spine",[0,19,0]],
  ["shL","spine",[9.2,16,0]], ["elL","shL",[0,-8.5,0]], ["haL","elL",[0,-7.8,0]],
  ["shR","spine",[-9.2,16,0]], ["elR","shR",[0,-8.5,0]], ["haR","elR",[0,-7.8,0]],
  ["thL","hips",[4.3,0,0]], ["knL","thL",[0,-9.5,0]], ["ftL","knL",[0,-9.5,0]],
  ["thR","hips",[-4.3,0,0]], ["knR","thR",[0,-9.5,0]], ["ftR","knR",[0,-9.5,0]]
];
const GRIP = mul(trs([0,-1.6,0]), rot(PI/2,0,0));   // 手中兵器：沿 +y 建模，握把在原点

function body(s){
  const R=[];
  for(const side of ["L","R"]){
    R.push(P("th"+side, box(4.8,10,5.2,{y:-9.8,t:1.08}), s.hose||"hose"));
    R.push(P("kn"+side, box(4.2,6,4.5,{y:-5.6}), s.hose||"hose"));
    R.push(P("ft"+side, box(4.7,4.3,7.2,{t:.86}), "dleather", trs([0,0,1.1])));
    R.push(P("sh"+side, lathe([[2.3,.8],[2.0,-8.6]],6), s.upper));
    R.push(P("el"+side, s.cuff ? lathe([[1.9,.4],[3.4,-7.2]],6) : lathe([[1.9,.3],[1.6,-7.2]],6), s.fore));
    R.push(P("ha"+side, box(2.9,3,2.9,{y:-2.6,t:.85}), s.hand||"skin"));
  }
  R.push(P("hips", lathe([[7.3,1.2],[7.5,-2.6],[5.2,-4.2]],8,{ph:PI/8,sz:.64}), s.hipsMat||s.torso));
  R.push(P("spine", lathe([[4.0,18.2],[9.2,16.4],[8.3,9.5],[6.9,3],[7.3,-1.5]],8,{ph:PI/8,sz:.64}), s.torso));
  R.push(P("spine", lathe([[7.35,3.4],[7.5,1.3]],8,{ph:PI/8,sz:.66}), s.belt||"dleather"));
  R.push(P("spine", box(2.3,2.5,.9,{y:1.1}), "brass", trs([0,0,4.8]), {bias:.3}));
  R.push(P("head", lathe([[1.9,2],[2.1,-1.5]],6), "skin"));
  R.push(P("head", lathe([[0,12.2],[3.8,11.3],[5.4,7.6],[5.2,4.2],[3.6,1.6],[0,.8]],8,{ph:PI/8,sz:.95}), "skin"));
  if(s.skirt) R.push(P("hips", lathe(s.skirt,8,{ph:PI/8,sz:.7}), s.skirtMat||s.torso));
  if(s.hair) R.push(P("head", lathe(s.hair[1]||[[5.7,9.4],[5.95,6],[5.1,2.4]],6,{arc:[PI/2+1.1, PI/2-1.1+TAU], sz:.97}), s.hair[0], null, {ds:1}));
  return R;
}

/* 战士：锥形护鼻盔、罩袍锁甲、八分色圆盾、阔剑 */
function warrior(){
  const R = body({torso:"team", upper:"mail", fore:"leather", hand:"dleather", skirt:[[7.3,.8],[8.7,-5],[9.7,-9.4]], skirtMat:"team", hair:["mail",[[6.15,8],[6.5,4],[7.4,.6]]]});
  R.push(P("hips", lathe([[9.6,-8.4],[10,-10.6]],8,{ph:PI/8,sz:.7}), "mail"));
  for(const [s,x] of [["L",1],["R",-1]]) R.push(P("sh"+s, lathe([[0,2.4],[2.5,1.7],[3,-1.5]],6), "steel", trs([x*.5,0,0])));
  R.push(P("head", lathe([[0,17.6],[2.4,15.4],[5,11.5],[6,8.7],[6.1,7.3]],8,{ph:PI/8}), "steel"));
  R.push(P("head", lathe([[6.2,9],[6.3,7.1]],8,{ph:PI/8}), "brass"));
  R.push(P("head", box(1.2,4.6,1,{y:3.4}), "steel", trs([0,0,5.5]), {bias:.4}));
  const shield = lathe([[0,2.1],[2.3,1.6],[8.6,.2],[8.6,-.9],[0,-.6]],8,
    {ph:PI/8, mat:(i,j)=> i===0?"brass" : i===1?(j%2?"linen":"team") : i===2?"steel" : "wood"});
  R.push(P("elL", shield, "team", mul(trs([0,-7.2,1.2]), rot(PI,0,0)), {drop:"flat", center:[0,-7.2,1.2], up:[0,-1,0]}));
  const sword = {drop:"long", center:[0,-1.6,10], axis:[0,0,1]};
  R.push(P("haR", lathe([[.8,2.4],[.8,-2.4]],6), "dleather", GRIP, sword));
  R.push(P("haR", lathe([[0,-2.2],[1.4,-3.3],[0,-4.7]],6), "brass", GRIP, sword));
  R.push(P("haR", box(7.8,1.2,1.6,{y:2.4,t:.8}), "brass", GRIP, sword));
  R.push(P("haR", lathe([[0,25],[2,21.2],[2.2,3.6]],4,{sz:.28}), "blade", GRIP, sword));
  return R;
}

/* 法师：宽檐尖帽（帽尖后折）、长袍、白须、晶石长杖 */
function mage(){
  const R = body({torso:"team", upper:"team", fore:"team", cuff:true, belt:"linen", hair:["beard"]});
  R.push(P("hips", lathe([[7.3,1],[8.8,-6],[10.8,-14],[11.6,-18.4]],8,{ph:PI/8,sz:.78}), "team"));
  R.push(P("hips", lathe([[11.3,-15.6],[11.85,-18.6]],8,{ph:PI/8,sz:.785}), "brass"));
  R.push(P("spine", slab([[-1.6,17.4],[-2.3,0],[2.3,0],[1.6,17.4]],.6), "linen", trs([0,0,5.05]), {bias:.3}));
  R.push(P("head", lathe([[3.4,5.6,2.9],[3.1,2.2,3.3],[1.7,-2.2,3.7],[0,-5.4,3.6]],6,{ph:PI/6,sz:.6}), "beard", null, {bias:.4}));
  R.push(P("head", lathe([[6.3,9.7],[10.8,8.4],[10.8,7.6],[6.2,8.5]],8,{ph:PI/8}), "teamD"));
  R.push(P("head", lathe([[0,29,-5.4],[1.5,24,-2.8],[3.7,16.5,-.7],[6.1,9.4]],8,{ph:PI/8}), "teamD"));
  R.push(P("head", lathe([[5.5,11.8],[6.3,9.4]],8,{ph:PI/8}), "brass"));
  const staff = {drop:"long", center:[0,-1.6,6], axis:[0,0,1]};
  R.push(P("haR", lathe([[.85,29],[1,-27]],5), "wood", GRIP, staff));
  R.push(P("haR", lathe([[2.3,32.6],[1.3,30],[.95,28.4]],6), "brass", GRIP, staff));
  R.push(P("haR", lathe([[0,40.5],[2.4,35],[0,31.6]],6), "crystal", GRIP, {...staff, glow:1}));
  return R;
}

/* 游侠：带尾风帽 + 披肩、皮甲、箭袋；长弓与弓弦按拉弓程度实时生成 */
function ranger(){
  const R = body({torso:"leather", upper:"leather", fore:"linen", skirt:[[7.2,.8],[8.3,-6.2]], skirtMat:"leather"});
  R.push(P("elL", lathe([[2.0,-1.4],[1.85,-6.8]],6), "dleather"));
  R.push(P("spine", lathe([[4.6,20.4],[10.4,16.4],[11.4,12.2]],8,{ph:PI/8,sz:.74}), "team"));
  R.push(P("head", lathe([[0,16.8,-6.6],[2.5,14.4,-3.6],[5.9,11.4,-.8],[6.8,7.2,-.3],[6.7,2.6,-.6],[5.4,-.2,-.4]],9,
    {arc:[PI/2+.78, PI/2-.78+TAU]}), "team", null, {ds:1}));
  const Q = mul(trs([1.2,10,-6.4]), rot(-.2,0,.45));
  R.push(P("spine", lathe([[2.1,8],[1.9,-7]],5), "dleather", Q));
  for(let i=0;i<3;i++) R.push(P("spine", lathe([[0,3.8],[1.1,.7],[0,-.4]],3,{ph:i}), i===1?"brass":"linen", mul(Q, trs([(i-1)*1.1, 9+(i%2)*1.2, (i-1)*.5]))));
  return R;
}

/* 匠人：毡帽、皮围裙、背插界桩、双手大锤 */
function artisan(){
  const R = body({torso:"team", upper:"team", fore:"skin", hand:"dleather", skirt:[[7.2,.8],[8.2,-5.6]], skirtMat:"team", hair:["dleather"]});
  for(const s of ["L","R"]) R.push(P("el"+s, lathe([[2.25,.9],[2.25,-.9]],6), "linen"));
  R.push(P("spine", slab([[-5.2,13.6],[-6.4,1.5],[6.4,1.5],[5.2,13.6]],.8), "leather", trs([0,0,5.6]), {bias:.5}));
  R.push(P("hips", slab([[-6.6,2],[-7.4,-11],[7.4,-11],[6.6,2]],.8), "leather", mul(trs([0,0,5.6]),rot(-.06,0,0)), {bias:.5}));
  R.push(P("hips", box(5,3.4,.7,{y:-5.5}), "dleather", trs([0,0,6.2]), {bias:.7}));
  R.push(P("head", lathe([[5,13.7],[6.3,13.1],[6.5,9.7],[7.1,9.1],[7.1,7.6],[5.8,7.4]],8,{ph:PI/8}), "felt"));
  for(let i=0;i<3;i++) R.push(P("spine", lathe([[0,7.5],[.95,5.4],[.95,-9]],4,{ph:PI/4}), "wood", mul(trs([-1.4+i*2.3,11,-6.2]), rot(-.1,0,.3-i*.17))));
  R.push(P("spine", lathe([[3.9,.7],[3.9,-.7]],6,{sz:.42}), "linen", trs([.2,10.5,-6.2])));
  const hammer = {drop:"long", center:[0,-1.6,8], axis:[0,0,1]};
  R.push(P("haR", lathe([[.85,13],[1,-6.5]],5), "wood", GRIP, hammer));
  R.push(P("haR", box(5.4,5.4,10.6,{y:12.4}), "iron", GRIP, hammer));
  for(const z of [-3.4,3.4]) R.push(P("haR", box(5.9,5.9,1.2,{y:12.15}), "brass", mul(GRIP, trs([0,0,z])), hammer));
  return R;
}

/* 随队小兵：铁壶盔、阵营罩衫、亚麻棉甲、长矛 */
function soldier(){
  const R = body({torso:"team", upper:"linen", fore:"linen", hand:"dleather", skirt:[[7.2,.8],[8.4,-6.4]], skirtMat:"linen", hair:["dleather"]});
  R.push(P("head", lathe([[0,14.3],[3.6,13.7],[5.6,10.7],[6,8.7],[9.4,7.3],[9.4,6.6],[5.9,7.6]],8,{ph:PI/8}), "helm"));
  const spear = {drop:"long", center:[0,-1.6,4], axis:[0,0,1]};
  R.push(P("haR", lathe([[.6,26],[.68,-24]],4,{ph:PI/4}), "wood", GRIP, spear));
  R.push(P("haR", lathe([[0,34],[1.6,29],[.75,26]],4,{sz:.38}), "blade", GRIP, spear));
  return R;
}

const MODELS = {warrior:warrior(), mage:mage(), ranger:ranger(), artisan:artisan(), soldier:soldier()};

/* 占领旗：立杆、横杆垂旗（中古长幡），旗面按网格实时摆动 */
const POLE = [
  P("root", lathe([[.9,46],[1.1,0]],5), "wood"),
  P("root", lathe([[0,51],[1.6,47.2],[.9,45.6]],4), "brass")
];
/* 匠人界桩：方木尖底、铁箍 */
const STAKE = [
  P("root", lathe([[1.7,14],[1.7,1],[0,-3]],4,{ph:PI/4}), "wood"),
  P("root", lathe([[1.95,14.3],[1.95,12.4]],4,{ph:PI/4}), "iron")
];

/* ================================================================
   5. 动作。关键帧写“手往哪放、兵器朝哪指、脚踩哪里”，
      编译时用两段 IK 解成关节角，再按角度插值，挥砍自然走弧线。
      坐标均在躯干系：原点在腰，肩 (±9.2,16,0)，下巴约 (0,21,4)。
   ================================================================ */
const EASE = {
  io:u=>u*u*(3-2*u), o:u=>1-(1-u)**3, i:u=>u*u*u, l:u=>u,
  b:u=>{const c=1.7; return 1+(c+1)*(u-1)**3+c*(u-1)**2;}
};
const VEC = {pos:["root.px","root.py","root.pz"], piv:["root.qx","root.qy","root.qz"]};
function flat(o){
  const p={};
  for(const k in o){
    const v=o[k];
    if(k==="hips"){ p["hips.py"]=v; continue; }
    if(k==="fL"||k==="fR"){ ["x","z","y","r"].forEach((c,i)=>{ if(v[i]!=null) p[k+"."+c]=v[i]; }); continue; }
    if(VEC[k]){ VEC[k].forEach((c,i)=>{ if(v[i]!=null) p[c]=v[i]; }); continue; }
    if(Array.isArray(v)){ ["x","y","z"].forEach((c,i)=>{ if(v[i]!=null) p[k+"."+c]=v[i]; }); continue; }
    p[k]=v;
  }
  return p;
}
const cols = (x,y,z)=>[x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0];
const tr = m=>[m[0],m[4],m[8],0, m[1],m[5],m[9],0, m[2],m[6],m[10],0];
const euler = m=>[atan2(-m[6],m[5]), atan2(-m[8],m[0]), Math.asin(clamp(m[4],-1,1))];
const SHO = {L:[9.2,16,0], R:[-9.2,16,0]}, UA=8.5, FA=7.8;
const vget = (p,k)=>p[k+".x"]!=null ? [p[k+".x"],p[k+".y"]??0,p[k+".z"]??0] : null;

/* 手臂 IK：h=腕部目标，e=肘部朝向，w=兵器轴向，u=兵器副轴（弓梢弯向） */
function armIK(p,s){
  const T=vget(p,"h"+s), S=SHO[s], sg=s==="L"?1:-1;
  const D=[T[0]-S[0],T[1]-S[1],T[2]-S[2]], dir=norm(D);
  const d=clamp(hypot(...D), abs(UA-FA)+.4, UA+FA-.05);
  const flex=PI-acos(clamp((UA*UA+FA*FA-d*d)/(2*UA*FA),-1,1));
  const al=acos(clamp((UA*UA+d*d-FA*FA)/(2*UA*d),-1,1));
  const pole=vget(p,"e"+s)||[sg*.7,-.5,-.5];
  let n=cross(dir,pole); if(hypot(...n)<1e-4) n=cross(dir,[0,0,-1]); n=norm(n);
  const pp=cross(n,dir);
  const u=[0,1,2].map(i=>dir[i]*cos(al)+pp[i]*sin(al));
  const E=[0,1,2].map(i=>S[i]+u[i]*UA), W=[0,1,2].map(i=>S[i]+dir[i]*d);
  const f=norm([W[0]-E[0],W[1]-E[1],W[2]-E[2]]);
  const ly=[-u[0],-u[1],-u[2]], fu=dot(f,u);
  let lz=[f[0]-u[0]*fu, f[1]-u[1]*fu, f[2]-u[2]*fu];
  lz = hypot(...lz)<1e-4 ? pp : norm(lz);
  const e=euler(cols(cross(ly,lz),ly,lz));
  p["sh"+s+".x"]=e[0]; p["sh"+s+".y"]=e[1]; p["sh"+s+".z"]=e[2]; p["el"+s+".x"]=-flex;
  const w=vget(p,"w"+s);
  if(w){
    const F=mul(rot(...e), rot(-flex,0,0)), z=norm(w);
    let y=vget(p,"u"+s)||[F[1],F[5],F[9]];
    const yz=dot(y,z); y=[y[0]-z[0]*yz, y[1]-z[1]*yz, y[2]-z[2]*yz];
    if(hypot(...y)<1e-4) y=cross(z,[1,0,0]);
    y=norm(y);
    const h=euler(mul(tr(F), cols(cross(y,z),y,z)));
    p["ha"+s+".x"]=h[0]; p["ha"+s+".y"]=h[1]; p["ha"+s+".z"]=h[2];
  }
  for(const c of ["h","e","w","u"]) for(const a of ["x","y","z"]) delete p[c+s+"."+a];
}
/* 双手兵器：左手握在右手前方 3.5 处 */
function twoHands(p){
  if(!p.two) return;
  const h=vget(p,"hR"), w=norm(vget(p,"wR"));
  ["x","y","z"].forEach((a,i)=>{ p["hL."+a]=h[i]+w[i]*3.5; p["wL."+a]=w[i]; p["eL."+a]=[.8,-.3,-.4][i]; });
}
function solve(p){
  twoHands(p);
  for(const s of ["L","R"]) if(p["h"+s+".x"]!=null) armIK(p,s);
  return p;
}
/* 腿部 IK：f=[侧移, 前后, 抬脚, 脚掌额外俯仰]，hips=髋部升降 */
function legs(p){
  for(const s of ["L","R"]){
    const fx=p["f"+s+".x"]||0, fz=p["f"+s+".z"]||0, fy=p["f"+s+".y"]||0, fr=p["f"+s+".r"]||0;
    const h=19+(p["hips.py"]||0)-fy, lat=atan2(fx,h), hh=hypot(h,fx);
    const D=min(hypot(hh,fz),18.98);
    const k=PI-acos(clamp((180.5-D*D)/180.5,-1,1));
    const a=atan2(fz,hh)+acos(clamp(D/19,-1,1));
    p["th"+s+".x"]=-a; p["th"+s+".z"]=lat; p["kn"+s+".x"]=k; p["ft"+s+".x"]=a-k+fr; p["ft"+s+".z"]=-lat;
  }
  return p;
}
const ANG = /^(root|hips|spine|head|sh|el|ha)[LR]?\.[xyz]$/;
function compile(stance, keys){
  const out=[];
  for(const [t,k,e] of keys){
    const a={...flat(stance)}, b=flat(k);
    for(const s of ["L","R"]) if(b["sh"+s+".x"]!=null||b["el"+s+".x"]!=null)
      for(const c of ["h","e","w","u"]) for(const x of ["x","y","z"]) delete a[c+s+"."+x];
    const p=solve({...a,...b});
    const prev=out.at(-1)?.[1];
    if(prev) for(const c in p) if(ANG.test(c) && prev[c]!=null){
      while(p[c]-prev[c]>PI) p[c]-=TAU;
      while(p[c]-prev[c]<-PI) p[c]+=TAU;
    }
    out.push([t,p,EASE[e||"io"]]);
  }
  return out;
}
function sample(keys,t){
  if(t<=keys[0][0]) return {...keys[0][1]};
  for(let i=1;i<keys.length;i++) if(t<=keys[i][0]){
    const [t0,a]=keys[i-1], [t1,b,e]=keys[i], u=e(clamp((t-t0)/((t1-t0)||1)));
    const o={...a}; for(const c in b) o[c]=lerp(a[c]??0,b[c],u); return o;
  }
  return {...keys.at(-1)[1]};
}

/* —— 站姿：每个职业的待命基准 —— */
const STANCE = {
  warrior:{hips:-1.2, fL:[1,2.6], fR:[-.8,-2.2], spine:[.04,-.1], head:[.04,.12],
    hL:[6.5,8,11], eL:[1,-.4,-.3], hR:[-9.5,6,7], eR:[-1,-.5,-.5], wR:[0,.75,.6]},
  mage:{hips:-.6, fL:[.4,1.6], fR:[-.4,-1.6], spine:[.02], head:[.1],
    hL:[4,5,8.5], hR:[-11,5,6], wR:[-.12,1,0], glow:.25},
  ranger:{hips:-.8, fL:[1,1.6], fR:[-1,-1.6], spine:[.03,.05], head:[.05],
    hL:[10.5,2,4], wL:[.08,1,.12], uL:[0,0,-1], hR:[-10,2,2]},
  artisan:{hips:-1, fL:[1.6,1.2], fR:[-1.6,-1.2], spine:[.05,.1], head:[.05],
    hL:[8.6,2.5,-.5], eL:[1,0,-.3], hR:[-5,10,7], wR:[-.41,.7,-.59]},
  soldier:{hips:-.5, fL:[.6,.8], fR:[-.6,-.8], spine:[.02],
    hL:[9.5,3,2], hR:[-9.5,4,5], wR:[0,1,0]}
};

/* —— 攻击：预备 → 出手 → 收势 —— */
const ATTACK = {
  warrior:{hit:.42, keys:[
    [0,{}],
    [.32,{spine:[-.05,-.5], head:[0,.4], hips:-2.4, fL:[1,4.4], fR:[-.8,-2.6], root:[0,.15], hR:[-7,29,-4], eR:[-1,.3,0], wR:[-.2,.62,-.76], hL:[7,12,12]}],
    [.42,{spine:[.32,.38], head:[.05,-.1], hips:-3, fL:[1,5.2], fR:[-.8,-2.8], root:[0,.3], hR:[-2,3,16], eR:[-1,0,-.3], wR:[.35,-.55,.75], hL:[8,8,9]},"o"],
    [.56,{spine:[.38,.45], hips:-3.2, fL:[1,5.2], fR:[-.8,-2.8], root:[0,.3], hR:[3,-1,13], eR:[-1,0,-.3], wR:[.6,-.7,.4], hL:[8,8,9]},"o"],
    [.9,{spine:[.08,-.05], hips:-1.6, root:[0,.05]}],
    [1.15,{}]]},
  mage:{hit:.55, keys:[
    [0,{}],
    [.38,{spine:[-.16,-.1], head:[-.12], hips:-.4, root:[0,.25], hR:[-8,22,-1], wR:[-.1,.8,-.6], hL:[6,17,13], glow:1}],
    [.55,{spine:[.26,.2], head:[.05], hips:-1.8, fL:[.4,3.6], root:[0,.45], hR:[-5,14,11], wR:[0,.8,.6], hL:[11,6,-4], glow:1.6},"o"],
    [.72,{spine:[.22,.18], hips:-1.7, fL:[.4,3.6], root:[0,.45], hR:[-5,13.5,10.5], wR:[0,.75,.66], hL:[11,6,-4], glow:.5}],
    [1.2,{}]]},
  ranger:{hit:.86, keys:[
    [0,{}],
    [.26,{root:[0,.6], head:[0,-.35], spine:[0,-.1], hL:[4.5,16,15], wL:[0,1,0], uL:[0,0,-1], hR:[1,16,13], arrow:1}],
    [.66,{root:[0,.6], head:[0,-.45], spine:[-.04,-.18], hL:[4.5,16.5,15.5], wL:[0,1,0], uL:[0,0,-1], hR:[-3,19.5,3], eR:[-1,.1,-.6], arrow:1, draw:1}],
    [.86,{root:[0,.6], head:[0,-.45], spine:[-.04,-.18], hL:[4.5,16.5,15.6], wL:[0,1,0], uL:[0,0,-1], hR:[-3.2,19.6,2.6], eR:[-1,.1,-.6], arrow:1, draw:1},"l"],
    [.92,{root:[0,.6], head:[0,-.45], spine:[-.06,-.22], hL:[4.5,16,15], wL:[0,1,0], uL:[0,0,-1], hR:[-8,20,-3], eR:[-1,.1,-.6]},"o"],
    [1.25,{}]]},
  artisan:{hit:.6, keys:[
    [0,{}],
    [.4,{spine:[-.22,-.1], head:[-.1], hips:-.6, hR:[-2,30,-1], wR:[0,.45,-.9], two:1}],
    [.6,{spine:[.5,.05], head:[.2], hips:-4.5, fL:[1.6,4], fR:[-1.6,-3], hR:[-1,3,13], wR:[0,-.75,.65], two:1},"i"],
    [.76,{spine:[.45,.05], head:[.15], hips:-4.2, fL:[1.6,4], fR:[-1.6,-3], hR:[-1,5,13], wR:[0,-.6,.8], two:1},"o"],
    [1.3,{}]]},
  soldier:{hit:.42, keys:[
    [0,{}],
    [.28,{spine:[0,-.3], hips:-1.4, hR:[-8,6,-2], wR:[0,.05,1], hL:[1,8,6]}],
    [.42,{spine:[.22,.25], hips:-2.2, fL:[.6,4], hR:[-3,8,13], wR:[0,.05,1], hL:[4,8,15]},"o"],
    [.9,{}]]}
};

/* —— 占领：0.6s 立旗，0.7~5.0s 推进，5.0s 完成亮相 —— */
const CAP = {start:.7, end:5, dur:7.6};
const CAPTURE = {
  warrior:[
    [0,{}],
    [.35,{hips:-1.6, hR:[-6,30,6], wR:[0,-1,.05], hL:[8,7,8]}],
    [.6,{spine:[.3], hips:-3.6, hR:[-3,2,13], wR:[0,-1,.05], hL:[9,5,7]},"o"],
    [1.1,{spine:[.04], head:[.18], hips:-1.4, hR:[-2,4,12], wR:[0,-1,.05], hL:[9,3,4]}],
    [5,{spine:[.04], head:[.2], hips:-1.3, hR:[-2,4.2,12], wR:[0,-1,.05], hL:[9,3,4]},"l"],
    [5.45,{spine:[-.08], head:[-.1], hips:-1, hR:[-6,31,8], wR:[0,1,.2], hL:[9,6,6]},"o"],
    [6.6,{spine:[-.05], head:[-.05], hips:-1, hR:[-6,30,8], wR:[0,1,.2], hL:[9,6,6]}],
    [7.6,{}]],
  mage:[
    [0,{}],
    [.35,{hR:[-11,14,6], wR:[-.12,1,0], glow:.6}],
    [.6,{spine:[.12], hips:-1.2, hR:[-11,5,6], wR:[-.12,1,0], glow:1},"i"],
    [1.1,{spine:[.02], head:[-.1], hL:[8,17,13], hR:[-11,5,6], wR:[-.12,1,0], glow:.6}],
    [5,{spine:[.02], head:[-.12], hL:[8,17.5,13], hR:[-11,5,6], wR:[-.12,1,0], glow:.7},"l"],
    [5.45,{spine:[-.1], head:[-.2], hR:[-8,30,4], wR:[0,1,0], hL:[10,10,8], glow:1.6},"o"],
    [6.6,{spine:[-.06], head:[-.1], hR:[-8,29,4], wR:[0,1,0], hL:[10,10,8], glow:.8}],
    [7.6,{glow:.25}]],
  ranger:[
    [0,{}],
    [.6,{spine:[.18], head:[.05], hips:-7.5, fL:[1,5.5], fR:[-1,-8,0,1.2], hL:[8,-2,9], wL:[0,1,0], uL:[0,0,-1], hR:[-6,-3,6]}],
    [5,{spine:[.16], head:[.05], hips:-7.5, fL:[1,5.5], fR:[-1,-8,0,1.2], hL:[8,-2,9], wL:[0,1,0], uL:[0,0,-1], hR:[-6,-3,6]},"l"],
    [5.45,{hips:-.8, hL:[10,31,3], wL:[0,1,0], uL:[0,0,-1]},"o"],
    [6.6,{hips:-.8, hL:[10,30,3], wL:[0,1,0], uL:[0,0,-1]}],
    [7.6,{}]],
  artisan:[
    [0,{}],
    [.5,{hips:-2, hR:[-2,14,10], wR:[0,.9,-.4], two:1}],
    [5,{hips:-2, hR:[-2,14,10], wR:[0,.9,-.4], two:1},"l"],
    [5.45,{hips:-1, hL:[9,31,4]},"o"],
    [6.6,{hips:-1, hL:[9,30,4]}],
    [7.6,{}]],
  soldier:[[0,{}],[5,{},"l"],[5.3,{hR:[-9.5,12,5]},"o"],[5.9,{}],[7.6,{}]]
};

/* —— 阵亡：受击 → 踉跄 → 跪倒 → 侧卧 → 石化 → 碎裂 —— */
const DEATH = {release:.5, stone:[1.5,1.95], crumble:[2.05,2.95]};
const FALLEN = {piv:[-6,0,0], spine:[.2], head:[.25,0,.3], pos:[0,0,-2.6], hips:-9.5, fL:[1.2,-7.5,0,1.3], fR:[-1.2,-7.5,0,1.3], shL:[-.6,0,.9], elL:[-.3], shR:[-1.2,0,-.2], elR:[-.1]};
const DEATH_KEYS = [
  [0,{piv:[-6,0,0]}],
  [.1,{piv:[-6,0,0], spine:[-.32], head:[-.35], pos:[0,0,-1.6], hips:-.6, shL:[-.2,0,.7], elL:[-.4], shR:[-.3,0,-.7], elR:[-.5]},"o"],
  [.42,{piv:[-6,0,0], spine:[.25], head:[.35], pos:[0,0,-2.6], hips:-3, fL:[1,-1], fR:[-1,2], shL:[-.3,0,.25], elL:[-.6], shR:[-.4,0,-.2], elR:[-.5]}],
  [.8,{piv:[-6,0,0], spine:[.45], head:[.55], pos:[0,0,-2.6], hips:-9.5, fL:[1.2,-7.5,0,1.3], fR:[-1.2,-7.5,0,1.3], shL:[-.2,0,.15], elL:[-.2], shR:[-.2,0,-.15], elR:[-.2]},"i"],
  [1.2,{...FALLEN, root:[0,0,1.45]},"i"],
  [1.32,{...FALLEN, root:[0,0,1.36]},"o"],
  [1.46,{...FALLEN, root:[0,0,1.47]}]
];

const KINDS = ["warrior","mage","ranger","artisan","soldier"];
const CLIP = {};
for(const k of KINDS) CLIP[k] = {
  base: solve(flat(STANCE[k])),
  attack: compile(STANCE[k], ATTACK[k].keys),
  capture: compile(STANCE[k], CAPTURE[k]),
  death: compile(STANCE[k], DEATH_KEYS)
};
const ATTACK_PERIOD = 1.9, WALK = .84;

/* 匠人占领：抡锤连敲界桩，桩顶随敲击次数下沉 */
const HAMMER = {period:.72, hitAt:.68};
function stakeHits(t){ return t<.6 ? 0 : min(6, Math.floor((t-.6)/HAMMER.period + (1-HAMMER.hitAt))); }
const stakeTop = t=>14-stakeHits(t)*1.45;
function hammerLoop(p,t,top){
  const c=((t-.6)%HAMMER.period)/HAMMER.period, sy=19+p["hips.py"];
  const w=norm([0,-.05,1]), H=[0,top+2.7-sy,15];
  const strike=solve({...p, "hR.x":H[0]-w[0]*15, "hR.y":H[1]-w[1]*15, "hR.z":H[2]-w[2]*15, "wR.x":w[0], "wR.y":w[1], "wR.z":w[2], two:1});
  const lift=solve({...p, "hR.x":-2, "hR.y":14, "hR.z":10, "wR.x":0, "wR.y":.9, "wR.z":-.4, two:1});
  const u = c<.55 ? EASE.io(c/.55) : c<HAMMER.hitAt ? 1-EASE.i((c-.55)/(HAMMER.hitAt-.55)) : 0;
  const o={...p};
  for(const k in strike) if(/^(sh|el|ha)[LR]\.[xyz]$/.test(k)){
    let b=lift[k]??strike[k]; while(b-strike[k]>PI) b-=TAU; while(b-strike[k]<-PI) b+=TAU;
    o[k]=lerp(strike[k],b,u);
  }
  o["spine.x"]=(p["spine.x"]||0)+.12*(1-u);
  return o;
}

/* 统一入口：返回该时刻的完整姿态（含腿部 IK 与特效参数） */
function poseAt(kind, action, t, extra={}){
  const C=CLIP[kind];
  let p;
  const add=(k,v)=>{ p[k]=(p[k]||0)+v; };
  if(action==="idle"){
    p={...C.base}; const b=sin(TAU*t/2.8);
    add("spine.x",.025*b); add("hips.py",.3*b-.15); add("head.x",-.02*b);
    add("shL.z",.03*b); add("shR.z",-.03*b);
    if(kind==="mage") p.glow=.25+.12*sin(TAU*t/1.4);
  } else if(action==="walk"){
    p={...C.base}; const ph=TAU*t/WALK, s=sin(ph), A=kind==="mage"?2.6:3.8;
    const sw={warrior:[.12,.3], mage:[.35,.1], ranger:[.1,.4], artisan:[.4,.05], soldier:[.32,.08]}[kind];
    p["fL.z"]=(p["fL.z"]||0)*.3+A*s; p["fL.y"]=2.2*max(0,cos(ph));
    p["fR.z"]=(p["fR.z"]||0)*.3-A*s; p["fR.y"]=2.2*max(0,-cos(ph));
    add("hips.py",-.5+.55*cos(2*ph));
    add("spine.x",.09); add("spine.y",.1*s); add("head.y",-.07*s);
    add("shL.x",sw[0]*s); add("shR.x",-sw[1]*s);
  } else if(action==="attack"){
    p=sample(C.attack, t);
  } else if(action==="capture"){
    p=sample(C.capture, t);
    if(kind==="artisan" && t>.6 && t<CAP.end) p=hammerLoop(p,t,extra.stake??stakeTop(t+.05));
    if(kind==="ranger" && t>.8 && t<CAP.end) p["head.y"]=(p["head.y"]||0)+.45*sin(TAU*(t-.8)/2.6);
    if(kind==="mage" && t>1.1 && t<CAP.end) p.glow=(p.glow||0)+.18*sin(TAU*t/1.1);
    p.progress=clamp((t-CAP.start)/(CAP.end-CAP.start));
  } else {
    if(t<3.8){
      p=sample(C.death, t);
      p.flash=t>0?max(0,1-t/.22):0;
      p.stone=clamp((t-DEATH.stone[0])/(DEATH.stone[1]-DEATH.stone[0]));
      p.crumble=clamp((t-DEATH.crumble[0])/(DEATH.crumble[1]-DEATH.crumble[0]));
      p.drop=t>DEATH.release ? t-DEATH.release : -1;
    } else { p={...C.base}; p.crumble=1-clamp((t-3.8)/.7); p.assemble=1; }
  }
  return legs(p);
}

/* ================================================================
   6. 渲染：逐面变换 → 背面剔除 → 固定主光平涂 → 画家算法排序。
      光从左上前方来，左亮右暗；脚下略压暗，头部最亮，便于缩小后辨认。
   ================================================================ */
const LIGHT = norm([-.55,.78,.42]);
const RAMPS = new Map();
function ramp(key, side){
  const id=key+"|"+side; let r=RAMPS.get(id);
  if(!r){
    const T=TEAM[side];
    const hex = key==="team"?T.team : key==="teamD"?T.teamD : key==="crystal"?T.edge : BASE[key];
    const c=hex2rgb(hex);
    r={c, d:mix3(c,SHADOW,.62), l:mix3(c,WARM,.36), emit:key==="crystal"};
    RAMPS.set(id,r);
  }
  return r;
}
const tone = (R,k)=> k<.55 ? mix3(R.d,R.c,k/.55) : mix3(R.c,R.l,(k-.55)/.45);
function shade(key, side, n, y, fx, back){
  const R=ramp(key,side);
  let k=dot(n,LIGHT)*.5+.5; if(back) k*=.5;
  let c=tone(R,k);
  c=mix3(c,R.d,.2*(1-clamp(y/40)));
  if(R.emit) c=mix3(c, mix3(R.c,[255,255,245],.5), clamp(.3+.45*fx.glow));
  if(fx.stone) c=mix3(c, tone(ramp("stone",side),k), fx.stone);
  if(fx.flash) c=mix3(c,[255,248,232],fx.flash*.75);
  return "rgb("+(c[0]|0)+","+(c[1]|0)+","+(c[2]|0)+")";
}
function newell(P){
  let x=0,y=0,z=0;
  for(let i=0;i<P.length;i++){
    const a=P[i], b=P[(i+1)%P.length];
    x+=(a[1]-b[1])*(a[2]+b[2]); y+=(a[2]-b[2])*(a[0]+b[0]); z+=(a[0]-b[0])*(a[1]+b[1]);
  }
  const l=hypot(x,y,z)||1; return [x/l,y/l,z/l];
}
function camera(cx,cy,s,pitch=.38){ return {cx,cy,s,sp:sin(pitch),cp:cos(pitch)}; }
const proj = (c,p)=>[c.cx+c.s*p[0], c.cy+c.s*(p[2]*c.sp-p[1]*c.cp)];
const depthOf = (c,p)=>p[1]*c.sp+p[2]*c.cp;

/* 物体 = 若干已变换到世界坐标的面组；crumble>0 时每个面朝自身中心收缩并下坠 */
function facesOf(obj, cam){
  const out=[], fx=obj.fx, cr=fx.crumble||0;
  let fi=0;
  for(const it of obj.items){
    if(it.line){
      const P=it.line; let d=0; for(const p of P) d+=depthOf(cam,p);
      if(cr<.3) out.push({line:P.map(p=>proj(cam,p)), d:d/P.length+(it.bias||0), c:it.color, w:it.width*cam.s, a:1-cr/.3});
      continue;
    }
    const wv=it.v;
    for(let q=0;q<it.f.length;q++,fi++){
      let P=it.f[q].map(i=>wv[i]);
      let n=newell(P); if(obj.flip) n=[-n[0],-n[1],-n[2]];
      let back=false;
      if(n[1]*cam.sp+n[2]*cam.cp<=0){ if(!it.ds) continue; n=[-n[0],-n[1],-n[2]]; back=true; }
      let a=1;
      if(cr>0){
        const r=hash(fi*7+obj.seed), u=clamp((cr-r*.45)/.55);
        if(u>=1) continue;
        if(u>0){
          const c=[0,1,2].map(k=>P.reduce((s,p)=>s+p[k],0)/P.length), s=1-u;
          const o=[n[0]*3*u+(hash(fi+91)-.5)*5*u, n[1]*2*u-6*u*u, n[2]*3*u+(hash(fi+37)-.5)*5*u];
          P=P.map(p=>[c[0]+(p[0]-c[0])*s+o[0], max(.2,c[1]+(p[1]-c[1])*s+o[1]), c[2]+(p[2]-c[2])*s+o[2]]);
          a=1-u*u;
        }
      }
      let d=0, y=0; for(const p of P){ d+=depthOf(cam,p); y+=p[1]; }
      const key=(it.fm&&it.fm[q])||it.mat;
      out.push({pts:P.map(p=>proj(cam,p)), d:d/P.length+(it.bias||0), c:shade(key,obj.side,n,y/P.length,fx,back), a, crumb:a<1});
    }
  }
  return out;
}
function tracePoly(ctx,p){ ctx.moveTo(p[0][0],p[0][1]); for(let i=1;i<p.length;i++) ctx.lineTo(p[i][0],p[i][1]); ctx.closePath(); }
function paintObject(ctx, obj, cam, outline, seam=.7){
  paintFaces(ctx, facesOf(obj,cam).sort((a,b)=>a.d-b.d), outline, seam);
}
/* 先整体描一圈深色外轮廓，再逐面平涂；seam 为同色描边宽度，用来盖住面与面之间的抗锯齿缝 */
function paintFaces(ctx, faces, outline, seam=.7){
  ctx.lineJoin="round"; ctx.lineCap="round";
  if(outline){
    ctx.beginPath();
    for(const f of faces) if(!f.crumb && f.pts) tracePoly(ctx,f.pts);
    ctx.lineWidth=outline; ctx.strokeStyle="rgba(11,20,20,.88)"; ctx.stroke();
  }
  ctx.lineWidth=seam||.35;
  for(const f of faces){
    ctx.globalAlpha=f.a;
    if(f.line){
      ctx.beginPath(); ctx.moveTo(...f.line[0]); for(let i=1;i<f.line.length;i++) ctx.lineTo(...f.line[i]);
      ctx.strokeStyle=f.c; ctx.lineWidth=max(seam||.35,f.w); ctx.stroke(); ctx.lineWidth=seam||.35; continue;
    }
    ctx.beginPath(); tracePoly(ctx,f.pts);
    ctx.fillStyle=f.c; ctx.fill();
    if(seam){ ctx.strokeStyle=f.c; ctx.stroke(); }
  }
  ctx.globalAlpha=1;
}

/* ================================================================
   7. 单位装配：骨骼矩阵、脱手兵器、动态弓弦与箭
   ================================================================ */
function placeMatrix(x,z,yaw,scale,mirror){
  return mul(trs([x,0,z]), mul(trs(null,null,[mirror?-1:1,1,1]), trs(null,[0,yaw,0],scale)));
}
function skeleton(p, place){
  const W={};
  for(const [n,par,off] of BONES){
    if(!par){
      const q=[p["root.qx"]||0,p["root.qy"]||0,p["root.qz"]||0];
      W.root=mul(place, mul(trs([(p["root.px"]||0)+q[0],(p["root.py"]||0)+q[1],(p["root.pz"]||0)+q[2]],[p["root.x"]||0,p["root.y"]||0,p["root.z"]||0]), trs([-q[0],-q[1],-q[2]])));
    } else {
      const o = n==="hips" ? [off[0],off[1]+(p["hips.py"]||0),off[2]] : off;
      W[n]=mul(W[par], trs(o,[p[n+".x"]||0,p[n+".y"]||0,p[n+".z"]||0]));
    }
  }
  return W;
}
const gripPoint = (W,side,y)=>xf(mul(W["ha"+side],GRIP),[0,y,0]);

/* 兵器脱手：从松手瞬间的姿态出发，翻倒、下坠、轻弹一下后平躺 */
function dropMatrix(part, B0, s){
  const c=xf(B0, part.center);
  let k, ang, rest, drift=[0,0,0];
  if(part.drop==="flat"){
    const nn=norm(xd(B0,part.up)); k=cross(nn,[0,1,0]); ang=acos(clamp(nn[1],-1,1)); rest=1.4;
  } else {
    const d=norm(xd(B0,part.axis)); let h=[d[0],0,d[2]]; if(hypot(...h)<1e-3) h=[1,0,0]; h=norm(h);
    k=cross([0,1,0],h); ang=Math.asin(clamp(d[1],-1,1)); rest=1.3; drift=[h[0]*5,0,h[2]*5];
  }
  k = hypot(...k)<1e-4 ? [1,0,0] : norm(k);
  const u=clamp(s/.42);
  let y=lerp(c[1],rest,u*u);
  if(s>.42) y+=2*max(0,sin(PI*(s-.42)/.2))*(s<.62?1:0);
  const R=axisRot(k, ang*EASE.io(clamp(s/.5)));
  const to=[c[0]+drift[0]*u, y, c[2]+drift[2]*u];
  return mul(trs(to), mul(R, mul(trs([-c[0],-c[1],-c[2]]), B0)));
}

/* 游侠长弓：沿弓身车削，拉弓时弓臂加弯；弓弦随右手或回弹振动 */
function bowMesh(draw){
  const L=21*(1-.06*draw), bend=3.2+3.4*draw, prof=[];
  for(let i=0;i<=8;i++){
    const y=L-2*L*i/8, a=abs(y)/L;
    prof.push([lerp(1.05,.42,a), y, -bend*a*a]);
  }
  return lathe(prof,4);
}
const BOW_WRAP = lathe([[1.3,2.6],[1.3,-2.6]],5);
const ARROW = [
  bake(lathe([[.42,22],[.42,0]],4,{ph:PI/4}), rot(PI/2,0,0)),
  bake(lathe([[0,26.5],[1.3,22.8],[.5,21.8]],4,{sz:.45}), rot(PI/2,0,0)),
  bake(lathe([[0,4.8],[1.7,1.4],[0,.2]],3), rot(PI/2,0,0))
];
const ARROW_MATS = ["wood","blade","linen"];
function arrowItems(pos, dir, s=1){
  const M=mul(aim(pos,dir), trs(null,null,s));
  return ARROW.map((g,i)=>({v:g.v.map(p=>xf(M,p)), f:g.f, fm:g.m, mat:ARROW_MATS[i]}));
}
const BOW_DROP = {drop:"long", center:[0,-1.6,0], axis:[0,0,1]};
function rangerBow(items, W, p, opt, W0){
  const draw=p.draw||0, Mb=mul(W0 ? dropMatrix(BOW_DROP, W0.haL, p.drop) : W.haL, GRIP), g=bowMesh(draw);
  items.push({v:g.v.map(v=>xf(Mb,v)), f:g.f, mat:"bow"});
  items.push({v:BOW_WRAP.v.map(v=>xf(Mb,v)), f:BOW_WRAP.f, mat:"linen"});
  const L=21*(1-.06*draw), zt=-(3.2+3.4*draw);
  const top=xf(Mb,[0,L,zt]), bot=xf(Mb,[0,-L,zt]), mid=xf(Mb,[0,0,zt]);
  const hand=gripPoint(W,"R",0);
  let nock = draw>.01 && !W0 ? [0,1,2].map(i=>lerp(mid[i],hand[i],clamp(draw*1.4))) : mid;
  if(opt.since!=null && opt.since>=0 && opt.since<.5){
    const amp=2.4*Math.exp(-opt.since*9)*sin(opt.since*70), side=norm(xd(Mb,[0,0,1]));
    nock=[0,1,2].map(i=>mid[i]+side[i]*amp);
  }
  const sc=hypot(W.root[1],W.root[5],W.root[9]);
  items.push({line:[top,nock,bot], color:"#e8dcc0", width:.5*sc, bias:.2});
  if((p.arrow||0)>.5 && opt.since==null){
    const grip=gripPoint(W,"L",0), dir=norm([grip[0]-nock[0],grip[1]-nock[1],grip[2]-nock[2]]);
    items.push(...arrowItems([nock[0]-dir[0]*sc,nock[1]-dir[1]*sc,nock[2]-dir[2]*sc], dir, sc));
  }
}
function unit(kind, side, p, place, opt={}){
  const W=skeleton(p, place), items=[];
  const W0 = p.drop>=0 ? skeleton(legs(sample(CLIP[kind].death, DEATH.release)), place) : null;
  for(const part of MODELS[kind]){
    const M = (part.drop && W0) ? dropMatrix(part, W0[part.bone], p.drop) : W[part.bone];
    items.push({v:part.v.map(v=>xf(M,v)), f:part.f, fm:part.fm, mat:part.mat, ds:part.ds, bias:part.bias});
  }
  if(kind==="ranger") rangerBow(items, W, p, opt, W0);
  const root=xf(place,[0,0,0]);
  return {items, W, side, flip:det(place)<0, seed:opt.seed||0, root,
    fx:{glow:p.glow||0, flash:p.flash||0, stone:p.stone||0, crumble:p.crumble||0}};
}
function propObj(parts, M, side, seed=0, fx={}){
  return {items:parts.map(pt=>({v:pt.v.map(v=>xf(M,v)), f:pt.f, fm:pt.fm, mat:pt.mat, ds:pt.ds})),
    side, flip:det(M)<0, seed, root:xf(M,[0,0,0]), fx:{glow:0,flash:0,stone:0,crumble:0,...fx}};
}

/* 占领长幡：横杆随进度沿旗杆升起，旗面网格摆动，中竖条为亚麻色 */
function bannerObj(M, side, p, t, grow){
  const G=mul(M, trs(null,null,[1,grow,1]));
  const ob=propObj(POLE, G, side, 5);
  const top=18+26*p, cols=6, rows=4, Wd=13, Ht=17, v=[], f=[], fm=[];
  for(let r=0;r<=rows;r++) for(let c=0;c<=cols;c++){
    const x=-Wd/2+Wd*c/cols, depth=r/rows;
    const y=top-Ht*depth+(r===rows&&c%2?3.4:0);
    const wave=sin(t*4.2+c*.6+r*.9)*(.35+1.7*depth)*(.55+.45*p);
    v.push(xf(G,[x+wave*.25, y, 1.6+wave]));
  }
  for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
    const i=r*(cols+1)+c; f.push([i,i+cols+1,i+cols+2,i+1]); fm.push(c===2||c===3?"linen":"team");
  }
  ob.items.push({v,f,fm,mat:"team",ds:1});
  const bar=box(15.5,1.3,1.3,{y:top-.65});
  ob.items.push({v:bar.v.map(q=>xf(G,[q[0],q[1],q[2]+1.2])), f:bar.f, mat:"wood"});
  return ob;
}

/* ================================================================
   8. 场景与特效。全部是时间的纯函数，所以时间轴可以任意拖动。
   ================================================================ */
const CRYSTAL = lathe([[0,4.4],[2.4,0],[0,-4.4]],6);
const CHIP = box(1.8,1.8,1.8,{y:-.9});
const FORMATION = [[-21,-9],[-9,-20],[10,-20],[22,-9]];
const seq = (t,a,b)=>clamp((t-a)/(b-a));
const span = (t,a,b)=>(t-a)/(b-a);   // 不截断：特效在区间外直接不画
const rgba = (hex,a)=>"rgba("+hex2rgb(hex)+","+a+")";

function glowSprite(ctx,cam,pos,r,side,a){
  if(a<=0) return;
  const [x,y]=proj(cam,pos), R=r*cam.s, g=ctx.createRadialGradient(x,y,0,x,y,R), c=TEAM[side].edge;
  g.addColorStop(0,rgba(c,a)); g.addColorStop(.35,rgba(c,a*.35)); g.addColorStop(1,rgba(c,0));
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,R,0,TAU); ctx.fill(); ctx.restore();
}
function diamond(ctx,x,y,s,k=.7){ ctx.beginPath(); ctx.moveTo(x,y-s); ctx.lineTo(x+s*k,y); ctx.lineTo(x,y+s); ctx.lineTo(x-s*k,y); ctx.closePath(); ctx.fill(); }
function burst(ctx,cam,pos,u,side,sc){
  if(u<0||u>1) return;
  const [x,y]=proj(cam,pos), R=(5+24*EASE.o(u))*sc*cam.s;
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=TEAM[side].edge; ctx.strokeStyle=TEAM[side].edge;
  for(let i=0;i<9;i++){
    const a=i*TAU/9+.3, r=R*(.7+.3*hash(i+3)), s=(3*(1-u)+.8)*sc*cam.s, cx=x+cos(a)*r, cy=y+sin(a)*r*.75;
    ctx.globalAlpha=1-u; ctx.beginPath();
    ctx.moveTo(cx+cos(a)*s*1.8, cy+sin(a)*s*1.3); ctx.lineTo(cx+cos(a+2.2)*s, cy+sin(a+2.2)*s); ctx.lineTo(cx+cos(a-2.2)*s, cy+sin(a-2.2)*s);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha=(1-u)*.7; ctx.lineWidth=1.6; ctx.beginPath(); ctx.ellipse(x,y,R*.85,R*.6,0,0,TAU); ctx.stroke();
  ctx.restore();
}
function dust(ctx,cam,g,u,sc,big=1){
  if(u<0||u>1) return;
  ctx.save(); ctx.fillStyle="#d8cdaa";
  for(let i=0;i<7;i++){
    const a=i*TAU/7+.4, r=(3+13*EASE.o(u))*sc*big*(.8+.4*hash(i+5));
    const p=proj(cam,[g[0]+cos(a)*r, (1+6*u*hash(i+9))*sc*big, g[2]+sin(a)*r*.7]);
    ctx.globalAlpha=(1-u)*.55; diamond(ctx,p[0],p[1],(3.2*(1-u)+.8)*sc*big*cam.s,1.3);
  }
  ctx.restore();
}
function shock(ctx,cam,g,u,side,sc){
  if(u<0||u>1) return;
  const R=(5+30*EASE.o(u))*sc, w=(2.6*(1-u)+.8)*sc;
  ctx.save(); ctx.globalAlpha=(1-u)*.9; ctx.fillStyle="#efe2b8";
  for(let i=0;i<14;i++){
    const a=i*TAU/14, at=(r,da)=>proj(cam,[g[0]+cos(a+da)*r,.3,g[2]+sin(a+da)*r]);
    const p0=at(R+w,0), p1=at(R-w,.13), p2=at(R-w,-.13);
    ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.lineTo(...p2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function runes(ctx,cam,g,R,spin,a,side){
  if(a<=0) return;
  const col=TEAM[side].edge, at=(an,r)=>proj(cam,[g[0]+cos(an)*r,.35,g[2]+sin(an)*r]);
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.globalAlpha=a*.8; ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=1.4;
  ctx.beginPath(); for(let i=0;i<=6;i++){ const p=at(spin+i*TAU/6,R); i?ctx.lineTo(...p):ctx.moveTo(...p); } ctx.stroke();
  ctx.beginPath(); for(let i=0;i<=3;i++){ const p=at(-spin*1.4+i*TAU/3,R*.62); i?ctx.lineTo(...p):ctx.moveTo(...p); } ctx.stroke();
  for(let i=0;i<6;i++){
    const an=-spin*1.4+i*TAU/6+PI/6, p=at(an,R*.84), q=at(an+.12,R*.72), s=at(an-.12,R*.72);
    ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.lineTo(...s); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function motes(ctx,cam,g,u,side,sc){
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=TEAM[side].edge;
  for(let i=0;i<10;i++){
    const life=clamp((u-hash(i+3)*.35)/.65);
    if(life<=0||life>=1) continue;
    const a=hash(i+1)*TAU, r=(5+20*hash(i+2))*sc;
    const p=proj(cam,[g[0]+cos(a)*r,(3+38*EASE.o(life))*sc,g[2]+sin(a)*r*.7]);
    ctx.globalAlpha=(1-life)*.85; diamond(ctx,p[0],p[1],(1.5*(1-life)+.5)*sc*cam.s,.6);
  }
  ctx.restore();
}
function sparks(ctx,cam,g,u,sc){
  if(u<0||u>1) return;
  ctx.save(); ctx.strokeStyle="#ffe3a0"; ctx.lineWidth=1.3; ctx.globalAlpha=1-u;
  for(let i=0;i<7;i++){
    const a=-PI*.95+i*PI*.9/6, r0=(1.5+7*u)*sc, r1=r0+(3.5*(1-u)+1)*sc;
    const p=proj(cam,[g[0]+cos(a)*r0,g[1]-sin(a)*r0,g[2]]), q=proj(cam,[g[0]+cos(a)*r1,g[1]-sin(a)*r1,g[2]]);
    ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke();
  }
  ctx.restore();
}
function slashTrail(ctx,cam,side,t,place){
  if(t<.33||t>.72) return;
  const strip=[];
  for(let k=0;k<8;k++){
    const tk=t-k*.016; if(tk<.34) break;
    const M=mul(skeleton(legs(sample(CLIP.warrior.attack,tk)),place).haR,GRIP);
    strip.push([proj(cam,xf(M,[0,25.5,0])), proj(cam,xf(M,[0,10,0]))]);
  }
  if(strip.length<2) return;
  const fade=t<.44?1:1-seq(t,.44,.72);
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=TEAM[side].edge;
  for(let k=0;k<strip.length-1;k++){
    ctx.globalAlpha=fade*.6*(1-k/strip.length);
    ctx.beginPath(); ctx.moveTo(...strip[k][0]); ctx.lineTo(...strip[k+1][0]); ctx.lineTo(...strip[k+1][1]); ctx.lineTo(...strip[k][1]); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function arrowObj(pos,dir,sc,side){
  return {items:arrowItems(pos,dir,sc), side, flip:false, seed:3, root:pos, fx:{glow:0,flash:0,stone:0,crumble:0}};
}

/* 一支远征队：英雄 + 随队小兵 + 本动作需要的道具和特效 */
function scene(kind, side, action, t, o){
  const objs=[], ground=[], over=[], info={progress:-1, done:-1};
  const sgn=o.mirror?-1:1, S=o.scale, place=placeMatrix(o.x,o.z,o.yaw,S,o.mirror);
  const lead=.45, ht=action==="death"?t-lead:t;
  const p = action==="death"&&ht<0 ? poseAt(kind,"idle",t) : poseAt(kind,action,ht);
  const hit=ATTACK[kind].hit, since=action==="attack"&&kind==="ranger"&&t>=hit ? t-hit : null;
  const hero=unit(kind, side, p, place, {seed:11, since});
  hero.unit=true; objs.push(hero);
  o.soldiers.forEach(([dx,dz],i)=>{
    let st=t, act=action;
    if(action==="idle") st=t+i*.61;
    else if(action==="walk") st=t+.03*i;
    else if(action==="attack") st=max(0,t-.08*(i+1));
    else if(action==="death"){ st=t-lead+.3-.09*i; if(st<0){ act="idle"; st=t+i*.61; } }
    const turn = act==="death" ? [-2.2,.9,-.6,2.6][i]*EASE.io(seq(st,0,.45)) : 0;   // 各自倒向不同方向
    const s=unit("soldier", side, poseAt("soldier",act,st), placeMatrix(o.x+dx*sgn*S, o.z+dz*S, o.yaw+turn, S*.62, o.mirror), {seed:23+i*17});
    s.unit=true; objs.push(s);
  });
  const at=v=>xf(place,v);
  if(kind==="mage" && (action!=="death"||ht<DEATH.release))
    over.push((ctx,cam)=>glowSprite(ctx,cam,gripPoint(hero.W,"R",35.5),(7+7*(p.glow||0))*S,side,.25+.35*clamp(p.glow||0)));

  if(action==="attack"){
    const tau=t-hit;
    if(kind==="warrior") over.push((ctx,cam)=>slashTrail(ctx,cam,side,t,place));
    if(kind==="mage" && tau>=0 && tau<.9){
      const M=mul(skeleton(legs(sample(CLIP.mage.attack,hit)),place).haR,GRIP), start=xf(M,[0,35.5,0]);
      let d=norm(xd(M,[0,1,0])); d=norm([d[0],d[1]*.2,d[2]]);
      const fl=.34, reach=60*S;
      if(tau<fl){
        const u=tau/fl, pos=[0,1,2].map(i=>start[i]+d[i]*reach*u+(i===1?sin(PI*u)*5*S:0));
        objs.push(propObj([{v:CRYSTAL.v,f:CRYSTAL.f,mat:"crystal"}], mul(trs(pos),trs(null,[0,t*16,.5],S)), side, 7, {glow:1.5}));
        over.push((ctx,cam)=>{
          glowSprite(ctx,cam,pos,12*S,side,.9);
          ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=TEAM[side].edge;
          for(let k=1;k<5;k++){ const q=proj(cam,pos.map((c,i)=>c-d[i]*k*5*S)); ctx.globalAlpha=.5-k*.1; diamond(ctx,q[0],q[1],(3-k*.5)*S*cam.s,.6); }
          ctx.restore();
        });
      } else {
        const end=start.map((c,i)=>c+d[i]*reach);
        over.push((ctx,cam)=>burst(ctx,cam,end,(tau-fl)/.45,side,S));
      }
    }
    if(kind==="ranger" && tau>=0 && tau<.5){
      const W=skeleton(legs(sample(CLIP.ranger.attack,hit)),place), tail=gripPoint(W,"R",0), grip=gripPoint(W,"L",0);
      const d0=norm(grip.map((c,i)=>c-tail[i])), d=norm([d0[0],d0[1]-.4*tau,d0[2]]), dist=340*S*tau;
      const pos=tail.map((c,i)=>c+d[i]*dist);
      objs.push(arrowObj(pos,d,S,side));
      over.push((ctx,cam)=>{
        const a=proj(cam,pos.map((c,i)=>c-d[i]*min(dist,60*S))), b=proj(cam,pos);
        const g=ctx.createLinearGradient(...a,...b); g.addColorStop(0,"rgba(232,220,192,0)"); g.addColorStop(1,"rgba(232,220,192,.5)");
        ctx.save(); ctx.strokeStyle=g; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.restore();
      });
    }
    if(kind==="artisan" && tau>=0 && tau<.75){
      const head=gripPoint(skeleton(legs(sample(CLIP.artisan.attack,hit)),place),"R",15.1), g=[head[0],0,head[2]];
      ground.push((ctx,cam)=>shock(ctx,cam,g,tau/.55,side,S));
      for(let i=0;i<8;i++){
        const a=hash(i*13+1)*TAU, sp=(14+22*hash(i*7+2))*S, up=(40+30*hash(i*5+3))*S, tt=min(tau,.62);
        const y=up*tt-130*S*tt*tt; if(y<-2*S) continue;
        const pos=[g[0]+cos(a)*sp*tt, max(0,y)+.9*S, g[2]+sin(a)*sp*tt*.8];
        objs.push(propObj([{v:CHIP.v,f:CHIP.f,mat:i%3?"stone":"felt"}], mul(trs(pos),trs(null,[tt*9+i,tt*7,i],S*(.7+.6*hash(i)))), side, 40+i));
      }
      over.push((ctx,cam)=>dust(ctx,cam,g,tau/.7,S,1.3));
    }
  }

  if(action==="capture"){
    info.progress=p.progress; info.done=t>=CAP.end?t-CAP.end:-1;
    const grow=EASE.b(seq(t,.3,.62)), base=[o.x+24*sgn*S,0,o.z+5*S];
    if(grow>0) objs.push(bannerObj(mul(trs(base),trs(null,null,S)), side, p.progress, t, max(.03,grow)));
    over.push((ctx,cam)=>dust(ctx,cam,base,span(t,.55,1.15),S));
    if(kind==="warrior") over.push((ctx,cam)=>dust(ctx,cam,gripPoint(hero.W,"R",-24).map((c,i)=>i===1?0:c),span(t,.58,1.1),S,.8));
    if(kind==="mage"){
      const g=at([0,0,0]), a=seq(t,.58,.9)*(1-seq(t,5.3,6.2));
      ground.push((ctx,cam)=>runes(ctx,cam,g,17*S,t*.7,a,side));
    }
    if(kind==="artisan"){
      const gr=seq(t,.42,.6);
      if(gr>0){
        const pos=at([0,(stakeTop(t)-14),15]);
        objs.push(propObj(STAKE, mul(trs(pos), trs(null,[0,o.yaw,0],[S,S*gr,S])), side, 9));
        const hits=stakeHits(t), last=.6+(hits-1+HAMMER.hitAt)*HAMMER.period;
        if(hits>0 && t<CAP.end+.3){
          const tip=at([0,stakeTop(t),15]);
          over.push((ctx,cam)=>sparks(ctx,cam,tip,(t-last)/.22,S));
        }
      }
    }
    if(info.done>=0){ const g=at([0,0,0]); over.push((ctx,cam)=>motes(ctx,cam,g,info.done/1.8,side,S)); }
  }

  if(action==="death" && ht>0){
    const hipsG=[hero.W.hips[3],0,hero.W.hips[11]];
    over.push((ctx,cam)=>dust(ctx,cam,hipsG,span(ht,1.15,1.75),S,1.2));
  }
  return {objs, ground, over, info, place};
}

/* ================================================================
   9. 底座与实机地块
   ================================================================ */
const HEXV = [...Array(6)].map((_,i)=>{ const a=-PI/2+i*PI/3; return [cos(a),sin(a)]; });
function perimeter(ctx,pts,u){
  const L=pts.length; let left=u*L;
  ctx.beginPath(); ctx.moveTo(...pts[0]);
  for(let i=0;i<L&&left>0;i++){
    const a=pts[i], b=pts[(i+1)%L], k=min(1,left);
    ctx.lineTo(a[0]+(b[0]-a[0])*k, a[1]+(b[1]-a[1])*k); left-=1;
  }
  ctx.stroke();
}
function captureMarks(ctx, top, side, info){
  const T=TEAM[side];
  if(info.progress>0){
    ctx.save(); ctx.lineCap="round"; ctx.lineJoin="round";
    ctx.strokeStyle="rgba(10,20,20,.55)"; ctx.lineWidth=5; perimeter(ctx,top,1);
    ctx.strokeStyle=T.edge; ctx.lineWidth=3; perimeter(ctx,top,info.progress);
    ctx.restore();
  }
  if(info.done>=0){
    const f=max(0,1-info.done/.9);
    ctx.save(); ctx.beginPath(); tracePoly(ctx,top);
    ctx.fillStyle=rgba(T.wash,.16+.4*f); ctx.fill();
    ctx.globalAlpha=f; ctx.strokeStyle="#fff5cb"; ctx.lineWidth=2+5*f; ctx.stroke();
    ctx.restore();
  }
}
function pedestal(ctx, cam, side, info){
  const R=34, H=6, P=HEXV.map(([c,s])=>[R*c,0,R*s]);
  const earth=hex2rgb("#57573f"), grassL=hex2rgb("#a9b083"), grassM=hex2rgb("#86946d");
  for(let i=0;i<6;i++){
    const a=P[i], b=P[(i+1)%6], n=norm([(a[0]+b[0])/2,0,(a[2]+b[2])/2]);
    if(n[2]<=0) continue;
    const k=dot(n,LIGHT)*.5+.5, c=mix3(mix3(earth,SHADOW,.45),earth,k);
    ctx.beginPath(); tracePoly(ctx,[a,b,[b[0],-H,b[2]],[a[0],-H,a[2]]].map(p=>proj(cam,p)));
    ctx.fillStyle="rgb("+c.map(v=>v|0)+")"; ctx.fill();
  }
  const top=P.map(p=>proj(cam,p)), c0=proj(cam,[0,0,0]);
  for(let i=0;i<6;i++){
    const c=mix3(grassL,grassM,.25+.5*hash(i+4)+(i>2?.15:0));
    ctx.beginPath(); tracePoly(ctx,[c0,top[i],top[(i+1)%6]]);
    ctx.fillStyle=ctx.strokeStyle="rgb("+c.map(v=>v|0)+")"; ctx.lineWidth=.8; ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle="rgba(240,232,190,.25)"; ctx.lineWidth=1; ctx.beginPath(); tracePoly(ctx,top); ctx.stroke();
  captureMarks(ctx, top, side, info);
}
function shadows(ctx,cam,objs,ratio){
  for(const ob of objs){
    if(!ob.unit) continue;
    const W=ob.W, s=hypot(W.root[1],W.root[5],W.root[9]), g=proj(cam,[W.hips[3],0,W.hips[11]]);
    const a=.38*(1-(ob.fx.crumble||0));
    ctx.fillStyle="rgba(8,16,14,"+a+")"; ctx.beginPath();
    ctx.ellipse(g[0],g[1],11*s*cam.s,11*s*cam.s*(ratio??cam.sp)*1.1,0,0,TAU); ctx.fill();
  }
}
function drawScene(ctx,cam,sc,outline,seam,ratio){
  sc.ground.forEach(f=>f(ctx,cam));
  shadows(ctx,cam,sc.objs,ratio);
  sc.objs.sort((a,b)=>depthOf(cam,a.root)-depthOf(cam,b.root)).forEach(ob=>paintObject(ctx,ob,cam,outline,seam));
  sc.over.forEach(f=>f(ctx,cam));
}

/* ================================================================
   11. 地图接入。
       单位本体按（职业、阵营、朝向、动作帧、缩放档）渲染成精灵缓存复用；
       刀光、箭矢、冲击波、旗幡、界桩等随时间变化的部分每帧直接绘制。
       所有输入都是只读的对局状态，绘制不改动规则数据。
   ================================================================ */
const PITCH = .38, YAW = .62;
const MAP_K = .5;             // 模型单位 → 地图单位：英雄约 30 个地图单位高
const SOLDIER_K = .62;        // 随队小兵相对英雄的体量
const SPRITES = new Map(), SPRITE_LIMIT = 320;
const clipLength = kind=>ATTACK[kind].keys.at(-1)[0];
const quant = (t,fps)=>Math.round(t*fps)/fps;
const deviceScale = ctx=>{ const m=ctx.getTransform(); return hypot(m.a,m.b)||1; };
const outlineFor = px=>clamp(px*.5,.9,2);

function spriteOf(key, build){
  let s=SPRITES.get(key);
  if(s){ SPRITES.delete(key); SPRITES.set(key,s); return s; }
  s=build(); SPRITES.set(key,s);
  if(SPRITES.size>SPRITE_LIMIT) SPRITES.delete(SPRITES.keys().next().value);
  return s;
}
/* 把一个单位画进紧贴包围盒的离屏画布，记录根节点（脚下）在画布中的偏移 */
function bakeSprite(obj, px){
  const faces=facesOf(obj, camera(0,0,px,PITCH)).sort((a,b)=>a.d-b.d);
  let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
  for(const f of faces) for(const [x,y] of (f.pts||f.line)){
    if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; if(y>y1) y1=y;
  }
  const out=outlineFor(px), pad=Math.ceil(out)+2, c=document.createElement("canvas");
  if(!faces.length){ x0=y0=x1=y1=0; }
  c.width=max(1,Math.ceil(x1-x0)+pad*2); c.height=max(1,Math.ceil(y1-y0)+pad*2);
  const g=c.getContext("2d"); g.translate(pad-x0,pad-y0);
  paintFaces(g, faces, out, .6);
  return {c, ox:x0-pad, oy:y0-pad};
}

/* 导演：把地图状态翻译成“动作 + 片段时间”。片段时间按帧率量化，精灵才能复用。
   交战每 1 秒结算一次，所以攻击压缩为 1 秒一轮，命中帧对准结算时刻。 */
function beatOf(kind, o, i=-1){
  const soldier=i>=0;
  if(o.reduced) return {action:"idle", t:0};
  if(o.strikeAge!=null){
    const len=clipLength(kind), hit=ATTACK[kind].hit/len;
    let ph=o.strikeAge-(soldier?.08*(i+1):0)+hit;
    if(o.engaged) ph=((ph%1)+1)%1;
    if(ph>=0 && ph<1) return {action:"attack", t:quant(ph*len,20), c:ph*len, phase:ph, hit};
  }
  if(o.moving) return {action:"walk", t:quant(((o.time+(soldier?.03*i:0))%WALK+WALK)%WALK,15)};
  if(o.capture!=null){
    const age=o.captureAge??Infinity;
    if(age<1.1) return {action:"capture", t:quant(age,15), age};
    const loop=soldier?0:{mage:1.1, ranger:2.6, artisan:HAMMER.period}[kind];
    return {action:"capture", t:loop?1.1+quant((age-1.1)%loop, kind==="ranger"?8:15):3, age};
  }
  if(o.cheerAge!=null && o.cheerAge>=0 && o.cheerAge<1.5) return {action:"capture", t:CAP.end+quant(o.cheerAge,15), cheer:o.cheerAge};
  return {action:"idle", t:quant(((o.time+(soldier?i*.61:0))%2.8+2.8)%2.8,10)};
}
function unitSprite(kind, side, mirror, beat, pxB, extra){
  const key=[kind,side,mirror?1:0,beat.action,beat.t.toFixed(3),pxB.toFixed(3),extra.stake??""].join("|");
  return spriteOf(key, ()=>{
    const pose=poseAt(kind, beat.action, beat.t, extra);
    const place=placeMatrix(0,0,YAW,kind==="soldier"?MAP_K*SOLDIER_K:MAP_K,mirror);
    const since=kind==="ranger"&&beat.action==="attack"&&beat.t>=ATTACK.ranger.hit ? beat.t-ATTACK.ranger.hit : null;
    return bakeSprite(unit(kind, side, pose, place, {seed:kind==="soldier"?23:11, since}), pxB);
  });
}

function mapArrow(ctx, from, to, u){
  const lift=sin(PI*u)*8, x=lerp(from[0],to[0],u), y=lerp(from[1],to[1],u)-lift;
  const a=atan2(to[1]-from[1]-8*PI*cos(PI*u), to[0]-from[0]);
  ctx.save(); ctx.translate(x,y); ctx.rotate(a);
  ctx.strokeStyle="rgba(232,220,192,.45)"; ctx.lineWidth=.8;
  ctx.beginPath(); ctx.moveTo(-16,0); ctx.lineTo(-5,0); ctx.stroke();
  ctx.strokeStyle="#8a6748"; ctx.lineWidth=1.1; ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(4,0); ctx.stroke();
  ctx.fillStyle="#c9d6d0"; ctx.beginPath(); ctx.moveTo(6.5,0); ctx.lineTo(3.5,-1.6); ctx.lineTo(3.5,1.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle="#e8dcc0"; ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(-8.5,-1.8); ctx.lineTo(-7.5,0); ctx.lineTo(-8.5,1.8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/* 英雄相关的特效与道具：地面层先画，其余在单位之后叠加 */
function heroFx(ctx, cam, kind, o, beat, place, extra, ground, over){
  const side=o.side, S=MAP_K, sgn=o.facing<0?-1:1;
  const pose=poseAt(kind, beat.action, beat.t, extra), W=skeleton(pose, place);
  if(kind==="mage") over.push(()=>glowSprite(ctx,cam,gripPoint(W,"R",35.5),(7+7*(pose.glow||0))*S,side,.25+.35*clamp(pose.glow||0)));
  if(beat.action==="attack"){
    const tau=beat.phase-beat.hit;
    if(kind==="warrior") over.push(()=>slashTrail(ctx,cam,side,beat.c,place));
    if(kind==="ranger" && tau>=0 && tau<.32){
      const Wr=skeleton(legs(sample(CLIP.ranger.attack,ATTACK.ranger.hit)),place), from=proj(cam,gripPoint(Wr,"L",0));
      const to=o.target ? [o.target.x,o.target.y-7] : [from[0]+44*sgn,from[1]+2];
      over.push(()=>mapArrow(ctx,from,to,tau/.32));
    }
    if(kind==="artisan" && tau>=0 && tau<.6){
      const head=gripPoint(skeleton(legs(sample(CLIP.artisan.attack,ATTACK.artisan.hit)),place),"R",15.1), g=[head[0],0,head[2]];
      ground.push(()=>shock(ctx,cam,g,tau/.42,side,S));
      over.push(()=>{
        for(let i=0;i<6;i++){
          const a=hash(i*13+1)*TAU, sp=(14+20*hash(i*7+2))*S, up=(40+30*hash(i*5+3))*S, tt=min(tau,.5);
          const y=up*tt-130*S*tt*tt; if(y<-2*S) continue;
          const pos=[g[0]+cos(a)*sp*tt, max(0,y)+.9*S, g[2]+sin(a)*sp*tt*.8];
          paintObject(ctx, propObj([{v:CHIP.v,f:CHIP.f,mat:i%3?"stone":"felt"}], mul(trs(pos),trs(null,[tt*9+i,tt*7,i],S*(.7+.6*hash(i)))), side, 40+i), cam, o.outline, o.seam);
        }
        dust(ctx,cam,g,tau/.6,S,1.3);
      });
    }
  }
  if(beat.action==="capture" && beat.cheer==null){
    const prog=clamp(o.capture??1), age=beat.age??Infinity, grow=EASE.b(seq(age,.3,.62));
    const base=[20*sgn*S,0,4*S];
    if(grow>0) over.push(()=>paintObject(ctx, bannerObj(mul(trs(base),trs(null,null,S*.8)), side, prog, o.time, max(.03,grow)), cam, o.outline, o.seam));
    over.push(()=>dust(ctx,cam,base,span(age,.55,1.15),S));
    if(kind==="warrior") over.push(()=>dust(ctx,cam,gripPoint(W,"R",-24).map((c,i)=>i===1?0:c),span(age,.58,1.1),S,.8));
    if(kind==="mage") ground.push(()=>runes(ctx,cam,[0,0,0],17*S,o.time*.7,seq(age,.58,.9),side));
    if(kind==="artisan"){
      const gr=seq(age,.42,.6);
      if(gr>0){
        const top=extra.stake??14, pos=xf(place,[0,top-14,15]);
        over.push(()=>paintObject(ctx, propObj(STAKE, mul(trs(pos), trs(null,[0,YAW,0],[S,S*gr,S])), side, 9), cam, o.outline, o.seam));
        if(age>=1.1){
          const x=(age-1.1)%HAMMER.period, since=((x-(HAMMER.hitAt*HAMMER.period-.5))%HAMMER.period+HAMMER.period)%HAMMER.period;
          const tip=xf(place,[0,top,15]);
          over.push(()=>sparks(ctx,cam,tip,since/.22,S));
        }
      }
    }
  }
  if(beat.cheer!=null) over.push(()=>motes(ctx,cam,[0,0,0],beat.cheer/1.5,side,S));
}

/* 地图主入口：在当前坐标原点（队伍脚下）画出英雄与随队小兵。
   o = {type, side, count, facing, moving, time, strikeAge, engaged, capture, captureAge, cheerAge, target, reduced} */
function squad(ctx, o){
  const px=deviceScale(ctx), pxB=2**(Math.round(Math.log2(px)*4)/4);
  const mirror=o.facing<0, sgn=mirror?-1:1, cam=camera(0,0,1,PITCH), kind=o.type;
  const opts={...o, outline:outlineFor(px)/px, seam:.6/px};
  const extra=kind==="artisan"&&o.capture!=null ? {stake:14-1.45*Math.floor(clamp(o.capture)*6)} : {};
  const units=[];
  for(let i=0;i<min(4,o.count);i++){
    const [dx,dz]=FORMATION[i];
    units.push({kind:"soldier", x:dx*sgn*MAP_K, z:dz*MAP_K, k:SOLDIER_K, beat:beatOf("soldier",o,i)});
  }
  const ground=[], over=[];
  if(kind){
    const beat=beatOf(kind,o);
    units.push({kind, x:0, z:0, k:1, beat});
    if(!o.reduced) heroFx(ctx, cam, kind, opts, beat, placeMatrix(0,0,YAW,MAP_K,mirror), extra, ground, over);
  }
  units.sort((a,b)=>a.z-b.z);
  ground.forEach(f=>f());
  ctx.fillStyle="rgba(8,16,14,.32)";
  for(const u of units){ ctx.beginPath(); ctx.ellipse(u.x,u.z*cam.sp,6*u.k,6*u.k*cam.sp*1.2,0,0,TAU); ctx.fill(); }
  for(const u of units){
    const s=unitSprite(u.kind, o.side, mirror, u.beat, pxB, u.kind===kind?extra:{});
    ctx.drawImage(s.c, u.x+s.ox/pxB, u.z*cam.sp+s.oy/pxB, s.c.width/pxB, s.c.height/pxB);
  }
  over.forEach(f=>f());
}

/* 阵亡英雄：对局只保留 1.2 秒，动作按比例压缩——受击、跪倒、侧卧、兵器落地，再石化碎裂 */
function fallen(ctx, o){
  const px=deviceScale(ctx), cam=camera(0,0,1,PITCH), place=placeMatrix(0,0,YAW,MAP_K,o.facing<0);
  const age=max(0,o.age), ct=o.reduced ? 1.46 : min(1.46, age/.55*1.46);
  const p=legs(sample(CLIP[o.type].death, ct));
  if(!o.reduced){
    p.flash=max(0,1-age/.1);
    p.stone=clamp((age-.5)/.2);
    p.crumble=clamp((age-.62)/.55);
    p.drop=ct>DEATH.release ? (ct-DEATH.release)*1.4 : -1;
  }
  ctx.save();
  if(o.reduced) ctx.globalAlpha=1-clamp(age/1.2);
  const obj=unit(o.type, o.side, p, place, {seed:11});
  paintObject(ctx, obj, cam, outlineFor(px)/px, .6/px);
  if(!o.reduced) dust(ctx,cam,[obj.W.hips[3],0,obj.W.hips[11]],span(age,.45,.95),MAP_K,1.2);
  ctx.restore();
}

/* 法师远程法术：晶石飞弹沿弹道飞行，末段碎成三角光片。from/to 为地图坐标 */
function bolt(ctx, from, to, u, side){
  if(u<0||u>1) return;
  const px=deviceScale(ctx), cam=camera(0,0,1,PITCH), w=(x,y)=>[x,0,y/cam.sp];
  if(u<.8){
    const v=u/.8, x=lerp(from.x,to.x,v), y=lerp(from.y,to.y,v)-sin(PI*v)*10;
    ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.fillStyle=TEAM[side].edge;
    for(let k=1;k<5;k++){
      const b=max(0,v-k*.05), q=[lerp(from.x,to.x,b), lerp(from.y,to.y,b)-sin(PI*b)*10];
      ctx.globalAlpha=.45-k*.09; diamond(ctx,q[0],q[1],2.4-k*.4,.6);
    }
    ctx.restore();
    glowSprite(ctx,cam,w(x,y),9*MAP_K,side,.85);
    paintObject(ctx, propObj([{v:CRYSTAL.v,f:CRYSTAL.f,mat:"crystal"}], mul(trs(w(x,y)),trs(null,[0,u*14,.5],MAP_K*.9)), side, 7, {glow:1.5}), cam, outlineFor(px)/px, .6/px);
  } else burst(ctx,cam,w(to.x,to.y),(u-.8)/.2,side,MAP_K);
}

/* 界面肖像：同一套模型的半身像，背景沿用原肖像的圆底 */
const PORTRAITS=new Map(), HEADGEAR={warrior:18, mage:30, ranger:17, artisan:14};
function portrait(type){
  if(!PORTRAITS.has(type)){
    const c=document.createElement("canvas"); c.width=c.height=160;
    const g=c.getContext("2d");
    g.fillStyle="#193b3c"; g.fillRect(0,0,160,160);
    g.fillStyle="#365b54"; g.beginPath(); g.arc(80,80,66,0,TAU); g.fill();
    g.strokeStyle="#86a58a"; g.lineWidth=1; g.stroke();
    const pose=poseAt(type,"idle",.7), place=placeMatrix(0,0,.42,1,false), obj=unit(type,"player",pose,place,{seed:11});
    const head=xf(obj.W.head,[0,6,0]), top=head[1]-6+HEADGEAR[type], low=head[1]-17;
    const s=min(4.3,120/(top-low)), base=camera(0,0,s,.22), [hx]=proj(base,head), [,ty]=proj(base,[head[0],top,head[2]]);
    paintObject(g, obj, camera(80-hx,18-ty,s,.22), 2.2, .7);
    PORTRAITS.set(type,c);
  }
  const copy=PORTRAITS.get(type).cloneNode();
  copy.getContext("2d").drawImage(PORTRAITS.get(type),0,0);
  copy.className="hero-portrait"; copy.setAttribute("aria-hidden","true");
  return copy;
}

/* 旧接口保留：palettes 供地图其他元素取色，roles 的阵名用于界面副标题 */
const palettes={
  player:{dark:"#1a4748",cloth:"#30736d",fold:"#68a496",edge:"#a4d0b3"},
  enemy:{dark:"#582e32",cloth:"#99554c",fold:"#be7c67",edge:"#e3ab84"}
};
const roles={warrior:{name:"盾墙"},mage:{name:"环阵"},ranger:{name:"箭阵"},artisan:{name:"方阵"}};

root.HeroArt={palettes, roles, portrait, squad, fallen, bolt,
  lab:{TEAM, BASE, WALK, CAP, ATTACK_PERIOD, FORMATION, HEXV, camera, scene, pedestal, drawScene, captureMarks, tracePoly, rgba}};
})(globalThis);
