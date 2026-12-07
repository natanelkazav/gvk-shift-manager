import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../lib/supabase';
import './technicianToday.css';
import { Wrench, Phone, MessageCircle } from 'lucide-react';
type Today = {date:string; saved:boolean; assignments:{name:string;region:string;phone?:string|null}[]};
function usePreference() {
 const {user,hasPermission}=useAuth();
 const allowed=hasPermission('technician_schedule.view_today');
 const id=user?.id;
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{let active=true;setEnabled(null);setError(false);if(id&&allowed) void supabase.from('technician_today_preferences').select('enabled').eq('user_id',id).maybeSingle().then(({data,error})=>{if(active){setError(Boolean(error));if(!error)setEnabled(data?.enabled??true);}});return()=>{active=false;};},[id,allowed]);
 return {id,allowed,enabled,setEnabled,error,setError};
}
export function TechnicianTodaySettings(){
 const {id,allowed,enabled,setEnabled,error,setError}=usePreference();
 const [busy,setBusy]=useState(false);
 if(!allowed)return null;
 return <div className="technician-today-settings"><label className="technician-today-setting-row"><Wrench size={20}/><span className="technician-today-setting-copy"><strong>כונני טכנאים היום</strong><small>הצגת כונני טכנאים בדף הבית</small></span><input type="checkbox" role="switch" aria-label="הצגת כונני טכנאים בדף הבית" checked={enabled===true} disabled={enabled===null||busy} onChange={async e=>{const next=e.target.checked;if(!id)return;setBusy(true);try{const {error}=await supabase.from('technician_today_preferences').upsert({user_id:id,enabled:next});if(error)throw error;setEnabled(next);setError(false);}catch{setError(true);}finally{setBusy(false);}}}/><span className="technician-today-switch" aria-hidden="true"/><span className="technician-today-status">{busy?'שומר…':enabled===null?'לא זמין':enabled?'פעיל':'כבוי'}</span></label>{error&&<p role="alert">לא ניתן לטעון או לשמור את ההעדפה.</p>}</div>;
}
export default function TechnicianTodayCard(){
 const {allowed,enabled}=usePreference();
 const [today,setToday]=useState<Today|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{if(!allowed||!enabled)return;let active=true;const load=async()=>{try{const {data,error}=await supabase.rpc('get_technician_on_call_today');if(error)throw error;if(active){setToday(data as Today);setError(false);}}catch{if(active){setToday(null);setError(true);}}};void load();const timer=window.setInterval(()=>void load(),60000);return()=>{active=false;window.clearInterval(timer);};},[allowed,enabled]);
 if(!allowed||!enabled)return null;
 const regions=Array.from(new Set(['צפון','שרון','דרום','ירושלים',...(today?.assignments.map(a=>a.region||'לא מוגדר')??[])]));
 return <section className="dashboard-card"><div className="dashboard-card-header"><div className="dashboard-card-title-wrap"><Wrench size={20}/><h2>כונני טכנאים היום</h2></div></div><div className="dashboard-card-body">{error?<p role="alert">לא ניתן לטעון את הכוננויות.</p>:!today?<p>טוען כוננויות…</p>:!today.saved?<p>טרם הועלה סידור לחודש הנוכחי.</p>:<><p>{today.date.split('-').reverse().join('.')}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:12}}>{regions.map(region=><div key={region}><strong>אזור {region}</strong><p>{today.assignments.filter(a=>(a.region||'לא מוגדר')===region).length===0?'לא שובץ':null}</p>{today.assignments.filter(a=>(a.region||'לא מוגדר')===region).map((a,i)=><div className="technician-today-person" key={`${a.name}-${i}`}><span>{a.name}</span>{a.phone&&/^\+972[0-9]{8,9}$/.test(a.phone)&&<div className="technician-today-actions"><a href={`tel:${a.phone}`} aria-label={`חיוג אל ${a.name}`} title="חיוג"><Phone size={17}/></a><a href={`https://wa.me/${a.phone.replace(/\D/g,'')}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp אל ${a.name}`} title="WhatsApp"><MessageCircle size={17}/></a></div>}</div>)}</div>)}</div></>}</div></section>;
}
