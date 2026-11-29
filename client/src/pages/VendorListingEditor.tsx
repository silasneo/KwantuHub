import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import { useConfirm } from "@/components/PromptDialog";
import { ArrowLeft, Check, Eye, EyeOff, FileEdit, Globe, Globe2, Loader2, MapPin, Package, Sparkles, Truck, Wrench } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { mediaUrl } from "@/lib/storage";
import { loadCountries, resolveLocation, type GeoCountry } from "@/lib/geo";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { VendorImageUpload } from "@/components/VendorImageUpload";
import { LocationPicker } from "@/components/LocationPicker";
import { Combobox } from "@/components/Combobox";
import { Switch } from "@/components/ui/switch";
import TurnstileField, { turnstileConfigured } from "@/components/TurnstileField";
import { cn } from "@/lib/utils";
import { CountryFlag } from "@/components/CountryFlag";
import { countryFromLocation, parseShipsTo, type ShippingScope } from "@shared/shipping";
import {
  PRICE_UNITS, formatListingPrice, parseListingPrice, sanitizeAmount, validateListingPrice,
  type ListingPrice, type PriceMode, type PriceUnit,
} from "@shared/listingPrice";

type Status = "draft" | "published" | "hidden" | "archived";
const TITLE_MAX = 220;
const DESCRIPTION_MAX = 5000;
const PRICE_MODES: { value: PriceMode; label: string; hint: string }[] = [
  { value: "fixed", label: "Fixed price", hint: "One set price" },
  { value: "from", label: "Starting from", hint: "Prices start at" },
  { value: "range", label: "Price range", hint: "Minimum – maximum" },
  { value: "unit", label: "Per unit", hint: "Per hour, session…" },
  { value: "inquire", label: "Price on inquiry", hint: "Buyers ask you" },
];
const STATUS_OPTIONS: { value: Status; label: string; hint: string; icon: typeof Eye }[] = [
  { value: "published", label: "Published", hint: "Visible in search and your storefront", icon: Globe2 },
  { value: "draft", label: "Draft", hint: "Only you can see it", icon: FileEdit },
  { value: "hidden", label: "Hidden", hint: "Paused, kept off public pages", icon: EyeOff },
];

