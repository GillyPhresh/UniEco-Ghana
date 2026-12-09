import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { createPublicServerClient } from '@/lib/supabase/public-server';
import type { DirectoryRecord } from '@/lib/data/campus-presentation';
import { campusSearchText } from '@/lib/utils/campuses';
import type {
  Vendor,
  Business,
  Product,
  Service,
  EventItem,
  Review,
  University,
  Location,
} from '@/lib/types';
import { CATEGORY_ICONS, ALL_CATEGORIES } from '@/lib/constants/categories';
import { normalizeSearchTerm } from '@/lib/utils/search';
import type { VendorWithRelations } from '@/lib/types/extended';
import type { BusinessGalleryItem } from '@/lib/types/vendor';

export { CATEGORY_ICONS, ALL_CATEGORIES };
export type { VendorWithRelations };

export interface BusinessWithRelations extends Business {
  vendor?: Pick<Vendor, 'id' | 'business_name' | 'business_slug' | 'is_verified' | 'is_student_business' | 'rating_avg' | 'rating_count' | 'contact_phone' | 'contact_email' | 'opening_hours'>;
  university?: Pick<University, 'id' | 'name' | 'short_name' | 'slug'>;
  location?: Location | null;
}

export async function getUniversities(limit?: number) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('universities')
    .select('id, name, official_name, short_name, abbreviation, slug, city, region, logo_url, hero_image_url, landmark_image_url, logo_alt_text, hero_alt_text, description, institution_type, campus_launch_status, is_enabled')
    .eq('is_enabled', true)
    .order('name')
    .limit(limit || 1000);
  return (data || []) as Pick<University, 'id' | 'name' | 'official_name' | 'short_name' | 'abbreviation' | 'slug' | 'city' | 'region' | 'logo_url' | 'hero_image_url' | 'landmark_image_url' | 'logo_alt_text' | 'hero_alt_text' | 'description' | 'institution_type' | 'campus_launch_status' | 'is_enabled'>[];
}

export async function getIndexableUpdateIds() {
  const client = createPublicServerClient();
  const ids: string[] = [];
  // Keyset pagination avoids losing rows at the database's default row limit.
  while (ids.length < 40000) {
    let query = client.from('campus_feed_public_items').select('id').order('id').limit(500);
    if (ids.length) query = query.gt('id', ids[ids.length - 1]);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) break;
    ids.push(...data.map(row => String(row.id)));
    if (data.length < 500) break;
  }
  return ids;
}

export async function getIndexableVendorSlugs(limit = 1000) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vendors')
    .select('business_slug, updated_at')
    .eq('is_active', true)
    .not('business_slug', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(limit);
  return (data || []) as Array<{ business_slug: string; updated_at: string | null }>;
}

export async function getIndexableEventSlugs(limit = 1000) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('events')
    .select('slug, updated_at')
    .eq('is_published', true)
    .not('slug', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(limit);
  return (data || []) as Array<{ slug: string; updated_at: string | null }>;
}

export async function getIndexableProductIds(limit = 1000) {
  const supabase = createPublicServerClient();
  const { data } = await supabase
    .from('products')
    .select('id, updated_at')
    .eq('is_active', true)
    .eq('is_archived', false)
    .order('updated_at', { ascending: false })
    .limit(limit);
  return (data || []) as Array<{ id: string; updated_at: string | null }>;
}

export async function getIndexableServiceIds(limit = 1000) {
  const supabase = createPublicServerClient();
  const { data } = await supabase
    .from('services')
    .select('id, updated_at')
    .eq('is_active', true)
    .eq('is_archived', false)
    .order('updated_at', { ascending: false })
    .limit(limit);
  return (data || []) as Array<{ id: string; updated_at: string | null }>;
}

export async function getPublicProductSeoById(id: string) {
  const supabase = createPublicServerClient();
  const { data } = await supabase
    .from('products')
    .select('id, name, description, price, discount_price, currency, stock, image_url, updated_at')
    .eq('id', id)
    .eq('is_active', true)
    .eq('is_archived', false)
    .maybeSingle();
  return data as { id: string; name: string; description: string | null; price: number; discount_price: number | null; currency: string; stock: number; image_url: string | null; updated_at: string | null } | null;
}

