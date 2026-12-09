export const sectionNames={home:'Feed activity',updates:'Updates and events',shop:'Shop activity',account:'Account activity',mate:'Campus Mate activity',bell:'Notifications'} as const;
export type Section = keyof typeof sectionNames;
export function navigationSection(href:string):Exclude<Section,'bell'>|undefined {
  const routes:Record<string,Exclude<Section,'bell'>|undefined>={'/':'home','/updates':'updates','/campus-mate':'mate','/marketplace':'shop','/dashboard':'account','/profile':'account'};
  return routes[href];
}
