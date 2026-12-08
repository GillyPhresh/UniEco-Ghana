'use client';

import { publicDisplayName } from '@/lib/community/public-display-name';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { RouteGuard } from '@/lib/auth/route-guard';
import { useAuth } from '@/lib/auth/auth-context';
import { AccountReferrals } from '@/components/referrals/account-referrals';
import { SELLER_UPGRADE_PATH } from '@/lib/auth/registration-access';
import { supabase } from '@/lib/supabase/client';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RegistrationOptionPicker, registrationStringOptions } from '@/components/registration/registration-option-picker';
import { ACADEMIC_DEPARTMENTS, ACADEMIC_FACULTIES, ACADEMIC_PROGRAMMES } from '@/lib/registration/academic-catalog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import dynamic from 'next/dynamic';
import { MAX_SOURCE_BYTES } from '@/lib/profile/photo-crop';
import { getPublicAvatarUrl } from '@/lib/storage/avatar-url';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  User,
  Lock,
  Bell,
  ShieldCheck,
  LogOut,
  Loader2,
  Check,
  AlertCircle,
  Upload,
  Monitor,
  GraduationCap,
  Store,
  Heart,
  Sparkles,
} from 'lucide-react';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import { STUDENT_INTERESTS } from '@/lib/types/student';
import { getStudentPreferences, upsertStudentPreferences, calculateProfileCompletion, updateStudentProfile } from '@/lib/data/student-client';
import type { StudentPreferences } from '@/lib/types/student';

const ProfilePhotoCrop = dynamic(() => import('@/components/profile/profile-photo-crop').then(m => m.ProfilePhotoCrop), {
  loading: () => <p role="status" className="text-sm text-muted-foreground">Opening photo editor…</p>,
});

export default function ProfilePage() {
  return (
    <RouteGuard requireAuth>
      <ProfileContent />
    </RouteGuard>
  );
}

