/* Offline theme-aware XLSX export. Existing QR record values are kept intact. */
(() => {
  'use strict';
  const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const names={light:'Pearl Titanium',dark:'Aurora Obsidian',royal:'Royal Noir',nebula:'Nebula Fusion',emerald:'Emerald Luxe',gradient:'Minimal',apple:'Apple Classic'};
  const esc=v=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
  const mix=(a,b,t)=>rgb(a).map((x,i)=>Math.round(x+(rgb(b)[i]-x)*t).toString(16).padStart(2,'0')).join('').toUpperCase();
  const lum=h=>rgb(h).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const ink=(fg,bg)=>contrast(fg,bg)>=4.5?fg:contrast('FFFFFF',bg)>contrast('10121A',bg)?'FFFFFF':'10121A';
  function palette(){
    const theme=document.body.dataset.theme||'light', css=getComputedStyle(document.body);
    const read=(k,fallback)=>{const s=css.getPropertyValue(k).trim();return /^#[\da-f]{6}$/i.test(s)?s.slice(1).toUpperCase():fallback;};
    const dark=['dark','royal','nebula','emerald'].includes(theme), bg=read('--solid',dark?'151B2C':'FFFFFF'), alt=read('--surface-2',dark?'1B2237':'F5F5FA'), txt=read('--text',dark?'E4E7F5':'25283F'), accent=read('--a1','5657C9'), secondary=read('--a2','8063D8'), heading=read('--heading',txt);
    const primary=theme==='apple'?accent:read('--btn1',accent);
    const title=dark?read('--bg-1','080C16'):mix(primary,'10121A',.25);
    const header=dark?mix(bg,accent,.22):primary;
    return {name:names[theme]||names.light, theme,bg,alt,txt,accent,secondary,heading,title,header,summary:mix(bg,accent,dark?.16:.10),border:mix(bg,accent,dark?.34:.22)};
  }
  function styleBuilder(p){
    const fonts=[],fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>'],xfs=['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    fonts.push('<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>');
    const fontCache=new Map(),fillCache=new Map();
    function add(bg,fg,{size=11,bold=false,under=false,align='center',wrap=false,border=true}={}){
      fg=ink(fg,bg); const fk=[fg,size,bold,under].join('|');
      if(!fontCache.has(fk)){fontCache.set(fk,fonts.length);fonts.push(`<font>${bold?'<b/>':''}${under?'<u/>':''}<sz val="${size}"/><color rgb="FF${fg}"/><name val="Calibri"/><family val="2"/></font>`);}
      if(!fillCache.has(bg)){fillCache.set(bg,fills.length);fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${bg}"/><bgColor indexed="64"/></patternFill></fill>`);}
      const id=xfs.length;xfs.push(`<xf numFmtId="0" fontId="${fontCache.get(fk)}" fillId="${fillCache.get(bg)}" borderId="${border?1:0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${wrap?' wrapText="1"':''}/></xf>`);return id;
    }
    const title=add(p.title,'FFFFFF',{size:20,bold:true,border:false}), sub=add(p.title,mix('FFFFFF',p.accent,.25),{size:12,bold:true,border:false}), band=add(p.secondary,'FFFFFF',{size:13,bold:true,border:false}), meta=add(p.summary,p.heading,{size:11,bold:true}), header=add(p.header,'FFFFFF',{bold:true,wrap:true}), footer=add(p.title,'FFFFFF',{size:10,border:false});
    const data=[p.bg,p.alt].map(bg=>({normal:add(bg,p.txt,{wrap:true}),code:add(bg,p.accent,{bold:true,wrap:true}),caption:add(bg,p.heading,{bold:true,wrap:true,align:'left'}),link:add(bg,p.accent,{under:true,wrap:true,align:'left'}),raw:add(bg,p.txt,{wrap:true,align:'left'})}));
    const border=`<border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(s=>`<${s} style="thin"><color rgb="FF${p.border}"/></${s}>`).join('')}<diagonal/></border>`;
    const styles=()=>XML+`<styleSheet xmlns="${NS}"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2">${border}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return {title,sub,band,meta,header,footer,data,styles};
  }
  const cols='ABCDEF'.split('');
  const cell=(ref,v,s)=>typeof v==='number'&&Number.isFinite(v)?`<c r="${ref}" s="${s}"><v>${v}</v></c>`:`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const row=(r,h,c)=>`<row r="${r}" ht="${h}" customHeight="1">${c.join('')}</row>`;
  const span=(r,values,style)=>cols.map((c,i)=>cell(c+r,values[i]??'',style));
  function isWebLink(v){try{const u=new URL(String(v));return ['https:','http:'].includes(u.protocol);}catch{return false;}}
  async function make(records,p,now){
    const s=styleBuilder(p), rows=[], links=[],rels=[];
    const date=now.toLocaleDateString('en-GB').replaceAll('/','-'), time=now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
    rows.push(row(1,34,span(1,['INDIAN RAILWAYS'],s.title)),row(2,23,span(2,['NORTH CENTRAL RAILWAY'],s.sub)),row(3,29,span(3,['FIRE EXTINGUISHER — QR CODE REPORT'],s.band)),row(4,25,span(4,[`EXPORTED: ${date}  ${time}`,'',`RECORDS: ${records.length}`,'',`THEME: ${p.name}`,''],s.meta)),row(5,26,span(5,['Sr No','CODE','FE_No','Depot','Caption','Link'],s.header)));
    const vals=records.map(r=>[r.srNo,r.code,r.feNo,r.depot,r.caption,r.link]);
    const widths=[10,15,16,19,30,64];
    for(let i=1;i<5;i++){let max=widths[i];for(const v of vals)max=Math.max(max,Math.min(i===4?40:24,Array.from(String(v[i]??'')).length+3));widths[i]=max;}
    vals.forEach((v,i)=>{const r=i+6,d=s.data[i%2],web=isWebLink(v[5]);if(web){const id='rId'+(links.length+1);links.push(`<hyperlink ref="F${r}" r:id="${id}"/>`);rels.push(`<Relationship Id="${id}" Type="${REL}/hyperlink" Target="${esc(v[5])}" TargetMode="External"/>`);}
      const lines=Math.max(1,...v.map((x,j)=>String(x??'').split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil(Array.from(line).length/(widths[j]*.82))),0)));
      rows.push(row(r,Math.min(405,Math.max(23,lines*15+8)),v.map((x,j)=>cell(cols[j]+r,x,[d.normal,d.code,d.normal,d.normal,d.caption,web?d.link:d.raw][j]))));
    });
    const last=5+vals.length, foot=last+1;rows.push(row(foot,23,span(foot,[`Generated by FE QR Print Pro NCC  |  Created by Salman  |  ${records.length} records`],s.footer)));
    const merges=['A1:F1','A2:F2','A3:F3','A4:B4','C4:D4','E4:F4',`A${foot}:F${foot}`];
    const sheet=XML+`<worksheet xmlns="${NS}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:F${foot}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A6" sqref="A6"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="23"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><autoFilter ref="A5:F${last}"/><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells>${links.length?`<hyperlinks>${links.join('')}</hyperlinks>`:''}<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;LFE QR Print Pro NCC&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
    // Start from a valid SheetJS package; add standard OOXML formatting with bundled JSZip.
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Data']]),'Data');
    const zip=await JSZip.loadAsync(XLSX.write(wb,{bookType:'xlsx',type:'array'}));
    zip.file('xl/worksheets/sheet1.xml',sheet);zip.file('xl/styles.xml',s.styles());
    if(rels.length)zip.file('xl/worksheets/_rels/sheet1.xml.rels',XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    let book=await zip.file('xl/workbook.xml').async('string');
    book=book.replace('</sheets>','</sheets>'+`<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">Data!$1:$5</definedName><definedName name="_xlnm.Print_Area" localSheetId="0">Data!$A$1:$F$${foot}</definedName></definedNames>`);
    zip.file('xl/workbook.xml',book);
    return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',compression:'DEFLATE'});
  }
  window.exportThemedExcel=async function(records){
    const b=document.getElementById('export-excel');if(b.disabled||!records.length)return;
    // Capture theme and data before the asynchronous operation begins.
    const p=palette(), now=new Date(), data=records.map(r=>({...r})), old=b.innerHTML;b.disabled=true;b.textContent='Preparing Excel…';
    try{const blob=await make(data,p,now),url=URL.createObjectURL(blob),a=document.createElement('a');const stamp=now.toLocaleDateString('en-GB').replaceAll('/','-')+'_'+now.toLocaleTimeString('en-GB',{hour12:false}).replaceAll(':','-');a.href=url;a.download=`FE_QR_Report_${p.name.replaceAll(' ','-')}_${stamp}.xlsx`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
    catch(e){console.error('Excel export failed',e);studioNotice('Excel export failed', 'The report could not be created. Please try again.', 'OK');}finally{b.innerHTML=old;b.disabled=false;}
  };
})();
