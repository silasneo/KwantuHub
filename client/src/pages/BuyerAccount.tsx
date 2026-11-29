import { useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { mediaUrl } from "@/lib/storage";
import { useAuth } from "@/_core/hooks/useAuth";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { NotificationCenter } from "@/components/NotificationCenter";
import { NotificationPreferences } from "@/components/NotificationPreferences";
import { ContactVerification } from "@/components/ContactVerification";
import { SavedSearchesCenter } from "@/components/SavedSearchesCenter";
import { useDashboardTab } from "@/hooks/useDashboardTab";
import { PortalRequestStatus } from "@/components/PortalRequestStatus";
import { CollectionPager } from "@/components/CollectionPager";
import { ConversationMessages } from "@/components/ConversationMessages";
import { PortalTabs } from "@/components/PortalTabs";
import { ReportConversationDialog } from "@/components/ReportConversationDialog";
import { ReviewReplyComposer, ReviewStatusBadge, ReviewThread } from "@/components/ReviewThread";
import { toast } from "sonner";

function formatRelativeTime(value: Date | string | null) {
  if (!value) return "No messages yet";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function BuyerAccount() {
  const [, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { activeTab, setActiveTab, inquiryId } = useDashboardTab(["wishlist", "inquiries", "history", "reviews", "notifications", "settings"] as const, "inquiries");
  const { data: notificationCount } = trpc.notifications.unreadCount.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 30_000 });
  const { data: tabSummary } = trpc.buyer.tabSummary.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 30_000 });
  const [emailInquiries, setEmailInquiries] = useState(true);
  const [emailReplies, setEmailReplies] = useState(true);
  const [productUpdates, setProductUpdates] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [wishlistPage, setWishlistPage] = useState(1);
  const [inquiryPage, setInquiryPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [reviewPage, setReviewPage] = useState(1);

  const { data: wishlistData, isLoading: loadingWishlist, error: wishlistError } =
    trpc.buyer.wishlist.useQuery({ page: wishlistPage }, {
      enabled: isAuthenticated && activeTab === "wishlist",
    });

  const { data: inquiryData, isLoading: loadingInquiries, error: inquiriesError } =
    trpc.buyer.inquiries.useQuery({ page: inquiryId ? 1 : inquiryPage, inquiryId: inquiryId ?? undefined }, {
      enabled: isAuthenticated && activeTab === "inquiries",
    });

  const { data: historyData, isLoading: loadingHistory, error: historyError } =
    trpc.buyer.viewHistory.useQuery({ page: historyPage }, { enabled: isAuthenticated && activeTab === "history" });
  const { data: reviewData, isLoading: loadingReviews, error: reviewsError } =
    trpc.buyer.reviews.useQuery({ page: reviewPage }, { enabled: isAuthenticated && activeTab === "reviews" });
  const wishlist = wishlistData?.items;
  const inquiries = inquiryData?.items;
  const viewHistory = historyData?.items;
  const submittedReviews = reviewData?.items;

  const utils = trpc.useUtils();
  const toggleWishlist = trpc.buyer.toggleWishlist.useMutation({
    onSuccess: result => {
      toast.success(result.saved ? "Saved to your account" : "Removed from saved items");
      utils.buyer.wishlist.invalidate();
      utils.buyer.tabSummary.invalidate();
    },
    onError: error => toast.error(error.message || "Couldn't update saved items"),
  });
  const removeView = trpc.buyer.removeViewHistory.useMutation({
    meta: { successToast: "Removed from recently viewed" },
    onSuccess: () => { utils.buyer.viewHistory.invalidate(); utils.buyer.tabSummary.invalidate(); },
  });
  const clearViews = trpc.buyer.clearViewHistory.useMutation({
    meta: { successToast: "Recently viewed history cleared" },
    onSuccess: () => { utils.buyer.viewHistory.invalidate(); utils.buyer.tabSummary.invalidate(); },
  });
  const replyInquiry = trpc.buyer.replyInquiry.useMutation({
    meta: { successToast: "Message sent" },
    onSuccess: (_, vars) => {
      setReplyText(prev => ({ ...prev, [vars.inquiryId]: "" }));
      utils.buyer.inquiries.invalidate();
      utils.buyer.messages.invalidate();
    },
  });
  const markInquiryRead = trpc.buyer.markInquiryRead.useMutation({
    meta: { errorToast: "Couldn't mark conversation as read" },
    onSuccess: () => { utils.buyer.inquiries.invalidate(); utils.buyer.tabSummary.invalidate(); utils.buyer.messages.invalidate(); },
  });
  const closeInquiry = trpc.buyer.closeInquiry.useMutation({
    meta: { successToast: "Conversation marked resolved" },
    onSuccess: () => utils.buyer.inquiries.invalidate(),
  });
  const reopenInquiry = trpc.buyer.reopenInquiry.useMutation({
    meta: { successToast: "Conversation reopened" },
    onSuccess: () => utils.buyer.inquiries.invalidate(),
  });
  const archiveInquiry = trpc.buyer.archiveInquiry.useMutation({
    meta: { successToast: "Conversation archived" },
    onSuccess: () => utils.buyer.inquiries.invalidate(),
  });
  const unarchiveInquiry = trpc.buyer.unarchiveInquiry.useMutation({
    meta: { successToast: "Conversation restored to inbox" },
    onSuccess: () => utils.buyer.inquiries.invalidate(),
  });
  const [reportingInquiry, setReportingInquiry] = useState<{ id: number; name: string } | null>(null);
  const reportConversation = trpc.buyer.reportConversation.useMutation({
    onSuccess: () => {
      setReportingInquiry(null);
      toast.success("Report sent", { description: "Our moderators will review this conversation privately." });
    },
    onError: error => toast.error(error.message || "Couldn't send report"),
  });
  const replyToReview = trpc.buyer.replyToReview.useMutation({
    onSuccess: () => { toast.success("Counter-response posted"); utils.buyer.reviews.invalidate(); },
    onError: error => toast.error(error.message || "Couldn't post reply"),
  });
  const updateProfile = trpc.auth.updateProfile.useMutation();
  const changePassword = trpc.auth.changePassword.useMutation({
    meta: { errorToast: false },
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      utils.auth.me.setData(undefined, null);
      utils.invalidate();
      setLocation("/login?passwordChanged=1");
    },
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
        <SiteHeader />
        <main className="flex-1 max-w-4xl mx-auto px-4 py-20 text-center">
          <h2 className="text-3xl font-serif font-bold text-[#0a0a0a] mb-4">
            Sign in to view your account
          </h2>
          <p className="text-[#68635c] font-serif mb-6">
            Track saved diaspora offerings and conversations with vendors.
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

  return (
    <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-12 w-full">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
         <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#d71466] block mb-2">
            BUYER PORTAL
          </span>
          <h1 className="text-4xl sm:text-5xl font-serif font-bold text-[#0a0a0a]">
            Your saved <span className="italic font-normal">connections.</span>
          </h1>
          <p className="text-[#68635c] font-serif mt-1">
            Welcome back, {user?.name || "Community Member"}. Manage inquiries
            and saved creations.
          </p>
         </div>
          {user?.role === "vendor" && (
            <Link
              href="/vendor"
              className="shrink-0 rounded border border-[#fe8129] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#c2570c] transition hover:bg-[#fe8129] hover:text-white"
            >
              Switch to selling →
            </Link>
          )}
        </div>

        {/* Tabs */}
        <PortalTabs
          label="Buyer portal sections"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "inquiries", label: "Conversations", count: tabSummary?.inquiries, unread: tabSummary?.unreadConversations, unreadLabel: "conversations with unread messages" },
            { id: "wishlist", label: "Saved Items", count: tabSummary?.wishlist },
            { id: "history", label: "Recently Viewed", count: tabSummary?.history },
            { id: "reviews", label: "My Reviews", count: tabSummary?.reviews },
            { id: "notifications", label: "Notifications", unread: notificationCount?.unreadCount, unreadLabel: "unread notifications" },
            { id: "settings", label: "Settings" },
          ]}
        />

        {/* Inquiries */}
        <PortalRequestStatus queries={[{ error: wishlistError }, { error: inquiriesError }, { error: historyError }, { error: reviewsError }]}
          mutations={[toggleWishlist, removeView, clearViews, replyInquiry, markInquiryRead, closeInquiry, reopenInquiry, archiveInquiry, unarchiveInquiry, reportConversation, updateProfile, changePassword]}
          onRetry={() => { utils.buyer.invalidate(); }} />
        {activeTab === "notifications" && (
          <div className="max-w-3xl">
            <NotificationCenter mode="panel" />
          </div>
        )}
        {activeTab === "inquiries" && inquiryId && <p className="mb-4"><Link href="/account?tab=inquiries" className="underline">Show all conversations</Link></p>}
        {activeTab === "inquiries" && inquiryId && inquiries && !inquiries.some(inquiry => inquiry.id === inquiryId) && <p role="alert" className="form-error mb-4">The linked conversation is unavailable in this account. Choose another conversation or <Link href="/support" className="underline">contact support</Link>.</p>}
        {activeTab === "inquiries" && <CollectionPager pagination={inquiryData?.pagination} onPage={setInquiryPage} label="Conversations" />}
        {activeTab === "wishlist" && <CollectionPager pagination={wishlistData?.pagination} onPage={setWishlistPage} label="Saved items" />}
        {activeTab === "history" && <CollectionPager pagination={historyData?.pagination} onPage={setHistoryPage} label="View history" />}
        {activeTab === "reviews" && <CollectionPager pagination={reviewData?.pagination} onPage={setReviewPage} label="Reviews" />}
        {activeTab === "inquiries" && (
          <div className="space-y-6">
            {loadingInquiries ? (
              <div className="text-center py-12 font-serif text-[#68635c]">
                Loading conversations...
              </div>
            ) : (inquiries?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-12 rounded text-center">
                <h3 className="font-serif font-bold text-2xl text-[#0a0a0a] mb-2">
                  No active inquiries
                </h3>
                <p className="text-[#68635c] font-serif mb-6">
                  Browse the marketplace to discover vendors and submit direct
                  questions.
                </p>
                <Link
                  href="/marketplace"
                  className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-6 py-3 rounded"
                >
                  Explore Marketplace
                </Link>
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
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#d71466] block">
                        To: {inq.vendor.businessName}
                      </span>
                      <h3 className="font-serif font-bold text-xl text-[#0a0a0a]">
                        {inq.subject}
                      </h3>
                      <Link
                        href={`/listings/${inq.listing.slug}`}
                        className="text-xs text-[#68635c] hover:underline"
                      >
                        Regarding: {inq.listing.title}
                      </Link>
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
                      ? "Awaiting vendor reply"
                      : inq.conversationState === "awaiting_buyer"
                        ? "Awaiting your reply"
                        : inq.conversationState === "resolved"
                          ? "Conversation resolved"
                          : inq.conversationState === "archived"
                            ? "Conversation archived"
                          : "Conversation open"}
                  </p>
                  <p className="mb-4 text-xs text-[#888]">
                    Last activity {formatRelativeTime(inq.lastMessageAt)}
                    {inq.responseTimeSeconds !== null &&
                      ` · First vendor response ${Math.max(1, Math.round(inq.responseTimeSeconds / 60))}m`}
                  </p>

                  <ConversationMessages
                    inquiryId={inq.id}
                    viewerId={user!.id}
                    otherName={inq.vendor.businessName}
                    onOpen={() => { if (inq.unreadCount > 0) markInquiryRead.mutate({ inquiryId: inq.id }); }}
                  />
                  <button
                    type="button"
                    onClick={() => markInquiryRead.mutate({ inquiryId: inq.id })}
                    disabled={inq.unreadCount === 0 || markInquiryRead.isPending}
                    className="mt-3 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:text-[#b8b0a5] disabled:no-underline disabled:cursor-default"
                  >
                    {inq.unreadCount > 0 ? "Mark messages read" : "All messages read"}
                  </button>
                  {inq.moderatorSuspendedAt && <p role="status" className="mt-4 p-3 border border-amber-300 bg-amber-50 text-sm">A moderator has restricted this conversation. Replies and state changes are disabled. Contact support if you need help.</p>}
                  <fieldset disabled={Boolean(inq.moderatorSuspendedAt)} className="disabled:opacity-60">
                  {inq.status === "open" && (
                    <div className="mt-5 pt-4 border-t border-[#eee8df] space-y-3">
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          value={replyText[inq.id] || ""}
                          onChange={e => setReplyText(prev => ({ ...prev, [inq.id]: e.target.value }))}
                          placeholder="Reply to the vendor..."
                          className="flex-1 text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0]"
                        />
                        <button
                          type="button"
                          onClick={() => replyInquiry.mutate({ inquiryId: inq.id, message: replyText[inq.id] || "" })}
                          disabled={replyInquiry.isPending || !replyText[inq.id]?.trim()}
                          className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-5 py-2 rounded disabled:opacity-50"
                        >
                          Send Reply
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => closeInquiry.mutate({ inquiryId: inq.id })}
                        disabled={closeInquiry.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466]"
                      >
                        Mark conversation resolved
                      </button>
                    </div>
                  )}
                  {inq.status === "closed" && (
                    <div className="mt-4 flex flex-wrap gap-4">
                      <button
                        type="button"
                        onClick={() => reopenInquiry.mutate({ inquiryId: inq.id })}
                        disabled={reopenInquiry.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:opacity-50"
                      >
                        Reopen conversation
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveInquiry.mutate({ inquiryId: inq.id })}
                        disabled={archiveInquiry.isPending}
                        className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                      >
                        Archive
                      </button>
                    </div>
                  )}
                  {inq.status === "open" && (
                    <button
                      type="button"
                      onClick={() => archiveInquiry.mutate({ inquiryId: inq.id })}
                      disabled={archiveInquiry.isPending}
                      className="mt-4 text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                    >
                      Archive conversation
                    </button>
                  )}
                  {inq.status === "archived" && (
                    <button
                      type="button"
                      onClick={() => unarchiveInquiry.mutate({ inquiryId: inq.id })}
                      disabled={unarchiveInquiry.isPending}
                      className="mt-4 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline disabled:opacity-50"
                    >
                      Unarchive conversation
                    </button>
                  )}
                  </fieldset>
                  <button
                    type="button"
                    onClick={() => setReportingInquiry({ id: inq.id, name: inq.vendor.businessName })}
                    disabled={reportConversation.isPending}
                    className="mt-4 block text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#d71466] disabled:opacity-50"
                  >
                    Report conversation
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Wishlist */}
        {activeTab === "wishlist" && (
          <div>
            {loadingWishlist ? (
              <div className="text-center py-12 font-serif text-[#68635c]">
                Loading saved items...
              </div>
            ) : (wishlist?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-12 rounded text-center">
                <h3 className="font-serif font-bold text-2xl text-[#0a0a0a] mb-2">
                  No saved items
                </h3>
                <p className="text-[#68635c] font-serif mb-6">
                  Save items from the marketplace to revisit them later.
                </p>
                <Link
                  href="/marketplace"
                  className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-6 py-3 rounded"
                >
                  Browse Marketplace
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {wishlist?.map(({ listing }) => (
                  <div
                    key={listing.id}
                    className="bg-white border border-[#d9d0c4] rounded overflow-hidden p-5 flex flex-col justify-between"
                  >
                    <div>
                      <h3 className="font-serif font-bold text-xl text-[#0a0a0a] mb-2">
                        {listing.title}
                      </h3>
                      <p className="text-sm font-serif text-[#68635c] line-clamp-2 mb-4">
                        {listing.description}
                      </p>
                      <span className="text-sm font-bold text-[#0a0a0a]">
                        {listing.priceIndication || "Inquire"}
                      </span>
                    </div>

                    <div className="pt-4 mt-4 border-t border-[#eee8df] flex justify-between items-center text-xs">
                      <Link
                        href={`/listings/${listing.slug}`}
                        className="text-[#d71466] font-bold"
                      >
                        View Listing →
                      </Link>
                      <button
                        onClick={() =>
                          toggleWishlist.mutate({ listingId: listing.id })
                        }
                        className="text-[#68635c] hover:text-red-600 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "history" && (
          <section>
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#fe8129]">Your trail</p>
                <h2 className="font-serif text-3xl font-bold text-[#0a0a0a]">Recently viewed</h2>
              </div>
              {(viewHistory?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => clearViews.mutate()}
                  className="text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline"
                >
                  Clear history
                </button>
              )}
            </div>
            {loadingHistory ? (
              <div className="text-center py-12 font-serif text-[#68635c]">Loading view history...</div>
            ) : (viewHistory?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-12 rounded text-center font-serif text-[#68635c]">
                Listings you open will appear here for easy return visits.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {viewHistory?.map(({ listing, viewedAt }) => (
                  <article key={`${listing.id}-${viewedAt}`} className="bg-white border border-[#d9d0c4] rounded overflow-hidden">
                    {listing.media?.[0]?.url ? (
                      <img src={mediaUrl(listing.media[0].storageKey || listing.media[0].url)} alt={listing.title} className="w-full h-40 object-cover" />
                    ) : <div className="h-40 brand-gradient" />}
                    <div className="p-5">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[#d71466]">{listing.category.name}</p>
                      <h3 className="font-serif font-bold text-xl text-[#0a0a0a] mt-1">{listing.title}</h3>
                      <p className="text-xs text-[#68635c] mt-2">Viewed {new Date(viewedAt).toLocaleDateString()}</p>
                      <div className="flex items-center justify-between mt-4">
                        <Link href={`/listings/${listing.slug}`} className="text-xs font-bold uppercase tracking-wider text-[#d71466]">View again →</Link>
                        <button type="button" onClick={() => removeView.mutate({ listingId: listing.id })} className="text-xs text-[#68635c] hover:text-red-600">Remove</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "reviews" && (
          <section>
            <p className="text-xs font-bold uppercase tracking-widest text-[#fe8129]">Your voice</p>
            <h2 className="font-serif text-3xl font-bold text-[#0a0a0a] mb-5">My reviews</h2>
            {loadingReviews ? (
              <div className="text-center py-12 font-serif text-[#68635c]">Loading reviews...</div>
            ) : (submittedReviews?.length || 0) === 0 ? (
              <div className="bg-white border border-[#d9d0c4] p-12 rounded text-center font-serif text-[#68635c]">Reviews you submit will appear here.</div>
            ) : (
              <div className="space-y-4">
                {submittedReviews?.map(({ review, listing, vendor, replies }) => (
                  <article key={review.id} className="bg-white border border-[#d9d0c4] p-6 rounded">
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-4 pb-4 border-b border-[#eee8df]">
                      <div>
                        <Link href={`/listings/${listing.slug}`} className="font-serif text-xl font-bold text-[#0a0a0a] hover:text-[#d71466]">{listing.title}</Link>
                        <p className="text-xs text-[#68635c]">{vendor.businessName}{review.hasProof ? " · Proof of transaction attached (admin-only)" : ""}</p>
                      </div>
                      <ReviewStatusBadge status={review.status} />
                    </div>
                    {review.status === "pending" && (
                      <p className="mb-4 text-sm font-serif text-[#8a5a00] bg-[#fffaf0] border border-[#f2dca5] rounded p-3">
                        A moderator is reviewing your submission. It will appear on the listing once approved.
                      </p>
                    )}
                    {review.status === "rejected" && (
                      <div className="mb-4 text-sm font-serif bg-[#fff7f6] border border-[#f5c2c0] rounded p-3 space-y-1">
                        <p className="text-[#b42318] font-bold">This review was dismissed and isn't public.</p>
                        {review.moderationReason && <p className="text-[#4a453e]"><span className="font-bold">Moderator's reason:</span> {review.moderationReason}</p>}
                        {review.resubmissionsLeft > 0 ? (
                          <p className="text-[#4a453e]">
                            You can edit and resubmit it ({review.resubmissionsLeft} {review.resubmissionsLeft === 1 ? "attempt" : "attempts"} left), or leave it as is.{" "}
                            <Link href={`/listings/${listing.slug}?review=1`} className="text-[#d71466] font-bold hover:underline">Edit & resubmit →</Link>
                          </p>
                        ) : (
                          <p className="text-[#68635c]">No resubmissions remain for this review.</p>
                        )}
                      </div>
                    )}
                    <ReviewThread
                      review={review}
                      authorName="You"
                      replies={replies}
                      footer={review.status === "approved" && (
                        <ReviewReplyComposer
                          actor="buyer"
                          replies={replies}
                          pending={replyToReview.isPending}
                          onSubmit={(body, reset) => replyToReview.mutate({ reviewId: review.id, body }, { onSuccess: reset })}
                        />
                      )}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "settings" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <section className="bg-white border border-[#d9d0c4] p-6 rounded">
              <p className="text-xs font-bold uppercase tracking-widest text-[#d71466] mb-1">
                Account preferences
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a] mb-2">
                Stay in control
              </h2>
              <p className="font-serif text-sm text-[#68635c] mb-6">
                Choose how KwantuHub keeps you informed about your buyer
                connections.
              </p>
              <NotificationPreferences />
            </section>

            <section className="bg-white border border-[#d9d0c4] p-6 rounded">
              <p className="text-xs font-bold uppercase tracking-widest text-[#fe8129] mb-1">
                Security
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0a0a0a] mb-2">
                Change password
              </h2>
              <div className="space-y-4 mt-5">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={event => setCurrentPassword(event.target.value)}
                  placeholder="Current password"
                  className="w-full text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0]"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  placeholder="New password (8+ characters)"
                  className="w-full text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0]"
                />
                <button
                  type="button"
                  className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-5 py-2.5 rounded disabled:opacity-50"
                  disabled={
                    changePassword.isPending ||
                    currentPassword.length < 6 ||
                    newPassword.length < 8
                  }
                  onClick={() =>
                    changePassword.mutate({ currentPassword, newPassword })
                  }
                >
                  {changePassword.isPending ? "Updating…" : "Update password"}
                </button>
                {changePassword.error && (
                  <p className="form-error">{changePassword.error.message}</p>
                )}
              </div>
              <Link
                href="/profile"
                className="inline-block mt-8 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline"
              >
                Open full profile →
              </Link>
              {user?.role === "buyer" && (
                <Link
                  href="/vendor/onboarding"
                  className="block mt-4 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline"
                >
                  Become a vendor →
                </Link>
              )}
            </section>
            <div className="lg:col-span-2">
              <ContactVerification />
            </div>
            <div className="lg:col-span-2">
              <SavedSearchesCenter />
            </div>
          </div>
        )}
      </main>

      <ReportConversationDialog
        open={Boolean(reportingInquiry)}
        onOpenChange={open => { if (!open) setReportingInquiry(null); }}
        counterpartName={reportingInquiry?.name ?? "this vendor"}
        pending={reportConversation.isPending}
        onSubmit={report => reportingInquiry && reportConversation.mutate({ inquiryId: reportingInquiry.id, ...report })}
      />
      <SiteFooter />
    </div>
  );
}
