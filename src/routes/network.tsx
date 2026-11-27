
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Megaphone,
  Rocket,
  ShoppingBag,
  Sparkles,
  Target,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

export const Route = createFileRoute("/network")({
  component: Network,
});

const features = [
  {
    icon: Megaphone,
    number: "01",
    title: "Status advertising",
    description:
      "Choose a campaign package and submit your promotional creative for review.",
  },
  {
    icon: Users,
    number: "02",
    title: "Promoter network",
    description:
      "Get your promotions distributed through a network of people sharing status updates.",
  },
  {
    icon: BarChart3,
    number: "03",
    title: "Campaign management",
    description:
      "Manage your campaign submissions and monitor their approval status from one dashboard.",
  },
  {
    icon: CircleDollarSign,
    number: "04",
    title: "Commission Sale",
    description:
      "Enable the optional product-sale feature on eligible packages and set a promoter commission.",
  },
];

const steps = [
  {
    icon: BriefcaseBusiness,
    title: "Create your account",
    description:
      "Register your business and access your dedicated business workspace.",
  },
  {
    icon: Target,
    title: "Choose your campaign",
    description:
      "Explore the packages configured on the platform and select the one that suits your promotion.",
  },
  {
    icon: Rocket,
    title: "Launch your promotion",
    description:
      "Upload your creative, complete the payment details and submit your campaign for approval.",
  },
];

