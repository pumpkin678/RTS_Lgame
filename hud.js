(() => {
  "use strict";
  const strokes = {
    play:"M8 5l11 7-11 7z", pause:"M8 5v14M16 5v14",
    restart:"M4 5v5h5 M4.5 10a8 8 0 1 1 .5 6",
    speed:"M3 5l8 7-8 7z M13 5l8 7-8 7z",
    tuning:"M4 7h7m4 0h5M4 17h2m4 0h10 M11 4v6M7 14v6",
    overview:"M4 19V9h4v10zm6 0V4h4v15zm6 0v-7h4v7z",
    orders:"M12 3l8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7z M8 12l4-4 4 4m-8 4 4-4 4 4",
    terrain:"M2 18l7-12 5 8 3-5 5 9z M6 12l3 1 2-3",
    out:"M5 12h14", in:"M5 12h14M12 5v14",
    fit:"M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
    split:"M12 21v-6L5 8V4m0 0v5m0-5h5m2 11 7-7V4m0 0h-5",
    recruit:"M3 19l9-14 9 14z M9 19l3-6 3 6",
    tower:"M7 20l1-10-3-3V4h3v3h3V4h2v3h3V4h3v3l-3 3 1 10z",
    upgrade:"M5 14l7-7 7 7m-14 5 7-7 7 7"
  };
  function mark(button, art, caption) {
    button.classList.add("orb");
    button.dataset.art=art;
    button.innerHTML='<i aria-hidden="true"><svg viewBox="0 0 24 24"><path/></svg></i><span></span>';
    button.querySelector("path").setAttribute("d",strokes[art]);
    button.querySelector("span").textContent=caption;
  }
  const controls={pause:"play",speed:"speed",restart:"restart","tuning-open":"tuning","open-overview":"overview","open-orders":"orders","terrain-open":"terrain","zoom-out":"out","zoom-fit":"fit","zoom-in":"in"};
  for(const [id,art] of Object.entries(controls)){
    const button=document.getElementById(id);
    mark(button,art,button.textContent);
  }
  function toggle(panelId){
    for(const id of ["overview","orders"]){
      const panel=document.getElementById(id);
      const open=id===panelId&&panel.hidden;
      panel.hidden=!open;
      document.getElementById("open-"+id).setAttribute("aria-expanded",String(open));
    }
  }
  for(const id of ["overview","orders"]) {
    document.getElementById("open-"+id).onclick=()=>toggle(id);
  }
  document.getElementById("map").addEventListener("pointerdown",()=>toggle(null));
  document.addEventListener("keydown",e=>{if(e.key==="Escape") toggle(null);});
  window.FrontierHUD={mark, close:()=>toggle(null)};
})();
