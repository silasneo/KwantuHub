import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { mediaUrl } from "@/lib/storage";
import { Archive, Eye, ImagePlus, MapPin, Pencil, Plus } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { NotificationCenter } from "@/components/NotificationCenter";
import { NotificationPreferences } from "@/components/NotificationPreferences";
import { ContactVerification } from "@/components/ContactVerification";
import { VendorVerificationCenter } from "@/components/VendorVerificationCenter";
import { VendorImageUpload } from "@/components/VendorImageUpload";
import { useDashboardTab } from "@/hooks/useDashboardTab";
import { PortalRequestStatus } from "@/components/PortalRequestStatus";
import { PortalTabs } from "@/components/PortalTabs";
import { toast } from "sonner";
import { ReportConversationDialog } from "@/components/ReportConversationDialog";
import { ReviewReplyComposer, ReviewThread } from "@/components/ReviewThread";
import { LocationPicker } from "@/components/LocationPicker";
import { CollectionPager } from "@/components/CollectionPager";
import { ConversationMessages } from "@/components/ConversationMessages";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

function formatRelativeTime(value: Date | string | null) {
  if (!value) return "No messages yet";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

const LISTING_STATUS_STYLES: Record<string, string> = {
  published: "bg-emerald-100 text-emerald-800",
  draft: "bg-amber-100 text-amber-900",
  hidden: "bg-slate-200 text-slate-800",
  archived: "bg-stone-300 text-stone-800",
};

type ContactField = {
  label: string;
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
};

const REVIEWS_SEEN_KEY = "kwantuhub.vendor.reviewsSeenAt";

function readReviewsSeenAt() {
  try {
    const stored = localStorage.getItem(REVIEWS_SEEN_KEY);
    if (stored) return stored;
    localStorage.setItem(REVIEWS_SEEN_KEY, new Date().toISOString());
  } catch { /* storage unavailable */ }
  return null;
}

function markReviewsSeen() {
  try { localStorage.setItem(REVIEWS_SEEN_KEY, new Date().toISOString()); } catch { /* storage unavailable */ }
}

export default function VendorPortal() {
  const { user, isAuthenticated } = useAuth();
  const { activeTab, setActiveTab, inquiryId } = useDashboardTab(["listings", "inquiries", "analytics", "reviews", "notifications", "profile"] as const, "listings");
  const { data: notificationCount } = trpc.notifications.unreadCount.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 30_000 });
  const [businessName, setBusinessName] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [businessLocation, setBusinessLocation] = useState("");
  const [locationHydrated, setLocationHydrated] = useState(false);
  const { data: enabledCountries } = trpc.marketplace.shipCountries.useQuery(undefined, { staleTime: 10 * 60_000 });
  const [headline, setHeadline] = useState("");
  const [archiveTarget, setArchiveTarget] = useState<{ id: number; title: string } | null>(null);

  const [storeImageBusy, setStoreImageBusy] = useState(false);
  const [logoImages, setLogoImages] = useState<string[]>([]);
  const [coverImages, setCoverImages] = useState<string[]>([]);
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [leadNotes, setLeadNotes] = useState<Record<number, string>>({});
  const [followUpDates, setFollowUpDates] = useState<Record<number, string>>({});
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [imessage, setImessage] = useState("");
  const [instagram, setInstagram] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [serviceArea, setServiceArea] = useState("");
  const [remoteAvailable, setRemoteAvailable] = useState(false);
  const [analyticsCategory, setAnalyticsCategory] = useState("");
  const [analyticsFrom, setAnalyticsFrom] = useState("");
  const [analyticsTo, setAnalyticsTo] = useState("");
  const [standardsAcknowledged, setStandardsAcknowledged] = useState(false);
  const [listingPage, setListingPage] = useState(1);
  const [inquiryPage, setInquiryPage] = useState(1);
  const [reviewPage, setReviewPage] = useState(1);

  const utils = trpc.useUtils();
  const { data: profile, error: profileError, isLoading: loadingProfile } = trpc.vendor.getProfile.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const { data: listingData, error: listingsError, isLoading: loadingListings } = trpc.vendor.listings.useQuery({ page: listingPage }, {
    enabled: isAuthenticated && activeTab === "listings",
  });
  const { data: inquiryData, error: inquiriesError, isLoading: loadingInquiries } = trpc.vendor.inquiries.useQuery({ page: inquiryId ? 1 : inquiryPage, inquiryId: inquiryId ?? undefined }, {
    enabled: isAuthenticated && activeTab === "inquiries",
  });
  const analyticsInput = useMemo(() => ({
    categoryId: analyticsCategory ? Number(analyticsCategory) : undefined,
    from: analyticsFrom || undefined,
    to: analyticsTo || undefined,
  }), [analyticsCategory, analyticsFrom, analyticsTo]);
  const { data: analytics, error: analyticsError } = trpc.vendor.analytics.useQuery(analyticsInput, {
    enabled: isAuthenticated && activeTab === "analytics",
  });
  const { data: reviewData, error: reviewsError } = trpc.vendor.reviews.useQuery({ page: reviewPage }, {
    enabled: isAuthenticated && activeTab === "reviews",
  });
  const { data: leadFunnelData, error: funnelError } = trpc.vendor.leadFunnel.useQuery(analyticsInput, {
    enabled: isAuthenticated && activeTab === "inquiries",
  });
  const { data: categories } = trpc.categories.list.useQuery();
  const [reviewsSeenAt] = useState(() => readReviewsSeenAt());
  const { data: tabSummary } = trpc.vendor.tabSummary.useQuery({ reviewsSeenAt: reviewsSeenAt ?? undefined }, {
    enabled: isAuthenticated, refetchInterval: 30_000,
  });
  useEffect(() => {
    if (activeTab === "reviews") markReviewsSeen();
  }, [activeTab]);
  const listings = listingData?.items;
  const inquiries = inquiryData?.items;
  const reviews = reviewData?.items;

  useEffect(() => {
    if (!profile) return;
    setBusinessName(profile.businessName || "");
    setBusinessDescription(profile.description || "");
    setBusinessLocation(profile.location || "");
    setLocationHydrated(true);
    setHeadline(profile.storefront?.headline || "");
    setPhone(profile.phone || "");
    setWhatsapp(profile.whatsapp || "");
    setImessage(profile.imessage || "");
    setInstagram(profile.instagram || "");
    setContactEmail(profile.contactEmail || "");
    setWebsite(profile.website || "");
    setServiceArea(profile.serviceArea || "");
    setRemoteAvailable(Boolean(profile.remoteAvailable));
    setStandardsAcknowledged(Boolean(profile.standardsAcknowledgedAt));
    setLogoImages(profile.storefront?.logoUrl ? [profile.storefront.logoUrl] : []);
    setCoverImages(profile.storefront?.coverUrl ? [profile.storefront.coverUrl] : []);
  }, [profile]);

  const archiveListingMutation = trpc.vendor.archiveListing.useMutation({
    onSuccess: () => { setArchiveTarget(null); utils.vendor.listings.invalidate(); utils.vendor.tabSummary.invalidate(); },
  });

  const replyMutation = trpc.vendor.replyInquiry.useMutation({
    onSuccess: (_, vars) => {
      setReplyText(prev => ({ ...prev, [vars.inquiryId]: "" }));
      utils.vendor.inquiries.invalidate();
      utils.vendor.tabSummary.invalidate();
      utils.buyer.messages.invalidate();
    },
  });
  const markInquiryRead = trpc.vendor.markInquiryRead.useMutation({
    onSuccess: () => { utils.vendor.inquiries.invalidate(); utils.vendor.tabSummary.invalidate(); utils.buyer.messages.invalidate(); },
  });
  const closeInquiryMutation = trpc.vendor.closeInquiry.useMutation({
    onSuccess: () => utils.vendor.inquiries.invalidate(),
  });
  const reopenInquiryMutation = trpc.vendor.reopenInquiry.useMutation({
    onSuccess: () => utils.vendor.inquiries.invalidate(),
  });
  const archiveInquiryMutation = trpc.vendor.archiveInquiry.useMutation({
    onSuccess: () => utils.vendor.inquiries.invalidate(),
  });
  const unarchiveInquiryMutation = trpc.vendor.unarchiveInquiry.useMutation({
    onSuccess: () => utils.vendor.inquiries.invalidate(),
  });
  const updateLeadStageMutation = trpc.vendor.updateLeadStage.useMutation({
    onSuccess: () => utils.vendor.inquiries.invalidate(),
  });
  const [reportingInquiry, setReportingInquiry] = useState<{ id: number; name: string } | null>(null);
  const reportConversationMutation = trpc.vendor.reportConversation.useMutation({
    onSuccess: () => {
      setReportingInquiry(null);
      toast.success("Report sent", { description: "Our moderators will review this conversation privately." });
    },
    onError: error => toast.error(error.message || "Couldn't send report"),
  });
  const replyToReview = trpc.vendor.replyToReview.useMutation({
    onSuccess: () => { toast.success("Response posted"); utils.vendor.reviews.invalidate(); },
    onError: error => toast.error(error.message || "Couldn't post response"),
  });

  const saveProfileMutation = trpc.vendor.saveProfile.useMutation({
    onSuccess: () => utils.vendor.getProfile.invalidate(),
  });
  const saveStoreMedia = trpc.vendor.saveStorefrontMedia.useMutation({
    onSuccess: () => utils.vendor.getProfile.invalidate(),
  });
  const cleanupImages = trpc.vendor.cleanupImages.useMutation();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
        <SiteHeader />
        <main className="flex-1 max-w-4xl mx-auto px-4 py-20 text-center">
          <h2 className="text-3xl font-serif font-bold text-[#0a0a0a] mb-4">
            Vendor Access Required
          </h2>
          <p className="text-[#68635c] font-serif mb-6">
            Sign in to manage your vendor storefront, listings, and inquiries.
          </p>
          <Link
            href="/login"
            className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-6 py-3 rounded"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const isApproved = profile?.approvalStatus === "approved";
  const contactFields: ContactField[] = [
    {
      label: "Phone",
      value: phone,
      setValue: setPhone,
      placeholder: "e.g. +1 713 555 0148",
    },
    {
      label: "WhatsApp",
      value: whatsapp,
      setValue: setWhatsapp,
      placeholder: "International number or link",
    },
    {
      label: "iMessage",
      value: imessage,
      setValue: setImessage,
      placeholder: "Apple ID email or number",
    },
    {
      label: "Instagram",
      value: instagram,
      setValue: setInstagram,
      placeholder: "@yourhandle",
    },
    {
      label: "Contact email",
      value: contactEmail,
      setValue: setContactEmail,
      placeholder: "hello@yourbrand.com",
    },
    {
      label: "Website",
      value: website,
      setValue: setWebsite,
      placeholder: "https://yourbrand.com",
    },
  ];

  return (
    <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-12 w-full">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#fe8129] block mb-2">
              VENDOR WORKSPACE
            </span>
            <h1 className="text-4xl sm:text-5xl font-serif font-bold text-[#0a0a0a]">
              {profile?.businessName || "Vendor Portal"}
            </h1>
            <p className="text-xs text-[#68635c] mt-1">
              Status:{" "}
              <span
                className={`font-bold uppercase ${isApproved ? "text-green-700" : "text-amber-700"}`}
              >
                {profile?.approvalStatus || "Pending Application"}
              </span>
            </p>
          </div>

          {profile?.storefront && (
            <Link
              href={`/storefronts/${profile.storefront.slug}?preview=1`}
              className="text-xs font-bold uppercase tracking-wider text-[#d71466] border border-[#d71466] px-4 py-2 rounded hover:bg-[#d71466] hover:text-white transition"
            >
              Preview Storefront →
            </Link>
          )}
        </div>

        {!isApproved && (
          <div className="bg-[#fffbeb] border border-[#fde68a] text-[#92400e] p-6 rounded mb-8 text-sm">
            <h4 className="font-bold text-base mb-1">
              Your vendor application is under review
            </h4>
            <p>
              An administrator will review your vendor profile before listings
              are published to the public marketplace. Complete activation before
              saving listings; publication also requires administrator approval.
            </p>
          </div>
        )}

        {/* Navigation Tabs */}
        <PortalTabs
          label="Vendor portal sections"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "listings", label: "Listings Catalog", count: tabSummary?.listings },
            { id: "inquiries", label: "Buyer Inquiries", count: tabSummary?.inquiries, unread: tabSummary?.unreadConversations, unreadLabel: "conversations with unread messages" },
            { id: "analytics", label: "Analytics" },
            { id: "reviews", label: "Reviews", count: tabSummary?.reviews, unread: activeTab === "reviews" ? 0 : tabSummary?.newReviews, unreadLabel: "new reviews" },
            { id: "notifications", label: "Notifications", unread: notificationCount?.unreadCount, unreadLabel: "unread notifications" },
            { id: "profile", label: "Profile & Settings" },
          ]}
        />

        <PortalRequestStatus queries={[{ error: profileError, isLoading: loadingProfile }, { error: listingsError, isLoading: loadingListings }, { error: inquiriesError, isLoading: loadingInquiries }, { error: analyticsError }, { error: reviewsError }, { error: funnelError }]}
          mutations={[archiveListingMutation, replyMutation, markInquiryRead, closeInquiryMutation, reopenInquiryMutation, archiveInquiryMutation, unarchiveInquiryMutation, updateLeadStageMutation, reportConversationMutation, saveProfileMutation, saveStoreMedia, cleanupImages]}
          onRetry={() => { utils.vendor.invalidate(); }}>
          <Link href="/vendor/onboarding" className="underline block">Review vendor activation requirements</Link>
        </PortalRequestStatus>
        {activeTab === "inquiries" && inquiryId && <p className="mb-4"><Link href="/vendor?tab=inquiries" className="underline">Show all conversations</Link></p>}
        {activeTab === "inquiries" && inquiryId && inquiries && !inquiries.some(inquiry => inquiry.id === inquiryId) && <p role="alert" className="form-error mb-4">The linked conversation is unavailable in this account. Choose another conversation or <Link href="/support" className="underline">contact support</Link>.</p>}

        {activeTab === "inquiries" && <CollectionPager pagination={inquiryData?.pagination} onPage={setInquiryPage} label="Conversations" />}
        {activeTab === "reviews" && <CollectionPager pagination={reviewData?.pagination} onPage={setReviewPage} label="Reviews" />}
        <AlertDialog open={Boolean(archiveTarget)} onOpenChange={open => { if (!open && !archiveListingMutation.isPending) setArchiveTarget(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Archive {archiveTarget?.title}?</AlertDialogTitle>
              <AlertDialogDescription>This removes the listing from public discovery, not your account. Existing inquiries and reviews are preserved. You can edit and republish later if eligible.</AlertDialogDescription>
            </AlertDialogHeader>
            {archiveListingMutation.error && <p role="alert" className="form-error">{archiveListingMutation.error.message}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={archiveListingMutation.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={archiveListingMutation.isPending} onClick={event => {
                event.preventDefault();
                if (archiveTarget) archiveListingMutation.mutate({ id: archiveTarget.id });
              }}>{archiveListingMutation.isPending ? "Archiving…" : "Confirm archive"}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {activeTab === "notifications" && (
          <div className="max-w-3xl">
            <NotificationCenter mode="panel" />
          </div>
        )}
        {/* Listings Tab */}
        {activeTab === "listings" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/vendor/listings/new" className="brand-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:shadow-lg">
                <Plus className="h-4 w-4" /> Add new listing
              </Link>
              <div>
                <h3 className="font-serif text-2xl font-bold text-[#0a0a0a]">Your listings</h3>
                <p className="text-xs text-[#68635c]">{listingData?.pagination?.total ?? listings?.length ?? 0} total · products and services buyers can discover</p>
              </div>
            </div>
            {listingsError ? null : loadingListings ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-80 animate-pulse rounded-2xl border border-[#d9d0c4] bg-white" />)}
              </div>
            ) : (listings?.length || 0) === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#d9d0c4] bg-white p-10 text-center">
                <ImagePlus className="mx-auto h-10 w-10 text-[#d71466]" />
                <p className="mt-3 font-serif text-xl font-bold text-[#0a0a0a]">No listings yet</p>
                <p className="mt-1 text-sm text-[#68635c]">Add your first product or service with photos, a price and your location.</p>
                <Link href="/vendor/listings/new" className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d71466] px-5 py-2 text-sm font-semibold text-[#d71466] hover:bg-[#fdf2f6]"><Plus className="h-4 w-4" />Add new listing</Link>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {listings?.map(item => (
                  <article key={item.id} className="group flex flex-col overflow-hidden rounded-2xl border border-[#d9d0c4] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                    <Link href={`/vendor/listings/${item.id}/edit`} className="relative block aspect-[4/3] bg-[#faf6f0]" aria-label={`Edit ${item.title}`}>
                      {item.media[0] ? <img src={mediaUrl(item.media[0].url)} alt="" className="h-full w-full object-cover" loading="lazy" />
                        : <span className="grid h-full place-items-center text-xs text-[#8a8378]"><ImagePlus className="h-8 w-8" /></span>}
                      <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider shadow-sm ${LISTING_STATUS_STYLES[item.status] ?? "bg-gray-100 text-gray-800"}`}>{item.status}</span>
                      {item.media.length > 1 && <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">{item.media.length} photos</span>}
                    </Link>
                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#d71466]">{item.listingType}</p>
                      <h4 className="mt-1 line-clamp-2 font-serif text-lg font-bold leading-snug text-[#0a0a0a]">{item.title}</h4>
                      <p className="mt-1 text-sm font-semibold text-[#0a0a0a]">{item.priceIndication || "Inquire"}</p>
                      {(item.location || item.remoteAvailable) && <p className="mt-1 flex items-center gap-1 text-xs text-[#68635c]"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{[item.location, item.remoteAvailable ? "Remote available" : ""].filter(Boolean).join(" · ")}</span></p>}
                      <div className="mt-auto flex items-center gap-2 border-t border-[#eee8df] pt-3 mt-4">
                        <Link href={`/vendor/listings/${item.id}/edit`} className="inline-flex items-center gap-1.5 rounded-full bg-[#0a0a0a] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#d71466]"><Pencil className="h-3.5 w-3.5" />Edit</Link>
                        <Link href={`/listings/${item.slug}?preview=1`} className="inline-flex items-center gap-1.5 rounded-full border border-[#d9d0c4] px-3 py-1.5 text-xs font-semibold text-[#0a0a0a] hover:border-[#d71466] hover:text-[#d71466]"><Eye className="h-3.5 w-3.5" />Preview</Link>
                        {item.status !== "archived" && <button type="button" aria-label={`Archive ${item.title}`} title="Archive listing" className="ml-auto grid h-8 w-8 place-items-center rounded-full text-[#68635c] hover:bg-red-50 hover:text-red-700" disabled={archiveListingMutation.isPending} onClick={() => setArchiveTarget({ id: item.id, title: item.title })}><Archive className="h-4 w-4" /></button>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <CollectionPager pagination={listingData?.pagination} onPage={setListingPage} label="Listings" />
          </div>
        )}

        {/* Inquiries Tab */}
        {activeTab === "inquiries" && (
          <div className="space-y-6">
            {/* Vendor Lead Conversion Funnel */}
            <div className="bg-white border border-[#d9d0c4] p-5 rounded space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-serif font-bold text-xl text-[#0a0a0a]">
                    Your Inquiry Lead Funnel
                  </h3>
                  <p className="text-xs text-[#68635c] font-serif">
                    Track buyer engagement from initial question to completed sale.
                  </p>
                </div>
                <strong className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded">
                  {Math.round((leadFunnelData?.conversionRate || 0) * 100)}% Win Rate
                </strong>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-center text-xs">
                <div className="p-2.5 bg-[#faf6f0] border border-[#eee8df] rounded">
                  <span className="text-[10px] font-bold uppercase text-[#68635c] block">New</span>
                  <strong className="font-serif text-base text-[#0a0a0a] block mt-0.5">{leadFunnelData?.counts.new_inquiry || 0}</strong>
                </div>
                <div className="p-2.5 bg-[#faf6f0] border border-[#eee8df] rounded">
                  <span className="text-[10px] font-bold uppercase text-[#68635c] block">Contacted</span>
                  <strong className="font-serif text-base text-[#0a0a0a] block mt-0.5">{leadFunnelData?.counts.contacted || 0}</strong>
                </div>
                <div className="p-2.5 bg-[#faf6f0] border border-[#eee8df] rounded">
                  <span className="text-[10px] font-bold uppercase text-[#68635c] block">Quotes Sent</span>
                  <strong className="font-serif text-base text-[#0a0a0a] block mt-0.5">{leadFunnelData?.counts.quote_sent || 0}</strong>
                </div>
                <div className="p-2.5 bg-[#faf6f0] border border-[#eee8df] rounded">
                  <span className="text-[10px] font-bold uppercase text-emerald-800 block">Deals Won</span>
                  <strong className="font-serif text-base text-emerald-800 block mt-0.5">{leadFunnelData?.counts.deal_won || 0}</strong>
                </div>
                <div className="p-2.5 bg-[#faf6f0] border border-[#eee8df] rounded">
                  <span className="text-[10px] font-bold uppercase text-[#8c827a] block">Lost / Closed</span>
                  <strong className="font-serif text-base text-[#8c827a] block mt-0.5">{leadFunnelData?.counts.deal_lost || 0}</strong>
                </div>
              </div>
            </div>

            {(inquiries?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-12 rounded text-center text-[#68635c] font-serif">
                No customer inquiries yet. Buyer questions about your items will
                appear here.
              </div>
            ) : (
              inquiries?.map(inq => (
                <div
                  key={inq.id}
                  id={`inquiry-${inq.id}`}
                  tabIndex={-1}
                  className="bg-white border border-[#d9d0c4] p-6 rounded shadow-xs"
                >
                  <div className="flex justify-between items-start mb-4 border-b border-[#eee8df] pb-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#fe8129] block">
                        Buyer: {inq.buyer.name || "Community Customer"} (
                        {inq.buyer.email})
                      </span>
                      <h3 className="font-serif font-bold text-xl text-[#0a0a0a]">
                        {inq.subject}
                      </h3>
                      <span className="text-xs text-[#68635c]">
                        Regarding: {inq.listing.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {inq.unreadCount > 0 && (
                        <span className="rounded-full bg-[#d71466] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                          {inq.unreadCount} unread
                        </span>
                      )}
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded ${
                        inq.status === "open"
                          ? "bg-[#ecfdf5] text-[#065f46]"
                          : "bg-[#f3f4f6] text-[#4b5563]"
                      }`}>
                        {inq.status}
                      </span>
                    </div>
                  </div>

                  <p className="mb-4 text-xs font-bold uppercase tracking-wider text-[#68635c]">
                    {inq.conversationState === "awaiting_vendor"
                      ? "Awaiting your reply"
                      : inq.conversationState === "awaiting_buyer"
                        ? "Awaiting buyer reply"
                        : inq.conversationState === "resolved"
                          ? "Conversation resolved"
                          : inq.conversationState === "archived"
                            ? "Conversation archived"
                            : "Conversation open"}
                  </p>
                  <p className="mb-4 text-xs text-[#888]">
                    Last activity {formatRelativeTime(inq.lastMessageAt)}
                    {inq.responseTimeSeconds !== null &&
                      ` · First response ${Math.max(1, Math.round(inq.responseTimeSeconds / 60))}m`}
                  </p>

                  <ConversationMessages
                    inquiryId={inq.id}
                    viewerId={user!.id}
                    otherName={inq.buyer.name || "Buyer"}
                    onOpen={() => { if (inq.unreadCount > 0) markInquiryRead.mutate({ inquiryId: inq.id }); }}
                  />

                  <button
                    type="button"
                    onClick={() => markInquiryRead.mutate({ inquiryId: inq.id })}
                    disabled={inq.unreadCount === 0 || markInquiryRead.isPending}
                    className="mb-3 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:text-[#b8b0a5] disabled:no-underline disabled:cursor-default"
                  >
                    {inq.unreadCount > 0 ? "Mark messages read" : "All messages read"}
                  </button>

                  {inq.moderatorSuspendedAt && <p role="status" className="p-3 border border-amber-300 bg-amber-50 text-sm">A moderator has restricted this conversation. Replies and state changes are disabled. Contact support for help.</p>}
                  <fieldset disabled={Boolean(inq.moderatorSuspendedAt)} className="disabled:opacity-60">
                  {/* Vendor Lead Stage & Private Notes (Protected - Never Exposed to Buyers) */}
                  <div className="my-4 p-4 bg-[#faf6f0] border border-[#eee8df] rounded space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#68635c] block">
                          Lead Stage (Vendor Only)
                        </span>
                        <select
                          value={inq.leadStage || "new_inquiry"}
                          onChange={e =>
                            updateLeadStageMutation.mutate({
                              inquiryId: inq.id,
                              stage: e.target.value as any,
                              notes: leadNotes[inq.id] !== undefined ? leadNotes[inq.id] : (inq.vendorPrivateNotes || undefined),
                            })
                          }
                          disabled={updateLeadStageMutation.isPending}
                          className="text-xs font-serif border border-[#d9d0c4] rounded px-2.5 py-1 bg-white mt-1"
                        >
                          <option value="new_inquiry">New Inquiry</option>
                          <option value="contacted">Contacted</option>
                          <option value="quote_sent">Quote / Details Sent</option>
                          <option value="deal_won">Deal Won (Success)</option>
                          <option value="deal_lost">Deal Lost / Closed</option>
                        </select>
                      </div>
                      {inq.leadStage === "deal_won" && (
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
                          ★ Deal Won
                        </span>
                      )}
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#68635c] block">
                          Follow-up Date
                        </span>
                        <input
                          type="date"
                          value={followUpDates[inq.id] || (inq.followUpDate ? new Date(inq.followUpDate).toISOString().slice(0, 10) : "")}
                          onChange={e => {
                            const val = e.target.value;
                            setFollowUpDates(prev => ({ ...prev, [inq.id]: val }));
                            if (val) {
                              updateLeadStageMutation.mutate({
                                inquiryId: inq.id,
                                stage: (inq.leadStage as any) || "new_inquiry",
                                followUpDate: new Date(val),
                              });
                            }
                          }}
                          className="text-xs border border-[#d9d0c4] rounded px-2.5 py-1 bg-white mt-1"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[#68635c] block mb-1">
                        Private Vendor Notes (Buyers never see this)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={leadNotes[inq.id] !== undefined ? leadNotes[inq.id] : (inq.vendorPrivateNotes || "")}
                          onChange={e => setLeadNotes(prev => ({ ...prev, [inq.id]: e.target.value }))}
                          placeholder="e.g. Buyer asked for custom dimensions, offered $120..."
                          className="flex-1 text-xs border border-[#d9d0c4] rounded px-3 py-1.5 bg-white font-serif"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateLeadStageMutation.mutate({
                              inquiryId: inq.id,
                              stage: (inq.leadStage as any) || "new_inquiry",
                              notes: leadNotes[inq.id] || "",
                            })
                          }
                          disabled={updateLeadStageMutation.isPending}
                          className="text-[11px] font-bold uppercase tracking-wider text-[#0a0a0a] border border-[#d9d0c4] px-3 py-1.5 rounded hover:bg-white"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  </div>

                  {inq.status === "open" && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          value={replyText[inq.id] || ""}
                          onChange={e => setReplyText(prev => ({ ...prev, [inq.id]: e.target.value }))}
                          placeholder="Write your reply to the buyer..."
                          className="flex-1 text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0]"
                        />
                        <button
                          type="button"
                          onClick={() => replyMutation.mutate({ inquiryId: inq.id, message: replyText[inq.id] || "" })}
                          disabled={replyMutation.isPending || !replyText[inq.id]?.trim()}
                          className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-6 py-2 rounded cursor-pointer disabled:opacity-50"
                        >
                          Send Reply
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => closeInquiryMutation.mutate({ inquiryId: inq.id })}
                        disabled={closeInquiryMutation.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466]"
                      >
                        Mark conversation resolved
                      </button>
                    </div>
                  )}
                  {inq.status === "closed" && (
                    <div className="flex flex-wrap gap-4">
                      <button
                        type="button"
                        onClick={() => reopenInquiryMutation.mutate({ inquiryId: inq.id })}
                        disabled={reopenInquiryMutation.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:opacity-50"
                      >
                        Reopen conversation
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveInquiryMutation.mutate({ inquiryId: inq.id })}
                        disabled={archiveInquiryMutation.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                      >
                        Archive
                      </button>
                    </div>
                  )}
                  {inq.status === "open" && (
                    <button
                      type="button"
                      onClick={() => archiveInquiryMutation.mutate({ inquiryId: inq.id })}
                      disabled={archiveInquiryMutation.isPending}
                      className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                    >
                      Archive conversation
                    </button>
                  )}
                  {inq.status === "archived" && (
                    <button
                      type="button"
                      onClick={() => unarchiveInquiryMutation.mutate({ inquiryId: inq.id })}
                      disabled={unarchiveInquiryMutation.isPending}
                      className="text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:opacity-50"
                    >
                      Unarchive conversation
                    </button>
                  )}
                  </fieldset>
                  <button
                    type="button"
                    onClick={() => setReportingInquiry({ id: inq.id, name: inq.buyer.name || "this buyer" })}
                    disabled={reportConversationMutation.isPending}
                    className="mt-4 block text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                  >
                    Report conversation
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "analytics" && (
          <section className="space-y-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#d71466]">
                Engagement overview
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a]">
                How your catalog is moving
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded border border-[#d9d0c4] bg-white p-4">
              <select value={analyticsCategory} onChange={event => setAnalyticsCategory(event.target.value)} className="text-xs border border-[#d9d0c4] rounded px-2 py-2 bg-[#faf6f0]"><option value="">All categories</option>{categories?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
              <input type="date" value={analyticsFrom} onChange={event => setAnalyticsFrom(event.target.value)} className="text-xs border border-[#d9d0c4] rounded px-2 py-2 bg-[#faf6f0]" aria-label="Analytics from date" />
              <input type="date" value={analyticsTo} onChange={event => setAnalyticsTo(event.target.value)} className="text-xs border border-[#d9d0c4] rounded px-2 py-2 bg-[#faf6f0]" aria-label="Analytics to date" />
            </div>
            <div className="portal-metrics">
              <div className="portal-metric">
                <strong>{analytics?.views || 0}</strong>
                <span>Listing views</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.saves || 0}</strong>
                <span>Saves</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.contactReveals || 0}</strong>
                <span>Contact reveals</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.inquiries || 0}</strong>
                <span>Inquiries</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.listings || 0}</strong>
                <span>Total listings</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.unread || 0}</strong>
                <span>Unread leads</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics ? `${Math.round((analytics.responseRate || 0) * 100)}%` : "0%"}</strong>
                <span>Response rate</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.resolved || 0}</strong>
                <span>Resolved inquiries</span>
              </div>
              <div className="portal-metric">
                <strong>{analytics?.averageResponseSeconds ? `${Math.round(analytics.averageResponseSeconds / 3600)}h` : "—"}</strong>
                <span>Avg response time</span>
              </div>
            </div>
            <div className="bg-white border border-[#d9d0c4] p-6 rounded font-serif text-[#68635c]">
              Engagement signals are recorded when buyers view, save, inquire,
              or reveal a configured contact channel. Use these metrics to
              decide which offerings need a stronger story or new imagery.
            </div>
            <div className="bg-white border border-[#d9d0c4] rounded overflow-hidden">
              <div className="border-b border-[#eee8df] p-5"><h3 className="font-serif text-2xl font-bold text-[#0a0a0a]">Top inquiry listings</h3><p className="text-sm text-[#68635c] font-serif mt-1">Ranked by inquiry volume for the selected scope.</p></div>
              <div className="divide-y divide-[#eee8df]">
                {(analytics?.topListings || []).map(item => <div key={item.listingId} className="flex justify-between gap-4 px-5 py-4"><span className="font-serif">{item.title}</span><strong className="text-sm text-[#d71466]">{item.inquiries} inquiries</strong></div>)}
                {!analytics?.topListings?.length && <p className="px-5 py-6 font-serif text-sm text-[#68635c]">No inquiry activity in this scope yet.</p>}
              </div>
            </div>
          </section>
        )}

        {activeTab === "reviews" && (
          <section className="space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#fe8129]">
                Community feedback
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a]">
                Ratings & reviews
              </h2>
            </div>
            {(reviews?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-10 rounded text-center font-serif text-[#68635c]">
                Approved buyer reviews will appear here as the community engages
                with your listings.
              </div>
            ) : (
              reviews?.map(({ review, buyer, listing, replies }) => (
                <article
                  key={review.id}
                  className="bg-white border border-[#d9d0c4] p-6 rounded"
                >
                  <h3 className="font-serif text-xl font-bold mb-4 pb-3 border-b border-[#eee8df]">
                    {listing.title}
                  </h3>
                  <ReviewThread
                    review={review}
                    authorName={buyer.name || "Community buyer"}
                    replies={replies}
                    footer={
                      <ReviewReplyComposer
                        actor="vendor"
                        replies={replies}
                        pending={replyToReview.isPending}
                        onSubmit={(body, reset) => replyToReview.mutate({ reviewId: review.id, body }, { onSuccess: reset })}
                      />
                    }
                  />
                </article>
              ))
            )}
          </section>
        )}

        {activeTab === "profile" && (
          <section className="grid grid-cols-1 lg:grid-cols-[1fr_0.8fr] gap-8">
            <div className="bg-white border border-[#d9d0c4] p-6 rounded">
              <p className="text-xs font-bold uppercase tracking-widest text-[#d71466] mb-1">
                Vendor settings
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a] mb-2">
                Business details & contact channels
              </h2>
              <div className="space-y-3 mb-6">
                <label className="block text-sm">Business name<input className="block w-full border p-2" maxLength={255} value={businessName} onChange={event => setBusinessName(event.target.value)} /></label>
                <label className="block text-sm">Headline<input className="block w-full border p-2" maxLength={255} value={headline} onChange={event => setHeadline(event.target.value)} /></label>
                <label className="block text-sm">Business description<textarea className="block w-full border p-2" maxLength={10000} rows={4} value={businessDescription} onChange={event => setBusinessDescription(event.target.value)} /></label>
                <div className="block text-sm">
                  <span className="mb-1 block">Business location</span>
                  {/* Mount after the saved location loads so the picker can preselect it. */}
                  {locationHydrated
                    ? <LocationPicker value={businessLocation} onChange={setBusinessLocation} disabled={saveProfileMutation.isPending} preferredCountries={(enabledCountries?.countries ?? []).map(item => item.countryCode)} />
                    : <p className="text-xs text-[#68635c]">Loading location…</p>}
                </div>
                <p className="text-xs">These are public business details, not legal identity. Changes do not remove an administrator suspension.</p>
              </div>
              <p className="font-serif text-sm text-[#68635c] mb-6">
                Choose which channels buyers can reveal from an individual
                listing. Leave a field blank to keep it private.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {contactFields.map(field => (
                  <label
                    key={field.label}
                    className="text-xs font-bold uppercase tracking-wider text-[#68635c]"
                  >
                    {field.label}
                    <input
                      type="text"
                      value={field.value}
                      onChange={event => field.setValue(event.target.value)}
                      placeholder={field.placeholder}
                      className="mt-1 w-full text-sm normal-case tracking-normal border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif"
                    />
                  </label>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="text-xs font-bold uppercase tracking-wider text-[#68635c]">
                  Service area
                  <input type="text" value={serviceArea} onChange={event => setServiceArea(event.target.value)} placeholder="e.g. Greater Toronto + remote" className="mt-1 w-full text-sm normal-case tracking-normal border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif" />
                  <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-[#888]">Tell buyers where you can deliver or serve.</span>
                </label>
                <label className="flex items-start gap-3 text-sm font-serif text-[#333] sm:pt-5">
                  <input type="checkbox" checked={remoteAvailable} onChange={event => setRemoteAvailable(event.target.checked)} className="mt-1 accent-[#d71466]" />
                  <span><strong className="block text-xs uppercase tracking-wider text-[#68635c]">Remote delivery available</strong><span className="text-[11px] text-[#888]">Show a clear remote option on your public profile.</span></span>
                </label>
              </div>
              <section className="my-6 space-y-4 border-t pt-4">
                <h3 className="font-bold">Storefront images</h3>
                <VendorImageUpload label="Storefront logo" value={logoImages} onChange={setLogoImages} onBusy={setStoreImageBusy} disabled={saveStoreMedia.isPending || storeImageBusy} />
                <VendorImageUpload label="Storefront cover" value={coverImages} onChange={setCoverImages} onBusy={setStoreImageBusy} disabled={saveStoreMedia.isPending || storeImageBusy} />
                <button type="button" className="border rounded p-2 text-xs" disabled={saveStoreMedia.isPending || storeImageBusy}
                  onClick={() => saveStoreMedia.mutate({ logoUrl: logoImages[0] ?? null, coverUrl: coverImages[0] ?? null })}>Save storefront images</button>
                {saveStoreMedia.error && <p role="alert" className="text-red-700 text-xs">{saveStoreMedia.error.message}</p>}
                {saveStoreMedia.isSuccess && <p role="status" className="text-xs">Storefront images saved.</p>}
                <p className="text-xs">Unused uploads older than 24 hours are cleaned on your next upload, or use cleanup below. Saved or shared seed images are never removed.</p>
                <button type="button" className="text-xs underline" disabled={cleanupImages.isPending} onClick={() => cleanupImages.mutate()}>Clean unused uploads</button>
                {cleanupImages.error && <p role="alert" className="text-red-700 text-xs">{cleanupImages.error.message}</p>}
                {cleanupImages.data && <p role="status" className="text-xs">Removed {cleanupImages.data.deleted} unused uploads.</p>}
              </section>
              <label className="mt-6 flex items-start gap-3 text-sm font-serif text-[#333]">
                <input type="checkbox" checked={standardsAcknowledged} onChange={event => setStandardsAcknowledged(event.target.checked)} className="mt-1 accent-[#d71466]" />
                <span>I confirm that my listings, service area, availability, and contact information are accurate and that I will respond to community inquiries in good faith.</span>
              </label>
              <button
                type="button"
                className="mt-6 text-xs font-bold uppercase tracking-wider text-white brand-gradient px-6 py-3 rounded disabled:opacity-50"
                disabled={
                  saveProfileMutation.isPending || !businessName.trim()
                }
                onClick={() =>
                  saveProfileMutation.mutate({
                    businessName: businessName.trim(),
                    description: businessDescription,
                    location: businessLocation,
                    headline: headline || null,
                    serviceArea: serviceArea || undefined,
                    remoteAvailable,
                    contactEmail: contactEmail || null,
                    website: website || null,
                    phone: phone || null,
                    whatsapp: whatsapp || null,
                    imessage: imessage || null,
                    instagram: instagram || null,
                    standardsAcknowledged,
                  })
                }
              >
                {saveProfileMutation.isPending
                  ? "Saving…"
                  : "Save business & contact settings"}
              </button>
              {saveProfileMutation.error && <div role="alert" className="form-error mt-4">
                <p>{saveProfileMutation.error.message}</p>
                {saveProfileMutation.error.data?.code === "PRECONDITION_FAILED" && <Link className="underline" href="/vendor/onboarding">Complete or renew vendor onboarding</Link>}
              </div>}
              {saveProfileMutation.isSuccess && <p role="status" className="mt-4">Business and contact settings saved.</p>}
            </div>
            <div className="bg-white border border-[#d9d0c4] p-6 rounded h-fit">
              <p className="text-xs font-bold uppercase tracking-widest text-[#d71466] mb-1">
                Notification settings
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a] mb-2">
                Stay close to buyers.
              </h2>
              <p className="font-serif text-sm text-[#68635c] mb-6">
                Choose how KwantuHub alerts you about inquiries and account activity.
              </p>
              <NotificationPreferences />
            </div>
            <div className="bg-[#0a0a0a] text-[#f0e8dc] p-6 rounded h-fit">
              <p className="text-xs font-bold uppercase tracking-widest text-[#fe8129] mb-2">
                Trust by design
              </p>
              <h3 className="font-serif text-2xl font-bold mb-3">
                Contact is always vendor-controlled.
              </h3>
              <p className="font-serif text-sm text-[#c9bfb2] leading-relaxed">
                KwantuHub never exposes channels in public listing payloads. A
                buyer must request a reveal, and each reveal is rate-limited and
                recorded in your analytics.
              </p>
            </div>
            <div className="lg:col-span-2">
              <ContactVerification showPhone />
            </div>
            <div className="lg:col-span-2">
              <VendorVerificationCenter />
            </div>
          </section>
        )}
      </main>

      <ReportConversationDialog
        open={Boolean(reportingInquiry)}
        onOpenChange={open => { if (!open) setReportingInquiry(null); }}
        counterpartName={reportingInquiry?.name ?? "this buyer"}
        pending={reportConversationMutation.isPending}
        onSubmit={report => reportingInquiry && reportConversationMutation.mutate({ inquiryId: reportingInquiry.id, ...report })}
      />
      <SiteFooter />
    </div>
  );
}