export async function getPublicServiceSeoById(id: string) {
  const supabase = createPublicServerClient();
  const { data } = await supabase
    .from('services')
    .select('id, name, description, price, currency, duration_estimate, image_url, updated_at')
    .eq('id', id)
    .eq('is_active', true)
    .eq('is_archived', false)
    .maybeSingle();
  return data as { id: string; name: string; description: string | null; price: number; currency: string; duration_estimate: string | null; image_url: string | null; updated_at: string | null } | null;
}

export async function getUniversityDirectory(): Promise<DirectoryRecord[]> {
  const supabase = createPublicServerClient();
  const { data, error } = await supabase
    .from('universities')
    .select('id, name, official_name, short_name, abbreviation, slug, city, region, logo_url, hero_image_url, landmark_image_url, logo_alt_text, hero_alt_text, institution_type, ownership_type, campus_launch_status, university_aliases(alias)')
    .eq('is_enabled', true)
    .order('name');
  if (error) throw new Error('Campus directory could not be loaded.');
  return (data || []) as DirectoryRecord[];
}

export async function getTotalUniversityCount() {
  const supabase = await createClient();
  const { count } = await supabase
    .from('universities')
    .select('id', { count: 'exact', head: true })
    .eq('is_enabled', true);
  return count || 0;
}

type PublicCampusProfile = Omit<University, 'created_at' | 'updated_at' | 'accreditation_valid_from' | 'is_verified'>;

export const getUniversityBySlug = cache(async (slug: string): Promise<PublicCampusProfile | null> => {
  if (slug.length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const supabase = createPublicServerClient();
  const { data, error } = await supabase
    .from('universities')
    .select('id,name,official_name,short_name,abbreviation,slug,city,region,country,logo_url,hero_image_url,logo_alt_text,hero_alt_text,image_credit,image_source,landmark_image_url,website_url,description,institution_type,ownership_type,accreditation_status,accreditation_valid_until,accreditation_source_url,accreditation_checked_at,campus_launch_status,is_enabled')
    .eq('slug', slug)
    .eq('is_enabled', true)
    .maybeSingle();
  if (error) throw new Error('Campus profile could not be loaded.');
  return data as PublicCampusProfile | null;
});

export async function getFeaturedVendors(limit = 8) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vendors')
    .select(`
      *,
      university:universities(id, name, short_name, slug),
      location:locations!locations_owner_id_fkey(label, address_line, city, latitude, longitude)
    `)
    .eq('is_active', true)
    .order('rating_avg', { ascending: false })
    .limit(limit);
  return (data || []) as unknown as VendorWithRelations[];
}

export async function getVendorsByUniversity(universityId: string, limit = 20, vendorId?: string) {
  const supabase = await createClient();
  let query = supabase
    .from('vendors')
    .select(`
      *,
      university:universities(id, name, short_name, slug),
      location:locations!locations_owner_id_fkey(label, address_line, city, latitude, longitude)
    `)
    .eq('is_active', true)
    .eq('university_id', universityId);
  if (vendorId) query = query.eq('id', vendorId);
  const { data } = await query
    .order('rating_avg', { ascending: false })
    .limit(limit);
  return (data || []) as unknown as VendorWithRelations[];
}

export async function getVendorBySlug(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vendors')
    .select(`
      *, seller_plan_badge,
      university:universities(*)
    `)
    .eq('business_slug', slug)
    .eq('is_active', true)
    .eq('is_verified', true)
    .maybeSingle();
  return data as unknown as VendorWithRelations | null;
}

export async function getVendorLocation(vendorId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('locations')
    .select('*')
    .eq('owner_type', 'vendor')
    .eq('owner_id', vendorId)
    .eq('verification_status', 'verified')
    .order('last_confirmed_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return data as Location | null;
}

export async function getVendorGallery(vendorId: string): Promise<BusinessGalleryItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('business_gallery')
    .select('*')
    .eq('vendor_id', vendorId)
    .order('sort_order')
    .order('created_at', { ascending: true });
  return (data || []) as BusinessGalleryItem[];
}

export async function getVendorProducts(vendorId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('products')
    .select(`
      *,
      business:businesses!inner(id, name, slug, vendor_id)
    `)
    .eq('is_active', true)
    .eq('is_archived', false)
    .eq('business.is_active', true)
    .eq('business.vendor_id', vendorId)
    .order('name');
  return (data || []) as unknown as (Product & { business: Pick<Business, 'id' | 'name' | 'slug' | 'vendor_id'> })[];
}

