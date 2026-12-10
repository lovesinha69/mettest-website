(() => {
  const section = document.querySelector('.lab');
  const chart = section.querySelector('.cycle-svg');
  const trace = chart.querySelector('#trace');
  const probe = chart.querySelector('#probe');
  const slider = section.querySelector('#cycle-range');
  const buttons = [...section.querySelectorAll('.phase')];
  const machine = section.querySelector('.machine');
  const basket = machine.querySelector('#basket');
  const trolley = machine.querySelector('#trolley');
  const cable = machine.querySelector('#cable');
  const hook = machine.querySelector('#hook');
  const lid = machine.querySelector('#pit-lid');
  const radiance = machine.querySelector('#radiance');
  const waterline = machine.querySelector('#surface');
  const phaseRead = section.querySelector('#phase-read');
  const actionRead = section.querySelector('#action-read');
  const tempRead = section.querySelector('#temperature');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const points = [...chart.querySelector('.cycle-base').getAttribute('d').matchAll(/[ML]([\d.]+),([\d.]+)/g)]
    .map(m => ({x:Number(m[1]), y:Number(m[2])}));
  if (points.length !== 8) return;
  let length = 0;
  points.forEach((p,i) => {
    if(i) length += Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y);
    p.distance=length;
  });
  const first = points[0].x, span = points.at(-1).x-first;
  const starts = [0,1,2,4,6].map(i=>(points[i].x-first)/span);
  const secondsPerCycle = 72;
  const pit = 161, tank = 432, air = 291, clear = 99, seated = 266;
  const keys = [];
  function pose(t,x,y,opening,attached,caption) {
    keys.push({t,x,y,opening,attached,caption});
  }
  // The curve's existing phase boundaries anchor the transfers. Coordinates
  // describe the top of the basket; it clears the floor before moving sideways.
  const soak=starts[1], quench=starts[2], temper=starts[3], cool=starts[4];
  pose(0,pit,clear,1,1,'Lowering the charge basket');
  pose(.050,pit,seated,1,1,'Releasing the hoist');
  pose(.075,pit,seated,1,0,'Closing the insulated lid');
  pose(.095,pit,seated,0,0,'Heating the charge');
  pose(soak,pit,seated,0,0,'Holding at temperature');
  pose(quench-.072,pit,seated,0,0,'Opening the lid');
  pose(quench-.060,pit,seated,1,0,'Picking up the basket');
  pose(quench-.048,pit,seated,1,1,'Lifting the hot charge');
  pose(quench-.032,pit,clear,1,1,'Transferring to the oil tank');
  pose(quench-.014,tank,clear,1,1,'Lowering to the oil surface');
  pose(quench,tank,165,1,1,'Lowering into oil');
  pose(quench+.030,tank,252,1,1,'Quenching the charge');
  pose(temper-.043,tank,252,1,1,'Lifting from the oil tank');
  pose(temper-.022,tank,clear,1,1,'Returning to the pit furnace');
  pose(temper,pit,clear,1,1,'Lowering for tempering');
  pose(temper+.030,pit,seated,1,1,'Releasing the hoist');
  pose(temper+.050,pit,seated,1,0,'Closing the insulated lid');
  pose(temper+.070,pit,seated,0,0,'Tempering the charge');
  pose(cool-.050,pit,seated,0,0,'Opening the lid');
  pose(cool-.034,pit,seated,1,0,'Picking up the basket');
  pose(cool-.020,pit,seated,1,1,'Lifting the tempered charge');
  pose(cool,pit,clear,1,1,'Moving clear of the pit');
  pose(cool+.024,air,clear,1,1,'Cooling in air');
  pose(.977,air,clear,1,1,'Moving to the loading position');
  pose(1,pit,clear,1,1,'Lowering the charge basket');
  const colors=[[87,93,94],[158,113,84],[224,111,56],[255,137,62]];
  const mix=(a,b,f)=>a+(b-a)*f;
  let position=0, frame=0, previous=null, visible=false, dragging=false;
  let lastText='', lastPhase=-1;
  function draw(t) {
    position=Math.max(0,Math.min(1,t));
    const x=first+span*position;
    let i=1;
    while(i<points.length-1 && x>points[i].x)i++;
    const a=points[i-1], b=points[i], f=(x-a.x)/(b.x-a.x);
    const y=mix(a.y,b.y,f);
    trace.style.strokeDasharray=mix(a.distance,b.distance,f)/length+' 1';
    probe.setAttribute('cx',x); probe.setAttribute('cy',y);
    const temp=Math.round((320-y)/.276/10)*10;
    const heat=Math.max(0,Math.min(3,temp/850*3)), low=Math.floor(heat);
    const rgb=colors[low].map((c,j)=>Math.round(mix(c,colors[Math.min(3,low+1)][j],heat-low)));
    machine.style.setProperty('--hot','rgb('+rgb.join(',')+')');
    machine.style.setProperty('--edge','rgb('+rgb.map(c=>Math.min(255,c+32)).join(',')+')');
    const phase=starts.findLastIndex(start=>position+1e-8>=start);
    if(phase!==lastPhase){
      phaseRead.textContent=buttons[phase].textContent;
      buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===phase)));
      lastPhase=phase;
    }
    let k=1;
    while(k<keys.length-1 && position>=keys[k].t)k++;
    const u=keys[k-1], v=keys[k], raw=(position-u.t)/(v.t-u.t);
    const ease=raw*raw*(3-2*raw);
    const bx=mix(u.x,v.x,ease), by=mix(u.y,v.y,ease);
    const oy=mix(56,by-29,mix(u.attached,v.attached,ease));
    basket.setAttribute('transform','translate('+bx+' '+by+')');
    trolley.setAttribute('transform','translate('+bx+' 0)');
    cable.setAttribute('d','M0 38V'+oy);
    hook.setAttribute('transform','translate(0 '+oy+')');
    lid.setAttribute('transform','translate(78 173) rotate('+(-85*mix(u.opening,v.opening,ease))+')');
    radiance.setAttribute('opacity',bx<225 && by>175 ? .24+.76*heat/3 : .16);
    const depth=bx===tank?Math.max(0,Math.min(1,(by+36-209)/45)):0;
    const ripple=2+depth*2*Math.sin(position*480);
    waterline.setAttribute('d','M358 209q18 '+(-ripple)+' 37 0t37 0t37 0t37 0');
    if(lastText!==u.caption){actionRead.textContent=u.caption;lastText=u.caption}
    const celsius='≈ '+temp+' °C';
    if(tempRead.textContent!==celsius)tempRead.textContent=celsius;
    if(!dragging) slider.value=Math.round(position*1000);
    slider.setAttribute('aria-valuetext',buttons[phase].textContent+', approximately '+temp+' degrees Celsius');
  }
  function tick(now){
    frame=0;
    if(previous!==null)draw((position+(now-previous)/(secondsPerCycle*1000))%1);
    previous=now;
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;previous=null;
    if(visible&&!document.hidden&&!reduced.matches&&!dragging)frame=requestAnimationFrame(tick);
  }
  buttons.forEach((button,i)=>button.addEventListener('click',()=>{
    draw(starts[i]);sync();
  }));
  slider.addEventListener('pointerdown',e=>{dragging=true;slider.setPointerCapture(e.pointerId);sync()});
  slider.addEventListener('lostpointercapture',()=>{dragging=false;sync()});
  slider.addEventListener('input',()=>{draw(Number(slider.value)/1000);previous=null});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  draw(reduced.matches?soak:0);
  section.classList.add('is-ready');
  section.querySelector('.cycle-console').hidden=false;
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(section.querySelector('.exhibit'));
    const rows=[...document.querySelectorAll('.workflow ol li')];
    const observer=new IntersectionObserver(entries=>{
      for(const e of entries)if(e.isIntersecting)rows.forEach(row=>row.classList.toggle('is-current',row===e.target));
    },{rootMargin:'-18% 0px -50% 0px'});
    rows.forEach(row=>observer.observe(row));
  }else{visible=true;sync()}
})();
