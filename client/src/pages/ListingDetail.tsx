import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRoute, useLocation, useSearch, Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useShipTo } from "@/lib/shipTo";
import { ShipsToLine } from "@/components/ShipToSelector";
import { mediaUrl } from "@/lib/storage";
import { useAuth } from "@/_core/hooks/useAuth";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { ListingImageCarousel } from "@/components/ListingImageCarousel";
import ContactReveal from "@/components/ContactReveal";
import TurnstileField, { turnstileConfigured } from "@/components/TurnstileField";
import { SEOHead } from "@/components/SEOHead";
import { CollectionPager } from "@/components/CollectionPager";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { parseListingPrice } from "@shared/listingPrice";
import { ReviewThread } from "@/components/ReviewThread";
import { WriteReviewDialog } from "@/components/WriteReviewDialog";
import { toast } from "sonner";

export default function ListingDetail() {
  const [, navigate] = useLocation();
  const [, params] = useRoute("/listings/:slug");
  const slug = params?.slug || "";
  const searchParams = new URLSearchParams(useSearch());
  const preview = searchParams.get("preview") === "1";
  const wantsReview = searchParams.get("review") === "1";

  const { user, isAuthenticated } = useAuth();
  const [inquirySubject, setInquirySubject] = useState("");
  const [inquiryMsg, setInquiryMsg] = useState("");
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const inquiryTriggerRef = useRef<HTMLButtonElement>(null);
  const [submittedInquiry, setSubmittedInquiry] = useState(false);
  const [reviewPage, setReviewPage] = useState(1);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [inquiryTurnstileToken, setInquiryTurnstileToken] = useState<string>();
  const [inquiryChallengeKey, setInquiryChallengeKey] = useState(0);
  useEffect(() => {
    const saved = sessionStorage.getItem(`inquiry:${slug}`);
    if (!saved) return;
    try {
      const draft: unknown = JSON.parse(saved);
      if (draft && typeof draft === "object" && "message" in draft && typeof draft.message === "string") {
        setInquiryMsg(draft.message);
        if ("subject" in draft && typeof draft.subject === "string") setInquirySubject(draft.subject);
        setShowInquiryModal(true);
      }
    } catch { sessionStorage.removeItem(`inquiry:${slug}`); }
  }, [slug]);

  const utils = trpc.useUtils();
  const {
    data: item,
    isLoading,
    error,
  } = trpc.marketplace.getListing.useQuery({ slug, preview: preview || undefined }, { enabled: !!slug });

  const { shipTo } = useShipTo();
  // Fetch related listings based on category and listing ID
  const { data: relatedItems } = trpc.marketplace.getRelated.useQuery(
    {
      listingId: item?.id || 0,
      categoryId: item?.categoryId || 0,
      limit: 3,
      shipTo,
    },
    { enabled: !!item?.id && !!item?.categoryId }
  );

  const { data: reviewSummary, isLoading: loadingReviews, error: reviewsError, refetch: refetchReviews } =
    trpc.marketplace.reviews.useQuery(
      { listingId: item?.id || 0, page: reviewPage },
      { enabled: !!item?.id }
    );

  const createInquiryMutation = trpc.buyer.createInquiry.useMutation({
    onSuccess: () => {
      setSubmittedInquiry(true);
      setShowInquiryModal(false);
      sessionStorage.removeItem(`inquiry:${slug}`);
      utils.buyer.inquiries.invalidate();
    },
    onSettled: () => { setInquiryTurnstileToken(undefined); setInquiryChallengeKey(key => key + 1); },
  });

  const { data: savedState } = trpc.buyer.isSaved.useQuery(
    { listingId: item?.id || 0 },
    { enabled: isAuthenticated && !!item?.id },
  );
  const { data: reviewEligibility } = trpc.buyer.reviewEligibility.useQuery(
    { listingId: item?.id || 0 },
    { enabled: isAuthenticated && !!item?.id && !preview },
  );
  const toggleWishlistMutation = trpc.buyer.toggleWishlist.useMutation({
    onSuccess: result => {
      utils.buyer.isSaved.setData({ listingId: item?.id || 0 }, { saved: result.saved });
      utils.buyer.wishlist.invalidate();
      utils.buyer.tabSummary.invalidate();
      if (result.saved) {
        toast.success("Saved to your account", {
          description: "Find it any time under Saved Items.",
          action: { label: "View", onClick: () => navigate("/account?tab=wishlist") },
        });
      } else {
        toast("Removed from saved items");
      }
    },
    onError: error => toast.error(error.message || "Couldn't update saved items. Please try again."),
  });
  const ownReview = reviewEligibility?.review;
  const canResubmit = ownReview?.status === "rejected" && ownReview.resubmissionsLeft > 0;
  const canWriteReview = Boolean(reviewEligibility && !reviewEligibility.isOwnListing && reviewEligibility.emailVerified
    && reviewEligibility.hasInquiry && (!ownReview || canResubmit));
  useEffect(() => {
    if (wantsReview && canWriteReview) setShowReviewModal(true);
  }, [wantsReview, canWriteReview]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
        <SiteHeader />
        <main className="flex-1 max-w-6xl mx-auto px-4 py-20 text-center font-serif text-2xl text-[#0a0a0a]">
          Loading creation details...
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
        <SEOHead title="Listing not found" noindex />
        <SiteHeader />
        <main className="flex-1 max-w-6xl mx-auto px-4 py-20 text-center">
          <h2 className="text-3xl font-serif font-bold text-[#0a0a0a] mb-4">
            Listing not found
          </h2>
          <Link
            href="/marketplace"
            className="text-xs font-serif font-bold uppercase tracking-widest text-[#d71466]"
          >
            ← Return to Marketplace
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const offerPrice = parseListingPrice(item.priceIndication);
  const reviewReturn = encodeURIComponent(`/listings/${slug}?review=1`);
  const ctaLink = "text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline";
  const ctaNote = "text-sm font-serif text-[#68635c]";
  let reviewCta: ReactNode = null;
  if (!preview) {
    if (!isAuthenticated) {
      reviewCta = <Link href={`/login?next=${reviewReturn}`} className={ctaLink}>Sign in to write a review →</Link>;
    } else if (reviewEligibility && !reviewEligibility.isOwnListing) {
      if (ownReview?.status === "pending") {
        reviewCta = <p className={ctaNote}><span className="inline-block w-2 h-2 rounded-full bg-[#f2b134] mr-2 align-middle" />Your review is awaiting moderation.</p>;
      } else if (ownReview?.status === "approved") {
        reviewCta = <p className={ctaNote}>You've reviewed this listing. <Link href="/account?tab=reviews" className={ctaLink}>Manage in My Reviews</Link></p>;
      } else if (ownReview?.status === "rejected") {
        reviewCta = canResubmit ? (
          <p className={ctaNote}>
            Your review was dismissed.{" "}
            <button type="button" onClick={() => setShowReviewModal(true)} className={ctaLink}>Edit & resubmit</button>
          </p>
        ) : <p className={ctaNote}>Your review was dismissed and can't be resubmitted.</p>;
      } else if (!reviewEligibility.emailVerified) {
        reviewCta = <Link href={`/verify-account?next=${reviewReturn}`} className={ctaLink}>Verify your email to write a review →</Link>;
      } else if (!reviewEligibility.hasInquiry) {
        reviewCta = <p className={ctaNote}>Reviews open once you've contacted this vendor.</p>;
      } else {
        reviewCta = (
          <button type="button" onClick={() => setShowReviewModal(true)}
            className="text-xs font-bold uppercase tracking-wider text-[#d71466] border border-[#d71466] rounded px-4 py-2 hover:bg-[#d71466] hover:text-white transition">
            ✎ Write a review
          </button>
        );
      }
    }
  }
  if (reviewCta) reviewCta = <div className="mb-5 flex justify-end">{reviewCta}</div>;
  return (
    <div className="min-h-screen bg-[#f0e8dc] flex flex-col">
      <SEOHead
        title={item.title}
        description={item.description?.slice(0, 160) || `Handcrafted diaspora ${item.listingType} on KwantuHub.`}
        canonicalPath={`/listings/${item.slug}`}
        ogType="product"
        image={item.media[0] ? mediaUrl(item.media[0].storageKey || item.media[0].url) : undefined}
        noindex={preview}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": item.listingType === "service" ? "Service" : "Product",
          name: item.title,
          description: item.description || undefined,
          offers: offerPrice && offerPrice.mode !== "inquire"
            ? {
                "@type": "Offer",
                price: offerPrice.amount,
                priceCurrency: offerPrice.currency,
                availability: "https://schema.org/InStock",
              }
            : undefined,
          seller: {
            "@type": "Organization",
            name: item.vendor.businessName,
          },
        }}
      />
      <SiteHeader />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-12 w-full">
        {preview && <div role="status" className="mb-6 p-4 border border-amber-300 bg-amber-50">
          Private owner/administrator preview. This does not publish the listing or make it eligible for discovery.
          <Link href="/vendor?tab=listings" className="underline ml-2">Manage listing</Link>
        </div>}
        {toggleWishlistMutation.error && <p role="alert" className="form-error mb-4">{toggleWishlistMutation.error.message}</p>}
        {/* Breadcrumb */}
        <div className="mb-6 text-xs font-serif uppercase tracking-wider text-[#68635c] flex items-center gap-2">
          <Link href="/marketplace" className="hover:text-[#0a0a0a]">
            Marketplace
          </Link>
          <span>/</span>
          <Link
            href={`/marketplace?category=${item.category.slug}`}
            className="hover:text-[#0a0a0a]"
          >
            {item.category.name}
          </Link>
          <span>/</span>
          <span className="text-[#0a0a0a] font-bold">{item.title}</span>
        </div>

        {/* Primary Product Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-14 bg-white border border-[#d9d0c4] p-6 sm:p-10 rounded shadow-xs mb-16">
          {/* Multi-Image Carousel (up to 5 images) */}
          <div>
            <ListingImageCarousel
              media={item.media}
              title={item.title}
              listingType={item.listingType}
            />
          </div>

          {/* Details & Inquire Actions */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start mb-3">
                <span className="text-xs font-serif font-bold uppercase tracking-widest text-[#d71466]">
                  {item.category.name}
                </span>
                {isAuthenticated && (
                  <button
                    onClick={() =>
                      user?.emailVerifiedAt ? toggleWishlistMutation.mutate({ listingId: item.id }) :
                        navigate(`/verify-account?next=${encodeURIComponent(`/listings/${slug}`)}`)
                    }
                    disabled={toggleWishlistMutation.isPending}
                    aria-pressed={Boolean(savedState?.saved)}
                    className={`text-xs font-serif font-bold uppercase tracking-wider border px-3 py-1.5 rounded transition cursor-pointer disabled:opacity-60 ${savedState?.saved ? "text-[#d71466] border-[#d71466] bg-[#fdf2f7]" : "text-[#68635c] hover:text-[#d71466] border-[#d9d0c4]"}`}
                  >
                    {savedState?.saved ? "♥ Saved" : "♡ Save to Account"}
                  </button>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-serif font-bold text-[#0a0a0a] leading-tight mb-4">
                {item.title}
              </h1>

              <div className="text-2xl sm:text-3xl font-serif font-bold text-[#0a0a0a] mb-6">
                {item.priceIndication || "Inquire for pricing"}
              </div>

              {/* Vendor badge */}
              <div className="bg-[#faf6f0] border border-[#d9d0c4] p-4 rounded mb-8 flex justify-between items-center">
                <div>
                  <span className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#68635c] block">
                    Verified Diaspora Vendor
                  </span>
                  <span className="text-base font-serif font-bold text-[#0a0a0a]">
                    {item.vendor.businessName}
                  </span>
                  <span className="text-xs font-serif text-[#68635c] block">
                    {item.location || "North America"}
                  </span>
                  <ShipsToLine listing={item} />
                </div>
                {item.vendor.storefront && (
                  <Link
                    href={`/vendors/${item.vendor.storefront.slug}${preview ? "?preview=1" : ""}`}
                    className="text-xs font-serif font-bold uppercase tracking-wider text-[#d71466] hover:underline"
                  >
                    Visit Storefront →
                  </Link>
                )}
              </div>

              <div className="font-serif text-[#333] leading-relaxed mb-8">
                <h3 className="text-xs font-serif font-bold uppercase tracking-widest text-[#68635c] mb-2">
                  About this creation / service
                </h3>
                <p className="text-base text-[#4a453e] whitespace-pre-line leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>

            {/* Inquire CTA */}
            <div className="pt-6 border-t border-[#eee8df]">
              {submittedInquiry ? (
                <div className="bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] p-4 rounded text-sm font-serif">
                  <b>Inquiry sent!</b> The vendor will reply directly to your
                  KwantuHub account conversations.
                </div>
              ) : (
                <button
                  ref={inquiryTriggerRef}
                  onClick={() => setShowInquiryModal(true)}
                  className="w-full text-center text-xs font-serif font-bold uppercase tracking-widest text-white brand-gradient py-4 rounded hover:opacity-95 transition cursor-pointer shadow-md"
                >
                  Contact Vendor / Submit Inquiry
                </button>
              )}
            </div>
          </div>
        </div>

        <ContactReveal listingId={item.id} />

        <section className="mt-10 border-t border-[#d9d0c4] pt-10">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-serif font-bold uppercase tracking-widest text-[#fe8129]">Community feedback</p>
              <h2 className="text-3xl font-serif font-bold text-[#0a0a0a]">Ratings & reviews</h2>
            </div>
            <div className="text-right">
              <strong className="text-2xl text-[#d71466]">{reviewSummary?.averageRating ? reviewSummary.averageRating.toFixed(1) : "—"}</strong>
              <p className="text-xs text-[#68635c]">{reviewSummary?.reviewCount || 0} approved {reviewSummary?.reviewCount === 1 ? "review" : "reviews"}</p>
            </div>
          </div>
          {reviewCta}
          <CollectionPager pagination={reviewSummary?.pagination} onPage={setReviewPage} label="Listing reviews" />
          {reviewsError ? <p role="alert">{reviewsError.message} <button type="button" onClick={() => refetchReviews()}>Retry</button></p> : loadingReviews ? (
            <p className="font-serif text-[#68635c]">Loading reviews…</p>
          ) : (reviewSummary?.reviews.length || 0) === 0 ? (
            <p className="bg-white border border-[#d9d0c4] rounded p-6 font-serif text-[#68635c]">No reviews yet. Buyers who've contacted this vendor can share their experience.</p>
          ) : (
            <div className="space-y-4">
              {reviewSummary?.reviews.map(({ review, buyer, replies }) => (
                <article key={review.id} className="bg-white border border-[#d9d0c4] rounded p-5 sm:p-6">
                  <ReviewThread review={review} authorName={buyer.name || "Community buyer"} replies={replies} />
                </article>
              ))}
            </div>
          )}
          {reviewEligibility && (
            <WriteReviewDialog
              open={showReviewModal}
              onOpenChange={setShowReviewModal}
              listingId={item.id}
              listingTitle={item.title}
              vendorName={item.vendor.businessName}
              existing={canResubmit ? ownReview : null}
            />
          )}
        </section>

        {/* Related Products / Services Row */}
        {relatedItems && relatedItems.length > 0 && (
          <section className="mt-8 border-t border-[#d9d0c4] pt-12">
            <div className="flex justify-between items-end mb-8">
              <div>
                <span className="text-xs font-serif font-bold uppercase tracking-widest text-[#fe8129] block mb-1">
                  MORE IN {item.category.name}
                </span>
                <h2 className="text-2xl sm:text-3xl font-serif font-bold text-[#0a0a0a]">
                  Related{" "}
                  <span className="italic font-normal">
                    Creations & Services
                  </span>
                </h2>
              </div>
              <Link
                href={`/marketplace?category=${item.category.slug}`}
                className="text-xs font-serif font-bold uppercase tracking-wider text-[#d71466] hover:underline"
              >
                Browse category →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {relatedItems.map(rel => {
                const coverImage = mediaUrl(rel.media?.[0]?.storageKey || rel.media?.[0]?.url);
                return (
                  <Link
                    key={rel.id}
                    href={`/listings/${rel.slug}`}
                    className="group bg-white border border-[#d9d0c4] rounded-lg overflow-hidden shadow-xs hover:border-[#d71466] hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      {coverImage ? (
                        <div className="h-48 bg-[#0a0a0a] overflow-hidden relative">
                          <img
                            src={coverImage}
                            alt={rel.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute top-2.5 left-2.5 text-[10px] font-serif font-bold uppercase tracking-widest bg-white/95 text-[#0a0a0a] px-2 py-0.5 rounded">
                            {rel.listingType}
                          </span>
                        </div>
                      ) : (
                        <div className="h-48 brand-gradient p-4 flex items-end">
                          <span className="text-[10px] font-serif font-bold uppercase tracking-widest bg-white/95 text-[#0a0a0a] px-2 py-0.5 rounded">
                            {rel.listingType}
                          </span>
                        </div>
                      )}

                      <div className="p-5">
                        <span className="text-[10px] font-serif font-bold uppercase tracking-widest text-[#fe8129] block mb-1">
                          {rel.vendor.businessName}
                        </span>
                        <h3 className="font-serif font-bold text-lg text-[#0a0a0a] group-hover:text-[#d71466] transition mb-1 line-clamp-1">
                          {rel.title}
                        </h3>
                        <p className="text-xs font-serif text-[#68635c] line-clamp-2 leading-relaxed">
                          {rel.description}
                        </p>
                      </div>
                    </div>

                    <div className="p-5 pt-0 flex justify-between items-center text-xs border-t border-[#eee8df] mt-2">
                      <span className="font-serif font-bold text-[#0a0a0a]">
                        {rel.priceIndication || "Inquire"}
                      </span>
                      <span className="font-serif font-bold text-[#d71466] group-hover:underline">
                        View details →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Inquiry Modal */}
      <Dialog open={showInquiryModal} onOpenChange={setShowInquiryModal}>
          <DialogContent className="bg-white max-h-[90vh] overflow-y-auto" onCloseAutoFocus={event => {
            if (inquiryTriggerRef.current) { event.preventDefault(); inquiryTriggerRef.current.focus(); }
          }}>
            <DialogTitle className="font-serif font-bold text-2xl text-[#0a0a0a] mb-2">
              Inquire about {item.title}
            </DialogTitle>
            <DialogDescription className="text-xs font-serif text-[#68635c] mb-6">
              Send a direct message to {item.vendor.businessName}. You can track
              this conversation in your account.
            </DialogDescription>

            <div className="space-y-4">
              <div>
                <label htmlFor="inquiry-subject" className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#68635c] block mb-1">
                  Subject
                </label>
                <input
                  id="inquiry-subject"
                  type="text"
                  value={inquirySubject || `Inquiry regarding ${item.title}`}
                  onChange={e => setInquirySubject(e.target.value)}
                  className="w-full text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif"
                />
              </div>

              <div>
                <label htmlFor="inquiry-message" className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#68635c] block mb-1">
                  Your Message
                </label>
                <textarea
                  id="inquiry-message"
                  rows={4}
                  value={inquiryMsg}
                  onChange={e => setInquiryMsg(e.target.value)}
                  placeholder="Ask about custom sizing, delivery timelines, bulk orders, or scheduling..."
                  className="w-full text-sm border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif"
                />
              </div>

              <TurnstileField key={inquiryChallengeKey} action="create_inquiry" onToken={setInquiryTurnstileToken} />
              {createInquiryMutation.error && <div role="alert" className="form-error">
                <p>{createInquiryMutation.error.message}</p>
                {!user?.emailVerifiedAt && <Link className="underline" href={`/${isAuthenticated ? "verify-account" : "login"}?next=${encodeURIComponent(`/listings/${slug}`)}`} onClick={() => {
                  sessionStorage.setItem(`inquiry:${slug}`, JSON.stringify({ subject: inquirySubject, message: inquiryMsg }));
                }}>{isAuthenticated ? "Verify your email" : "Sign in or create an account"} and return to this draft</Link>}
              </div>}
              <div className="flex justify-end gap-3 pt-4 border-t border-[#eee8df]">
                <button
                  onClick={() => setShowInquiryModal(false)}
                  className="text-xs font-serif font-bold uppercase tracking-wider px-4 py-2 border border-[#d9d0c4] rounded hover:bg-[#faf6f0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (!inquiryMsg) return;
                    createInquiryMutation.mutate({
                      listingId: item.id,
                      subject:
                        inquirySubject || `Inquiry regarding ${item.title}`,
                      message: inquiryMsg,
                      turnstileToken: inquiryTurnstileToken,
                    });
                  }}
                  disabled={createInquiryMutation.isPending || !inquiryMsg || (turnstileConfigured && !inquiryTurnstileToken)}
                  className="text-xs font-serif font-bold uppercase tracking-wider text-white brand-gradient px-6 py-2 rounded hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {createInquiryMutation.isPending
                    ? "Sending..."
                    : "Send Inquiry"}
                </button>
              </div>
            </div>
          </DialogContent>
      </Dialog>

      <SiteFooter />
    </div>
  );
}