function Network() {
  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link to="/network" className="flex items-center gap-3">
            <div className="relative grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-emerald-glow to-primary font-display text-lg font-black text-primary-foreground shadow-lg shadow-primary/20">
              N
            </div>
            <div>
              <div className="font-display text-lg font-bold leading-tight">
                Network Dot Com
              </div>
              <div className="text-[0.6rem] uppercase tracking-[0.22em] text-muted-foreground">
                Business network
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-2">
            <Link to="/login" className="btn-soft text-sm">
              Login
            </Link>
            <Link to="/signup-business" className="btn-premium text-sm">
              <span className="hidden sm:inline">Register business</span>
              <span className="sm:hidden">Register</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute -top-32 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-primary/10 blur-[140px]" />
            <div className="absolute right-0 top-72 h-72 w-72 rounded-full bg-emerald-glow/10 blur-[120px]" />
          </div>

          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 md:grid-cols-[1.05fr_0.95fr] md:py-28">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                A connected way to promote your business
              </div>

              <h1 className="mt-7 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                Make your business
                <span className="text-gradient-emerald"> impossible to miss.</span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
                Bring your promotions to a wider audience through status
                advertising campaigns and a connected network of promoters.
                Manage your campaigns from one dedicated business workspace.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/signup-business" className="btn-premium">
                  Start with your business
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#how-it-works" className="btn-soft">
                  Explore how it works
                  <ChevronRight className="h-4 w-4" />
                </a>
              </div>

              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Dedicated business dashboard
                </span>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Campaign submission
                </span>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Optional sales commissions
                </span>
              </div>
            </div>

            {/* Dashboard preview - decorative, no live data */}
            <div className="relative mx-auto w-full max-w-lg">
              <div className="absolute -inset-5 rounded-[2rem] bg-primary/10 blur-2xl" />

              <div className="glass glow-emerald relative rounded-3xl p-5 sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-primary">
                      Your business workspace
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold">
                      Campaign centre
                    </h2>
                  </div>
                  <div className="grid h-12 w-12 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                    <BriefcaseBusiness className="h-6 w-6" />
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-border bg-background/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold">
                      Your promotion journey
                    </span>
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-semibold text-primary">
                      WORKSPACE PREVIEW
                    </span>
                  </div>

                  <div className="mt-5 space-y-4">
                    {[
                      {
                        icon: ShoppingBag,
                        title: "Choose a package",
                        sub: "Explore available options",
                      },
                      {
                        icon: Megaphone,
                        title: "Submit your creative",
                        sub: "Share your promotional image",
                      },
                      {
                        icon: BarChart3,
                        title: "Manage campaigns",
                        sub: "Follow campaign status",
                      },
                    ].map((item, index) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.title} className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">
                              {item.title}
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {item.sub}
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-primary">
                            0{index + 1}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Zap className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">
                        Commission Sale
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        An additional option on eligible packages
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>Network Dot Com</span>
                  <span>Business workspace</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature introduction */}
        <section id="features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
                The platform
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
                More than just an advertisement.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-7 text-muted-foreground">
              A dedicated place to organise your business promotions, submit
              campaigns and explore additional promotional opportunities.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.number}
                  className="glass group rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30"
                >
                  <div className="flex items-center justify-between">
                    <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-110">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="font-display text-sm font-bold text-muted-foreground/50">
                      {feature.number}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-lg font-bold">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Campaign highlight */}
        <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
          <div className="glass relative overflow-hidden rounded-3xl p-7 sm:p-10">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

            <div className="relative grid items-center gap-10 md:grid-cols-[1fr_auto]">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-primary">
                  <CircleDollarSign className="h-4 w-4" />
                  An additional opportunity
                </div>
                <h2 className="mt-4 font-display text-3xl font-bold sm:text-4xl">
                  Turn promotions into product opportunities.
                </h2>
                <p className="mt-4 leading-8 text-muted-foreground">
                  Eligible campaign packages can include the Commission Sale
                  option. Businesses can provide product details and specify a
                  promoter commission for each product sale. Product sales and
                  commission arrangements are subject to the campaign terms.
                </p>
                <Link
                  to="/signup-business"
                  className="btn-soft mt-6 inline-flex"
                >
                  Explore business registration
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mx-auto grid h-36 w-36 place-items-center rounded-full border border-primary/20 bg-primary/5 sm:h-44 sm:w-44">
                <div className="grid h-24 w-24 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary sm:h-32 sm:w-32">
                  <ShoppingBag className="h-12 w-12 sm:h-14 sm:w-14" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="border-y border-border/60 bg-card/20"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <div className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
                Getting started
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
                Three steps to get moving.
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                Start with your business account and manage your promotions
                through your dedicated workspace.
              </p>
            </div>

            <div className="mt-14 grid gap-5 md:grid-cols-3">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="glass relative rounded-2xl p-7"
                  >
                    <div className="flex items-center justify-between">
                      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                        <Icon className="h-7 w-7" />
                      </div>
                      <span className="font-display text-3xl font-black text-primary/20">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="mt-6 font-display text-xl font-bold">
                      {step.title}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Trust and clarity */}
        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="glass rounded-2xl p-7">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 text-primary" />
                <h3 className="font-display text-lg font-bold">
                  Your business workspace
                </h3>
              </div>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                Access your business account, available packages and campaign
                submissions from your existing business dashboard.
              </p>
            </div>

            <div className="glass rounded-2xl p-7">
              <div className="flex items-center gap-3">
                <Wallet className="h-6 w-6 text-primary" />
                <h3 className="font-display text-lg font-bold">
                  Clear campaign process
                </h3>
              </div>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                Review the configured package details, payment instructions and
                applicable terms before submitting a campaign.
              </p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
          <div className="glass glow-emerald relative overflow-hidden rounded-3xl p-8 text-center sm:p-14">
            <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -right-16 h-72 w-72 rounded-full bg-emerald-glow/10 blur-3xl" />

            <div className="relative mx-auto max-w-2xl">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Rocket className="h-7 w-7" />
              </div>
              <div className="mt-5 text-xs font-bold uppercase tracking-[0.22em] text-primary">
                Your next step starts here
              </div>
              <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">
                Give your business a wider reach.
              </h2>
              <p className="mt-5 leading-8 text-muted-foreground">
                Create your business account and explore the campaign
                opportunities available on Network Dot Com.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link to="/signup-business" className="btn-premium">
                  Register your business
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="btn-soft">
                  Already have an account?
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 text-center sm:flex-row sm:px-8 sm:text-left">
          <div>
            <div className="font-display font-bold">Network Dot Com</div>
            <div className="mt-1 text-xs text-muted-foreground">
              A connected network for business promotions.
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground">
            <a href="#features" className="transition-colors hover:text-primary">
              Features
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-primary"
            >
              How it works
            </a>
            <Link to="/login" className="transition-colors hover:text-primary">
              Login
            </Link>
            <Link
              to="/signup-business"
              className="transition-colors hover:text-primary"
            >
              Register
            </Link>
          </div>

          <div className="text-xs text-muted-foreground">
            Powered by Daily WhatsApp Challenge
          </div>
        </div>
      </footer>
    </div>
  );
}

