(()=>{
'use strict';
const dialog=document.getElementById('studio-dialog'), title=document.getElementById('studio-dialog-title'), message=document.getElementById('studio-dialog-message'), accept=document.getElementById('studio-dialog-accept');
const cancel=dialog.querySelector('.studio-dialog-secondary');
let pending=null, previousFocus=null;
function finish(result){if(!pending)return;const resolve=pending;pending=null;if(dialog.open)dialog.close();resolve(result);if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});}
accept.addEventListener('click',()=>finish(true));dialog.querySelectorAll('[data-dialog-cancel]').forEach(el=>el.addEventListener('click',()=>finish(false)));
dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});dialog.addEventListener('close',()=>{if(pending)finish(false);});
function open(t,m,yes,no,kind){if(pending)return Promise.resolve(false);previousFocus=document.activeElement;title.textContent=t;message.textContent=m;accept.textContent=yes;cancel.textContent=no||'Cancel';cancel.hidden=!no;dialog.dataset.kind=kind;return new Promise(resolve=>{pending=resolve;dialog.showModal();(no?cancel:accept).focus({preventScroll:true});});}
window.studioNotice=(t,m,yes='OK')=>open(t,m,yes,null,'notice');
window.studioConfirm=(t,m,yes='Continue',no='Cancel')=>open(t,m,yes,no,'confirm');
window.uiResetWorkspace=async()=>{if(await studioConfirm('Reset workspace?','All scanned records and current label settings will be cleared. Your selected color theme will be retained.','Yes, reset','Keep working'))location.reload();};
})();
