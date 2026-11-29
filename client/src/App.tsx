import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { PromptDialogProvider } from "@/components/PromptDialog";

import Home from "./pages/Home";
import MarketplacePage from "./pages/Marketplace";
import VendorDirectory from "./pages/VendorDirectory";
import ListingDetail from "./pages/ListingDetail";
import VendorStorefront from "./pages/VendorStorefront";
import BuyerAccount from "./pages/BuyerAccount";
import VendorPortal from "./pages/VendorPortal";
import VendorOnboarding from "./pages/VendorOnboarding";
import VendorListingEditor from "./pages/VendorListingEditor";
import AdminDashboard from "./pages/AdminDashboard";
import UserProfile from "./pages/UserProfile";
import AboutPage from "./pages/About";
import LoginPage from "./pages/LoginPage";
import AccountVerification from "./pages/AccountVerification";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import { PrivacyPolicyPage, TermsOfServicePage } from "./pages/LegalPages";
import SupportPage from "./pages/SupportPage";
import { VerifiedAccountGate } from "./components/VerifiedAccountGate";
import { RouteSEO } from "./components/SEOHead";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/marketplace" component={MarketplacePage} />
      <Route path="/vendors" component={VendorDirectory} />
      <Route path="/vendors/:slug" component={VendorStorefront} />
      <Route path="/storefronts/:slug" component={VendorStorefront} />
      <Route path="/listings/:slug" component={ListingDetail} />
      <Route path="/account">{() => <VerifiedAccountGate><BuyerAccount /></VerifiedAccountGate>}</Route>
      <Route path="/profile">{() => <VerifiedAccountGate><UserProfile /></VerifiedAccountGate>}</Route>
      <Route path="/vendor">{() => <VerifiedAccountGate><VendorPortal /></VerifiedAccountGate>}</Route>
      <Route path="/vendor/onboarding">{() => <VerifiedAccountGate><VendorOnboarding /></VerifiedAccountGate>}</Route>
      <Route path="/vendor/listings/new">{() => <VerifiedAccountGate><VendorListingEditor /></VerifiedAccountGate>}</Route>
      <Route path="/vendor/listings/:id/edit">{() => <VerifiedAccountGate><VendorListingEditor /></VerifiedAccountGate>}</Route>
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/about" component={AboutPage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/verify-account" component={AccountVerification} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/privacy" component={PrivacyPolicyPage} />
      <Route path="/terms" component={TermsOfServicePage} />
      <Route path="/support" component={SupportPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <PromptDialogProvider>
            <Toaster position="top-center" richColors closeButton />
            <RouteSEO />
            <Router />
          </PromptDialogProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
