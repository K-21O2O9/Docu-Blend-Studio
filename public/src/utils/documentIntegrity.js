(function(root){
'use strict';
function cloneJson(value){return value==null?value:JSON.parse(JSON.stringify(value));}
function snapshotPageData(pageData,activePageStates){
  const snapshot=cloneJson(pageData||{})||{};
  for(const [page,state] of Object.entries(activePageStates||{}))snapshot[page]=cloneJson(state);
  return snapshot;
}
function normaliseOcrText(value){return String(value||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
function boxIoU(a,b){
  if(!a||!b)return 0;
  const vals=[a.x0,a.y0,a.x1,a.y1,b.x0,b.y0,b.x1,b.y1].map(Number);
  if(!vals.every(Number.isFinite))return 0;
  const [ax0,ay0,ax1,ay1,bx0,by0,bx1,by1]=vals;
  const intersection=Math.max(0,Math.min(ax1,bx1)-Math.max(ax0,bx0))*Math.max(0,Math.min(ay1,by1)-Math.max(ay0,by0));
  const areaA=Math.max(0,ax1-ax0)*Math.max(0,ay1-ay0),areaB=Math.max(0,bx1-bx0)*Math.max(0,by1-by0),union=areaA+areaB-intersection;
  return union>0?intersection/union:0;
}
function textSimilarity(a,b){
  const left=normaliseOcrText(a),right=normaliseOcrText(b);
  if(!left||!right)return 0;
  if(left===right)return 1;
  if(left.includes(right)||right.includes(left))return Math.min(left.length,right.length)/Math.max(left.length,right.length);
  const l=new Set(left.split(' ')),r=new Set(right.split(' '));let common=0;
  for(const token of l)if(r.has(token))common++;
  return common/(new Set([...l,...r]).size||1);
}
function findMatchingOcrRecord(records,candidate){
  const entries=Array.isArray(records)?records:Object.entries(records||{}).map(([id,record])=>({id,record}));
  let best=null,bestScore=0;
  for(const entry of entries){
    const record=entry.record||entry[1]||{};
    if(!record.ocr&&!String(entry.id??entry[0]??record.id??'').startsWith('img-ocr-'))continue;
    const bbox=record.bbox||{x0:record.left,y0:record.top,x1:Number(record.left||0)+Number(record.width||0),y1:Number(record.top||0)+Number(record.height||0)};
    const overlap=boxIoU(bbox,candidate.bbox),similarity=Math.max(textSimilarity(record.text,candidate.text),textSimilarity(record.originalText,candidate.text));
    const score=overlap*.7+similarity*.3;
    if((overlap>=.32&&similarity>=.22)||overlap>=.62||(similarity>=.92&&overlap>=.12)){
      if(score>bestScore){bestScore=score;best={id:entry.id??entry[0],record,overlap,similarity,score};}
    }
  }
  return best;
}
function stableOcrId(page,line){
  const b=line&&line.bbox||{},signature=[Number(page)||0,normaliseOcrText(line&&line.text),Math.round((Number(b.x0)||0)/6),Math.round((Number(b.y0)||0)/6),Math.round((Number(b.x1)||0)/6),Math.round((Number(b.y1)||0)/6)].join('|');
  let hash=2166136261;for(let i=0;i<signature.length;i++){hash^=signature.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return 'ocr-'+(hash>>>0).toString(36);
}
function resolveSaveTarget(c){
  c=c||{};if(c.saveTargetHandle)return c.saveTargetHandle;
  if(c.lossyExport)return null;
  return c.sourceFileHandle||c.fileHandle||null;
}
async function sameFileHandle(a,b){
  if(!a||!b)return false;if(a===b)return true;
  if(typeof a.isSameEntry==='function'){try{return !!(await a.isSameEntry(b));}catch(_){}}
  if(typeof b.isSameEntry==='function'){try{return !!(await b.isSameEntry(a));}catch(_){}}
  return false;
}
async function blobsEqual(expected,actual,chunkSize){
  if(!expected||!actual||expected.size!==actual.size)return false;
  const step=Math.max(65536,Number(chunkSize)||1048576);
  for(let offset=0;offset<expected.size;offset+=step){
    const end=Math.min(expected.size,offset+step),a=new Uint8Array(await expected.slice(offset,end).arrayBuffer()),b=new Uint8Array(await actual.slice(offset,end).arrayBuffer());
    if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  }
  return true;
}
function pdfOverlayGeometry(viewportWidth,viewportHeight,cropBox,rotation,scale){
  const angle=((Math.round(Number(rotation)||0)%360)+360)%360;
  if(![0,90,180,270].includes(angle))throw new Error('Unsupported PDF page rotation: '+angle);
  const width=Math.max(1,Math.round(Number(cropBox&&cropBox.width)*scale)),height=Math.max(1,Math.round(Number(cropBox&&cropBox.height)*scale));
  const transforms={0:[1,0,0,1,0,0],90:[0,-1,1,0,0,height],180:[-1,0,0,-1,width,height],270:[0,1,-1,0,width,0]};
  return {angle,sourceWidth:Math.max(1,Math.round(Number(viewportWidth)*scale)),sourceHeight:Math.max(1,Math.round(Number(viewportHeight)*scale)),targetWidth:width,targetHeight:height,transform:transforms[angle]};
}
root.PageCraftDocumentIntegrity=Object.freeze({snapshotPageData,normaliseOcrText,boxIoU,textSimilarity,findMatchingOcrRecord,stableOcrId,resolveSaveTarget,sameFileHandle,blobsEqual,pdfOverlayGeometry});
})(globalThis);
