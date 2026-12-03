// Edition dates below are UniEco publication dates; deadlines control listing, not access to a shared brief.
export type Section = 'news' | 'events' | 'research' | 'notices' | 'campus_life' | 'opportunities';
export const methodistStory='https://mug.edu.gh/methodist-university-ghana-honours-founding-father-with-naming-of-faculty-quadrangle/';
export const dispatches = [
 {section:'campus_life',publisher:'Methodist University Ghana',url:methodistStory,title:'Methodist University names faculty quadrangle after Samuel Asante Antwi',summary:'Methodist University Ghana has named its faculty quadrangle after the late Most Rev. Samuel Asante Antwi. The university says the dedication honours its founder and gives students a lasting reminder of his role in establishing the institution.',thumbnail:'https://mug.edu.gh/wp-content/uploads/2026/11/0U7B4586.jpg',until:'2026-12-18'},
 {section:'events',publisher:'University of Ghana School of Law',url:'https://law.ug.edu.gh/event/invitation-maiden-annual-public-law-conference-2026',title:'Legon public law conference to examine Ghana’s tax and investment rules',summary:'The School of Law’s first annual public law conference is scheduled for 10 December at 8:30 a.m. in its Legon auditorium. The department has invited the university community to hear lawyers, regulators and researchers discuss how recent laws affect businesses.',until:'2026-12-11'},
 {section:'research',publisher:'University of Ghana Research and Innovation Directorate',url:'https://rid.ug.edu.gh/news/noguchi-annual-research-meeting-2026-highlights-need-stronger-african-led-research-and',title:'Noguchi meeting puts African-led health research and its funding in focus',summary:'At its 25–27 November meeting, the Noguchi Memorial Institute for Medical Research brought researchers together to discuss African leadership in health research. Sustainable funding was a central issue in the university’s account of the meeting.',thumbnail:'https://rid.ug.edu.gh/sites/default/files/2026-11/G6q365GW4AAqRJh.jpeg',until:'2026-12-18'},
 {section:'notices',publisher:'University of Ghana College of Education',url:'https://coe.ug.edu.gh/spotlight/matriculation-20262027-academic-year-de-kumasi-and-takoradi-city-campuses',title:'UG sets 5 December matriculation for distance and city-campus entrants',summary:'Newly admitted distance education, Kumasi and Takoradi city-campus students should sign the matriculation register through the student portal by 4 December. The ceremony starts at 9 a.m. on 5 December at Legon, Kumasi and Takoradi. The college asks students to be seated 15 minutes early.',until:'2026-12-06'},
 {section:'opportunities',publisher:'KNUST',url:'https://www.knust.edu.gh/index.php/announcements/general/call-applications-kingdom-books-and-stationery-bursary-20262027-academic-year',title:'KNUST students can apply for the Kingdom Books bursary by 11 December',summary:'The one-year award is for eligible Ghanaian full-time students with financial need. Final-year, fee-paying and parallel students are excluded. Complete online registration and deliver the signed documents to Room 19, J. Harper Building. The official call explains the academic cut-offs.',until:'2026-12-12'},
] satisfies Array<{section:Section;publisher:string;url:string;title:string;summary:string;thumbnail?:string;until:string}>;
export function editionRows(now:number){
 return dispatches.filter(x=>now>=Date.parse('2026-12-03')&&now<Date.parse(x.until)).map(x=>({...x,published:'2026-12-03T00:00:00Z',desk:x.section==='opportunities'?'Opportunity reports':x.publisher}));
}
export function dispatchPhoto(raw?:string) {
 if(!raw)return undefined;
 try {const a=new URL(raw); if(a.protocol!=='https:' || a.port || a.username || a.password)return undefined;
 return dispatches.find(d=>d.url.replace(/\/$/,'')===a.origin+a.pathname.replace(/\/$/,''))?.thumbnail;
 }catch{return undefined;}
}
export function wireSection(row:{section?:Section;desk:string;title:string}):Section {
 if(row.section)return row.section;
 if(row.desk==='Opportunity reports')return 'opportunities';
 if(row.desk==='Science')return /research|study|evidence|scientists?|discovery|fossil|telescope|experiment/i.test(row.title)?'research':'news';
 if(row.desk==='Campus'){
  if(/conference|festival|symposium|public lecture/i.test(row.title))return 'events';
  if(/registration|deadline|announcement|notice|applications open/i.test(row.title))return 'notices';
  if(/study|research|discovery/i.test(row.title))return 'research';
  return 'campus_life';
 }
 return 'news';
}
