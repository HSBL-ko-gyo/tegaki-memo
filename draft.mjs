// One atomic record per browser. A failed write leaves the previous draft intact.
const store='draft', key='current';
export function openDrafts() {
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('tegaki-memo',1);
  let blocked=false;
  request.onupgradeneeded=()=>request.result.createObjectStore(store);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{blocked=true;reject(new Error('Draft database is blocked'));};
  request.onsuccess=()=>{
   const db=request.result;
   if(blocked){db.close();return;}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}

function run(db,mode,action) {
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(store,mode);
  const request=action(tx.objectStore(store));
  tx.oncomplete=()=>resolve(request.result);
  tx.onabort=()=>reject(tx.error || new Error('Draft transaction aborted'));
  // Submit the write immediately, even if the user reloads during this event.
  if(mode==='readwrite')tx.commit?.();
 });
}

export const loadDraft=db=>run(db,'readonly',s=>s.get(key));
// Queue every edit, including clear, on the same store in input order.
export const storeDraft=(db,draft)=>run(db,'readwrite',s=>draft?s.put(draft,key):s.delete(key));
