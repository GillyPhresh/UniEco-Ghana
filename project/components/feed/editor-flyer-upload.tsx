'use client';
import {useState} from 'react';
import {Button} from '@/components/ui/button';

export function EditorFlyerUpload({id,onReady}:{id:string;onReady:(file:File)=>void}){
  const [photo,setPhoto]=useState<File|null>(null),[credit,setCredit]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function prepare(){
    if(!photo||!confirmed||!credit.trim()||busy)return;
    setError('');setBusy(true);
    try{
      if(photo.size>4*1024*1024)throw Error('Choose a photo under 4 MB.');
      const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Photo could not be read.'));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(photo);});
      const response=await fetch('/api/admin/campus-feed/photo-export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,photo:data,credit,confirmed})});
      if(!response.ok)throw Error((await response.json()).error||'Flyer export failed.');
      if(response.headers.get('Content-Type')!=='image/jpeg')throw Error('Invalid flyer response.');
      onReady(new File([await response.blob()],'unieco-campus-update.jpg',{type:'image/jpeg'}));
    }catch(e){setError(e instanceof Error?e.message:'Flyer export failed.');}finally{setBusy(false);}
  }
  return <details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-semibold">Use my own story photo</summary>
    <fieldset disabled={busy} className="mt-3 grid gap-3">
      <label>Photo for this update (JPEG, PNG or WebP)<input className="block w-full" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setPhoto(e.target.files?.[0]||null);setConfirmed(false);}}/></label>
      <label>Photo credit<input className="block w-full rounded border bg-background p-2" maxLength={90} placeholder="Photographer or rights holder" value={credit} onChange={e=>setCredit(e.target.value)}/></label>
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> This is a photo of this story and UniEco may share it on social media.</label>
      <Button type="button" disabled={!photo||!confirmed||!credit.trim()||busy} onClick={()=>void prepare()}>{busy?'Preparing…':'Create photo flyer'}</Button>
      <p>This creates a JPEG for this share. It does not replace the public article photo.</p>
      {error&&<p role="alert">{error}</p>}
    </fieldset></details>;
}
