(() => {
  const explorer=document.querySelector('.sector-explorer');
  if(!explorer)return;
  const panels=[...explorer.querySelectorAll('.sector')];
  const picker=explorer.querySelector('.sector-picker');
  const rail=document.createElement('div');
  rail.className='sector-panel-tabs';
  rail.setAttribute('role','tablist');
  rail.setAttribute('aria-label','Industries');
  rail.setAttribute('aria-orientation','vertical');
  const mobile=document.createElement('div');
  mobile.className='mobile-picker';
  const select=document.createElement('select');
  select.id='sector-choice';
  const label=document.createElement('label');
  label.htmlFor=select.id;
  label.textContent='Industry';
  mobile.append(label,select);

  const small=matchMedia('(max-width:759px)');
  let active=0;
  const views=panels.map(panel=>{
    const image=panel.querySelector('.viewport img');
    const frame=panel.querySelector('.viewport');
    const controls=panel.querySelector('.detail-controls');
    const buttons=[...controls.querySelectorAll('button')];
    let selected=0;
    function fit(animate){
      image.classList.toggle('is-focusing',animate);
      const choice=buttons[selected];
      const w=frame.clientWidth,h=frame.clientHeight;
      if(!w||!h)return;
      const iw=image.naturalWidth||Number(image.getAttribute('width'));
      const ih=image.naturalHeight||Number(image.getAttribute('height'));
      const cover=Math.max(w/iw,h/ih);
      const width=iw*cover,height=ih*cover;
      const z=selected?Number(choice.dataset.zoom):1;
      const aimX=selected?Number(choice.dataset.x):.5;
      const aimY=selected?Number(choice.dataset.y):.5;
      const offset=(box,extent,aim)=>Math.max(box-extent*z,Math.min(0,box/2-extent*z*aim));
      image.style.width=width+'px';image.style.height=height+'px';
      image.style.transform='translate('+offset(w,width,aimX)+'px,'+offset(h,height,aimY)+'px) scale('+z+')';
    }
    function showDetail(i,animate=true){
      selected=i;
      buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
      fit(animate);
    }
    buttons.forEach((b,i)=>b.addEventListener('click',()=>showDetail(i)));
    image.addEventListener('load',()=>fit(false));
    controls.hidden=false;
    const title=panel.querySelector('h2').textContent;
    const option=new Option(title,panel.id);
    select.add(option);
    const tab=document.createElement('button');
    tab.type='button';tab.className='sector-tab';tab.id='tab-'+panel.id;
    tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);
    const thumb=document.createElement('img');
    thumb.src='img/sector-thumbs/'+panel.id+'.webp';thumb.width=62;thumb.height=42;thumb.alt='';
    tab.append(thumb,document.createTextNode(title));rail.append(tab);
    return {panel,tab,frame,fit,showDetail};
  });
  function show(i,user=false){
    active=i;
    views.forEach(({panel,tab,showDetail},j)=>{
      const current=i===j;
      tab.setAttribute('aria-selected',String(current));tab.tabIndex=current?0:-1;
      panel.hidden=!current;
      panel.setAttribute('role',small.matches?'region':'tabpanel');
      panel.setAttribute('aria-labelledby',small.matches?'heading-'+panel.id:tab.id);
      panel.tabIndex=current?0:-1;
      panel.classList.toggle('is-entering',current&&user);
      if(current){panel.querySelector('.viewport img').loading='eager';showDetail(0,false)}
    });
    select.selectedIndex=i;
  }
  views.forEach(({tab},i)=>{
    tab.addEventListener('click',()=>show(i,true));
    tab.addEventListener('keydown',e=>{
      const next={ArrowDown:(i+1)%views.length,ArrowUp:(i+views.length-1)%views.length,Home:0,End:views.length-1}[e.key];
      if(next===undefined)return;
      e.preventDefault();views[next].tab.focus();show(next,true);
    });
  });
  select.addEventListener('change',()=>show(select.selectedIndex,true));
  function followHash(){const i=panels.findIndex(p=>'#'+p.id===location.hash);if(i>=0)show(i)}
  picker.append(rail,mobile);picker.hidden=false;
  explorer.classList.add('enhanced');
  show(0);followHash();
  window.addEventListener('hashchange',followHash);
  small.addEventListener('change',()=>show(active));
  if('ResizeObserver' in window){
    const observer=new ResizeObserver(()=>views[active].fit(false));
    views.forEach(v=>observer.observe(v.frame));
  }else{window.addEventListener('resize',()=>views[active].fit(false))}
})();
