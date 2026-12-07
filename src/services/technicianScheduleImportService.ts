/** Parse the monthly Hebrew calendar and retain explicit technician aliases. */
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';
import { nameKey } from './technicianContactsService';
export type ScheduleEntry={date:string;kind:'work'|'on_call';source_name:string;alias_key:string};
export function parseTechnicianSchedule(buffer:ArrayBuffer,month:string):ScheduleEntry[]{
 const [year,m]=month.split('-').map(Number);
 if(!year||m<1||m>12)throw new Error('חודש לא תקין');
 const months=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
 const wb=XLSX.read(buffer,{type:'array'});
 const result:ScheduleEntry[]=[];let matched=0;
 for(const sheet of Object.values(wb.Sheets)){
 // Keep absolute Excel column positions even when the used range starts at B.
 if(!sheet['!ref'])continue;
 const range=XLSX.utils.decode_range(sheet['!ref']);range.s.r=0;range.s.c=0;
 const rows=XLSX.utils.sheet_to_json<unknown[]>(sheet,{header:1,defval:'',raw:true,range});
 let kind:ScheduleEntry['kind']|null=null;let dates:(string|null)[]=[];let active=false;
 for(let i=0;i<rows.length;i++){
 const row=rows[i];const title=String(row[1]??'').trim();
 if(title.startsWith('סידור ימי עבודה')||title==='כוננות'){
 kind=title==='כוננות'?'on_call':'work';dates=[];
 active=String(rows[i+1]?.[8]??'').trim().replace(/\s+/g,' ')===`${months[m-1]} ${year}`;
 if(active)matched++;continue;
 }
 if(!active||!kind)continue;
 if(String(row[1]??'').trim().startsWith("ש'")){
 const days=rows[++i]??[];dates=Array.from({length:7},(_,c)=>{
 const d=Number(days[c+1]);if(!Number.isInteger(d)||d<1||d>31)return null;
 const dt=new Date(Date.UTC(year,m-1,d));return dt.getUTCMonth()===m-1&&dt.getUTCDay()===6-c?dt.toISOString().slice(0,10):null;
 });continue;
 }
 dates.forEach((date,c)=>{const source_name=String(row[c+1]??'').trim();if(date&&source_name)result.push({date,kind:kind!,source_name,alias_key:nameKey(source_name)});});
 }
 }
 if(matched!==2||!result.some(r=>r.kind==='on_call')||!result.some(r=>r.kind==='work'))throw new Error('לא נמצאו שתי טבלאות תקינות עבור החודש שנבחר');
 return result;
}
export async function listTechnicianAliases(){const {data,error}=await supabase.from('technician_schedule_aliases').select('alias_key,technician_id');if(error)throw error;return (data??[]) as {alias_key:string;technician_id:string}[];}
export async function listTechnicianMonths(){const {data,error}=await supabase.from('technician_schedule_months').select('month,file_name,updated_at').order('month',{ascending:false});if(error)throw error;return (data??[]) as {month:string;file_name:string;updated_at:string}[];}
export async function saveTechnicianSchedule(month:string,fileName:string,entries:ScheduleEntry[],mapping:Record<string,string>){const {error}=await supabase.rpc('replace_technician_schedule',{p_month:month+'-01',p_file_name:fileName,p_entries:entries.map(e=>({...e,technician_id:mapping[e.alias_key]}))});if(error)throw error;}
