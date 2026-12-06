/* Isolated configuration adapter: existing rendering and export functions are reused. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const root = $('configuration-dialog'), trigger = $('configuration-trigger'), status = $('configuration-status');
const schema = {
  dimensions: {width:'dim-width',height:'dim-height',unit:'dim-unit',aspectLock:'aspect-lock'},
  margin:{enabled:'margin-enabled',uniform:'margin-lock-toggle',total:'margin-uni',top:'margin-top',right:'margin-right',bottom:'margin-bottom',left:'margin-left'},
  split:{cutLine:'cut-line-enabled',enabled:'twoup-toggle',axis:'split-axis',gap:'twoup-gap-slider',splitOdd:'twoup-odd-toggle',breakCaption:'break-caption-toggle'},
  qr:{enabled:'qr-enabled',size:'qr-size-slider',verticalPosition:'vpos-slider'},
  border:{enabled:'border-enabled',thickness:'border-width',radius:'border-radius',uniformInset:'inset-uniform-toggle',inset:'border-inset-uni',verticalInset:'border-inset-v',horizontalInset:'border-inset-h'},
  code:{enabled:'code-enabled',size:'code-size',gap:'gap-qr-code'}, caption:{enabled:'caption-enabled',size:'caption-size',gap:'gap-code-caption'},
  output:{format:'bulk-format',folderMode:'folder-mode-toggle',printMode:'print-mode'}
};
const themes = Array.from($('theme-selector').options,o=>o.value);
const clone = value => JSON.parse(JSON.stringify(value));
function capture(){
  const result={version:1};
  for(const [group,fields] of Object.entries(schema)){
    result[group]={};
    for(const [key,id] of Object.entries(fields)){
      const el=$(id); result[group][key]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?Number(el.value):el.value;
    }
  }
  result.qr.errorCorrection=qrErrorLevel;
  for(const target of ['code','caption']){
    const state=fontState[target];result[target].font=FONTS.find(f=>f.stack===state.stack)?.name||'Arial';
    for(const flag of ['bold','italic','underline'])result[target][flag]=state[flag];
  }
  result.appearance={theme:document.body.dataset.theme||'light',previewLayout:document.querySelector('.d-preview').classList.contains('list-mode')?'list':'grid',focusMode:document.querySelector('.d-body').classList.contains('focus-mode')};
  return result;
}
const builtIn=capture();
// Theme initialization in the original page runs at DOMContentLoaded. Remember
// whether a preference actually existed before that handler stores its default.
let savedTheme=null;try{savedTheme=localStorage.getItem('fe-theme');}catch{}
let defaults=clone(builtIn), source='Built-in defaults';
function isObject(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function normalize(raw,base=builtIn){
  if(!isObject(raw)||raw.version!==1)throw Error('Unsupported configuration. Select a version 1 QRPrint config.json file.');
  const out=clone(base);let recognized=0;
  for(const [group,fields] of Object.entries(out)){
    if(group==='version'||!Object.hasOwn(raw,group))continue;
    if(!isObject(raw[group]))throw Error(`${group} must be an object.`);
    for(const [key,old] of Object.entries(fields)){
      if(!Object.hasOwn(raw[group],key))continue;
      recognized++; const val=raw[group][key], label=`${group}.${key}`, id=schema[group]?.[key], el=id?$(id):null;
      if(typeof val!==typeof old)throw Error(`${label}: expected ${typeof old}.`);
      if(typeof old==='number'){
        const min=el.min===''?-Infinity:Number(el.min),max=el.max===''?Infinity:Number(el.max);
        if(!Number.isFinite(val)||val<min||val>max||((id==='dim-width'||id==='dim-height')&&val<=0))throw Error(`${label}: value outside the allowed range.`);
        if(el.type==='range'){
          const step=Number(el.step||1); if(Math.abs((val-min)/step-Math.round((val-min)/step))>1e-7)throw Error(`${label}: use increments of ${step}.`);
        }
      }else if(typeof old==='string'){
        const allowed=el?.tagName==='SELECT'?Array.from(el.options,o=>o.value):key==='font'?FONTS.map(f=>f.name):key==='errorCorrection'?['L','M','Q','H']:key==='theme'?themes:key==='previewLayout'?['grid','list']:null;
        if(allowed&&!allowed.includes(val))throw Error(`${label}: unsupported option.`);
      }
      out[group][key]=val;
    }
  }
  if(!recognized)throw Error('No recognized QRPrint settings were found.');
  // Avoid contradictory values when only the uniform setting is manually edited.
  if(out.margin.uniform)for(const side of ['top','right','bottom','left'])out.margin[side]=out.margin.total/2;
  if(out.border.uniformInset)out.border.verticalInset=out.border.horizontalInset=out.border.inset;
  return out;
}
function selectValue(el,value){
  el.value=value;const dd=el.closest('.dd');if(!dd)return;
  const label=dd.querySelector('.dd-label');
  for(const opt of dd.querySelectorAll('.dd-opt')){
    const selected=opt.dataset.val===value;opt.classList.toggle('sel',selected);
    if(selected&&label){label.textContent=opt.textContent;if(dd.classList.contains('font-dd'))label.style.fontFamily=value;}
  }
  dd.classList.remove('open');
}
function apply(config,{theme=true}={}){
  for(const [group,fields] of Object.entries(schema))for(const [key,id] of Object.entries(fields)){
    const el=$(id), value=config[group][key];
    if(el.type==='checkbox')el.checked=value;
    else if(el.tagName==='SELECT')selectValue(el,value);
    else {el.value=value;if(el.type==='range'){const min=Number(el.min||0),max=Number(el.max||100);el.style.setProperty('--range-p',`${100*(Number(el.value)-min)/(max-min||1)}%`);}}
  }
  currentRatio=Number(dimWidth.value)/Number(dimHeight.value);
  splitAxis=splitAxisSelect.value;breakCaptionEnabled=breakCaptionToggle.checked;
  syncSplitControls();twoUpGapVal.innerText=twoUpGapSlider.value;
  $('margin-uni-row').style.display=config.margin.uniform?'':'none';
  $('margin-manual-rows').style.display=config.margin.uniform?'none':'';
  $('margin-unit-label').textContent=dimUnit.value;
  $('inset-uniform-row').style.display=config.border.uniformInset?'':'none';
  for(const id of ['inset-v-row','inset-h-row'])$(id).style.display=config.border.uniformInset?'none':'';
  for(const target of ['code','caption']){
    const s=config[target];const stack=FONTS.find(f=>f.name===s.font).stack;
    selectValue($(target+'-font'),stack);Object.assign(fontState[target],{stack,bold:s.bold,italic:s.italic,underline:s.underline});
  }
  for(const b of document.querySelectorAll('.fx-btn'))b.classList.toggle('on',fontState[b.dataset.target][b.dataset.fx]);
  qrErrorLevel=config.qr.errorCorrection;
  for(const b of document.querySelectorAll('.ec-btn'))b.classList.toggle('active-ec',b.dataset.ec===qrErrorLevel);
  $('ec-val').textContent=EC_INFO[qrErrorLevel];syncOrientationUI();
  if(document.querySelector('.d-preview').classList.contains('list-mode')!==(config.appearance.previewLayout==='list'))uiLayout();
  if(document.querySelector('.d-body').classList.contains('focus-mode')!==config.appearance.focusMode)uiFocus();
  if(theme)setTheme(config.appearance.theme);
  if($('designer-overlay').style.display==='block')generateDesignerCards();else updateDynamicStyles();
}
function updateStatus(text){status.textContent=text;}
function download(){
  const value=normalize(capture());const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='config.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  updateStatus('Configuration exported. Replace the repository config.json to make it the permanent default.');
}
async function start(){
  // On GitHub Pages this reads the deployed file on every new page load.
  // file:// browsers may block fetch; manual import remains available.
  try{
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch(new URL('config.json',document.baseURI),{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error(`HTTP ${response.status}`);
      defaults=normalize(await response.json());source='config.json';
    }finally{clearTimeout(timeout);}
  }catch(err){source='Built-in defaults (config.json unavailable or invalid)';console.warn('QRPrint configuration:',err.message);}
  if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  apply(defaults,{theme:!themes.includes(savedTheme)});
  updateStatus('Active default source: '+source);
}
const ready=start();
const originalOpen=openDesigner;
openDesigner=async function(){await ready;return originalOpen.apply(this,arguments);};
trigger.addEventListener('click',async()=>{await ready;updateStatus('Active default source: '+source);root.showModal();});
$('configuration-close').addEventListener('click',()=>root.close());
root.addEventListener('close',()=>trigger.focus({preventScroll:true}));
$('configuration-export').addEventListener('click',async()=>{try{download();}catch(err){updateStatus(err.message);await studioNotice('Cannot export configuration',err.message);}});
$('configuration-import').addEventListener('click',()=>$('configuration-file').click());
$('configuration-file').addEventListener('change',async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
    if(file.size>1024*1024)throw Error('Configuration file is too large.');
    const incoming=normalize(JSON.parse(await file.text()),defaults);
    if(!await studioConfirm('Import configuration?','Current label settings will be replaced. Your scanned QR records will remain unchanged.','Apply settings','Cancel'))return;
    apply(incoming);updateStatus('Imported '+file.name+' · session only.');
  }catch(err){updateStatus('Import failed. Existing settings were retained.');await studioNotice('Invalid configuration',err.message);}
});
$('configuration-reset').addEventListener('click',async()=>{
  if(await studioConfirm('Reset to defaults?','Restore settings from '+source+'. Your scanned QR records will remain unchanged.','Restore defaults','Cancel')){apply(defaults);updateStatus('Defaults restored from '+source+'.');}
});
})();