export async function getVendorServices(vendorId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('services')
    .select(`
      *,
      business:businesses!inner(id, name, slug, vendor_id)
    `)
    .eq('is_active', true)
    .eq('is_archived', false)
    .eq('business.is_active', true)
    .eq('business.vendor_id', vendorId)
    .order('name');
  return (data || []) as unknown as (Service & { business: Pick<Business, 'id' | 'name' | 'slug' | 'vendor_id'> })[];
}

export async function getVendorReviews(vendorId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('reviews')
    .select(`
      *,
      reviewer:review_public_identity
    `)
    .eq('vendor_id', vendorId)
    .eq('is_approved', true)
    .order('created_at', { ascending: false });
  return (data || []) as unknown as (Review & { reviewer: { display_name: string | null; avatar_url: string | null } | null })[];
}

export async function getRelatedVendors(vendor: Vendor, limit = 4) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vendors')
    .select(`
      *,
      university:universities(id, name, short_name, slug)
    `)
    .eq('is_active', true)
    .eq('business_type', vendor.business_type)
    .eq('is_verified', true)
    .eq('university_id', vendor.university_id)
    .neq('id', vendor.id)
    .order('rating_avg', { ascending: false })
    .limit(limit);
  return (data || []) as unknown as VendorWithRelations[];
}

export async function getPublishedEvents(limit = 6, universityId?: string) {
  const supabase = await createClient();
  let query = supabase
    .from('events')
    .select(`
      *,
      university:universities(id, name, short_name, slug)
    `)
    .eq('is_published', true)
    .gte('start_time', new Date().toISOString());
  if (universityId) query = query.eq('university_id', universityId);
  const { data } = await query.order('start_time', { ascending: true }).limit(limit);
  return (data || []) as unknown as (EventItem & { university: Pick<University, 'id' | 'name' | 'short_name' | 'slug'> | null })[];
}

export async function getEventsByUniversity(universityId: string, limit = 6) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('events')
    .select(`
      *,
      university:universities(id, name, short_name, slug)
    `)
    .eq('is_published', true)
    .eq('university_id', universityId)
    .order('start_time', { ascending: true })
    .limit(limit);
  return (data || []) as unknown as (EventItem & { university: Pick<University, 'id' | 'name' | 'short_name' | 'slug'> | null })[];
}

export async function getUpcomingCampusEvents(universityId: string, limit = 6) {
  const supabase = createPublicServerClient();
  const { data, error } = await supabase
    .from('events')
    .select('id,title,slug,description,start_time,location,is_virtual,cover_image_url')
    .eq('is_published', true)
    .eq('university_id', universityId)
    .gte('start_time', new Date().toISOString())
    .order('start_time', { ascending: true })
    .limit(limit);
  return error ? null : (data || []) as Array<Pick<EventItem, 'id' | 'title' | 'slug' | 'description' | 'start_time' | 'location' | 'is_virtual' | 'cover_image_url'>>;
}

export type CampusDiscoveryListing = {
  id: string;
  university_id: string;
  listing_type: 'business' | 'event';
  title: string;
  summary: string | null;
  location: string | null;
  starts_at: string | null;
  ends_at: string | null;
  source_url: string;
  source_label: string;
  external_url: string | null;
  expires_at: string;
};

export async function getPublishedCampusDiscoveries(universityId: string, limit = 12): Promise<CampusDiscoveryListing[]> {
  const supabase = createPublicServerClient();
  const { data, error } = await supabase
    .from('campus_discovery_listings')
    .select('id, university_id, listing_type, title, summary, location, starts_at, ends_at, source_url, source_label, external_url, expires_at')
    .eq('university_id', universityId)
    .eq('status', 'published')
    .gt('expires_at', new Date().toISOString())
    .order('starts_at', { ascending: true, nullsFirst: false })
    .limit(limit);
  return error ? [] : (data || []) as CampusDiscoveryListing[];
}

