import { notFound } from 'next/navigation';
import ActivityInbox from '@/components/notifications/activity-inbox';
import { sectionNames,type Section } from '@/lib/notifications/sections';
export default async function SectionInbox({params}:{params:Promise<{section:string}>}){
  const {section}=await params;
  if(!Object.prototype.hasOwnProperty.call(sectionNames,section)) notFound();
  return <ActivityInbox section={section as Section}/>;
}