function ProfileContent() {
  const { user, signOut, refreshProfile, registrationAccess } = useAuth();
  const router = useRouter();
  const academicYears = Array.from({ length: new Date().getFullYear() + 13 - 1980 }, (_, index) => new Date().getFullYear() + 12 - index);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState(user?.profile?.full_name || '');
  const [publicNickname, setPublicNickname] = useState(user?.profile?.public_nickname || '');
  const [nameChoice, setNameChoice] = useState<boolean | null>(null);
  const showRegisteredName = nameChoice ?? user?.profile?.show_registered_name ?? false;
  const [phone, setPhone] = useState(user?.profile?.phone || '');
  const [bio, setBio] = useState(user?.profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(getPublicAvatarUrl(user?.profile?.avatar_url));
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [photoMessage, setPhotoMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const [notifSettings, setNotifSettings] = useState({
    email_orders: true,
    email_messages: true,
    email_events: true,
    email_promotions: false,
    push_orders: true,
    push_messages: true,
    push_events: false,
  });

  const [studentPrefs, setStudentPrefs] = useState<StudentPreferences | null>(null);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [academicForm, setAcademicForm] = useState({
    program_of_study: '',
    faculty: '',
    department: '',
    level: '',
    admission_year: undefined as number | undefined,
    graduation_year: undefined as number | undefined,
  });
  const [savingAcademic, setSavingAcademic] = useState(false);
  const [savingInterests, setSavingInterests] = useState(false);
  const [academicSaved, setAcademicSaved] = useState(false);
  const [interestsSaved, setInterestsSaved] = useState(false);
  const profileCompletion = calculateProfileCompletion(user?.profile || {}, user?.studentProfile || null, studentPrefs);

  // Auth profile data loads asynchronously. Hydrate the controlled fields when
  // it arrives so the nickname input does not stay blank after first render.
  useEffect(() => {
    if (!user?.profile) return;
    setFullName(user.profile.full_name || '');
    setPublicNickname(user.profile.public_nickname || '');
    setPhone(user.profile.phone || '');
    setBio(user.profile.bio || '');
  }, [user?.id, user?.profile?.full_name, user?.profile?.public_nickname, user?.profile?.phone, user?.profile?.bio]);

  useEffect(() => {
    if (user?.profile?.notification_settings) {
      setNotifSettings((prev) => ({ ...prev, ...user.profile!.notification_settings as object }));
    }
    if (user?.studentProfile) {
      setAcademicForm({
        program_of_study: user.studentProfile.program_of_study || '',
        faculty: user.studentProfile.faculty || '',
        department: user.studentProfile.department || '',
        level: user.studentProfile.level || '',
        admission_year: user.studentProfile.admission_year || undefined,
        graduation_year: user.studentProfile.graduation_year || undefined,
      });
    }
  }, [user?.profile?.notification_settings, user?.studentProfile]);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    void (async () => {
      const prefs = await getStudentPreferences();
      if (!current) return;
      setStudentPrefs(prefs);
      setSelectedInterests(prefs?.interests || []);
    })();
    return () => { current = false; };
  }, [user?.id]);

  const handleSaveProfile = async () => {
    const nickname = publicNickname.trim();
    if (nickname && (nickname.length < 2 || nickname.length > 30 || /[\u0000-\u001f\u007f]/.test(nickname))) {
      setError('Your public nickname must be 2–30 characters and cannot contain control characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName,
          public_nickname: nickname || null,
          ...(nameChoice === null ? {} : { show_registered_name: nameChoice }),
          phone,
          bio,
        })
        .eq('id', user!.id)
        .select('id, public_nickname')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Your profile was not updated. Refresh the page and try again.');

      setPublicNickname(data.public_nickname || '');
      setSaved(true);
      await refreshProfile().catch(() => undefined);
      setTimeout(() => setSaved(false), 3000);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file || !user) return;
    setPhotoMessage(null);
    const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'];
    const cameraFilename = /\.(?:jpe?g|png|webp|avif|heic|heif)$/i.test(file.name);
    if (!photoTypes.includes(file.type) && !((!file.type || file.type === 'application/octet-stream') && cameraFilename)) {
      setPhotoMessage({ text: 'Choose a JPEG, PNG, WebP, AVIF or phone photo.', error: true });
    } else if (!file.size || file.size > MAX_SOURCE_BYTES) {
      setPhotoMessage({ text: 'Choose a photo smaller than 25 MB.', error: true });
    } else {
      setSelectedPhoto(file);
    }
  };

  const saveProfilePhoto = async (image: Blob) => {
    if (!user || image.type !== 'image/jpeg') throw new Error('Could not prepare the photo. Try again.');
    const path = `${user.id}/avatar-${crypto.randomUUID()}.jpg`;
    const avatars = supabase.storage.from('avatars');
    const { error: uploadError } = await avatars.upload(path, image, {
      contentType: 'image/jpeg', cacheControl: '31536000', upsert: false,
    });
    if (uploadError) throw new Error('Could not upload your photo. Try again.');

    const { data: { publicUrl } } = avatars.getPublicUrl(path);
    const { error: updateError } = await supabase
      .from('profiles').update({ avatar_url: publicUrl }).eq('id', user.id).select('id').single();
    if (updateError) throw new Error('Could not save your new profile photo. Try again.');

    setAvatarUrl(publicUrl);
    setPhotoMessage({ text: 'Profile photo saved.' });
    void refreshProfile().catch(() => undefined);
  };

  const handleChangePassword = async () => {
    setPasswordError(null);
    setPasswordSuccess(false);
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }
    setPasswordSaving(true);
    const { error } = await changePassword(currentPassword, newPassword);
    if (error) {
      setPasswordError(error);
    } else {
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
    setPasswordSaving(false);
  };

  async function changePassword(current: string, next: string) {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user!.email,
      password: current,
    });
    if (signInError) return { error: 'Your current password is incorrect' };
    const { error: updateError } = await supabase.auth.updateUser({ password: next });
    return { error: updateError?.message ?? null };
  }

  const handleSaveNotifications = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ notification_settings: notifSettings })
      .eq('id', user!.id);
    if (error) {
      setError(error.message);
    } else {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
    setSaving(false);
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  const initials = publicDisplayName(user?.profile)
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <>
      <SiteHeader />
      <main className="container max-w-4xl py-4 sm:py-8">
        {/* Profile header card */}
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-border bg-card p-4 sm:gap-5 sm:p-6">
          <Avatar className="h-14 w-14 shrink-0 border-2 border-primary/20 sm:h-20 sm:w-20">
            <AvatarImage src={avatarUrl} alt={publicDisplayName(user?.profile)} />
            <AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 break-words">
            <h1 className="font-display text-2xl font-bold text-foreground">
              {publicDisplayName(user?.profile)}
            </h1>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="secondary">
                {registrationAccess?.buyer_restricted ? 'Student Buyer' : ROLE_LABELS[user?.role || 'student']}
              </Badge>
              {user?.studentProfile && (
                <Badge
                  variant={user.studentProfile.verification_status === 'verified' ? 'default' : 'outline'}
                >
                  <GraduationCap className="mr-1 h-3 w-3" />
                  {user.studentProfile.verification_status === 'verified'
                    ? 'Verified Student'
                    : 'Verification Pending'}
                </Badge>
              )}
              {user?.vendorProfile && (
                <Badge variant="outline">
                  <Store className="mr-1 h-3 w-3" />
                  {user.vendorProfile.verification_status === 'active'
                    ? 'Active Vendor'
                    : 'Vendor Pending'}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Profile completion banner */}
        {user?.studentProfile && profileCompletion < 100 && (
          <div className="mb-6 flex items-center gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <Sparkles className="h-5 w-5 shrink-0 text-primary" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">Profile {profileCompletion}% complete</p>
                <span className="text-xs text-muted-foreground">{profileCompletion < 50 ? 'Getting started' : profileCompletion < 80 ? 'Almost there' : 'Nearly done'}</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-primary/15">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${profileCompletion}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {user && (registrationAccess?.can_student_referral || registrationAccess?.can_vendor_referral || user.role === 'university_admin') &&
          <AccountReferrals key={user.id} userId={user.id} student={Boolean(registrationAccess?.can_student_referral)} business={Boolean(registrationAccess?.can_vendor_referral)} admin={user.role === 'university_admin'} />}
        {registrationAccess?.buyer_restricted && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <div><p className="text-sm font-semibold">Free buyer account</p><p className="mt-1 text-sm text-muted-foreground">Upgrade when you’re ready to sell, post or share a referral link.</p></div>
          <Button asChild variant="outline" className="min-h-11"><Link href={SELLER_UPGRADE_PATH}>{registrationAccess.seller_upgrade_started ? 'Resume seller setup' : 'Upgrade to seller'}</Link></Button>
        </div>}

        {!registrationAccess?.buyer_restricted && (user?.role === 'student' || user?.role === 'student_vendor') ? (
          <div className={`mb-6 rounded-2xl border p-4 ${user.studentProfile?.verification_status === 'verified' ? 'border-success/20 bg-success/5' : user.studentProfile?.verification_status === 'rejected' ? 'border-destructive/20 bg-destructive/5' : 'border-primary/20 bg-primary/5'}`}>
            <div className="flex items-start gap-3">
              <ShieldCheck className={`mt-0.5 h-5 w-5 shrink-0 ${user.studentProfile?.verification_status === 'verified' ? 'text-success' : user.studentProfile?.verification_status === 'rejected' ? 'text-destructive' : 'text-primary'}`} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">
                  {user.studentProfile?.verification_status === 'verified' ? 'You are a verified UniEco student' : user.studentProfile?.verification_status === 'rejected' ? 'Your verification needs an update' : 'Complete your student verification'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {user.studentProfile?.verification_status === 'verified'
                    ? 'Your verified status helps you access student opportunities and makes eligible referrals count.'
                    : user.studentProfile?.verification_status === 'rejected'
                      ? user.studentProfile.rejection_reason || 'Review your academic information and update the required details before resubmitting.'
                      : 'Add accurate academic information and submit the requested student document so our team can review your account.'}
                </p>
                {user.studentProfile?.verification_status !== 'verified' && <p className="mt-2 text-xs font-medium text-primary">Use the Academic tab below to keep your information complete and ready for review.</p>}
              </div>
            </div>
          </div>
        ) : null}

        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList aria-label="Profile settings" className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl sm:grid-cols-6 [&>button]:min-h-11 [&>button]:flex-col [&>button]:px-1 [&>button]:text-xs">
            <TabsTrigger value="profile" className="gap-1.5">
              <User className="h-4 w-4" />
              <span>Profile</span>
            </TabsTrigger>
            <TabsTrigger value="academic" className="gap-1.5">
              <GraduationCap className="h-4 w-4" />
              <span>Academic</span>
            </TabsTrigger>
            <TabsTrigger value="interests" className="gap-1.5">
              <Heart className="h-4 w-4" />
              <span>Interests</span>
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-1.5">
              <Lock className="h-4 w-4" />
              <span>Security</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5">
              <Bell className="h-4 w-4" />
              <span>Alerts</span>
            </TabsTrigger>
            <TabsTrigger value="account" className="gap-1.5"><ShieldCheck className="h-4 w-4" /><span>Account</span></TabsTrigger>
          </TabsList>

          {/* Profile tab */}
          <TabsContent value="profile" className="space-y-6">
            <SettingsCard title="Personal information" description="Update your profile details">
              {(error || saved) && (
                <StatusBanner error={error} success={saved} />
              )}
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={avatarUrl} alt="" />
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <Button ref={photoButton} type="button" variant="outline" className="min-h-11"
                    onClick={() => photoInput.current?.click()}>
                    <Upload aria-hidden="true" className="h-4 w-4" />
                    Change photo
                  </Button>
                  <input ref={photoInput} type="file" hidden
                    accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif"
                    onChange={handleAvatarSelection} />
                </div>
                {photoMessage && <p role={photoMessage.error ? 'alert' : 'status'}
                  className={photoMessage.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
                  {photoMessage.text}
                </p>}
                {selectedPhoto && <ProfilePhotoCrop file={selectedPhoto}
                  onClose={() => setSelectedPhoto(null)} onSave={saveProfilePhoto}
                  onRestoreFocus={() => photoButton.current?.focus()} />}

                <div className="space-y-2">
                  <button type="button" className="block min-h-10 text-sm font-semibold text-primary" onClick={() => {setPublicNickname('');setNameChoice(true);}}>Use my registered name</button>
                  <Label htmlFor="publicNickname">Public nickname (optional)</Label>
                  <Input id="publicNickname" autoComplete="nickname" minLength={2} maxLength={30} value={publicNickname} onChange={(e) => setPublicNickname(e.target.value)} placeholder="Choose how others see you" />
                  <p className="text-xs text-muted-foreground">A nickname always takes priority on posts, stories, comments, reviews and chats, including older ones.</p>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={showRegisteredName} onChange={e => setNameChoice(e.target.checked)} />
                    Show my registered name when I have no nickname
                  </label>
                  <p className="text-sm">Public name after saving: <strong>{publicDisplayName({ public_nickname: publicNickname, full_name: fullName, show_registered_name: showRegisteredName })}</strong></p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fullName">Registered name</Label>
                  <Input id="fullName" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  <p className="text-xs text-muted-foreground">Use the setting above to choose whether others see this name.</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" value={user?.email || ''} disabled className="bg-muted/50" />
                  <p className="text-xs text-muted-foreground">Email cannot be changed here</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">Phone number</Label>
                  <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bio">Bio (optional)</Label>
                  <Textarea
                    id="bio"
                    rows={3}
                    maxLength={300}
                    placeholder="Tell other students about yourself..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">{bio.length}/300 characters</p>
                </div>

                <Button onClick={handleSaveProfile} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saved && <Check className="mr-2 h-4 w-4" />}
                  {saving ? 'Saving...' : saved ? 'Saved!' : 'Save changes'}
                </Button>
              </div>
            </SettingsCard>
          </TabsContent>

          {/* Academic tab */}
          <TabsContent value="academic" className="space-y-6">
            <SettingsCard title="Academic information" description="Your university and programme details">
              {(academicSaved || error) && (
                <StatusBanner error={error} success={academicSaved} />
              )}
              <div className="space-y-4">
                <div className="space-y-2">
                  <RegistrationOptionPicker id="program" label="Programme of study" value={academicForm.program_of_study}
                    options={registrationStringOptions(ACADEMIC_PROGRAMMES, academicForm.program_of_study)}
                    placeholder="Choose your programme" searchPlaceholder="Search programmes"
                    onChange={(value) => setAcademicForm((p) => ({ ...p, program_of_study: value }))} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <RegistrationOptionPicker id="faculty" label="Faculty" value={academicForm.faculty}
                      options={registrationStringOptions(ACADEMIC_FACULTIES, academicForm.faculty)}
                      placeholder="Choose faculty" searchPlaceholder="Search faculties" optional
                      onChange={(value) => setAcademicForm((p) => ({ ...p, faculty: value }))} />
                  </div>
                  <div className="space-y-2">
                    <RegistrationOptionPicker id="department" label="Department" value={academicForm.department}
                      options={registrationStringOptions(ACADEMIC_DEPARTMENTS, academicForm.department)}
                      placeholder="Choose department" searchPlaceholder="Search departments" optional
                      onChange={(value) => setAcademicForm((p) => ({ ...p, department: value }))} />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="level">Level</Label>
                    <Select value={academicForm.level || 'unset'} onValueChange={(value) => setAcademicForm((p) => ({ ...p, level: value === 'unset' ? '' : value }))}>
                      <SelectTrigger id="level"><SelectValue placeholder="Select level" /></SelectTrigger>
                      <SelectContent><SelectItem value="unset">Not set</SelectItem>{['100', '200', '300', '400', '500', '600'].map((level) =>
                        <SelectItem key={level} value={level}>Level {level}</SelectItem>)}<SelectItem value="postgrad">Postgraduate</SelectItem><SelectItem value="graduate">Graduate</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admissionYear">Admission year</Label>
                    <Select value={academicForm.admission_year ? String(academicForm.admission_year) : 'unset'} onValueChange={(value) => setAcademicForm((p) => ({ ...p, admission_year: value === 'unset' ? undefined : Number(value) }))}>
                      <SelectTrigger id="admissionYear"><SelectValue placeholder="Choose year" /></SelectTrigger>
                      <SelectContent className="max-h-64"><SelectItem value="unset">Not set</SelectItem>{academicYears.map((year) => <SelectItem key={year} value={String(year)}>{year}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="graduationYear">Expected graduation</Label>
                    <Select value={academicForm.graduation_year ? String(academicForm.graduation_year) : 'unset'} onValueChange={(value) => setAcademicForm((p) => ({ ...p, graduation_year: value === 'unset' ? undefined : Number(value) }))}>
                      <SelectTrigger id="graduationYear"><SelectValue placeholder="Choose year" /></SelectTrigger>
                      <SelectContent className="max-h-64"><SelectItem value="unset">Not set</SelectItem>{academicYears.map((year) => <SelectItem key={year} value={String(year)}>{year}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                {user?.studentProfile && (
                  <Button
                    onClick={async () => {
                      setSavingAcademic(true);
                      setError(null);
                      const { error: err } = await updateStudentProfile(user.studentProfile!.id, academicForm);
                      if (err) {
                        setError(err);
                      } else {
                        setAcademicSaved(true);
                        await refreshProfile();
                        setTimeout(() => setAcademicSaved(false), 3000);
                      }
                      setSavingAcademic(false);
                    }}
                    disabled={savingAcademic}
                  >
                    {savingAcademic && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {academicSaved && <Check className="mr-2 h-4 w-4" />}
                    {savingAcademic ? 'Saving...' : academicSaved ? 'Saved!' : 'Save academic info'}
                  </Button>
                )}
              </div>
            </SettingsCard>
          </TabsContent>

          {/* Interests tab */}
          <TabsContent value="interests" className="space-y-6">
            <SettingsCard title="Your interests" description="Select what you care about — we use this to personalize your recommendations">
              {(interestsSaved || error) && (
                <StatusBanner error={error} success={interestsSaved} />
              )}
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {STUDENT_INTERESTS.map((interest) => {
                    const selected = selectedInterests.includes(interest);
                    return (
                      <button
                        key={interest}
                        onClick={() => {
                          setSelectedInterests((prev) =>
                            selected ? prev.filter((i) => i !== interest) : [...prev, interest]
                          );
                        }}
                        className={`rounded-full border px-4 py-2 text-sm font-medium transition-all ${
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card text-foreground hover:border-primary/50'
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  {selectedInterests.length} interest{selectedInterests.length !== 1 ? 's' : ''} selected
                </p>
                <Button
                  onClick={async () => {
                    setSavingInterests(true);
                    setError(null);
                    const { error: err } = await upsertStudentPreferences({ interests: selectedInterests });
                    if (err) {
                      setError(err);
                    } else {
                      setInterestsSaved(true);
                      setStudentPrefs(p => p ? { ...p, interests: selectedInterests } : p);
                      setTimeout(() => setInterestsSaved(false), 3000);
                    }
                    setSavingInterests(false);
                  }}
                  disabled={savingInterests}
                >
                  {savingInterests && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {interestsSaved && <Check className="mr-2 h-4 w-4" />}
                  {savingInterests ? 'Saving...' : interestsSaved ? 'Saved!' : 'Save interests'}
                </Button>
              </div>
            </SettingsCard>
          </TabsContent>

          {/* Security tab */}
          <TabsContent value="security" className="space-y-6">
            <SettingsCard title="Change password" description="Update your account password">
              {(passwordError || passwordSuccess) && (
                <StatusBanner error={passwordError} success={passwordSuccess} />
              )}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                  <p className="text-xs text-muted-foreground">
                    At least 8 characters with an uppercase, lowercase, and number
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmNewPassword">Confirm new password</Label>
                  <Input
                    id="confirmNewPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
                <Button onClick={handleChangePassword} disabled={passwordSaving}>
                  {passwordSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {passwordSuccess && <Check className="mr-2 h-4 w-4" />}
                  {passwordSaving ? 'Updating...' : passwordSuccess ? 'Updated!' : 'Update password'}
                </Button>
              </div>
            </SettingsCard>

            <SettingsCard title="Sign out all devices" description="Sign out from every device where you are logged in">
              <SignOutAllButton />
            </SettingsCard>
          </TabsContent>

          {/* Notifications tab */}
          <TabsContent value="notifications" className="space-y-6">
            <SettingsCard title="Notification preferences" description="Choose how you want to be notified">
              <Link href="/dashboard/notifications/preferences" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">Manage device notifications and delivery channels</Link>
              {saved && <StatusBanner success={saved} />}
              <div className="space-y-6">
                <div>
                  <h4 className="mb-3 text-sm font-semibold text-foreground">Email notifications</h4>
                  <div className="space-y-3">
                    <NotifToggle
                      label="Order updates"
                      description="When your order status changes"
                      checked={notifSettings.email_orders}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, email_orders: v }))}
                    />
                    <NotifToggle
                      label="Messages"
                      description="When you receive a new message"
                      checked={notifSettings.email_messages}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, email_messages: v }))}
                    />
                    <NotifToggle
                      label="Events"
                      description="New campus events and reminders"
                      checked={notifSettings.email_events}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, email_events: v }))}
                    />
                    <NotifToggle
                      label="Promotions"
                      description="Deals and promotions from vendors"
                      checked={notifSettings.email_promotions}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, email_promotions: v }))}
                    />
                  </div>
                </div>

                <Separator />

                <div>
                  <h4 className="mb-3 text-sm font-semibold text-foreground">Push notifications</h4>
                  <div className="space-y-3">
                    <NotifToggle
                      label="Order updates"
                      description="When your order status changes"
                      checked={notifSettings.push_orders}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, push_orders: v }))}
                    />
                    <NotifToggle
                      label="Messages"
                      description="When you receive a new message"
                      checked={notifSettings.push_messages}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, push_messages: v }))}
                    />
                    <NotifToggle
                      label="Events"
                      description="Event reminders before they start"
                      checked={notifSettings.push_events}
                      onCheckedChange={(v) => setNotifSettings((p) => ({ ...p, push_events: v }))}
                    />
                  </div>
                </div>

                <Button onClick={handleSaveNotifications} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saved && <Check className="mr-2 h-4 w-4" />}
                  {saving ? 'Saving...' : saved ? 'Saved!' : 'Save preferences'}
                </Button>
              </div>
            </SettingsCard>
          </TabsContent>

          {/* Account tab */}
          <TabsContent value="account" className="space-y-6">
            <SettingsCard title="Account information" description="Your role and verification status">
              <div className="space-y-4">
                <InfoRow label="Role" value={ROLE_LABELS[user?.role || 'student']} />
                <InfoRow label="Account status" value={user?.profile?.status || 'active'} />
                <Separator />
                {user?.studentProfile && (
                  <>
                    <InfoRow
                      label="Student verification"
                      value={user.studentProfile.verification_status}
                    />
                    <InfoRow
                      label="University"
                      value={user.profile?.university?.name || 'Not set'}
                    />
                    <InfoRow
                      label="Programme"
                      value={user.studentProfile.program_of_study || 'Not set'}
                    />
                    <InfoRow label="Level" value={user.studentProfile.level || 'Not set'} />
                  </>
                )}
                {user?.vendorProfile && (
                  <>
                    <Separator />
                    <InfoRow
                      label="Vendor type"
                      value={user.vendorProfile.vendor_type === 'student_vendor' ? 'Student Vendor' : 'External Vendor'}
                    />
                    <InfoRow
                      label="Vendor status"
                      value={user.vendorProfile.verification_status}
                    />
                  </>
                )}
              </div>
            </SettingsCard>

            <SettingsCard title="Sign out" description="End your session on this device.">
              <Button variant="outline" onClick={handleSignOut}>
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </Button>
            </SettingsCard>
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="mb-6">
        <h3 className="font-display text-lg font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

function NotifToggle({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-foreground capitalize">{value}</span>
    </div>
  );
}

function StatusBanner({ error, success }: { error?: string | null; success?: boolean }) {
  if (error) {
    return (
      <div className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }
  if (success) {
    return (
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">
        <Check className="h-4 w-4" />
        <span>Saved successfully</span>
      </div>
    );
  }
  return null;
}

function SignOutAllButton() {
  const { signOutAll } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleSignOutAll = async () => {
    setLoading(true);
    const { error } = await signOutAll();
    if (!error) {
      router.push('/');
    }
    setLoading(false);
  };

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">
        This will sign you out from every device where you are currently logged in,
        including this one.
      </p>
      <Button variant="destructive" onClick={handleSignOutAll} disabled={loading}>
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Sign out from all devices
      </Button>
    </div>
  );
}