export async function getUniversityAnnouncementsByUniversity(universityId: string, limit = 6) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('university_announcements')
    .select('id, university_id, title, body, announcement_type, is_active, is_pinned, created_at')
    .eq('university_id', universityId)
    .eq('is_active', true)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data || []) as Array<{
    id: string;
    university_id: string;
    title: string;
    body: string;
    announcement_type: string;
    is_active: boolean;
    is_pinned: boolean;
    created_at: string;
  }>;
}

export type CampusProfileUpdate = {
  id: string;
  source_id: string;
  source_label: string;
  title: string;
  excerpt: string | null;
  canonical_url: string;
  published_at: string | null;
  category: string;
};

export async function getReviewedCampusUpdates(
  university: Pick<University, 'id' | 'slug' | 'name' | 'official_name'>,
  limit = 3,
): Promise<CampusProfileUpdate[]> {
  const supabase = createPublicServerClient();
  const { data: sources, error } = await supabase.from('campus_feed_public_sources')
    .select('source_id,university_name')
    .eq('source_kind', 'campus');
  if (error || !sources) return [];
  const names = new Set([university.name, university.official_name].filter(Boolean).map(campusSearchText));
  const automaticId = `uni-${university.id.replaceAll('-', '').slice(0, 20)}`;
  const sourceIds = sources.filter(({ source_id, university_name }) => (
    source_id === automaticId || names.has(campusSearchText(university_name))
  )).map(({ source_id }) => source_id);
  if (!sourceIds.length) return [];
  const { data: items, error: itemsError } = await supabase.from('campus_feed_public_items')
    .select('id,source_id,source_label,title,excerpt,canonical_url,published_at,category')
    .in('source_id', sourceIds)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('id')
    .limit(limit);
  return itemsError ? [] : (items || []) as CampusProfileUpdate[];
}

export async function getEventBySlug(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('events')
    .select(`
      *,
      university:universities(*)
    `)
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle();
  return data as unknown as (EventItem & { university: University | null }) | null;
}

export async function getVendorCountByUniversity(universityId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from('vendors')
    .select('*', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq('university_id', universityId);
  return count || 0;
}

export async function getTotalVendorCount() {
  const supabase = await createClient();
  const { count } = await supabase
    .from('vendors')
    .select('*', { count: 'exact', head: true })
    .eq('is_active', true);
  return count || 0;
}

export async function getTotalReviewCount() {
  const supabase = await createClient();
  const { count } = await supabase
    .from('reviews')
    .select('*', { count: 'exact', head: true })
    .eq('is_approved', true);
  return count || 0;
}

export async function getTotalProductCount() {
  const supabase = await createClient();
  const { count } = await supabase
    .from('products')
    .select('*', { count: 'exact', head: true })
    .eq('is_active', true);
  return count || 0;
}

export async function getCategoryCounts() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vendors')
    .select('business_type')
    .eq('is_active', true)
    .not('business_type', 'is', null);
  const counts: Record<string, number> = {};
  (data || []).forEach((v) => {
    const cat = v.business_type as string;
    if (cat) counts[cat] = (counts[cat] || 0) + 1;
  });
  return counts;
}

export async function searchAll(query: string, limit = 20) {
  const safeQuery = normalizeSearchTerm(query);
  const safeLimit = Number.isFinite(limit) ? Math.min(20, Math.max(1, Math.trunc(limit))) : 20;
  if (!safeQuery) return { vendors: [], products: [], events: [] };
  const supabase = await createClient();
  const [vendorsResult, productsResult, eventsResult] = await Promise.all([
    supabase
      .from('vendors')
      .select(`id, business_name, business_slug, business_type, description, rating_avg, rating_count, is_verified, is_student_business, university:universities(id, name, short_name, slug)`)
      .eq('is_active', true)
      .or(`business_name.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%,business_type.ilike.%${safeQuery}%`)
      .limit(safeLimit),
    supabase
      .from('products')
      .select(`id, name, slug, description, price, currency, image_url, business:businesses(id, name, slug, vendor_id)`)
      .eq('is_active', true)
      .or(`name.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%`)
      .limit(safeLimit),
    supabase
      .from('events')
      .select(`id, title, slug, description, start_time, location, university:universities(id, name, short_name, slug)`)
      .eq('is_published', true)
      .or(`title.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%`)
      .limit(safeLimit),
  ]);
  return {
    vendors: vendorsResult.data || [],
    products: productsResult.data || [],
    events: eventsResult.data || [],
  };
}
