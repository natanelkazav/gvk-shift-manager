/** Add regional daily duties and a contact directory to the existing workbook. */
import type ExcelJS from 'exceljs';
import { supabase } from '../lib/supabase';
import { technicianContactsService, onCallRegions } from './technicianContactsService';
import type { EmployeeContact } from '../types/contacts';
import { contactsService } from './contactsService';

export async function appendTechnicianSchedule(workbook: ExcelJS.Workbook, year: number, month: number, includeContacts: boolean, onCallUserIds: Set<string>, includePhoneSheet = includeContacts) {
  const sheet = workbook.worksheets[0];
  const monthKey = `${year}-${String(month).padStart(2,'0')}`;
  const days = new Date(year, month, 0).getDate();
  const assignments = new Map<string, Set<string>>();
  const warnings: string[][] = [];
  if (includeContacts) {
    const [people, employees, result, saved] = await Promise.all([
      technicianContactsService.list(), includePhoneSheet ? contactsService.listEmployees() : Promise.resolve([]),
      supabase.from('technician_schedule_assignments').select('work_date,technician_id,source_name').eq('month',`${monthKey}-01`).eq('kind','on_call'),
      supabase.from('technician_schedule_months').select('month').eq('month',`${monthKey}-01`).maybeSingle(),
    ]);
    if (result.error) throw result.error;
    if (saved.error) throw saved.error;
    if (!saved.data) warnings.push([monthKey,'לא הועלה סידור כוננויות לחודש זה']);
    const byId = new Map(people.map(p=>[p.id,p]));
    for (const row of result.data ?? []) {
      const person = byId.get(row.technician_id);
      if (!person || !onCallRegions.includes(person.work_region)) {
        warnings.push([row.work_date,`${person?.full_name ?? row.source_name} – אזור ${person?.work_region || 'לא מוגדר'} אינו משויך לעמודות I–L`]);
        continue;
      }
      const key = `${row.work_date}|${person.work_region}`;
      const names = assignments.get(key) ?? new Set<string>();
      names.add(person.full_name); assignments.set(key,names);
    }
    if (includePhoneSheet) {
    const directory = workbook.addWorksheet('טלפונים – טכנאים וכוננים', {views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
    directory.columns = [{header:'שם מלא',width:32},{header:'סוג',width:20},{header:'אזור',width:18},{header:'טלפון',width:23}];
    for (const person of people) directory.addRow([person.full_name,'טכנאי',person.work_region,person.phone ?? '']);
    for (const employee of employees.filter((e: EmployeeContact)=>onCallUserIds.has(e.id)||/כונ|on.call/i.test(e.roleLabel ?? ''))) directory.addRow([employee.displayName,'כונן','',employee.phone ?? '']);
    directory.getColumn(4).numFmt='@';
    directory.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    directory.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF4472C4'}};
    directory.autoFilter='A1:D1';
    }
  } else warnings.push([monthKey,'אין הרשאת צפייה באנשי קשר; נתוני טכנאים וטלפונים לא נכללו']);
  onCallRegions.forEach((region,index)=>{
    const column=9+index;
    sheet.getColumn(column).width=25;
    const header=sheet.getCell(1,column);
    header.style={...sheet.getCell('H1').style};
    header.value=`טכנאי כונן אזור ${region}`;
    for(let day=1;day<=days;day++){
      const first=2+(day-1)*3;
      const key=`${monthKey}-${String(day).padStart(2,'0')}|${region}`;
      for(let offset=0;offset<3;offset++) sheet.getCell(first+offset,column).style={...sheet.getCell(first+offset,8).style};
      sheet.mergeCells(first,column,first+2,column);
      const cell=sheet.getCell(first,column);
      const names=[...(assignments.get(key)??[])].sort((a,b)=>a.localeCompare(b,'he'));
      cell.value=names.join('\n');
      cell.alignment={vertical:'middle',horizontal:'center',wrapText:true};
      if(names.length>3) sheet.getRow(first).height=Math.max(sheet.getRow(first).height??15,names.length*15);
    }
  });
  if(warnings.length){
    const notes=workbook.addWorksheet('הערות כוננויות',{views:[{rightToLeft:true}]});
    notes.columns=[{header:'תאריך',width:18},{header:'הערה',width:85}];
    warnings.forEach(row=>notes.addRow(row)); notes.getRow(1).font={bold:true};
  }
}