const inputClass = "h-12 w-full rounded-xl border border-[#d9d0c4] bg-white px-4 text-sm text-[#0a0a0a] placeholder:text-[#8a8378] transition hover:border-[#b9ab99] focus:border-[#d71466] focus:outline-none focus:ring-2 focus:ring-[#d71466]/20 disabled:opacity-50";
const emptyPrice = (currency: string): ListingPrice => ({ mode: "fixed", currency, amount: "", maxAmount: "", unit: "hour" });

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#d9d0c4] bg-white p-5 shadow-sm sm:p-7">
      <h2 className="font-serif text-xl font-bold text-[#0a0a0a]">{title}</h2>
      {description && <p className="mt-1 text-sm text-[#68635c]">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Field({ label, htmlFor, required, aside, help, children }: { label: string; htmlFor?: string; required?: boolean; aside?: ReactNode; help?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-[#0a0a0a]">{label}{required && <span className="text-[#d71466]"> *</span>}</label>
        {aside && <span className="text-xs text-[#8a8378]">{aside}</span>}
      </div>
      {children}
      {help && <p className="mt-1.5 text-xs text-[#68635c]">{help}</p>}
    </div>
  );
}

export default function VendorListingEditor() {
  const params = useParams<{ id?: string }>();
  const listingId = params.id ? Number(params.id) : undefined;
  const isEdit = listingId !== undefined;
  const [, navigate] = useLocation();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const utils = trpc.useUtils();
  const confirmAction = useConfirm();

  const { data: profile, isLoading: loadingProfile } = trpc.vendor.getProfile.useQuery(undefined, { enabled: isAuthenticated });
  const { data: categories } = trpc.categories.list.useQuery();
  const { data: enabledCountries } = trpc.auth.phoneCountries.useQuery(undefined, { enabled: isAuthenticated });
  const { data: existing, error: loadError, isLoading: loadingListing } = trpc.vendor.listing.useQuery(
    { id: listingId ?? 0 }, { enabled: isAuthenticated && isEdit && Number.isInteger(listingId) },
  );
  const [geoCountries, setGeoCountries] = useState<GeoCountry[]>([]);
  useEffect(() => { loadCountries().then(setGeoCountries).catch(() => undefined); }, []);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [listingType, setListingType] = useState<"product" | "service">("product");
  const [price, setPrice] = useState<ListingPrice>(emptyPrice("USD"));
  const [legacyPrice, setLegacyPrice] = useState("");
  const [location, setLocation] = useState("");
  const [remote, setRemote] = useState(false);
  const [shippingScope, setShippingScope] = useState<ShippingScope>("domestic");
  const [shipsTo, setShipsTo] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("published");
  const [media, setMedia] = useState<string[]>([]);
  const [imageBusy, setImageBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>();
  const [challengeKey, setChallengeKey] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const currencyOptions = useMemo(() => {
    const byCode = new Map(geoCountries.map(country => [country.code, country]));
    const options = new Map<string, { value: string; label: string; hint: string }>();
    const add = (currency: string, symbol: string, country: string) => {
      const current = options.get(currency);
      options.set(currency, { value: currency, label: `${currency}${symbol && symbol !== currency ? ` (${symbol})` : ""}`, hint: current ? `${current.hint}, ${country}` : country });
    };
    for (const enabled of enabledCountries ?? []) {
      const geo = byCode.get(enabled.countryCode);
      if (geo?.currency) add(geo.currency, geo.symbol, enabled.name);
    }
    if (!options.size) add("USD", "$", "United States");
    if (price.currency && !options.has(price.currency)) add(price.currency, "", "Current");
    return Array.from(options.values());
  }, [enabledCountries, geoCountries, price.currency]);
  const defaultCurrency = currencyOptions[0]?.value ?? "USD";

  // Hydrate once: existing listing when editing, vendor profile defaults when creating.
  useEffect(() => {
    if (hydrated || !enabledCountries || !geoCountries.length) return;
    if (isEdit) {
      if (!existing) return;
      setTitle(existing.title);
      setDescription(existing.description);
      setCategoryId(String(existing.categoryId));
      setListingType(existing.listingType);
      const parsed = parseListingPrice(existing.priceIndication, defaultCurrency);
      setPrice(parsed ?? emptyPrice(defaultCurrency));
      setLegacyPrice(parsed ? "" : existing.priceIndication ?? "");
      setLocation(existing.location ?? "");
      setRemote(existing.remoteAvailable);
      setShippingScope((existing.shippingScope ?? "domestic") as ShippingScope);
      setShipsTo(existing.shippingScope === "selected" ? parseShipsTo(existing.shipsTo) : []);
      setStatus(existing.status as Status);
      setMedia(existing.media.map(item => item.url));
      setHydrated(true);
    } else if (profile) {
      setLocation(profile.location ?? "");
      setRemote(false);
      setPrice(emptyPrice(defaultCurrency));
      setHydrated(true);
      const offered = new Set(currencyOptions.map(option => option.value));
      resolveLocation(profile.location ?? "", geoCountries, enabledCountries.map(item => item.countryCode))
        .then(resolved => {
          const local = resolved?.country.currency;
          if (local && offered.has(local)) setPrice(prev => (prev.amount ? prev : { ...prev, currency: local }));
        })
        .catch(() => undefined);
    }
  }, [currencyOptions, defaultCurrency, enabledCountries, existing, geoCountries, hydrated, isEdit, profile]);

  const save = trpc.vendor.saveListing.useMutation({
    onSettled: () => { setTurnstileToken(undefined); setChallengeKey(key => key + 1); },
    onSuccess: async () => {
      await Promise.all([utils.vendor.listings.invalidate(), utils.vendor.listing.invalidate()]);
      toast.success(isEdit ? "Listing updated" : status === "published" ? "Listing published" : "Listing saved");
      navigate("/vendor?tab=listings");
    },
  });

  const isApproved = profile?.approvalStatus === "approved";
  const onboarded = Boolean(profile?.onboardingCompletedAt);
  const priceError = validateListingPrice(price);
  const countryNames = useMemo(() => Object.fromEntries(geoCountries.map(country => [country.code, country.name])), [geoCountries]);
  const homeCode = countryFromLocation(location, countryNames);
  const homeName = homeCode ? countryNames[homeCode] ?? homeCode : undefined;
  const errors = {
    media: media.length || status !== "published" ? "" : "Add at least one photo before publishing so buyers can see what you offer.",
    title: title.trim().length < 2 ? "Add a title of at least 2 characters." : "",
    category: categoryId ? "" : "Choose a category.",
    shipping: shippingScope === "selected" && !shipsTo.length ? "Choose at least one country." : shippingScope === "domestic" && !homeCode ? "Set a listing location with a country, or choose another destination." : "",
    description: description.trim().length < 10 ? "Describe your listing in at least 10 characters." : "",
    price: priceError ?? "",
  };
  const firstError = Object.values(errors).find(Boolean);
  const blocked = !onboarded ? "Finish vendor onboarding before saving listings."
    : !isApproved ? "Your vendor account must be approved before you can save listings."
    : status === "published" && turnstileConfigured && !turnstileToken ? "Complete the security check to publish." : "";
  const pricePreview = priceError ? "" : formatListingPrice(price);
  const destinationVerb = listingType === "service" ? "Available in" : "Ships to";
  const destinationSummary = shippingScope === "worldwide" ? "Worldwide" : shippingScope === "selected" ? shipsTo.map(code => countryNames[code] ?? code).join(", ") : homeName ?? "Your country";
  const category = categories?.find(item => String(item.id) === categoryId);

  const submit = async () => {
    setSubmitted(true);
    if (firstError || blocked || imageBusy) return;
    if (status === "archived" && existing?.status !== "archived" && !(await confirmAction({ title: "Archive this listing?", description: "It will leave public discovery. Existing inquiries and reviews are preserved.", confirmLabel: "Archive", tone: "danger" }))) return;
    save.mutate({
      id: listingId,
      title: title.trim(),
      description: description.trim(),
      categoryId: Number(categoryId),
      listingType,
      priceIndication: formatListingPrice(price),
      location: location.trim(),
      remoteAvailable: remote,
      shippingScope,
      shipsTo: shippingScope === "domestic" ? (homeCode ? [homeCode] : []) : shippingScope === "selected" ? shipsTo : [],
      status,
      media,
      turnstileToken,
    });
  };

  const clear = () => {
    setTitle(""); setDescription(""); setCategoryId(""); setListingType("product");
    setPrice(emptyPrice(defaultCurrency)); setMedia([]); setStatus("published"); setSubmitted(false);
    setLocation(profile?.location ?? ""); setRemote(false); setShippingScope("domestic"); setShipsTo([]); setFormKey(key => key + 1);
  };

  const showError = (message: string) => submitted && message ? <p role="alert" className="mt-1.5 text-xs text-red-700">{message}</p> : null;
  const loading = loadingProfile || (isEdit && loadingListing) || !hydrated;

  return (
    <div className="flex min-h-screen flex-col bg-[#f0e8dc]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-8 sm:px-8">
        <Link href="/vendor?tab=listings" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#68635c] hover:text-[#d71466]">
          <ArrowLeft className="h-4 w-4" /> Back to your listings
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d71466]">Vendor studio</p>
            <h1 className="mt-1 font-serif text-3xl font-bold text-[#0a0a0a] sm:text-4xl">{isEdit ? "Edit listing" : "Add a new listing"}</h1>
            <p className="mt-1 text-sm text-[#68635c]">Great photos, a clear title and an honest price help buyers find and trust you.</p>
          </div>
          {!isEdit && hydrated && <button type="button" onClick={clear} className="rounded-full border border-[#d9d0c4] bg-white px-4 py-2 text-sm font-medium text-[#68635c] hover:border-[#d71466] hover:text-[#d71466]">Clear form</button>}
        </div>

        {!authLoading && !isAuthenticated ? (
          <div className="mt-8 rounded-2xl border border-[#d9d0c4] bg-white p-8 text-center">
            <p className="font-serif text-lg text-[#0a0a0a]">Sign in to add or edit your listings.</p>
            <Link href="/login" className="mt-4 inline-block rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white">Sign in</Link>
          </div>
        ) : isEdit && loadError ? (
          <div role="alert" className="mt-8 rounded-2xl border border-[#d9d0c4] bg-white p-8 text-center">
            <p className="font-serif text-lg text-[#0a0a0a]">{loadError.message}</p>
            <Link href="/vendor?tab=listings" className="mt-4 inline-block text-sm font-semibold text-[#d71466] underline">Return to listings</Link>
          </div>
        ) : loading ? (
          <div className="mt-16 flex justify-center text-[#68635c]"><Loader2 className="h-6 w-6 animate-spin" aria-label="Loading listing" /></div>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6" key={formKey}>
              {!onboarded && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Finish <Link href="/vendor/onboarding" className="font-semibold underline">vendor onboarding</Link> before saving listings.</p>}
              {onboarded && !isApproved && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Your vendor account is awaiting approval. You can prepare this listing, but saving unlocks once you're approved.</p>}

              <Section title="Photos" description="Bright, clear photos sell faster. Use the arrow on a photo to move it forward.">
                <VendorImageUpload label="Listing photos" hideLegend value={media} onChange={setMedia} max={5} onBusy={setImageBusy} disabled={save.isPending} />
                {showError(errors.media)}
              </Section>

              <Section title="Details">
                <Field label="Title" htmlFor="listing-title" required aside={`${title.length}/${TITLE_MAX}`}>
                  <input id="listing-title" value={title} maxLength={TITLE_MAX} onChange={event => setTitle(event.target.value)} placeholder="e.g. Hand-sewn Ankara wrap dress" className={inputClass} />
                  {showError(errors.title)}
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Category" htmlFor="listing-category" required>
                    <Combobox id="listing-category" value={categoryId} onChange={setCategoryId} placeholder="Select a category" searchPlaceholder="Search categories…"
                      options={(categories ?? []).map(item => ({ value: String(item.id), label: item.name }))} loading={!categories} />
                    {showError(errors.category)}
                  </Field>
                  <Field label="Listing type" required>
                    <div role="radiogroup" aria-label="Listing type" className="grid h-12 grid-cols-2 gap-1 rounded-xl border border-[#d9d0c4] bg-[#faf6f0] p-1">
                      {([["product", "Product", Package], ["service", "Service", Wrench]] as const).map(([value, label, Icon]) => (
                        <button key={value} type="button" role="radio" aria-checked={listingType === value} onClick={() => setListingType(value)}
                          className={cn("flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition", listingType === value ? "bg-white text-[#d71466] shadow-sm" : "text-[#68635c] hover:text-[#0a0a0a]")}>
                          <Icon className="h-4 w-4" />{label}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>
                <Field label="Description" htmlFor="listing-description" required aside={`${description.length}/${DESCRIPTION_MAX}`}
                  help={listingType === "product" ? "Materials, sizes, origin, care and delivery details." : "What's included, duration, turnaround and how you deliver the service."}>
                  <textarea id="listing-description" rows={7} value={description} maxLength={DESCRIPTION_MAX} onChange={event => setDescription(event.target.value)}
                    placeholder="Tell buyers what makes this special…" className={cn(inputClass, "h-auto py-3 leading-relaxed")} />
                  {showError(errors.description)}
                </Field>
              </Section>

              <Section title="Pricing" description="Choose a currency and enter numbers only. We format the price for buyers.">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Pricing type" htmlFor="listing-price-mode">
                    <Combobox id="listing-price-mode" value={price.mode} onChange={mode => setPrice(prev => ({ ...prev, mode: mode as PriceMode }))} placeholder="Pricing type"
                      options={PRICE_MODES.map(mode => ({ value: mode.value, label: mode.label, hint: mode.hint }))} />
                  </Field>
                  {price.mode !== "inquire" && <Field label="Currency" htmlFor="listing-currency" required help="Based on the countries KwantuHub currently serves.">
                    <Combobox id="listing-currency" value={price.currency} onChange={currency => setPrice(prev => ({ ...prev, currency }))} placeholder="Currency"
                      searchPlaceholder="Search currencies…" options={currencyOptions} />
                  </Field>}
                </div>
                {price.mode !== "inquire" && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={price.mode === "range" ? "Minimum price" : price.mode === "from" ? "Starting price" : "Price"} htmlFor="listing-amount" required>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-sm font-semibold text-[#68635c]">{price.currency}</span>
                        <input id="listing-amount" inputMode="decimal" autoComplete="off" value={price.amount} placeholder="0.00"
                          onChange={event => setPrice(prev => ({ ...prev, amount: sanitizeAmount(event.target.value) }))}
                          className={cn(inputClass, "pl-14 font-semibold tabular-nums")} />
                      </div>
                    </Field>
                    {price.mode === "range" && <Field label="Maximum price" htmlFor="listing-max-amount" required>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-sm font-semibold text-[#68635c]">{price.currency}</span>
                        <input id="listing-max-amount" inputMode="decimal" autoComplete="off" value={price.maxAmount} placeholder="0.00"
                          onChange={event => setPrice(prev => ({ ...prev, maxAmount: sanitizeAmount(event.target.value) }))}
                          className={cn(inputClass, "pl-14 font-semibold tabular-nums")} />
                      </div>
                    </Field>}
                    {price.mode === "unit" && <Field label="Per" htmlFor="listing-unit" required>
                      <Combobox id="listing-unit" value={price.unit} onChange={unit => setPrice(prev => ({ ...prev, unit: unit as PriceUnit }))} placeholder="Unit"
                        options={PRICE_UNITS.map(unit => ({ value: unit, label: unit[0].toUpperCase() + unit.slice(1) }))} />
                    </Field>}
                  </div>
                )}
                {showError(errors.price)}
                {legacyPrice && <p className="rounded-xl bg-[#faf6f0] p-3 text-xs text-[#68635c]">Previously saved as “{legacyPrice}”. Re-enter it above using the new price fields.</p>}
                {pricePreview && <p className="text-xs text-[#68635c]">Buyers will see: <span className="font-semibold text-[#0a0a0a]">{pricePreview}</span></p>}
              </Section>

              <Section title="Location & delivery" description="Defaults to your vendor profile location. Choose where buyers can receive this listing.">
                <LocationPicker value={location} onChange={setLocation} disabled={save.isPending} preferredCountries={(enabledCountries ?? []).map(item => item.countryCode)} />
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#0a0a0a]"><Truck className="h-4 w-4 text-[#68635c]" />{destinationVerb}</p>
                  <div role="radiogroup" aria-label={destinationVerb} className="grid grid-cols-3 gap-1 rounded-xl border border-[#d9d0c4] bg-[#faf6f0] p-1">
                    {([
                      { value: "domestic", label: homeName ? `${homeName} only` : "My country", icon: homeCode ? <CountryFlag code={homeCode} /> : <MapPin className="h-3.5 w-3.5" /> },
                      { value: "selected", label: "Selected countries", icon: <Check className="h-3.5 w-3.5" /> },
                      { value: "worldwide", label: "Worldwide", icon: <Globe className="h-3.5 w-3.5" /> },
                    ] as const).map(option => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={shippingScope === option.value}
                        disabled={save.isPending}
                        onClick={() => {
                          setShippingScope(option.value);
                          if (option.value === "selected" && !shipsTo.length && homeCode && enabledCountries?.some(item => item.countryCode === homeCode)) setShipsTo([homeCode]);
                        }}
                        className={cn(
                          "flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-xs font-semibold transition sm:text-sm",
                          shippingScope === option.value ? "bg-white text-[#0a0a0a] shadow-sm ring-1 ring-[#d71466]/40" : "text-[#68635c] hover:bg-white/60 hover:text-[#0a0a0a]",
                        )}
                      >
                        {option.icon}<span className="truncate">{option.label}</span>
                      </button>
                    ))}
                  </div>
                  {shippingScope === "selected" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(enabledCountries ?? []).map(country => {
                        const on = shipsTo.includes(country.countryCode);
                        return (
                          <button
                            key={country.countryCode}
                            type="button"
                            aria-pressed={on}
                            disabled={save.isPending}
                            onClick={() => setShipsTo(prev => on ? prev.filter(code => code !== country.countryCode) : [...prev, country.countryCode])}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                              on ? "border-[#d71466] bg-[#d71466]/10 text-[#0a0a0a]" : "border-[#d9d0c4] bg-white text-[#68635c] hover:border-[#b9ab99]",
                            )}
                          >
                            <CountryFlag code={country.countryCode} />{country.name}{on && <Check className="h-3 w-3 text-[#d71466]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-[#68635c]">
                    {shippingScope === "worldwide" ? "Shown to buyers in every country." : shippingScope === "selected" ? "Shown only to buyers shopping in the countries you pick." : "Shown to buyers in your listing's country."}
                  </p>
                  {showError(errors.shipping)}
                </div>
                <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[#d9d0c4] bg-[#faf6f0] p-4">
                  <span>
                    <span className="block text-sm font-semibold text-[#0a0a0a]">Remote / virtual delivery available</span>
                    <span className="block text-xs text-[#68635c]">Buyers anywhere can order or book online.</span>
                  </span>
                  <Switch checked={remote} onCheckedChange={setRemote} aria-label="Remote or virtual delivery available" className="mt-0.5 data-[state=checked]:bg-[#d71466] data-[state=unchecked]:bg-[#cfc4b6] [&_[data-slot=switch-thumb]]:bg-white [&_[data-slot=switch-thumb]]:shadow" />
                </label>
              </Section>
            </div>

            <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
              <section className="overflow-hidden rounded-2xl border border-[#d9d0c4] bg-white shadow-sm">
                <div className="flex items-center gap-1.5 border-b border-[#eee8df] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#68635c]"><Sparkles className="h-3.5 w-3.5 text-[#fe8129]" />Preview</div>
                <div className="aspect-[4/3] bg-[#faf6f0]">
                  {media[0] ? <img src={mediaUrl(media[0])} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs text-[#8a8378]">Your cover photo</div>}
                </div>
                <div className="space-y-1 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#d71466]">{category?.name ?? "Category"} · {listingType}</p>
                  <p className="line-clamp-2 font-serif text-lg font-bold leading-snug text-[#0a0a0a]">{title || "Your listing title"}</p>
                  <p className="text-sm font-semibold text-[#0a0a0a]">{pricePreview || "Price"}</p>
                  <p className="flex items-center gap-1 text-xs text-[#68635c]"><MapPin className="h-3.5 w-3.5" />{location || "Location"}{remote ? " · Remote available" : ""}</p>
                  <p className="flex items-center gap-1 text-xs text-[#68635c]"><Truck className="h-3.5 w-3.5" />{destinationVerb} {destinationSummary || "—"}</p>
                </div>
              </section>

              <section className="rounded-2xl border border-[#d9d0c4] bg-white p-5 shadow-sm">
                <h2 className="font-serif text-lg font-bold text-[#0a0a0a]">Visibility</h2>
                <div role="radiogroup" aria-label="Listing visibility" className="mt-3 space-y-2">
                  {[...STATUS_OPTIONS, ...(isEdit ? [{ value: "archived" as const, label: "Archived", hint: "Removed from discovery; history kept", icon: Eye }] : [])].map(option => {
                    const Icon = option.icon;
                    const disabled = option.value === "published" && !isApproved;
                    return (
                      <button key={option.value} type="button" role="radio" aria-checked={status === option.value} disabled={disabled} onClick={() => setStatus(option.value)}
                        className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                          status === option.value ? "border-[#d71466] bg-[#fdf2f6]" : "border-[#d9d0c4] hover:border-[#b9ab99]")}>
                        <Icon className={cn("mt-0.5 h-4 w-4", status === option.value ? "text-[#d71466]" : "text-[#8a8378]")} />
                        <span>
                          <span className="block text-sm font-semibold text-[#0a0a0a]">{option.label}</span>
                          <span className="block text-xs text-[#68635c]">{disabled ? "Available after approval" : option.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {status === "published" && turnstileConfigured && <div className="mt-4"><TurnstileField key={challengeKey} action="publish_listing" onToken={setTurnstileToken} /></div>}
              </section>
            </aside>
          </div>
        )}
      </main>

      {hydrated && !loadError && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#d9d0c4] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <p role={save.error || (submitted && (firstError || blocked)) ? "alert" : undefined} className={cn("text-xs", save.error || (submitted && (firstError || blocked)) ? "text-red-700" : "text-[#68635c]")}>
              {save.error?.message
                || (submitted && (firstError || blocked))
                || (imageBusy ? "Uploading photos…" : "Fields marked * are required.")}
            </p>
            <div className="flex items-center gap-2">
              <Link href="/vendor?tab=listings" className="rounded-full px-4 py-2.5 text-sm font-medium text-[#68635c] hover:text-[#0a0a0a]">Cancel</Link>
              <button type="button" onClick={submit} disabled={save.isPending || imageBusy}
                className="brand-gradient inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:shadow-lg disabled:opacity-60">
                {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {save.isPending ? "Saving…" : status === "published" ? (isEdit && existing?.status === "published" ? "Save changes" : "Publish listing") : status === "draft" ? "Save draft" : "Save listing"}
              </button>
            </div>
          </div>
        </div>
      )}
      <SiteFooter />
    </div>
  );
}
