/** Technician directory and explicit Excel import; no authentication accounts are created. */
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';
export const onCallRegions = ['צפון','שרון','דרום','ירושלים'];
export type TechnicianInput = {full_name:string;phone:string|null;work_region:string;on_call_region:string|null;source_role:string};
export type Technician = TechnicianInput & {id:string;name_key:string};
export type TechnicianPreview = TechnicianInput & {selected:boolean;rawPhone:string};
export const nameKey = (name:string) => name.trim().replace(/\s+/g,' ').toLowerCase();
export function technicianPhone(value:string):string|null {
 let d=value.replace(/\D/g,'');
 if(d.startsWith('972')) d=d.slice(3);
 if(d.startsWith('0')) d=d.slice(1);
 return /^[1-9]\d{7,8}$/.test(d)?`+972${d}`:null;
}
export function parseTechnicianWorkbook(buffer:ArrayBuffer):TechnicianPreview[] {
 const wb=XLSX.read(buffer,{type:'array'});
 const sheet=wb.Sheets['טכנאים ומיומנויות'];
 if(!sheet) throw new Error('לא נמצא גיליון טכנאים ומיומנויות');
 const rows=XLSX.utils.sheet_to_json<string[]>(sheet,{header:1,raw:false,defval:''});
 const headers=rows[0]??[];
 const indexes=['שם טכנאי','טלפון','אזור תפעולי','תפקיד'].map(h=>headers.indexOf(h));
 if(indexes.some(i=>i<0)) throw new Error('חסרות כותרות חובה בקובץ');
 const [name,phone,region,role]=indexes;
 return rows.slice(1).filter(r=>r[name]?.trim()).map(r=>({full_name:r[name].trim(),phone:technicianPhone(r[phone]??''),rawPhone:r[phone]??'',work_region:r[region]?.trim()??'',source_role:r[role]?.trim()??'',on_call_region:null,selected:false}));
}
export const technicianContactsService={
 async list(){const {data,error}=await supabase.from('technicians').select('*').order('full_name');if(error)throw error;return (data??[]) as Technician[];},
 async save(row:TechnicianInput,id?:string){const query=id?supabase.from('technicians').update(row).eq('id',id):supabase.from('technicians').insert(row);const {error}=await query.select('id').single();if(error)throw error;},
 async remove(id:string){const {error}=await supabase.from('technicians').delete().eq('id',id).select('id').single();if(error)throw error;},
 async import(rows:TechnicianPreview[]){const chosen=rows.filter(r=>r.selected);if(new Set(chosen.map(r=>nameKey(r.full_name))).size!==chosen.length)throw new Error('נבחרו שמות כפולים');const {error}=await supabase.rpc('import_technician_contacts',{rows:chosen.map(({full_name,phone,work_region,source_role})=>({full_name,phone,work_region,source_role}))});if(error)throw error;}
};
