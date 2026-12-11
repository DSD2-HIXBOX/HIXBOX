// Original lobby dispatches mission-select. Only this branch's own scenario is wired.
window.addEventListener('mission-select',event=>{
 if(event.detail?.id!=='earthquake')return;
 const url=new URL('../index.html',import.meta.url);url.searchParams.set('experience','earthquake');location.assign(url.href);
});
