import 'server-only';
import {dispatchPhoto} from './desk-sections';
import {lookupPublisherItem} from './publisher-wire.server';
import {wires} from './publisher-wire';
import {storyAsset,type PhotoStory} from './story-photo';
import {publicSourceUrl,publisherHost} from './public-source-url';

// Some older moderated records kept the article but not its publisher-CDN thumbnail.
// Use the same article from the verified feed, never a headline/keyword image search.
export async function withWirePhoto<T extends PhotoStory>(story:T):Promise<T>{
 const original=dispatchPhoto(story.canonical_url);
 if(original)return {...story,media_url:original,media_type:'image'};
 if(storyAsset(story)||!story.canonical_url)return story;
 const article=publicSourceUrl(story.canonical_url);
 if(!article||!wires.some(source=>source.hosts.some(host=>host===publisherHost(article.hostname))))return story;
 const row=await lookupPublisherItem(article.href);
 if(!row?.thumbnail)return story;
 const candidate={...story,media_url:row.thumbnail,media_type:'image' as const};
 return storyAsset(candidate)?candidate:story;
}
