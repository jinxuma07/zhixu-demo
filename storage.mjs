// 轻量浏览器附件存储：基于 IndexedDB 存储 ≤1MB 演示文件，避免占满 localStorage 5MB 配额。
import {MAX_FILE_BYTES, ALLOWED_EXTS} from './coursework.mjs';

const DB_NAME = 'zhixu-files-v1';
const STORE = 'files';

function openDB(){
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined')return reject(Error('当前环境不支持浏览器附件存储'));
    const req=indexedDB.open(DB_NAME,1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'});};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||Error('无法打开本地附件库'));
  });
}

function fileToBase64(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>{
      const s=String(reader.result||'');
      resolve(s.includes(',')?s.split(',')[1]:s);
    };
    reader.onerror=()=>reject(Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(base64, mime){
  const bin=atob(base64);
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return new Blob([bytes],{type:mime||'application/octet-stream'});
}

export function validateClientFile(file){
  if(!file)throw Error('请选择文件');
  const ext=file.name.includes('.')?'.'+file.name.split('.').pop().toLowerCase():'';
  if(!ALLOWED_EXTS.has(ext))throw Error(`不支持的文件类型：${ext||'无后缀'}`);
  if(file.size<=0||file.size>MAX_FILE_BYTES)throw Error('文件大小须大于 0 且不超过 1 MB');
}

export async function uploadFile(file, courseId, {backend, csrf}){
  validateClientFile(file);
  const dataBase64=await fileToBase64(file);
  const mime=file.type||'application/octet-stream';
  if(backend){
    const res=await fetch('/api/files',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-CSRF-Token':csrf||''},
      body:JSON.stringify({name:file.name,mime,dataBase64,courseId}),
    });
    const data=await res.json();
    if(!res.ok)throw Error(data.error||'附件上传失败');
    return data;
  }
  const id='F'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const meta={id,name:file.name,mime,size:file.size,courseId};
  const db=await openDB();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite');
    tx.objectStore(STORE).put({...meta,dataBase64});
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error||Error('保存附件失败'));
  });
  return meta;
}

export async function fetchAttachmentBlob(attachment, {backend}){
  if(attachment?.inlineText!==undefined){
    return new Blob([attachment.inlineText],{type:attachment.mime||'text/plain;charset=utf-8'});
  }
  if(backend){
    const res=await fetch(`/api/files/${encodeURIComponent(attachment.id)}`);
    if(!res.ok){
      let msg='附件读取失败';
      try{msg=(await res.json()).error||msg;}catch{}
      throw Error(msg);
    }
    return await res.blob();
  }
  const db=await openDB();
  const rec=await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readonly');
    const req=tx.objectStore(STORE).get(attachment.id);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||Error('读取附件失败'));
  });
  if(!rec)throw Error('该附件仅保存在上传者的本机浏览器中，当前浏览器未找到缓存');
  return base64ToBlob(rec.dataBase64, rec.mime||attachment.mime);
}

export function formatBytes(bytes){
  const n=Number(bytes||0);
  if(n<1024)return n+' B';
  if(n<1024*1024)return (n/1024).toFixed(1)+' KB';
  return (n/1024/1024).toFixed(2)+' MB';
}
